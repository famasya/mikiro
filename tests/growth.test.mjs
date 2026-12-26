import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { dailyDay, dailyStreak } from "../packages/growth.ts";
import { dailyBoardSql, duelBoardSql } from "../edge/leaderboard.ts";

test("daily streak follows WIB midnight and counts distinct consecutive days", () => {
  const today = dailyDay(Date.parse("2026-12-26T17:00:00Z"));
  assert.equal(dailyDay(Date.parse("2026-12-26T16:59:59Z")), today - 1);
  assert.equal(
    dailyStreak([today, today, today - 1, today - 2, today - 4], today),
    3,
  );
  assert.equal(dailyStreak([today - 1, today - 2], today), 2);
  assert.equal(dailyStreak([today - 2], today), 0);
});

test("human, bot and first-attempt daily rankings are isolated", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("db/drizzle/0000_initial.sql", "utf8"));
  const addUser = db.prepare(
    "INSERT INTO user(id,email,name,createdAt,updatedAt,isAnonymous) VALUES(?,?,?,1,1,?)",
  );
  const addPlayer = db.prepare("INSERT INTO players VALUES(?,?)");
  for (const [id, guest] of [
    ["a", 0],
    ["b", 0],
    ["c", 1],
    ["d", 0],
  ]) {
    addUser.run(id, id + "@example.test", id, guest);
    addPlayer.run(id, id);
  }
  const day = 100;
  const start = day * 86400000 - 25200000;
  function result(
    id,
    player,
    mode,
    phase,
    time,
    points,
    opponent = 0,
    explicitDay = true,
  ) {
    db.prepare("INSERT INTO results VALUES(?,?,?,?,?,?)").run(
      id,
      phase,
      mode,
      time,
      time + 100,
      JSON.stringify({
        players: [{ id: player }],
        ...(explicitDay ? { day } : {}),
      }),
    );
    db.prepare("INSERT INTO history VALUES(?,?,?,?)").run(
      player,
      id,
      points,
      opponent,
    );
  }
  result("human", "a", "public", "completed", start, 100, 50);
  result("bot", "b", "fallback", "completed", start, 200, 50);
  result("practice", "a", "practice", "completed", start, 1200);
  result("guest", "c", "fallback", "completed", start, 500);
  result("daily-a1", "a", "daily", "completed", start + 1, 300, 0, false);
  result("daily-a2", "a", "daily", "completed", start + 2, 1500);
  result("daily-b1", "b", "daily", "abandoned", start + 1, 0);
  result("daily-b2", "b", "daily", "completed", start + 2, 900);
  result("daily-c1", "c", "daily", "completed", start + 1, 900);
  result("daily-d1", "d", "daily", "void", start + 1, 0);
  result("daily-d2", "d", "daily", "completed", start + 2, 400);
  assert.deepEqual(
    db
      .prepare(duelBoardSql)
      .all("human", "human")
      .map((r) => [r.id, r.points]),
    [["a", 100]],
  );
  assert.deepEqual(
    db
      .prepare(duelBoardSql)
      .all("bot", "bot")
      .map((r) => [r.id, r.points]),
    [["b", 200]],
  );
  assert.deepEqual(
    db
      .prepare(dailyBoardSql)
      .all(day)
      .map((r) => [r.id, r.points]),
    [
      ["d", 400],
      ["a", 300],
    ],
  );
  assert.deepEqual(db.prepare(dailyBoardSql).all(day + 1), []);
  db.close();
});
