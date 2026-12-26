import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const origin = "http://localhost:5173";
async function client(registered = false) {
  const path = registered
    ? "/api/auth/sign-up/email"
    : "/api/auth/sign-in/anonymous";
  const res = await fetch(origin + path, {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify(
      registered
        ? {
            name: "Pemain Uji",
            email: `test-${crypto.randomUUID()}@example.test`,
            password: crypto.randomUUID(),
          }
        : {},
    ),
  });
  assert.ok(res.ok);
  const cookie = res.headers.get("set-cookie").split(";")[0];
  return (cmd, body = {}, headers = {}) =>
    fetch(origin + "/api/" + cmd, {
      method: "POST",
      headers: {
        origin,
        "Content-Type": "application/json",
        cookie,
        ...headers,
      },
      body: JSON.stringify(body),
    });
}
const a = await client(true),
  b = await client(true),
  guest = await client();
for (const cmd of [
  "join",
  "ready",
  "rematch",
  "challenge",
  "daily",
  "bot",
  "fallback",
  "host",
  "invite",
]) {
  assert.equal((await guest(cmd)).status, 403, cmd);
}
assert.equal(
  (await a("session", {}, { origin: "https://example.invalid" })).status,
  403,
);
assert.equal((await a("admin/stats")).status, 403);
const authorization =
  "Bearer " + readFileSync(".dev.vars", "utf8").match(/^ADMIN_TOKEN=(\w+)/m)[1];
const dashboard = await a("admin/stats", {}, { authorization });
assert.equal(dashboard.status, 200);
assert.ok((await dashboard.json()).activity);
const host = (await (await a("host")).json()).ticket;
assert.equal((await (await a("practice")).json()).ticket.id, host.id);
await a("cancel", { id: host.id });
assert.ok((await (await b("invite", { id: host.id })).json()).error);
const { ticket } = await (await a("practice")).json();
assert.equal(ticket.status, "playing");
assert.equal((await b("admit", { id: ticket.id })).status, 403);
assert.equal((await a("admit", { id: ticket.id })).status, 200);
assert.ok(
  (await (await b("report", { id: ticket.id, index: 0 })).json()).error,
);
console.log(
  "Origin, admin access, ticket exclusivity, cancelled invite, admission and report checks passed",
);
