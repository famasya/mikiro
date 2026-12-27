import { factory } from "./factory";
import { trivia } from "../packages/trivia";
import { Hono } from "hono";
import { synthetic } from "../packages/catalog";
import { DEFAULT_MODEL, translate } from "./translate";
import { uuidv7 } from "../packages/uuid";
type Secrets = Env & { OPENROUTER_API_KEY?: string };
export const admin = new Hono<{
  Bindings: Env;
  Variables: { email?: string };
}>();
admin.use("*", async (c, next) => {
  const secrets = c.env as Env & {
    ADMIN_TOKEN?: string;
    ADMIN_EMAILS?: string;
  };
  const bearer =
    !!secrets.ADMIN_TOKEN &&
    secrets.ADMIN_TOKEN.length >= 24 &&
    c.req.header("Authorization") === "Bearer " + secrets.ADMIN_TOKEN;
  const email = String(c.var.email ?? "").toLowerCase();
  const known = (secrets.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (!bearer && !(email && known.includes(email))) return c.text("", 403);
  c.header("Cache-Control", "no-store");
  await next();
});
admin.route("/factory", factory);
const local = (id: string) =>
  id.startsWith("t1-")
    ? trivia(Number(id[3]), Number(id.slice(5)), 0)
    : id.startsWith("s1-")
      ? synthetic(Number(id.slice(3)), 0)
      : null;
async function labels(db: D1Database, ids: string[]) {
  const out = new Map<string, { prompt: string; answer: string }>();
  const missing = new Set<string>();
  for (const id of ids) {
    const q = local(id);
    if (q) out.set(id, { prompt: q.prompt, answer: q.options[q.key] });
    else missing.add(id);
  }
  if (missing.size) {
    const rows = await db
      .prepare(
        "SELECT id,prompt,options,correct FROM bank WHERE id IN (" +
          [...missing].map(() => "?").join(",") +
          ")",
      )
      .bind(...missing)
      .all<{
        id: string;
        prompt: string;
        options: string;
        correct: number;
      }>();
    for (const r of rows.results)
      out.set(r.id, {
        prompt: r.prompt,
        answer: JSON.parse(r.options)[r.correct] ?? "",
      });
  }
  return out;
}
async function settingsOf(db: D1Database) {
  const row = await db
    .prepare("SELECT value FROM settings WHERE key='translate.model'")
    .first<{ value: string }>();
  return { model: row?.value || DEFAULT_MODEL };
}
async function localize(
  apiKey: string,
  model: string,
  q: { prompt: string; options: string[]; why: string },
) {
  const out = await translate(apiKey, model, q);
  if (out.options.length !== q.options.length)
    throw Error("Jumlah pilihan berubah");
  return out;
}
const failureText = (r: PromiseRejectedResult) =>
  String((r.reason as Error)?.message ?? r.reason);
async function inChunks<T, R>(
  items: T[],
  size: number,
  fn: (item: T) => Promise<R>,
) {
  const out: PromiseSettledResult<R>[] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(...(await Promise.allSettled(items.slice(i, i + size).map(fn))));
  return out;
}
async function translateBatch(env: Secrets, amount: number, ids?: string[]) {
  const apiKey = env.OPENROUTER_API_KEY;
  if (!apiKey) return { error: "OPENROUTER_API_KEY belum diatur." };
  const { model } = await settingsOf(env.DB);
  const scope = ids ? " AND id IN (" + ids.map(() => "?").join(",") + ")" : "";
  const rows = (
    await env.DB.prepare(
      "SELECT id,prompt,options,why FROM bank WHERE lang='en' AND id LIKE 'o1-%'" +
        scope +
        " ORDER BY id LIMIT ?",
    )
      .bind(...(ids ?? []), amount)
      .all<{
        id: string;
        prompt: string;
        options: string;
        why: string | null;
      }>()
  ).results;
  const jobs = await inChunks(rows, 10, async (r) => {
    const out = await localize(apiKey, model, {
      prompt: r.prompt,
      options: JSON.parse(r.options),
      why: r.why ?? "",
    });
    return env.DB.prepare(
      "UPDATE bank SET prompt=?,options=?,why=?,lang='id' WHERE id=? AND lang='en'",
    ).bind(out.prompt, JSON.stringify(out.options), out.why, r.id);
  });
  const failure = jobs.find((j) => j.status === "rejected");
  const done = jobs.flatMap((j) => (j.status === "fulfilled" ? [j.value] : []));
  const results = done.length ? await env.DB.batch(done) : [];
  const translated = results.reduce((n, r) => n + (r.meta?.changes ?? 0), 0);
  const remaining =
    (await env.DB.prepare(
      "SELECT count(*) n FROM bank WHERE lang='en' AND id LIKE 'o1-%'",
    ).first<number>("n")) ?? 0;
  if (rows.length)
    await env.DB.prepare("INSERT INTO events VALUES(?,'admin','translate',?,?)")
      .bind(uuidv7(), Date.now(), translated + "/" + rows.length)
      .run();
  return {
    model,
    translated,
    failed: rows.length - translated,
    remaining,
    reason: failure ? failureText(failure) : undefined,
  };
}
admin.post("/translate", async (c) => {
  const body = await c.req
    .json<{ amount?: number; ids?: unknown }>()
    .catch(() => ({}) as never);
  if (Array.isArray(body.ids)) {
    const ids = [...new Set(body.ids.map(String))];
    if (ids.length > 50)
      return c.json({ error: "Maksimal 50 soal sekali terjemah." });
    const valid = ids.filter((id) => /^o1-[0-9a-f]{16}$/.test(id));
    if (!valid.length) return c.json({ error: "Tidak ada soal yang valid." });
    return c.json(await translateBatch(c.env, valid.length, valid));
  }
  return c.json(
    await translateBatch(
      c.env,
      Math.min(10, Math.max(1, Math.floor(body.amount ?? 10))),
    ),
  );
});
admin.post("/settings", async (c) => {
  const body = await c.req.json<{ model?: string }>();
  const model = String(body.model ?? "").trim();
  if (model.length > 100 || !/^[\w.-]+\/[\w.:-]+$/.test(model))
    return c.text("", 400);
  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT OR REPLACE INTO settings VALUES('translate.model',?)",
    ).bind(model),
    c.env.DB.prepare(
      "INSERT INTO events VALUES(?,'admin','translate_settings',?,?)",
    ).bind(uuidv7(), Date.now(), model),
  ]);
  return c.json({ ok: true });
});
admin.post("/review", async (c) => {
  const { id, block, reason } = await c.req.json<{
    id: string;
    block: boolean;
    reason: string;
  }>();
  if (
    !/^(s1-\d{1,4}|t1-[0-6]-\d{1,4}|o1-[0-9a-f]{16}|f1-[a-f0-9-]{36})$/.test(
      id,
    ) ||
    typeof block !== "boolean" ||
    !reason?.trim()
  )
    return c.text("", 400);
  const key = uuidv7();
  await c.env.EVIDENCE_BUCKET.put(
    "review/" + key + ".json",
    JSON.stringify({ id, block, reason, at: Date.now() }),
  );
  await c.env.DB.batch([
    c.env.DB.prepare(
      block
        ? "INSERT OR IGNORE INTO blocked VALUES(?)"
        : "DELETE FROM blocked WHERE id=?",
    ).bind(id),
    c.env.DB.prepare("INSERT INTO events VALUES(?,'admin',?,?,?)").bind(
      key,
      block ? "quarantine" : "release",
      Date.now(),
      id,
    ),
  ]);
  return c.json({ ok: true });
});
const decode = (s: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0)));
const iconFor = (category: string) => {
  const k = category.toLowerCase();
  if (k.includes("geograph")) return "globe_showing_asia-australia";
  if (k.includes("book")) return "books";
  if (
    k.includes("science") ||
    k.includes("computer") ||
    k.includes("gadget") ||
    k.includes("mathematics")
  )
    return "test_tube";
  if (k.includes("sport")) return "trophy";
  if (k.includes("history") || k.includes("politics") || k.includes("mytholog"))
    return "national_park";
  if (k.includes("animal")) return "octopus";
  if (k.includes("vehicle") || k.includes("space")) return "rocket";
  if (k.includes("game")) return "game_die";
  if (k.includes("music") || k.includes("art") || k.includes("musical"))
    return "musical_notes";
  return "light_bulb";
};
type Item = {
  id: string;
  prompt: string;
  options: string[];
  key: number;
  why: string;
  icon: string;
  difficulty: number;
  category: string;
  lang: "en" | "id";
};
let lastSync = 0;
admin.post("/sync", async (c) => {
  if (Date.now() - lastSync < 5000)
    return c.json({ error: "Terlalu cepat. Tunggu lima detik." }, 429);
  lastSync = Date.now();
  const body = await c.req
    .json<{
      amount?: number;
      category?: number;
      difficulty?: string;
      translate?: boolean;
    }>()
    .catch(() => ({}) as never);
  const amount = Math.min(50, Math.max(1, Math.floor(body.amount ?? 20)));
  const params = new URLSearchParams({
    amount: String(amount),
    type: "multiple",
    encode: "base64",
  });
  if (Number.isInteger(body.category) && Number(body.category) > 0)
    params.set("category", String(body.category));
  if (["easy", "medium", "hard"].includes(body.difficulty ?? ""))
    params.set("difficulty", body.difficulty!);
  const res = await fetch("https://opentdb.com/api.php?" + params, {
    headers: { "User-Agent": "mikiro-admin-sync" },
  }).catch(() => null);
  if (!res?.ok)
    return c.json({ error: "OpenTDB tidak merespons. Coba lagi nanti." });
  const data = (await res.json()) as {
    response_code: number;
    results: {
      category: string;
      difficulty: string;
      question: string;
      correct_answer: string;
      incorrect_answers: string[];
    }[];
  };
  if (data.response_code === 1)
    return c.json({ error: "Stok soal OpenTDB untuk filter ini habis." });
  if (data.response_code !== 0)
    return c.json({
      error: "OpenTDB menolak permintaan (kode " + data.response_code + ").",
    });
  const now = Date.now();
  const items: Item[] = [];
  for (const r of data.results) {
    const [category, prompt, correct] = [
        decode(r.category),
        decode(r.question).trim(),
        decode(r.correct_answer),
      ],
      wrongs = r.incorrect_answers.map(decode).filter(Boolean);
    if (!prompt || !correct || wrongs.length !== 3) continue;
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(prompt.toLowerCase()),
    );
    const id =
      "o1-" +
      [...new Uint8Array(digest)]
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
        .slice(0, 16);
    const key = crypto.getRandomValues(new Uint8Array(1))[0] % 4,
      options = [...wrongs];
    options.splice(key, 0, correct);
    items.push({
      id,
      prompt,
      options,
      key,
      why: "Jawaban: " + correct + ".",
      icon: iconFor(category),
      difficulty: { easy: -1, medium: 0, hard: 1 }[decode(r.difficulty)] ?? 0,
      category,
      lang: "en",
    });
  }
  const db = c.env.DB;
  const seen = new Set(
    items.length
      ? (
          await db
            .prepare(
              `SELECT id FROM bank WHERE id IN (${items.map(() => "?").join(",")})`,
            )
            .bind(...items.map((x) => x.id))
            .all<{ id: string }>()
        ).results.map((x) => x.id)
      : [],
  );
  const fresh = items.filter((x) => !seen.has(x.id));
  const apiKey = (c.env as Secrets).OPENROUTER_API_KEY;
  let translated = 0,
    failed = 0,
    reason: string | undefined;
  if (body.translate && apiKey && fresh.length) {
    const { model } = await settingsOf(db);
    const jobs = await inChunks(fresh, 10, (x) =>
      localize(apiKey, model, {
        prompt: x.prompt,
        options: x.options,
        why: x.why,
      }),
    );
    jobs.forEach((j, i) => {
      if (j.status === "fulfilled")
        fresh[i] = { ...fresh[i], ...j.value, lang: "id" };
      else reason ??= failureText(j);
    });
    translated = jobs.filter((j) => j.status === "fulfilled").length;
    failed = jobs.length - translated;
  }
  const done = fresh.length
    ? await db.batch(
        fresh.map((x) =>
          db
            .prepare(
              "INSERT OR IGNORE INTO bank(id,prompt,options,correct,why,icon,difficulty,category,at,lang) VALUES(?,?,?,?,?,?,?,?,?,?)",
            )
            .bind(
              x.id,
              x.prompt,
              JSON.stringify(x.options),
              x.key,
              x.why,
              x.icon,
              x.difficulty,
              x.category,
              now,
              x.lang,
            ),
        ),
      )
    : [];
  const added = done.reduce((n, r) => n + (r.meta?.changes ?? 0), 0);
  await db
    .prepare("INSERT INTO events VALUES(?,'admin','sync',?,?)")
    .bind(uuidv7(), now, added + "/" + fresh.length)
    .run();
  return c.json({
    fetched: items.length,
    added,
    skipped: items.length - added,
    translated,
    failed,
    reason,
  });
});
admin.post("/categories", async (c) => {
  const res = await fetch("https://opentdb.com/api_category.php").catch(
    () => null,
  );
  const data = res?.ok
    ? ((await res.json()) as {
        trivia_categories?: { id: number; name: string }[];
      })
    : {};
  return c.json({ categories: data.trivia_categories ?? [] });
});
const sql = [
  `WITH first_game AS (SELECT player,min(ended) first FROM history JOIN results ON match=id WHERE phase='completed' GROUP BY player), invites AS (SELECT i.player referred, h.player host, i.at, row_number() OVER(PARTITION BY i.player ORDER BY i.at) n FROM events i JOIN events h ON i.ref=h.ref AND h.kind='host' JOIN first_game f ON f.player=i.player WHERE i.kind='invite' AND i.player!=h.player AND i.at BETWEEN f.first-604800000 AND f.first) SELECT count(*) activations,count(distinct host) referrers FROM invites WHERE n=1`,
  `WITH waits AS (SELECT kind,cast(ref AS int) ms, row_number() OVER(PARTITION BY kind ORDER BY cast(ref AS int)) n,count(*) OVER(PARTITION BY kind) total FROM events WHERE kind IN ('offer','bot_offer')) SELECT kind,total,min(CASE WHEN n>=total*0.50 THEN ms END) p50_ms,min(CASE WHEN n>=total*0.95 THEN ms END) p95_ms FROM waits GROUP BY kind`,
  `WITH first AS (SELECT player,phase,row_number() OVER(PARTITION BY player ORDER BY start) n FROM history JOIN results ON match=id) SELECT count(*) started,sum(phase='completed') completed FROM first WHERE n=1`,
  `SELECT mode,phase,count(*) AS matches FROM results GROUP BY mode,phase`,
  `WITH days AS (SELECT DISTINCT player,date(ended/1000,'unixepoch','+7 hours') day FROM history JOIN results ON match=id WHERE phase='completed'),
first AS (SELECT player,min(day) cohort FROM days GROUP BY player)
SELECT cohort,count(*) size,sum(EXISTS(SELECT 1 FROM days d WHERE d.player=f.player AND d.day=date(cohort,'+1 day'))) d1,sum(EXISTS(SELECT 1 FROM days d WHERE d.player=f.player AND d.day=date(cohort,'+7 days'))) d7,date(cohort,'+1 day')<date('now','+7 hours') mature1,date(cohort,'+7 days')<date('now','+7 hours') mature7 FROM first f GROUP BY cohort ORDER BY cohort DESC LIMIT 90`,
  `SELECT id,count(*) reports,group_concat(reason,' • ') reasons,EXISTS(SELECT 1 FROM blocked b WHERE b.id=r.id) blocked FROM reports r GROUP BY id ORDER BY reports DESC LIMIT 100`,
  `SELECT count(DISTINCT player) wau,count(DISTINCT CASE WHEN date(ended/1000,'unixepoch','+7 hours')=date('now','+7 hours') THEN player END) dau FROM history JOIN results ON match=id WHERE phase='completed' AND date(ended/1000,'unixepoch','+7 hours')>=date('now','+7 hours','-6 days')`,
  `SELECT kind,count(*) total FROM events GROUP BY kind`,
  `SELECT strftime('%H',start/1000,'unixepoch','+7 hours') hour,cast(strftime('%M',start/1000,'unixepoch','+7 hours') AS integer)/15*15 minute,count(*) matches FROM results WHERE mode='public' GROUP BY hour,minute ORDER BY hour,minute`,
  `SELECT DISTINCT json_extract(payload,'$.versions['||json_extract(a.value,'$.index')||']') version,count(*) answers,avg(json_extract(a.value,'$.points')>0) accuracy FROM results,json_each(payload,'$.answers') a WHERE phase='completed' AND (mode IN ('public','private') OR json_extract(a.value,'$.seat')=0) GROUP BY version ORDER BY answers DESC LIMIT 100`,
  `SELECT category,count(*) total,sum(difficulty=-1) easy,sum(difficulty=0) medium,sum(difficulty=1) hard FROM bank GROUP BY category ORDER BY total DESC`,
];
const run = (db: D1Database, ids: number[]) =>
  db.batch<Record<string, unknown>>(ids.map((i) => db.prepare(sql[i])));
