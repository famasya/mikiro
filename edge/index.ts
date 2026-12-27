import { runFactory, type FactoryMessage } from "./factory";
import { homeSummary } from "./home";
import { admin } from "./admin";
import { leaderboard, playedDaily } from "./leaderboard";
import start from "@tanstack/react-start/server-entry";
import { Hono } from "hono";
import { makeAuth, database, identity, initialize } from "./auth";
import { history, results, user } from "../db/schema";
import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import type { Player, Question } from "../packages/core";
import { uuidv7 } from "../packages/uuid";
import { dailyDay } from "../packages/growth";
export { GameRoomDO } from "./room";
export { MatchmakerDO } from "./lobby";
const app = new Hono<{
  Bindings: Env;
  Variables: {
    player: Player;
    uid: string;
    anonymous: boolean;
    email: string;
    profileName: string;
    image: string | null;
  };
}>();
const uuid = uuidv7;
const limits = new Map<string, { reset: number; count: number }>();
function allowed(key: string, limit: number) {
  const now = Date.now();
  if (limits.size > 5000)
    for (const [k, v] of limits) if (v.reset <= now) limits.delete(k);
  const row = limits.get(key);
  if (!row || row.reset <= now) {
    limits.set(key, { reset: now + 60000, count: 1 });
    return true;
  }
  return ++row.count <= limit;
}
app.use("*", async (c, next) => {
  const origin = new URL(c.req.url).origin;
  const authRoute = c.req.path.startsWith("/api/auth/");
  if (
    !(authRoute && c.req.method === "GET") &&
    c.req.header("Origin") !== origin
  )
    return c.text("Origin", 403);
  if (
    (authRoute || c.req.path === "/api/report") &&
    !allowed(c.req.path + (c.req.header("CF-Connecting-IP") || "local"), 60)
  )
    return c.text("", 429);
  await initialize(c.env.DB);
  c.header("Cache-Control", "no-store");
  const auth = makeAuth(c.env, origin);
  if (authRoute) return auth.handler(c.req.raw);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Sesi berakhir" }, 401);
  const u = session.user;
  const id = await identity(database(c.env.DB), u.id);
  c.set("player", { id, name: u.name.slice(0, 14) });
  c.set("anonymous", !!u.isAnonymous);
  c.set("uid", u.id);
  c.set("email", u.email);
  c.set("profileName", u.name);
  c.set("image", u.image ?? null);
  await next();
});
app.route("/api/admin", admin);
app.get("/api/ws/:id", async (c) => {
  if (c.req.header("Upgrade") !== "websocket") return c.text("", 400);
  const room = c.executionCtx.exports.GameRoomDO.getByName(c.req.param("id"));
  const req = new Request(c.req.raw);
  req.headers.set("x-seat", c.var.player.id);
  return room.fetch(req);
});
app.post("/api/:cmd", async (c) => {
  const cmd = c.req.param("cmd"),
    db = c.env.DB,
    p = c.var.player;
  const body = await c.req.json<{
    id?: string;
    name?: string;
    index: number;
    reason?: string;
    takeover?: boolean;
    connection?: string;
    category?: string;
    before?: { ended: number; id: string };
  }>();
  if (!body || typeof body !== "object") return c.text("", 400);
  if (!allowed(p.id, 180)) return c.text("", 429);
  const id = String(body?.id ?? "").slice(0, 64);
  if (/^[a-f0-9-]{36}$/.test(id)) {
    const room = c.executionCtx.exports.GameRoomDO.getByName(id);
    if (cmd === "result") {
      const peek = await room.peek(p.id);
      if (!peek) return c.text("", 404);
      if ("live" in peek) return c.text("", 409);
      return c.json(peek);
    }
    if (cmd === "admit") {
      const connection =
        typeof body.connection === "string" &&
        /^[a-f0-9-]{36}$/.test(body.connection)
          ? body.connection
          : undefined;
      const admission = await room.admit(
        p.id,
        body.takeover === true,
        connection,
      );
      if (!admission) return c.text("", 403);
      if ("conflict" in admission)
        return c.json({ error: "Pertandingan aktif di perangkat lain." }, 409);
      return c.json(admission);
    }
  }
  if (cmd === "home") {
    const lobby = c.executionCtx.exports.MatchmakerDO.getByName("public:id");
    const [summary, duels] = await Promise.all([
      homeSummary(db, p.id, c.var.anonymous),
      lobby.activeDuels(),
    ]);
    return c.json({ home: { ...summary, duels } });
  }
  if (cmd === "board") {
    const category =
      body.category === "bot" || body.category === "daily"
        ? body.category
        : "human";
    return c.json({
      board: await leaderboard(db, p.id, category, !c.var.anonymous),
    });
  }
  if (cmd === "session") {
    await db
      .prepare("INSERT OR IGNORE INTO events VALUES(?,?,'landing',?,NULL)")
      .bind("landing:" + p.id, p.id, Date.now())
      .run();
    return c.json({
      name: p.name,
      displayName: c.var.profileName,
      image: c.var.image,
      anonymous: c.var.anonymous,
    });
  }
  if (cmd === "profile") {
    if (c.var.anonymous) return c.text("", 403);
    const name = String(body.name).trim().slice(0, 14) || "Tamu";
    await database(db).update(user).set({ name }).where(eq(user.id, c.var.uid));
    return c.json({ name });
  }
  if (cmd === "history") {
    if (c.var.anonymous)
      return c.json({ rows: [], more: false, anonymous: true, totals: null });
    const before =
      Number.isFinite(body.before?.ended) &&
      /^[a-f0-9-]{36}$/.test(String(body.before?.id))
        ? body.before
        : undefined;
    const mine = eq(history.player, p.id);
    const [totals] = await database(db)
      .select({
        done: sql<number>`coalesce(sum(${results.phase} = 'completed'), 0)`,
        win: sql<number>`coalesce(sum(${results.phase} = 'completed' and ${history.score} > ${history.opponent}), 0)`,
        draw: sql<number>`coalesce(sum(${results.phase} = 'completed' and ${history.score} = ${history.opponent}), 0)`,
      })
      .from(history)
      .innerJoin(results, eq(results.id, history.match))
      .where(mine);
    const page = await database(db)
      .select({
        id: results.id,
        ended: results.ended,
        mode: results.mode,
        phase: results.phase,
        score: history.score,
        opponent: history.opponent,
      })
      .from(history)
      .innerJoin(results, eq(results.id, history.match))
      .where(
        and(
          mine,
          before &&
            or(
              lt(results.ended, before.ended),
              and(eq(results.ended, before.ended), lt(results.id, before.id)),
            ),
        ),
      )
      .orderBy(desc(results.ended), desc(results.id))
      .limit(21);
    return c.json({
      anonymous: false,
      more: page.length > 20,
      rows: page.slice(0, 20),
      totals: {
        win: totals.win,
        draw: totals.draw,
        loss: totals.done - totals.win - totals.draw,
      },
    });
  }
  if (cmd === "share") {
    await db
      .prepare("INSERT INTO events VALUES(?,?,'share_initiated',?,?)")
      .bind(uuid(), p.id, Date.now(), id)
      .run();
    return c.json({ ok: true });
  }
  if (cmd === "report") {
    const r = await db
      .prepare(
        "SELECT payload FROM results JOIN history ON results.id=history.match WHERE player=? AND results.id=?",
      )
      .bind(p.id, id)
      .first<string>("payload");
    if (
      !r ||
      !Number.isInteger(body.index) ||
      !JSON.parse(r).versions[body.index]
    )
      return c.json({ error: "Tunggu sampai hasil tersimpan." });
    if (JSON.parse(r).phase !== "completed") return c.text("", 403);
    const version = JSON.parse(r).versions[body.index];
    await db.batch([
      db
        .prepare("INSERT OR IGNORE INTO reports VALUES(?,?,?,?)")
        .bind(p.id, version, String(body.reason).slice(0, 200), Date.now()),
      db
        .prepare(
          "INSERT OR IGNORE INTO blocked SELECT id FROM reports WHERE id=? GROUP BY id HAVING COUNT(*)>=3",
        )
        .bind(version),
    ]);
    return c.json({ ok: true });
  }
  if (
    ![
      "join",
      "status",
      "cancel",
      "practice",
      "fallback",
      "bot",
      "ready",
      "invite",
      "host",
      "rematch",
      "daily",
      "challenge",
    ].includes(cmd)
  )
    return c.json({ error: "Perintah tidak dikenal" });
  if (
    c.var.anonymous &&
    [
      "join",
      "ready",
      "rematch",
      "challenge",
      "daily",
      "bot",
      "fallback",
      "host",
      "invite",
    ].includes(cmd)
  )
    return c.json({ error: "Masuk untuk memainkan mode ini." }, 403);
  if (cmd === "daily" && (await playedDaily(db, p.id, dailyDay(Date.now()))))
    return c.json({ error: "Kuis harian hari ini sudah dimainkan." });
  let challenge;
  if (cmd === "challenge") {
    const room = c.executionCtx.exports.GameRoomDO.getByName(id);
    const deck: Question[] | null = await room.challenge();
    if (!deck)
      return c.json({
        error: "Tantangan tidak tersedia atau sudah kedaluwarsa.",
      });
    const banned = await db
      .prepare("SELECT id FROM blocked")
      .all<{ id: string }>();
    if (deck.some((q) => banned.results.some((b) => b.id === q.id)))
      return c.json({ error: "Soal dalam tantangan ini sedang ditinjau." });
    challenge = deck;
  }
  let rematch = "";
  if (cmd === "rematch") {
    const r = await db
      .prepare(
        "SELECT payload FROM results WHERE id=? AND phase='completed' AND ended>?",
      )
      .bind(id, Date.now() - 30000)
      .first<string>("payload");
    const players: Player[] = r ? JSON.parse(r).players : [];
    if (players.length !== 2 || !players.some((x) => x.id === p.id))
      return c.json({ error: "Kesempatan tanding ulang sudah berakhir." });
    rematch = players.find((x) => x.id !== p.id)!.id;
  }
  const lobby = c.executionCtx.exports.MatchmakerDO.getByName("public:id");
  let result = await lobby.act(p, cmd, id, rematch, challenge);
  if (result.error) return c.json({ error: result.error });
  let t = result.ticket;
  for (let attempt = 0; t?.status === "playing" && attempt < 3; attempt++) {
    const room = c.executionCtx.exports.GameRoomDO.getByName(t.id);
    let live: Awaited<ReturnType<typeof room.progress>>;
    try {
      live = await room.progress(t.match);
    } catch {
      return c.json({ error: "Data pertandingan tidak konsisten." }, 500);
    }
    if (live?.end || (!live && !t.match)) {
      if (attempt === 2)
        return c.json({ error: "Status pertandingan tidak konsisten." }, 500);
      if (t.match) await lobby.finish(t.match);
      else await lobby.release(p.id, t.id);
      result = await lobby.act(p, cmd, id, rematch, challenge);
      if (result.error) return c.json({ error: result.error });
      t = result.ticket;
      continue;
    }
    if (!live && t.match) {
      try {
        await room.init(t.match);
      } catch {
        // Initialization may have committed despite a failed RPC. Preserve the reservation.
        return c.json(
          { error: "Pertandingan belum bisa dibuat. Coba lagi." },
          500,
        );
      }
    }
    if (t.match && t.initializing) await lobby.initialized(t.match);
    break;
  }
  if (cmd !== "status")
    await db
      .prepare("INSERT INTO events VALUES(?,?,?,?,?)")
      .bind(
        uuid(),
        p.id,
        cmd,
        Date.now(),
        cmd === "invite" || cmd === "challenge" ? id : (t?.id ?? id),
      )
      .run();
  if (
    t?.status === "offer" ||
    (t?.status === "waiting" && Date.now() - t.joined >= 8000)
  ) {
    const kind = t.status === "offer" ? "offer" : "bot_offer";
    await db
      .prepare("INSERT OR IGNORE INTO events VALUES(?,?,?,?,?)")
      .bind(
        kind + t.id + p.id,
        p.id,
        kind,
        Date.now(),
        String(Date.now() - t.joined),
      )
      .run();
  }
  return c.json({
    now: Date.now(),
    ticket: t
      ? {
          id: t.id,
          status: t.status,
          until: t.until,
          joined: t.joined,
          other: t.other?.name,
          ready: t.ready,
          rematch: !!t.rematch,
          private: t.private,
        }
      : null,
  });
});
type Result = {
  id: string;
  players: Player[];
  phase: string;
  mode: string;
  start: number;
  end: number;
  scores: number[];
};
export default {
  fetch(req: Request, env: Env, ctx: ExecutionContext) {
    return new URL(req.url).pathname.startsWith("/api/")
      ? app.fetch(req, env, ctx)
      : start.fetch(req);
  },
  async queue(batch: MessageBatch<Result | FactoryMessage>, env: Env) {
    if (
      batch.messages.every(
        (msg) => "kind" in msg.body && msg.body.kind === "factory",
      )
    ) {
      await Promise.all(
        batch.messages.map(async (msg) => {
          try {
            await runFactory(env, msg.body as FactoryMessage);
            msg.ack();
          } catch {
            msg.retry({ delaySeconds: 60 });
          }
        }),
      );
      return;
    }
    for (const msg of batch.messages) {
      const r = msg.body as Result;
      const payload = JSON.stringify(r);
      const old = await env.DB.prepare("SELECT payload FROM results WHERE id=?")
        .bind(r.id)
        .first<string>("payload");
      if (old && payload !== old) {
        console.error("Result conflict", r.id);
        msg.retry();
        continue;
      }
      const anonymous = new Set<string>();
      if (r.players.length) {
        const guests = await env.DB.prepare(
          "SELECT players.player FROM players JOIN user ON user.id=players.userId WHERE user.isAnonymous=1 AND players.player IN (" +
            r.players.map(() => "?").join(",") +
            ")",
        )
          .bind(...r.players.map((p) => p.id))
          .all<{ player: string }>();
        for (const g of guests.results) anonymous.add(g.player);
      }
      await env.DB.batch([
        env.DB.prepare(
          "INSERT OR IGNORE INTO results VALUES(?,?,?,?,?,?)",
        ).bind(r.id, r.phase, r.mode, r.start, r.end, payload),
        ...r.players.flatMap((p, i) =>
          anonymous.has(p.id)
            ? []
            : [
                env.DB.prepare(
                  "INSERT OR IGNORE INTO history SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM results WHERE id=? AND payload=?)",
                ).bind(p.id, r.id, r.scores[i], r.scores[1 - i], r.id, payload),
              ],
        ),
      ]);
      const committed = await env.DB.prepare(
        "SELECT payload FROM results WHERE id=?",
      )
        .bind(r.id)
        .first<string>("payload");
      if (committed === payload) msg.ack();
      else msg.retry();
    }
  },
};
