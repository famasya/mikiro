import test from "node:test";
import assert from "node:assert/strict";
import { create, advance, answer, snapshot, due } from "../packages/core.ts";
import { synthetic, draw } from "../packages/catalog.ts";
const make = (human = false) =>
  create(
    {
      id: "A",
      seed: 12,
      players: human ? [{ name: "A" }, { name: "B" }] : [{ name: "A" }],
      mode: human ? "public" : "practice",
    },
    draw(2),
    100,
  );
test("2,000 unique prompts and unambiguous option indices", () => {
  const prompts = new Set();
  for (let i = 0; i < 2000; i++) {
    const q = synthetic(i, i);
    assert.equal(new Set(q.options).size, 4);
    assert.ok(q.options[q.key]);
    prompts.add(q.prompt);
  }
  assert.equal(prompts.size, 2000);
});
test("answer retries, exact cutoffs and pre-reveal secrecy", () => {
  const s = make(true),
    k = s.questions[0].key;
  assert.equal(answer(s, 0, 0, k, "a", 99), false);
  assert.ok(answer(s, 0, 0, k, "a", 100));
  assert.ok(answer(s, 0, 0, k, "a", 101));
  assert.equal(answer(s, 0, 0, (k + 1) % 4, "a", 102), false);
  assert.equal(answer(s, 0, 0, (k + 1) % 4, "b", 103), false);
  assert.ok(answer(s, 0, 0, k, "c", 104));
  assert.ok(answer(s, 0, 0, k, "c2", 105));
  assert.equal(answer(s, 0, 0, (k + 1) % 4, "d", 8100), false);
  assert.equal(answer(s, 0, 0, k, "e", 8100), false);
  assert.equal(answer(s, 1, 0, k, "c", 8100), false);
  assert.ok(answer(s, 1, 0, k, "d", 8099));
  const v = snapshot(s, 0, 8099);
  assert.equal(v.rows.length, 0);
  assert.equal(JSON.stringify(v).includes('"key"'), false);
  assert.deepEqual(v.scores, [0, 0]);
  advance(s, 8100);
  assert.deepEqual(snapshot(s, 0, 8100).scores, [150, 100]);
  assert.deepEqual(snapshot(s, 1, 8100).scores, [100, 150]);
});
test("recovery after every event, duplicate alarms and reproducible bot", () => {
  function run() {
    let s = make();
    for (let i = 0; i < 50 && !s.end; i++) {
      const t = due(s);
      if (s.phase === "open")
        answer(s, 0, s.index, 1, "x" + s.index, s.start + 10000 * s.index);
      advance(s, t);
      const copy = structuredClone(s);
      advance(s, t);
      assert.deepEqual(s, copy);
      s = copy;
    }
    assert.equal(s.phase, "completed");
    assert.equal(s.end, 100100);
    assert.equal(s.answers.filter((a) => a.seat === 0).length, 10);
    return s;
  }
  assert.deepEqual(run(), run());
});
test("missed round and abandonment", () => {
  const s = make();
  advance(s, 18100);
  assert.equal(s.phase, "void");
  const a = make();
  advance(a, 300, 0);
  assert.equal(a.phase, "abandoned");
});
test("mixed deck stays reproducible and respects quarantine", () => {
  for (let n = 1; n < 300; n++) {
    const seed = Math.imul(n, 983071);
    const deck = draw(seed);
    assert.deepEqual(deck, draw(seed));
    assert.equal(new Set(deck.map((q) => q.id)).size, 10);
    assert.deepEqual(
      [-1, 0, 1].map((d) => deck.filter((q) => q.difficulty === d).length),
      [4, 4, 2],
    );
    for (const q of deck) {
      assert.equal(new Set(q.options).size, 4);
      assert.ok(q.options[q.key]);
    }
    const banned = new Set(deck.map((q) => q.id));
    assert.ok(draw(seed, banned).every((q) => !banned.has(q.id)));
    assert.ok(draw(seed, new Set(), banned).every((q) => !banned.has(q.id)));
  }
});
test("reveal does not expose the next prompt, wrong options score zero", () => {
  const state = make(true);
  assert.equal(answer(state, 0, 0, 4, "bad", 100), false);
  assert.equal(answer(state, 0, 0, -1, "bad", 100), false);
  assert.equal(answer(state, 0, 1, 0, "bad", 100), false);
  answer(state, 0, 0, (state.questions[0].key + 1) % 4, "miss", 150);
  advance(state, 8100);
  const v = snapshot(state, 0, 8100);
  assert.deepEqual(v.scores, [0, 0]);
  assert.equal(v.rows.length, 1);
  assert.equal(JSON.stringify(v).includes(state.questions[1].prompt), false);
  advance(state, 10100);
  assert.equal(snapshot(state, 0, 10100).pick, -1);
  assert.equal(answer(state, 0, 1, 0, "miss", 10110), false);
});
