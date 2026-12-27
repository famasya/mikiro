import { Hono } from "hono";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText, Output } from "ai";
import { z } from "zod";
import { uuidv7 } from "../packages/uuid";
import {
  batchSchema,
  canonical,
  checkQuestion,
  languages,
  passed,
  questionSchema,
  validationSchema,
  reviewSchema,
  rejectionSchema,
  variantSchema,
  type FactoryQuestion,
  type Language,
} from "../packages/factory";
import { DEFAULT_MODEL } from "./translate";

type Secrets = Env & { OPENROUTER_API_KEY?: string };
export type FactoryMessage = {
  kind: "factory";
  id: string;
  revision: number;
  task: "generate" | "validate";
};
type Batch = {
  id: string;
  topic: string;
  difficulty: number;
  languages: string;
  model: string;
  validator: string;
  created: number;
};
type Row = {
  id: string;
  batch: string;
  status: string;
  content: string | null;
  validation: string | null;
  review: string | null;
  error: string | null;
  revision: number;
  updated: number;
};
type Work = Row &
  Pick<Batch, "topic" | "difficulty" | "languages" | "model" | "validator">;
const idSchema = z.string().regex(/^f1-[a-f0-9-]{36}$/);
const batchIdSchema = z.string().uuid();
const read = (db: D1Database, id: string) =>
  db
    .prepare(
      "SELECT q.*,b.topic,b.difficulty,b.languages,b.model,b.validator FROM factory_questions q JOIN factory_batches b ON b.id=q.batch WHERE q.id=?",
    )
    .bind(id)
    .first<Work>();
const queue = (env: Env) => env.FACTORY_QUEUE as Queue<FactoryMessage>;

async function enqueue(env: Env, messages: FactoryMessage[]) {
  for (let i = 0; i < messages.length; i += 50)
    await queue(env).sendBatch(
      messages.slice(i, i + 50).map((body) => ({ body })),
    );
}
const modelFor = (apiKey: string, model: string) =>
  createOpenRouter({ apiKey })(model);
function errorMessage(error: unknown) {
  return String(error instanceof Error ? error.message : error)
    .replace(/sk-or-v1-[\w-]+/g, "[redacted]")
    .slice(0, 500);
}
async function peers(db: D1Database, row: Work) {
  const [siblings, bank] = await Promise.all([
    db
      .prepare(
        "SELECT content FROM factory_questions WHERE batch=? AND id!=? AND content IS NOT NULL AND status!='rejected' LIMIT 100",
      )
      .bind(row.batch, row.id)
      .all<{ content: string }>(),
    db
      .prepare(
        "SELECT prompt FROM bank WHERE category=? ORDER BY at DESC LIMIT 100",
      )
      .bind(row.topic)
      .all<{ prompt: string }>(),
  ]);
  return [
    ...siblings.results.map(
      (r) => canonical(questionSchema.parse(JSON.parse(r.content))).prompt,
    ),
    ...bank.results.map((r) => r.prompt),
  ];
}
async function duplicate(db: D1Database, row: Work, question: FactoryQuestion) {
  for (const variant of question.variants) {
    const match = await db
      .prepare(
        `SELECT 1 FROM bank WHERE lower(trim(prompt))=lower(trim(?))
      UNION ALL SELECT 1 FROM question_translations WHERE lang=? AND lower(trim(prompt))=lower(trim(?))
      UNION ALL SELECT 1 FROM factory_questions q,json_each(q.content,'$.variants') v
      WHERE q.id!=? AND q.status NOT IN ('rejected','published','failed') AND q.content IS NOT NULL
        AND q.id<? AND json_extract(v.value,'$.lang')=? AND lower(trim(json_extract(v.value,'$.prompt')))=lower(trim(?)) LIMIT 1`,
      )
      .bind(
        variant.prompt,
        variant.lang,
        variant.prompt,
        row.id,
        row.id,
        variant.lang,
        variant.prompt,
      )
      .first();
    if (match) return true;
  }
  return false;
}