admin.post("/ping", (c) => c.json({ ok: true }));
admin.post("/stats", async (c) => {
  const [
    referrals,
    waits,
    firstGame,
    matches,
    cohorts,
    activity,
    events,
    heatmap,
  ] = await run(c.env.DB, [0, 1, 2, 3, 4, 6, 7, 8]);
  return c.json({
    referrals: referrals.results,
    waits: waits.results,
    firstGame: firstGame.results,
    matches: matches.results,
    cohorts: cohorts.results,
    activity: activity.results,
    events: events.results,
    heatmap: heatmap.results,
  });
});
admin.post("/reports", async (c) => {
  const [reports] = await run(c.env.DB, [5]);
  const tags = await labels(
    c.env.DB,
    reports.results.map((r) => String(r.id)),
  );
  return c.json({
    reports: reports.results.map((r) => ({ ...r, ...tags.get(String(r.id)) })),
  });
});
admin.post("/accuracy", async (c) => {
  const [accuracy] = await run(c.env.DB, [9]);
  const tags = await labels(
    c.env.DB,
    accuracy.results.map((r) => String(r.version)),
  );
  return c.json({
    accuracy: accuracy.results.map((r) => ({
      ...r,
      ...tags.get(String(r.version)),
    })),
  });
});
admin.post("/bank", async (c) => {
  const [bank] = await run(c.env.DB, [10]);
  return c.json({
    bank: bank.results,
    translation: {
      configured: !!(c.env as Secrets).OPENROUTER_API_KEY,
      ...(await settingsOf(c.env.DB)),
      pending:
        (await c.env.DB.prepare(
          "SELECT count(*) n FROM bank WHERE lang='en' AND id LIKE 'o1-%'",
        ).first<number>("n")) ?? 0,
    },
  });
});
admin.post("/questions", async (c) => {
  const body = await c.req
    .json<{
      q?: string;
      category?: string;
      lang?: string;
      difficulty?: string;
      status?: string;
      page?: number;
    }>()
    .catch(() => ({}) as never);
  const where: string[] = [],
    binds: (string | number)[] = [];
  const lang = body.lang && /^[a-z]{2}$/.test(body.lang) ? body.lang : "";
  const source = lang
    ? "FROM bank b LEFT JOIN question_translations t ON t.question=b.id AND t.lang=?"
    : "FROM bank b";
  const prompt = lang ? "COALESCE(t.prompt,b.prompt)" : "b.prompt";
  const options = lang ? "COALESCE(t.options,b.options)" : "b.options";
  const displayedLanguage = lang ? "COALESCE(t.lang,b.lang)" : "b.lang";
  if (lang) binds.push(lang);
  const text = String(body.q ?? "")
    .trim()
    .slice(0, 100);
  if (text) {
    where.push(prompt + " LIKE ? ESCAPE '\\'");
    binds.push("%" + text.replace(/[\\%_]/g, (m) => "\\" + m) + "%");
  }
  if (body.category) {
    where.push("b.category=?");
    binds.push(String(body.category));
  }
  if (lang) {
    where.push("(b.lang=? OR t.lang IS NOT NULL)");
    binds.push(lang);
  }
  if (["-1", "0", "1"].includes(String(body.difficulty))) {
    where.push("b.difficulty=?");
    binds.push(Number(body.difficulty));
  }
  if (body.status === "blocked")
    where.push("EXISTS(SELECT 1 FROM blocked x WHERE x.id=b.id)");
  if (body.status === "active")
    where.push("NOT EXISTS(SELECT 1 FROM blocked x WHERE x.id=b.id)");
  const clause = where.length ? " WHERE " + where.join(" AND ") : "";
  const pageSize = 25,
    page = Math.max(1, Math.floor(body.page ?? 1));
  const [rows, total] = await Promise.all([
    c.env.DB.prepare(
      `SELECT b.id,${prompt} prompt,${options} options,b.correct,b.category,b.difficulty,${displayedLanguage} lang,b.at,EXISTS(SELECT 1 FROM blocked x WHERE x.id=b.id) blocked ${source}${clause} ORDER BY b.at DESC,b.id LIMIT ? OFFSET ?`,
    )
      .bind(...binds, pageSize, (page - 1) * pageSize)
      .all<{ options: string } & Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT count(*) n ${source}${clause}`)
      .bind(...binds)
      .first<number>("n"),
  ]);
  return c.json({
    page,
    pageSize,
    total: total ?? 0,
    rows: rows.results.map((r) => ({ ...r, options: JSON.parse(r.options) })),
  });
});
