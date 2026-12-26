import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
test("fresh Drizzle migration enforces session ownership and unique receipts", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("db/drizzle/0000_initial.sql", "utf8"));
  db.exec(readFileSync("db/drizzle/0001_lowly_payback.sql", "utf8"));
  db.exec(
    "INSERT INTO bank VALUES('o1-0123456789abcdef','Q?','[\"a\",\"b\",\"c\",\"d\"]',0,'a','icon',0,'General',1)",
  );
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO bank VALUES('o1-0123456789abcdef','Q?','[]',0,'a','icon',0,'General',1)",
      ),
    /UNIQUE/,
  );
  db.exec(
    "INSERT INTO user(id,email,name,createdAt,updatedAt) VALUES ('a','a@example.com','Tamu',1,1)",
  );
  db.exec(
    "INSERT INTO session(id,userId,token,expiresAt,createdAt,updatedAt) VALUES ('s','a','test',1,1,1)",
  );
  db.exec("INSERT INTO players VALUES('a','p')");
  db.exec("INSERT INTO results(id,phase) VALUES('r','completed')");
  assert.throws(() => db.exec("INSERT INTO results(id) VALUES('r')"), /UNIQUE/);
  db.exec("INSERT INTO history VALUES('p','r',120,0)");
  assert.throws(
    () => db.exec("INSERT INTO history VALUES('p','r',110,0)"),
    /UNIQUE/,
  );
  db.exec("DELETE FROM user WHERE id='a'");
  assert.equal(db.prepare("SELECT count(*) n FROM session").get().n, 0);
  assert.equal(db.prepare("SELECT count(*) n FROM players").get().n, 0);
  db.close();
});
test("translation migration marks bank rows English by default and stores settings", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("db/drizzle/0000_initial.sql", "utf8"));
  db.exec(readFileSync("db/drizzle/0001_lowly_payback.sql", "utf8"));
  db.exec(
    "INSERT INTO bank VALUES('o1-0123456789abcdef','Q?','[\"a\",\"b\",\"c\",\"d\"]',0,'a','icon',0,'General',1)",
  );
  db.exec(readFileSync("db/drizzle/0002_translate.sql", "utf8"));
  assert.equal(db.prepare("SELECT lang FROM bank").get().lang, "en");
  db.exec("INSERT OR REPLACE INTO settings VALUES('translate.model','a/b')");
  db.exec("INSERT OR REPLACE INTO settings VALUES('translate.model','c/d')");
  assert.equal(
    db.prepare("SELECT value FROM settings WHERE key='translate.model'").get()
      .value,
    "c/d",
  );
  db.close();
});
