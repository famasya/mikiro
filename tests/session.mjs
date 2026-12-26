import assert from "node:assert/strict";

export async function registerPage(page, name = "Pemain Uji", image) {
  const origin = "http://localhost:5173";
  const response = await page.request.post(origin + "/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      name,
      email: `test-${crypto.randomUUID()}@example.test`,
      password: crypto.randomUUID(),
      ...(image ? { image } : {}),
    },
  });
  assert.ok(response.ok(), `Test registration failed: ${response.status()}`);
}