export async function runFactory(env: Secrets, message: FactoryMessage) {
  const { id, revision, task } = message;
  const row = await read(env.DB, id);
  if (!row || row.revision !== revision) return;
  const pending = task === "generate" ? "queued" : "validation_queued";
  const running = task === "generate" ? "generating" : "validating";
  const claimedAt = Date.now();
  const claim = await env.DB.prepare(
    "UPDATE factory_questions SET status=?,updated=? WHERE id=? AND revision=? AND (status=? OR (status=? AND updated<?))",
  )
    .bind(
      running,
      claimedAt,
      id,
      revision,
      pending,
      running,
      Date.now() - 300000,
    )
    .run();
  if (!claim.meta.changes) {
    if (row.status === running) throw Error("Factory task already running");
    return;
  }
  try {
    if (!env.OPENROUTER_API_KEY)
      throw Error("OPENROUTER_API_KEY belum diatur.");
    const wanted = JSON.parse(row.languages) as Language[];
    const existing = await peers(env.DB, row);
    if (task === "generate") {
      const slot =
        (await env.DB.prepare(
          "SELECT count(*) n FROM factory_questions WHERE batch=? AND id<?",
        )
          .bind(row.batch, id)
          .first<number>("n")) ?? 0;
      const angles = [
        "identification of a distinctive entity",
        "mechanism or cause and effect",
        "historical discovery or origin",
        "classification and comparison",
        "specific measurement or quantity",
        "function or purpose",
        "geographical or spatial relationship",
        "sequence or chronology",
        "material or composition",
        "terminology and definition",
        "application or practical example",
        "a lesser-known but verifiable property",
      ];

      const { output } = await generateText({
        model: modelFor(env.OPENROUTER_API_KEY, row.model),
        abortSignal: AbortSignal.timeout(90000),
        maxRetries: 0,
        maxOutputTokens: 8000,
        output: Output.object({ schema: questionSchema }),
        system:
          "Create one original, factual, timeless multiple choice trivia question. Exactly four distinct options with exactly one correct answer. Generate the equivalent question in every requested language; retain identical option meaning and order across variants. correct is the zero-based index shared by all variants. Provide a useful explanation in every language and a verifiable reference or source title; never fabricate a URL. Avoid existing questions, answer hints, unsafe topics, and ambiguous or time-sensitive facts. Each slot MUST explore its assigned angle in a different subtopic; avoid generic frequently asked examples. Keep wording and options short enough for an eight-second trivia round.",
        prompt: JSON.stringify({
          topic: row.topic,
          difficulty: row.difficulty,
          languages: wanted.map((code) => ({ code, name: languages[code] })),
          avoid: existing,
          slot: slot + 1,
          angle: angles[slot % angles.length],
          variation: revision,
        }),
      });
      const question = checkQuestion(output, wanted);
      await env.DB.prepare(
        "UPDATE factory_questions SET status='draft',content=?,validation=NULL,error=NULL,updated=? WHERE id=? AND revision=? AND status='generating' AND updated=?",
      )
        .bind(JSON.stringify(question), Date.now(), id, revision, claimedAt)
        .run();
    } else {
      const question = checkQuestion(
        questionSchema.parse(JSON.parse(row.content!)),
        wanted,
      );
      const exactDuplicate = await duplicate(env.DB, row, question);
      const { output: blind } = await generateText({
        model: modelFor(env.OPENROUTER_API_KEY, row.validator),
        abortSignal: AbortSignal.timeout(90000),
        maxRetries: 0,
        output: Output.object({
          schema: z.object({
            answers: z.array(
              z.object({
                lang: variantSchema.shape.lang,
                correct: z.number().int().min(-1).max(3),
              }),
            ),
          }),
        }),
        system:
          "Independently solve each trivia question without a supplied answer key. Return the zero-based correct option, or -1 if uncertain, ambiguous, or no single answer is correct. Solve each language variant independently.",
        prompt: JSON.stringify(
          question.variants.map(({ lang, prompt, options }) => ({
            lang,
            prompt,
            options,
          })),
        ),
      });
      const blindAgrees =
        blind.answers.length === wanted.length &&
        wanted.every((lang) =>
          blind.answers.some(
            (a) => a.lang === lang && a.correct === question.correct,
          ),
        );
      const { output } = await generateText({
        model: modelFor(env.OPENROUTER_API_KEY, row.validator),
        abortSignal: AbortSignal.timeout(90000),
        maxRetries: 0,
        output: Output.object({ schema: validationSchema }),
        system:
          "Independently audit the question. Check factual correctness of the marked answer and explanation, whether exactly one option is correct, whether all translations convey identical meaning with identical answer positions, and whether the question duplicates existing examples semantically. Flag answer hints, unsafe or time-sensitive content and overly long questions as ambiguous. Mark uncertain claims false. Do not claim external source verification. Explain defects and any uncertainty in Indonesian in notes.",
        prompt: JSON.stringify({ question, existing, topic: row.topic }),
      });
      const validation = {
        ...output,
        factual: output.factual && blindAgrees,
        unambiguous: output.unambiguous && blindAgrees,
        unique: output.unique && !exactDuplicate,
        notes:
          output.notes +
          (!blindAgrees
            ? "\nJawaban solver independen tidak sesuai: " +
              blind.answers
                .map(
                  (a) =>
                    a.lang.toUpperCase() +
                    "=" +
                    (a.correct < 0
                      ? "ragu"
                      : String.fromCharCode(65 + a.correct)),
                )
                .join(", ") +
              ". Kunci: " +
              String.fromCharCode(65 + question.correct) +
              "."
            : "") +
          (exactDuplicate
            ? "\nDuplikat persis ditemukan di bank atau batch."
            : ""),
      };
      await env.DB.prepare(
        "UPDATE factory_questions SET status=?,validation=?,error=NULL,updated=? WHERE id=? AND revision=? AND status='validating' AND updated=?",
      )
        .bind(
          passed(validation) ? "validated" : "needs_review",
          JSON.stringify(validation),
          Date.now(),
          id,
          revision,
          claimedAt,
        )
        .run();
    }
  } catch (error) {
    await env.DB.prepare(
      "UPDATE factory_questions SET status='failed',error=?,updated=? WHERE id=? AND revision=? AND status=? AND updated=?",
    )
      .bind(errorMessage(error), Date.now(), id, revision, running, claimedAt)
      .run();
  }
}

