import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";

// Local-only synthetic clients use the actual HTTP, DO, WebSocket and Queue paths.
const origin = "http://localhost:5173";
const count = Number(process.env.MATCHES ?? 100);
assert.ok(Number.isInteger(count) && count > 0 && count <= 100);
const sockets = new Set();
let peakSockets = 0;
let openSockets = 0;
const waits = [];
const acknowledgements = [];
const clients = [];

async function register(index) {
  const response = await fetch(origin + "/api/auth/sign-up/email", {
    method: "POST",
    headers: {
      origin,
      "Content-Type": "application/json",
      // Simulate distinct client networks in the local runtime's per-IP limiter.
      "CF-Connecting-IP": `192.0.2.${index + 1}`,
    },
    body: JSON.stringify({
      name: `Load ${index}`,
      email: `load-${crypto.randomUUID()}@example.test`,
      password: crypto.randomUUID(),
    }),
  });
  assert.ok(response.ok, `Registration ${index}: ${response.status}`);
  const cookie = response.headers.get("set-cookie").split(";")[0];
  async function api(command, body = {}) {
    const response = await fetch(origin + "/api/" + command, {
      method: "POST",
      headers: { origin, cookie, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    assert.ok(
      response.ok && !data.error,
      `${command}: ${response.status} ${data.error ?? ""}`,
    );
    return data;
  }
  return { api, cookie, index };
}

async function play(client, id) {
  let frame,
    socket,
    reconnecting = false;
  const connection = crypto.randomUUID();
  const answered = new Map();
  const sent = new Map();
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(Error(`Result timeout ${id}`)),
      140000,
    );
    function fail(error) {
      clearTimeout(timeout);
      reject(error);
    }
    async function connect() {
      const { permit } = await client.api("admit", { id, connection });
      socket = new WebSocket(origin.replace("http", "ws") + "/api/ws/" + id, {
        protocols: [permit],
        headers: { origin, cookie: client.cookie },
      });
      const current = socket;
      sockets.add(current);
      let opened = false,
        pong = false;
      socket.addEventListener("open", () => {
        opened = true;
        peakSockets = Math.max(peakSockets, ++openSockets);
        current.send("ping");
      });
      socket.addEventListener("close", () => {
        if (opened) openSockets--;
        sockets.delete(current);
      });
      socket.onerror = () => fail(Error(`WebSocket error ${id}`));
      socket.onmessage = async (event) => {
        try {
          if (socket !== current) return;
          if (event.data === "pong") {
            pong = true;
            return;
          }
          const next = JSON.parse(event.data);
          assert.equal(next.id, id);
          assert.ok(
            !frame || next.seq >= frame.seq,
            "Snapshot sequence regressed",
          );
          frame = next;
          if (next.phase === "open") {
            assert.ok(!("key" in next.question));
            if (next.pick >= 0) {
              assert.equal(next.pick, 0);
              if (!answered.has(next.index)) {
                answered.set(next.index, next.pick);
                acknowledgements.push(performance.now() - sent.get(next.index));
              }
              if (
                client.index % 10 === 0 &&
                next.index === 1 &&
                !reconnecting
              ) {
                reconnecting = true;
                // Replace a half-open socket without explicit device takeover.
                await connect();
              }
            } else if (!sent.has(next.index)) {
              const command = JSON.stringify({
                v: 1,
                id,
                type: "answer",
                index: next.index,
                pick: 0,
                msg: crypto.randomUUID(),
              });
              sent.set(next.index, performance.now());
              socket.send(command);
              socket.send(command); // lost acknowledgement / replay
              socket.send(JSON.stringify({ ...JSON.parse(command), pick: 1 }));
            }
          }
          if (next.end && next.saved) {
            assert.equal(pong, true, "Heartbeat response missing");
            assert.equal(next.phase, "completed");
            assert.equal(answered.size, 10);
            assert.equal(next.rows.length, 10);
            assert.ok(
              next.rows.every((row) => row.answers[0].pick === 0),
              "Acknowledged answer changed or disappeared",
            );
            assert.equal(
              next.scores[0],
              next.rows.reduce((sum, row) => sum + row.answers[0].points, 0),
            );
            clearTimeout(timeout);
            socket.close();
            const { frame: receipt } = await client.api("result", { id });
            assert.equal(receipt.saved, true);
            assert.deepEqual(receipt.scores, next.scores);
            const { rows } = await client.api("history");
            const history = rows.filter((row) => row.id === id);
            assert.equal(history.length, 1);
            assert.equal(history[0].score, next.scores[0]);
            resolve(next);
          }
        } catch (error) {
          fail(error);
        }
      };
    }
    connect().catch(fail);
  });
}

