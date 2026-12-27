import { DurableObject } from "cloudflare:workers";
import {
  create,
  advance,
  due,
  answer,
  snapshot,
  type Match,
  type Question,
  type State,
} from "../packages/core";
import { draw } from "../packages/catalog";
import { uuidv7 } from "../packages/uuid";
import { dailyDay } from "../packages/growth";
const sameMatch = (a: Match, b: Match) =>
  a.id === b.id &&
  a.mode === b.mode &&
  a.seed === b.seed &&
  a.day === b.day &&
  a.players.map((p) => p.id).join() === b.players.map((p) => p.id).join() &&
  JSON.stringify(a.challenge ?? null) === JSON.stringify(b.challenge ?? null);
export class GameRoomDO extends DurableObject<Env> {
  get storage() {
    return this.ctx.storage;
  }
  get state() {
    return this.storage.kv.get<State>("game");
  }
  challenge() {
    const state = this.state;
    if (
      !state ||
      state.phase !== "completed" ||
      Date.now() - state.end > 604800000 ||
      (state.mode === "daily" &&
        (state.day ?? state.seed) === dailyDay(Date.now()))
    )
      return null;
    return state.questions;
  }
  async init(m: Match) {
    if (!this.state) {
      const block = await this.env.DB.prepare("SELECT id FROM blocked").all<{
        id: string;
      }>();
      const recent = new Set<string>();
      if (m.mode !== "daily") {
        const past = await this.env.DB.batch<{ versions: string }>(
          m.players.map((p) =>
            this.env.DB.prepare(
              "SELECT json_extract(payload,'$.versions') versions FROM history JOIN results ON match=id WHERE player=? AND phase='completed' ORDER BY ended DESC LIMIT 10",
            ).bind(p.id),
          ),
        );
        for (const list of past)
          for (const row of list.results)
            for (const id of JSON.parse(row.versions)) recent.add(id);
      }
      let stored: Question[] = [];
      if (!m.challenge && m.mode !== "daily") {
        const eligible =
          "lang IN ('id','en') AND id NOT IN (SELECT id FROM blocked)";
        const total =
          (await this.env.DB.prepare(
            "SELECT count(*) n FROM bank WHERE " + eligible,
          ).first<number>("n")) ?? 0;
        const offset = total > 400 ? m.seed % total : 0;
        const query =
          "SELECT id,prompt,options,correct,why,icon,difficulty FROM bank WHERE " +
          eligible +
          " ORDER BY id LIMIT ? OFFSET ?";
        const tail = await this.env.DB.prepare(query)
          .bind(400, offset)
          .all<{
            id: string;
            prompt: string;
            options: string;
            correct: number;
            why: string;
            icon: string;
            difficulty: number;
          }>();
        const head =
          offset && tail.results.length < 400
            ? (
                await this.env.DB.prepare(query)
                  .bind(Math.min(offset, 400 - tail.results.length), 0)
                  .all<(typeof tail.results)[number]>()
              ).results
            : [];
        stored = [...tail.results, ...head].map((r) => ({
          ...r,
          key: r.correct,
          options: JSON.parse(r.options),
        }));
      }
      let questions =
        m.challenge ??
        draw(m.seed, new Set(block.results.map((x) => x.id)), recent, stored);
      if (m.mode === "daily") {
        const key = "daily.deck." + (m.day ?? m.seed);
        await this.env.DB.prepare(
          "INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)",
        )
          .bind(key, JSON.stringify(questions))
          .run();
        const pinned = await this.env.DB.prepare(
          "SELECT value FROM settings WHERE key=?",
        )
          .bind(key)
          .first<string>("value");
        if (!pinned) throw Error("Daily deck unavailable");
        questions = JSON.parse(pinned);
      }
      if (!this.state) this.save(create(m, questions, Date.now()));
    }
    const state = this.state;
    if (!state || !sameMatch(state, m)) throw Error("Conflict");
  }
  progress(m?: Match) {
    const s = this.state;
    if (!s) return null;
    if (m && !sameMatch(s, m)) throw Error("Conflict");
    if (!s.end) {
      const seq = s.seq,
        phase = s.phase;
      advance(s, Date.now());
      if (seq !== s.seq) {
        this.save(s);
        if (s.phase !== phase || s.end) this.broadcast(s);
      }
    }
    return { phase: s.phase, end: s.end };
  }
  save(s: State) {
    this.storage.kv.put("game", s);
    void this.storage.setAlarm(s.end ? Date.now() + 50 : due(s));
  }
  activeSockets(seat: number) {
    return this.ctx.getWebSockets().filter((ws) => {
      const meta = ws.deserializeAttachment();
      return (
        meta?.seat === seat && !meta.revoked && ws.readyState === WebSocket.OPEN
      );
    });
  }
  send(ws: WebSocket, s: State) {
    const meta = ws.deserializeAttachment();
    if (meta?.revoked || ws.readyState !== WebSocket.OPEN) return;
    const seat = meta.seat;
    try {
      ws.send(
        JSON.stringify({
          ...snapshot(s, seat, Date.now()),
          saved: !!this.storage.kv.get("saved"),
        }),
      );
    } catch {
      ws.close();
    }
  }
  broadcast(s: State) {
    for (const ws of this.ctx.getWebSockets()) this.send(ws, s);
  }
  peek(player: string) {
    const seat = this.state?.players.findIndex((p) => p.id === player) ?? -1;
    if (seat < 0) return null;
    this.progress();
    const s = this.state;
    if (!s || !s.end) return { live: true as const };
    return {
      frame: {
        ...snapshot(s, seat, Date.now()),
        saved: !!this.storage.kv.get("saved"),
      },
    };
  }
  conflicts(seat: number, connection?: string) {
    return this.activeSockets(seat).some(
      (ws) =>
        !connection || ws.deserializeAttachment()?.connection !== connection,
    );
  }
  admit(player: string, takeover = false, connection?: string) {
    const s = this.state;
    const seat = s?.players.findIndex((p) => p.id === player) ?? -1;
    if (seat < 0) return null;
    if (this.conflicts(seat, connection) && !takeover)
      return { conflict: true as const };
    const ticket = uuidv7();
    this.storage.kv.put("admit:" + player, {
      ticket,
      expires: Date.now() + 20000,
      takeover,
      connection,
    });
    return { permit: ticket };
  }
  async fetch(req: Request) {
    const s = this.state,
      seat =
        s?.players.findIndex((p) => p.id === req.headers.get("x-seat")) ?? -1;
    if (!s || seat < 0) return new Response(null, { status: 403 });
    const key = "admit:" + s.players[seat].id;
    const token = this.storage.kv.get<{
      ticket: string;
      expires: number;
      takeover?: boolean;
      connection?: string;
    }>(key);
    if (
      !token ||
      token.expires < Date.now() ||
      token.ticket !== req.headers.get("Sec-WebSocket-Protocol")
    )
      return new Response(null, { status: 403 });
    this.storage.kv.delete(key);
    const active = this.activeSockets(seat);
    if (this.conflicts(seat, token.connection) && !token.takeover)
      return new Response(null, { status: 409 });
    for (const old of active) {
      old.serializeAttachment({
        ...old.deserializeAttachment(),
        revoked: true,
      });
      if (
        token.connection &&
        old.deserializeAttachment()?.connection === token.connection
      ) {
        old.close(4000, "Connection resumed");
      } else {
        try {
          old.send(JSON.stringify({ type: "takeover" }));
        } catch {}
        old.close(4001, "Match moved to another device");
      }
    }
    const [client, ws] = Object.values(new WebSocketPair());
    this.progress();
    this.ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong"),
    );
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({
      seat,
      connection: token.connection,
      window: Date.now(),
      frames: 0,
    });
    this.send(ws, this.state!);
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "Sec-WebSocket-Protocol": token.ticket },
    });
  }
  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const meta = ws.deserializeAttachment();
    if (meta?.revoked || ws.readyState !== WebSocket.OPEN) return;
    const s = this.state,
      now = Date.now(),
      seat = meta.seat;
    if (
      !s ||
      typeof data !== "string" ||
      new TextEncoder().encode(data).length > 8192
    )
      return ws.close(1009);
    if (now - meta.window >= 1000) {
      meta.window = now;
      meta.frames = 0;
    }
    if (++meta.frames > 20) return ws.close(1008);
    ws.serializeAttachment(meta);
    let c;
    try {
      c = JSON.parse(data);
    } catch {
      return ws.close(1007);
    }
    if (c?.v !== 1 || c.id !== s.id) return ws.close(1008);
    if (s.end) return this.send(ws, s);
    const seq = s.seq;
    advance(s, now, c.type === "leave" ? seat : -1);
    if (c.type === "answer" && typeof c.msg === "string" && c.msg.length <= 64)
      answer(s, seat, c.index, c.pick, c.msg, now);
    // The durable terminal alarm releases the lobby and delivers the result.
    if (seq !== s.seq) this.save(s);
    if (s.end || s.phase === "reveal" || s.index !== c.index) this.broadcast(s);
    else this.send(ws, s);
  }
  webSocketClose(ws: WebSocket) {
    ws.close();
  }
  async alarm() {
    const s = this.state;
    if (!s) return;
    if (!s.end) {
      const before = s.phase;
      advance(s, Date.now());
      this.save(s);
      if (s.phase !== before || s.end) this.broadcast(s);
      if (!s.end) return;
    }
    if (this.storage.kv.get("saved")) {
      if (Date.now() >= s.end + 604800000) await this.storage.deleteAll();
      else await this.storage.setAlarm(s.end + 604800000);
      return;
    }
    const retries = this.storage.kv.get<number>("tries") ?? 0;
    this.storage.kv.put("tries", retries + 1);
    await this.storage.setAlarm(
      Date.now() + Math.min(60000, 2000 * 2 ** retries),
    );
    await this.ctx.exports.MatchmakerDO.getByName("public:id").finish(s);
    const { players, id, phase, mode, start, end, index } = s;
    const summary = {
      players: players.map(({ id }) => ({ id })),
      id,
      phase,
      mode,
      ...(s.day !== undefined ? { day: s.day } : {}),
      start,
      end,
      index,
      scores: snapshot(s, 0, end).scores,
      versions: s.questions.map((q) => q.id),
      answers: s.answers.map(({ msg, ...a }) => a),
    };
    const receipt = await this.env.DB.prepare(
      "SELECT payload FROM results WHERE id=?",
    )
      .bind(s.id)
      .first<string>("payload");
    if (receipt) {
      if (receipt !== JSON.stringify(summary)) {
        console.error("Integrity conflict", id);
        return;
      }
      this.storage.kv.put("saved", true);
      await this.storage.setAlarm(s.end + 604800000);
      this.broadcast(s);
    } else {
      if (Date.now() - s.end > 300000) console.error("Pending result", s.id);
      await this.env.RESULTS_QUEUE.send(summary);
    }
  }
}