export const factory = new Hono<{
  Bindings: Env;
  Variables: { email?: string };
}>();
factory.post("/list", async (c) => {
  const batches = await c.env.DB.prepare(
    `SELECT b.*,COUNT(q.id) total,SUM(q.status='published') published,SUM(q.status IN ('queued','generating','validation_queued','validating')) pending,SUM(q.status='failed') failed
    FROM factory_batches b LEFT JOIN factory_questions q ON q.batch=b.id GROUP BY b.id ORDER BY b.created DESC LIMIT 50`,
  ).all();
  const row = await c.env.DB.prepare(
    "SELECT value FROM settings WHERE key='translate.model'",
  ).first<string>("value");
  return c.json({
    batches: batches.results,
    model: row || DEFAULT_MODEL,
    configured: !!(c.env as Secrets).OPENROUTER_API_KEY,
  });
});
factory.post("/create", async (c) => {
  const parsed = batchSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success)
    return c.json({ error: "Pengaturan batch tidak valid." }, 400);
  if (!(c.env as Secrets).OPENROUTER_API_KEY)
    return c.json({ error: "OPENROUTER_API_KEY belum diatur." }, 400);
  const b = parsed.data,
    id = uuidv7(),
    now = Date.now();
  const jobs = Array.from({ length: b.amount }, () => ({
    kind: "factory" as const,
    id: "f1-" + uuidv7(),
    revision: 0,
    task: "generate" as const,
  }));
  const inserts = [
    c.env.DB.prepare("INSERT INTO factory_batches VALUES(?,?,?,?,?,?,?)").bind(
      id,
      b.topic,
      b.difficulty,
      JSON.stringify(b.languages),
      b.model,
      b.validator,
      now,
    ),
  ];
  for (let i = 0; i < jobs.length; i += 25) {
    const chunk = jobs.slice(i, i + 25);
    inserts.push(
      c.env.DB.prepare(
        "INSERT INTO factory_questions(id,batch,status,updated) VALUES " +
          chunk.map(() => "(?,?,'queued',?)").join(","),
      ).bind(...chunk.flatMap((j) => [j.id, id, now])),
    );
  }
  await c.env.DB.batch(inserts);
  try {
    await enqueue(c.env, jobs);
  } catch {
    return c.json({
      id,
      warning: "Pengiriman sebagian job gagal. Gunakan lanjutkan antrean.",
    });
  }
  return c.json({ id });
});
factory.post("/batch", async (c) => {
  const id = batchIdSchema.safeParse(
    (await c.req.json<{ id?: unknown }>().catch(() => ({ id: undefined }))).id,
  );
  if (!id.success) return c.json({ error: "Batch tidak valid." }, 400);
  const [batch, questions] = await Promise.all([
    c.env.DB.prepare("SELECT * FROM factory_batches WHERE id=?")
      .bind(id.data)
      .first<Batch>(),
    c.env.DB.prepare(
      "SELECT * FROM factory_questions WHERE batch=? ORDER BY id",
    )
      .bind(id.data)
      .all<Row>(),
  ]);
  if (!batch) return c.json({ error: "Batch tidak ditemukan." }, 404);
  return c.json({
    batch: { ...batch, languages: JSON.parse(batch.languages) },
    questions: questions.results.map((q) => ({
      ...q,
      content: q.content ? JSON.parse(q.content) : null,
      validation: q.validation ? JSON.parse(q.validation) : null,
      review: q.review ? JSON.parse(q.review) : null,
    })),
  });
});
factory.post("/action", async (c) => {
  const parsed = z
    .object({
      id: idSchema,
      revision: z.number().int().nonnegative(),
      action: z.enum([
        "validate",
        "regenerate",
        "reject",
        "edit",
        "publish",
        "retry",
      ]),
      content: questionSchema.optional(),
      review: reviewSchema.optional(),
      reason: rejectionSchema.optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Permintaan tidak valid." }, 400);
  const { id, revision, action, content, review, reason } = parsed.data,
    db = c.env.DB;
  const row = await read(db, id);
  if (!row || row.revision !== revision)
    return c.json({ error: "Soal telah berubah. Muat ulang." }, 409);
  if (row.status === "published")
    return c.json({ error: "Soal sudah diterbitkan." }, 409);
  const running = ["generating", "validating"].includes(row.status);
  if (running && (action !== "retry" || Date.now() - row.updated < 300000))
    return c.json({ error: "Job masih berjalan." }, 409);
  const wanted = JSON.parse(row.languages) as Language[];
  if (action === "publish") {
    if (!review)
      return c.json(
        {
          error:
            "Konfirmasi sumber, bukti fakta, dan hak penggunaan diperlukan.",
        },
        400,
      );

    if (
      row.status !== "validated" ||
      !row.validation ||
      !passed(validationSchema.parse(JSON.parse(row.validation)))
    )
      return c.json({ error: "Validasi harus lulus sebelum publikasi." }, 409);
    const q = checkQuestion(
        questionSchema.parse(JSON.parse(row.content!)),
        wanted,
      ),
      v = canonical(q);
    if (await duplicate(db, row, q))
      return c.json({ error: "Soal duplikat ditemukan." }, 409);
    const statements = [
      db
        .prepare(
          `INSERT INTO bank(id,prompt,options,correct,why,icon,difficulty,category,at,lang)
      SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM factory_questions WHERE id=? AND revision=? AND status='validated')
      AND NOT EXISTS(SELECT 1 FROM json_each(?) v JOIN bank b ON lower(trim(b.prompt))=lower(trim(json_extract(v.value,'$.prompt'))))
      AND NOT EXISTS(SELECT 1 FROM json_each(?) v JOIN question_translations t ON t.lang=json_extract(v.value,'$.lang') AND lower(trim(t.prompt))=lower(trim(json_extract(v.value,'$.prompt'))))`,
        )
        .bind(
          id,
          v.prompt,
          JSON.stringify(v.options),
          q.correct,
          v.why,
          "light_bulb",
          row.difficulty,
          row.topic,
          Date.now(),
          v.lang,
          id,
          revision,
          JSON.stringify(q.variants),
          JSON.stringify(q.variants),
        ),
      ...q.variants.map((t) =>
        db
          .prepare(
            "INSERT INTO question_translations(question,lang,prompt,options,why) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM bank WHERE id=?) AND EXISTS(SELECT 1 FROM factory_questions WHERE id=? AND revision=? AND status='validated')",
          )
          .bind(
            id,
            t.lang,
            t.prompt,
            JSON.stringify(t.options),
            t.why,
            id,
            id,
            revision,
          ),
      ),
      db
        .prepare(
          "UPDATE factory_questions SET status='published',review=?,revision=revision+1,updated=? WHERE id=? AND revision=? AND status='validated' AND EXISTS(SELECT 1 FROM bank WHERE id=?)",
        )
        .bind(
          JSON.stringify({
            ...review,
            reviewer: c.var.email || "admin-token",
            at: Date.now(),
          }),
          Date.now(),
          id,
          revision,
          id,
        ),
    ];
    const result = await db.batch(statements);
    if (!result[0].meta.changes)
      return c.json({ error: "Soal berubah atau sudah ada." }, 409);
    return c.json({ ok: true });
  }
  let status: string,
    nextContent = row.content,
    task: FactoryMessage["task"] | undefined;
  if (action === "edit") {
    if (!content) return c.json({ error: "Isi soal diperlukan." }, 400);
    try {
      nextContent = JSON.stringify(checkQuestion(content, wanted));
    } catch (e) {
      return c.json({ error: errorMessage(e) }, 400);
    }
    status = "draft";
  } else if (action === "reject") {
    if (!reason) return c.json({ error: "Alasan penolakan diperlukan." }, 400);
    status = "rejected";
  } else if (action === "validate") {
    if (
      !row.content ||
      !["draft", "needs_review", "failed", "validated"].includes(row.status)
    )
      return c.json({ error: "Soal belum siap divalidasi." }, 409);
    status = "validation_queued";
    task = "validate";
  } else if (action === "retry") {
    if (
      ![
        "queued",
        "validation_queued",
        "generating",
        "validating",
        "failed",
      ].includes(row.status)
    )
      return c.json({ error: "Job tidak dapat diulang." }, 409);
    task =
      row.status.includes("validat") || row.content ? "validate" : "generate";
    status = task === "validate" ? "validation_queued" : "queued";
  } else {
    status = "queued";
    task = "generate";
    nextContent = null;
  }
  const result = await db
    .prepare(
      "UPDATE factory_questions SET status=?,content=?,validation=NULL,error=NULL,review=?,revision=revision+1,updated=? WHERE id=? AND revision=? AND status=?",
    )
    .bind(
      status,
      nextContent,
      action === "reject"
        ? JSON.stringify({
            reason,
            reviewer: c.var.email || "admin-token",
            at: Date.now(),
          })
        : null,
      Date.now(),
      id,
      revision,
      row.status,
    )
    .run();
  if (!result.meta.changes)
    return c.json({ error: "Soal telah berubah." }, 409);
  if (task)
    try {
      await enqueue(c.env, [
        { kind: "factory", id, revision: revision + 1, task },
      ]);
    } catch {
      return c.json(
        { error: "Job tersimpan, tetapi antrean gagal dikirim. Coba ulang." },
        503,
      );
    }
  return c.json({ ok: true });
});
factory.post("/validate-batch", async (c) => {
  const id = batchIdSchema.safeParse(
    (await c.req.json<{ id?: unknown }>().catch(() => ({ id: undefined }))).id,
  );
  if (!id.success) return c.json({ error: "Batch tidak valid." }, 400);
  const rows = await c.env.DB.prepare(
    "SELECT id,revision FROM factory_questions WHERE batch=? AND status IN ('draft','needs_review')",
  )
    .bind(id.data)
    .all<{ id: string; revision: number }>();
  const jobs: FactoryMessage[] = [];
  for (const row of rows.results) {
    const res = await c.env.DB.prepare(
      "UPDATE factory_questions SET status='validation_queued',revision=revision+1,validation=NULL,error=NULL,updated=? WHERE id=? AND revision=? AND status IN ('draft','needs_review')",
    )
      .bind(Date.now(), row.id, row.revision)
      .run();
    if (res.meta.changes)
      jobs.push({
        kind: "factory",
        id: row.id,
        revision: row.revision + 1,
        task: "validate",
      });
  }
  await enqueue(c.env, jobs);
  return c.json({ queued: jobs.length });
});

factory.post("/resume-batch", async (c) => {
  const id = batchIdSchema.safeParse(
    (await c.req.json<{ id?: unknown }>().catch(() => ({ id: undefined }))).id,
  );
  if (!id.success) return c.json({ error: "Batch tidak valid." }, 400);
  const rows = await c.env.DB.prepare(
    "SELECT id,revision,status FROM factory_questions WHERE batch=? AND (status IN ('queued','validation_queued') OR (status IN ('generating','validating') AND updated<?))",
  )
    .bind(id.data, Date.now() - 300000)
    .all<{ id: string; revision: number; status: string }>();
  await enqueue(
    c.env,
    rows.results.map((r) => ({
      kind: "factory",
      id: r.id,
      revision: r.revision,
      task: r.status.includes("validat") ? "validate" : "generate",
    })),
  );
  return c.json({ queued: rows.results.length });
});