try {
  for (let i = 0; i < count * 2; i += 10) {
    clients.push(
      ...(await Promise.all(
        Array.from({ length: Math.min(10, count * 2 - i) }, (_, j) =>
          register(i + j),
        ),
      )),
    );
  }
  console.log(`Registered ${clients.length} synthetic players`);
  // A cancel and a final ready race on a reservation may produce either one
  // match or no match. Neither outcome may leave an orphaned seat.
  const [a, b] = await Promise.all([register(200), register(201)]);
  const host = (await a.api("host")).ticket;
  await b.api("invite", { id: host.id });
  await a.api("ready", { id: host.id });
  await Promise.all([
    a.api("cancel", { id: host.id }),
    b.api("ready", { id: host.id }),
  ]);
  const [left, right] = await Promise.all([a.api("status"), b.api("status")]);
  assert.equal(left.ticket?.id ?? null, right.ticket?.id ?? null);
  if (left.ticket) {
    assert.equal(left.ticket.status, "playing");
    assert.equal(right.ticket.status, "playing");
    const { permit } = await a.api("admit", { id: left.ticket.id });
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(
        origin.replace("http", "ws") + "/api/ws/" + left.ticket.id,
        {
          protocols: [permit],
          headers: { origin, cookie: a.cookie },
        },
      );
      const timeout = setTimeout(() => {
        ws.close();
        reject(Error("Race cleanup timeout"));
      }, 10000);
      ws.onerror = () => {
        clearTimeout(timeout);
        reject(Error("Race cleanup failed"));
      };
      ws.onmessage = (event) => {
        const frame = JSON.parse(event.data);
        if (!frame.end)
          ws.send(
            JSON.stringify({
              v: 1,
              id: frame.id,
              type: "leave",
              msg: crypto.randomUUID(),
            }),
          );
        else {
          clearTimeout(timeout);
          ws.close();
          resolve();
        }
      };
    });
  }
  console.log("Cancel/ready race verified");
  const matches = new Map();
  // Waves keep the 3-second human-ready window realistic while previous matches run.
  const runs = [];
  for (let offset = 0; offset < clients.length; offset += 20) {
    const wave = clients.slice(offset, offset + 20);
    const assigned = await Promise.all(
      wave.map(async (client) => {
        const started = performance.now();
        let { ticket } = await client.api("join");
        while (
          ticket?.status === "waiting" &&
          performance.now() - started < 8000
        ) {
          await sleep(100);
          ({ ticket } = await client.api("status"));
        }
        assert.equal(
          ticket?.status,
          "offer",
          `Player ${client.index} did not receive a human offer`,
        );
        waits.push(performance.now() - started);
        const offered = ticket.id;
        ({ ticket } = await client.api("ready", { id: offered }));
        while (
          ticket?.status === "offer" &&
          performance.now() - started < 10000
        ) {
          await sleep(100);
          ({ ticket } = await client.api("status"));
        }
        assert.equal(
          ticket?.status,
          "playing",
          `Player ${client.index} lost reservation ${offered}`,
        );
        return { ticket };
      }),
    );
    for (let i = 0; i < wave.length; i++) {
      const ticket = assigned[i].ticket;
      assert.equal(ticket?.status, "playing");
      const group = matches.get(ticket.id) ?? [];
      group.push(wave[i].index);
      matches.set(ticket.id, group);
      runs.push(play(wave[i], ticket.id));
    }
    // Attach a rejection handler immediately while subsequent waves initialize.
    for (const run of runs) run.catch(() => {});
    console.log(`Started ${matches.size} rooms / ${runs.length} clients`);
  }
  assert.equal(matches.size, count);
  for (const group of matches.values()) assert.equal(group.length, 2);
  const results = await Promise.all(runs);
  for (const id of matches.keys()) {
    const pair = results.filter((result) => result.id === id);
    assert.equal(pair.length, 2);
    assert.deepEqual(pair[0].scores, [...pair[1].scores].reverse());
    assert.deepEqual(
      pair[0].rows.map((row) => row.id),
      pair[1].rows.map((row) => row.id),
    );
    assert.deepEqual(
      pair[0].rows.map((row) => row.options),
      pair[1].rows.map((row) => row.options),
    );
  }
  const p95 = (values) =>
    Math.round(
      [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1],
    );
  console.log(
    JSON.stringify(
      {
        matches: count,
        players: clients.length,
        peakSockets,
        answers: acknowledgements.length,
        p95OfferMs: p95(waits),
        p95AnswerRoundTripMs: p95(acknowledgements),
        completed: results.length,
      },
      null,
      2,
    ),
  );
} finally {
  for (const socket of sockets) socket.close();
}
