import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { checkQuestion, questionSchema } from "../packages/factory.ts";

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && error.code === "ERR_MODULE_NOT_FOUND")
        return next(specifier + ".ts", context);
      throw error;
    }
  },
});
const { factory, runFactory } = await import("../edge/factory.ts");
const { admin } = await import("../edge/admin.ts");
const question = questionSchema.parse({
  correct: 1,
  reference: "Test reference",
  variants: [
    {
      lang: "id",
      prompt: "Berapakah jumlah sisi segitiga?",
      options: ["Dua", "Tiga", "Empat", "Lima"],
      why: "Segitiga mempunyai tiga sisi.",
    },
    {
      lang: "en",
      prompt: "How many sides does a triangle have?",
      options: ["Two", "Three", "Four", "Five"],
      why: "A triangle has three sides.",
    },
  ],
});
const validation = {
  factual: true,
  unambiguous: true,
  languages: true,
  unique: true,
  notes: "Fixture validation",
};
const review = {
  source: "https://example.test/reference",
  evidence: "Fixture source confirms the three sides of a triangle.",
  rightsConfirmed: true,
};

function fixture() {
  const sqlite = new DatabaseSync(":memory:");
  for (const migration of [
    "0000_initial",
    "0001_lowly_payback",
    "0002_translate",
    "0003_silent_magma",
    "0004_groovy_otto_octavius",
  ])
    sqlite.exec(readFileSync("db/drizzle/" + migration + ".sql", "utf8"));
  function statement(sql, args = []) {
    return {
      bind(...values) {
        return statement(sql, values);
      },
      async first(column) {
        const row = sqlite.prepare(sql).get(...args);
        return column ? (row?.[column] ?? null) : (row ?? null);
      },
      async all() {
        return { results: sqlite.prepare(sql).all(...args) };
      },
      async run() {
        return { meta: { changes: sqlite.prepare(sql).run(...args).changes } };
      },
    };
  }
  const messages = [];
  const env = {
    DB: {
      prepare: statement,
      async batch(statements) {
        sqlite.exec("BEGIN");
        try {
          const out = [];
          for (const s of statements) out.push(await s.run());
          sqlite.exec("COMMIT");
          return out;
        } catch (e) {
          sqlite.exec("ROLLBACK");
          throw e;
        }
      },
    },
    FACTORY_QUEUE: {
      async sendBatch(batch) {
        messages.push(...batch.map((m) => m.body));
      },
    },
    OPENROUTER_API_KEY: "test-key",
  };
  async function call(path, data = {}) {
    const response = await factory.request(
      "/" + path,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      },
      env,
    );
    return { status: response.status, body: await response.json() };
  }
  return { sqlite, messages, call, env };
}
test("factory generation has multilingual identity and unique option positions", () => {
  assert.equal(checkQuestion(question, ["en", "id"]), question);
  assert.throws(() => checkQuestion(question, ["id"]), /bahasa/i);
  const bad = structuredClone(question);
  bad.variants[0].options[1] = " DUA ";
  assert.throws(() => checkQuestion(bad, ["id", "en"]), /duplikat/i);
});
test("factory stages background jobs, requires validation and review before atomic multilingual publication", async () => {
  const { sqlite, messages, call, env } = fixture();
  try {
    const created = await call("create", {
      topic: "Geometri",
      difficulty: 0,
      amount: 2,
      languages: ["id", "en"],
      model: "test/model",
      validator: "test/model",
    });
    assert.equal(created.status, 200);
    assert.equal(messages.length, 2);
    const id = created.body.id;
    const batch = await call("batch", { id });
    const [a, b] = batch.body.questions;
    assert.equal(a.status, "queued");
    // A missing provider secret fails in the real consumer and cannot publish.
    await runFactory(
      { ...env, OPENROUTER_API_KEY: undefined },
      messages.find((m) => m.id === a.id),
    );
    const failed = (await call("batch", { id })).body.questions.find(
      (q) => q.id === a.id,
    );
    assert.equal(failed.status, "failed");
    assert.match(failed.error, /OPENROUTER/);
    assert.equal(
      (
        await call("action", {
          id: a.id,
          revision: 0,
          action: "publish",
          review,
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await call("action", {
          id: a.id,
          revision: 0,
          action: "edit",
          content: question,
        })
      ).status,
      200,
    );
    assert.equal(
      (await call("action", { id: a.id, revision: 0, action: "validate" }))
        .status,
      409,
    );
    assert.equal((await call("validate-batch", { id })).body.queued, 1);
    assert.equal(messages.at(-1).task, "validate");
    const version = messages.at(-1).revision;
    // Stub the provider result while exercising the real storage and publish handler.
    sqlite
      .prepare(
        "UPDATE factory_questions SET status='validated',validation=? WHERE id=?",
      )
      .run(JSON.stringify(validation), a.id);
    assert.equal(
      (await call("action", { id: a.id, revision: version, action: "publish" }))
        .status,
      400,
    );
    assert.equal(sqlite.prepare("SELECT count(*) n FROM bank").get().n, 0);
    assert.equal(
      (
        await call("action", {
          id: a.id,
          revision: version,
          action: "publish",
          review,
        })
      ).status,
      200,
    );
    const stored = sqlite.prepare("SELECT * FROM bank WHERE id=?").get(a.id);
    assert.equal(stored.correct, 1);
    assert.equal(stored.lang, "id");
    const variants = sqlite
      .prepare(
        "SELECT lang,options FROM question_translations WHERE question=? ORDER BY lang",
      )
      .all(a.id);
    assert.equal(variants.length, 2);
    assert.equal(JSON.parse(variants[0].options)[1], "Three");
    const token = "local-test-admin-token-123456789";
    const bankRequest = await admin.request(
      "/questions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({ lang: "en", q: "triangle" }),
      },
      { ...env, ADMIN_TOKEN: token },
    );
    assert.equal(bankRequest.status, 200);
    const bankPage = await bankRequest.json();
    assert.equal(bankPage.total, 1);
    assert.equal(bankPage.rows[0].id, a.id);
    assert.equal(bankPage.rows[0].prompt, question.variants[1].prompt);
    assert.equal(bankPage.rows[0].options[1], "Three");

    const published = (await call("batch", { id })).body.questions.find(
      (q) => q.id === a.id,
    );
    assert.equal(published.status, "published");
    assert.equal(published.review.source, review.source);
    assert.equal(
      (
        await call("action", {
          id: a.id,
          revision: published.revision,
          action: "edit",
          content: question,
        })
      ).status,
      409,
    );
    sqlite
      .prepare(
        "UPDATE factory_questions SET status='validated',content=?,validation=? WHERE id=?",
      )
      .run(JSON.stringify(question), JSON.stringify(validation), b.id);
    assert.equal(
      (
        await call("action", {
          id: b.id,
          revision: 0,
          action: "publish",
          review,
        })
      ).status,
      409,
    );
    assert.equal(sqlite.prepare("SELECT count(*) n FROM bank").get().n, 1);
  } finally {
    sqlite.close();
  }
});
