import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Run the actual actors with portable storage and fault injection. The local
// WebSocket load test separately exercises the Cloudflare runtime adapter.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "cloudflare:workers") {
      return {
        url: "data:text/javascript,export class DurableObject { constructor(ctx,env){ this.ctx=ctx; this.env=env; } }",
        shortCircuit: true,
      };
    }
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && error.code === "ERR_MODULE_NOT_FOUND")
        return next(specifier + ".ts", context);
      throw error;
    }
  },
});
const { GameRoomDO } = await import("../edge/room.ts");
const { MatchmakerDO } = await import("../edge/lobby.ts");
const { create, answer, advance } = await import("../packages/core.ts");
const { draw } = await import("../packages/catalog.ts");

function storage() {
  const data = new Map();
  return {
    kv: {
      get: (key) => structuredClone(data.get(key)),
      put: (key, value) => data.set(key, structuredClone(value)),
      delete: (key) => data.delete(key),
      list: () => structuredClone(data),
    },
    transactionSync: (callback) => callback(),
    async setAlarm(at) {
      this.alarm = at;
    },
    async deleteAll() {
      data.clear();
    },
  };
}
const players = [
  { id: "a", name: "A" },
  { id: "b", name: "B" },
];

test("stale cancellation and ready cannot release a newer match", () => {
  const store = storage();
  const lobby = new MatchmakerDO({ storage: store }, {});
  const [a, b] = players;
  const first = lobby.act(a, "join", "", "").ticket;
  const offered = lobby.act(b, "join", "", "").ticket;
  lobby.act(a, "ready", offered.id, "");
  const match = lobby.act(b, "ready", offered.id, "").ticket;
  assert.equal(match.status, "playing");
  assert.equal(lobby.act(a, "cancel", first.id, "").ticket.id, match.id);
  lobby.finish(match.match);
  const newer = lobby.act(a, "practice", "", "").ticket;
  lobby.finish(match.match);
  assert.equal(lobby.act(a, "status", "", "").ticket.id, newer.id);
});

test("restored terminal room survives Queue failure, lost send acknowledgement and conflicting receipt", async () => {
  const store = storage();
  const state = create(
    { id: "match", seed: 12, players, mode: "public" },
    draw(12),
    Date.now() - 1000,
  );
  answer(state, 0, 0, state.questions[0].key, "first", state.start);
  advance(state, Date.now(), 0);
  store.kv.put("game", state);
  let receipt = null;
  const messages = [];
  let offline = true;
  let databaseOffline = true;
  const env = {
    DB: {
      prepare: () => ({
        bind: () => ({
          first: async () => {
            if (databaseOffline) throw Error("D1 unavailable");
            return receipt;
          },
        }),
      }),
    },
    RESULTS_QUEUE: {
      async send(summary) {
        if (offline) throw Error("Queue unavailable");
        messages.push(structuredClone(summary));
        if (messages.length === 1) throw Error("Queue acknowledgement lost");
      },
    },
  };
  const ctx = {
    storage: store,
    exports: {
      MatchmakerDO: { getByName: () => ({ finish: async () => {} }) },
    },
    getWebSockets: () => [],
  };
  const restart = () => new GameRoomDO(ctx, env);
  await assert.rejects(restart().alarm(), /D1 unavailable/);
  assert.equal(store.kv.get("saved"), undefined);
  databaseOffline = false;
  await assert.rejects(restart().alarm(), /Queue unavailable/);
  assert.equal(store.kv.get("saved"), undefined);
  assert.ok(store.alarm > Date.now());
  offline = false;
  await assert.rejects(restart().alarm(), /acknowledgement lost/);
  await restart().alarm();
  assert.deepEqual(messages[0], messages[1]);
  assert.deepEqual(messages[0].scores, [150, 0]);
  receipt = JSON.stringify({ ...messages[0], scores: [0, 0] });
  await restart().alarm();
  assert.equal(store.kv.get("saved"), undefined);
  receipt = JSON.stringify(messages[0]);
  await restart().alarm();
  await restart().alarm();
  assert.equal(store.kv.get("saved"), true);
  assert.equal(messages.length, 2);
  assert.deepEqual(store.kv.get("game"), state);
});

test("reservation is recovered by the lobby alarm after an ambiguous initialization failure", async () => {
  const store = storage();
  const attempted = [];
  const ctx = {
    storage: store,
    exports: {
      GameRoomDO: {
        getByName: (id) => ({
          async init(match) {
            assert.equal(id, match.id);
            attempted.push(structuredClone(match));
            if (attempted.length === 1)
              throw Error("Initialization acknowledgement lost");
          },
        }),
      },
    },
  };
  const lobby = new MatchmakerDO(ctx, {});
  const ticket = lobby.act(players[0], "practice", "", "").ticket;
  assert.equal(ticket.initializing, true);
  function makeDue() {
    const pending = store.kv.get(players[0].id);
    store.kv.put(players[0].id, { ...pending, until: Date.now() - 1 });
  }
  makeDue();
  await new MatchmakerDO(ctx, {}).alarm();
  assert.equal(store.kv.get(players[0].id).id, ticket.id);
  assert.equal(store.kv.get(players[0].id).initializing, true);
  makeDue();
  await new MatchmakerDO(ctx, {}).alarm();
  assert.deepEqual(attempted[0], attempted[1]);
  assert.equal(store.kv.get(players[0].id).initializing, false);
  await new MatchmakerDO(ctx, {}).alarm();
  assert.equal(attempted.length, 2);
});

test("fallback acceptance and human pairing compete for the same ticket", () => {
  for (const humanFirst of [true, false]) {
    const store = storage();
    const lobby = new MatchmakerDO({ storage: store }, {});
    const [a, b] = players;
    const waiting = lobby.act(a, "join", "", "").ticket;
    store.kv.put(a.id, { ...waiting, joined: Date.now() - 8001 });
    if (humanFirst) {
      const offer = lobby.act(b, "join", "", "").ticket;
      assert.equal(
        lobby.act(a, "fallback", waiting.id, "").ticket.id,
        offer.id,
      );
      lobby.act(a, "ready", offer.id, "");
      const match = lobby.act(b, "ready", offer.id, "").ticket;
      assert.equal(match.match.mode, "public");
      assert.equal(lobby.act(a, "status", "", "").ticket.id, match.id);
    } else {
      const match = lobby.act(a, "fallback", waiting.id, "").ticket;
      assert.equal(match.match.mode, "fallback");
      assert.equal(lobby.act(b, "join", "", "").ticket.status, "waiting");
      assert.equal(lobby.act(a, "status", "", "").ticket.id, match.id);
    }
  }
});

test("same connection can resume its half-open socket while another device must take over", () => {
  const store = storage();
  store.kv.put(
    "game",
    create(
      { id: "match", seed: 12, players, mode: "public" },
      draw(12),
      Date.now(),
    ),
  );
  const ctx = {
    storage: store,
    getWebSockets: () => [
      {
        readyState: WebSocket.OPEN,
        deserializeAttachment: () => ({ seat: 0, connection: "original" }),
      },
    ],
  };
  const room = new GameRoomDO(ctx, {});
  assert.deepEqual(room.admit("a", false, "different"), { conflict: true });
  assert.deepEqual(room.admit("a"), { conflict: true });
  assert.ok(room.admit("a", false, "original").permit);
  assert.ok(room.admit("a", true, "different").permit);
  assert.equal(room.admit("outsider", true, "original"), null);
});
