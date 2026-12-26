import test from "node:test";
import assert from "node:assert/strict";
import { create, answer, advance, snapshot } from "../packages/core.ts";
import { draw } from "../packages/catalog.ts";
import { uuidv7 } from "../packages/uuid.ts";

test("UUIDv7 embeds time, version, variant and stays unique", () => {
  const at = 0x019b48f12abc;
  const id = uuidv7(at);
  assert.match(
    id,
    /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  assert.equal(BigInt("0x" + id.replaceAll("-", "").slice(0, 12)), BigInt(at));
  assert.ok(uuidv7(at + 1) > uuidv7(at - 1));
  const ids = new Set(Array.from({ length: 1000 }, () => uuidv7(at)));
  assert.equal(ids.size, 1000);
});

test("terminal score includes an accepted answer that was not revealed", () => {
  const s = create(
    {
      id: "A",
      seed: 12,
      players: [
        { id: "a", name: "A" },
        { id: "b", name: "B" },
      ],
      mode: "public",
    },
    draw(2),
    100,
  );
  answer(s, 0, 0, s.questions[0].key, "a0", 100);
  advance(s, 8100);
  advance(s, 10100);
  answer(s, 0, 1, s.questions[1].key, "a1", 10100);
  advance(s, 10200, 0);
  const view = snapshot(s, 0, 10200);
  assert.equal(view.phase, "abandoned");
  assert.equal(view.rows.length, 1);
  assert.deepEqual(view.scores, [300, 0]);
});
