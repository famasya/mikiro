import { chromium } from "playwright";
import assert from "node:assert/strict";
import { registerPage } from "./session.mjs";
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const pages = await Promise.all(
      [1, 2].map(async () => {
        const p = await b.newPage({ viewport: { width: 390, height: 844 } });
        p.on("pageerror", (e) => console.log(e.message));
        await registerPage(p);
        p.setDefaultTimeout(13000);
        await Promise.all([
          p.waitForResponse((r) => r.url().endsWith("/api/status")),
          p.goto("http://localhost:5173"),
        ]);
        return p;
      }),
    );
    const both = (f) => Promise.all(pages.map(f));
    await both((p) =>
      p
        .getByRole("button", { name: "Cari lawan sekarang", exact: true })
        .click(),
    );
    await both((p) => p.getByText("Siap", { exact: true }).click());
    for (let i = 1; i <= 10; i++) {
      const question = `.mk-quiz-card[data-round="${i}"] h3`;
      await both((p) => p.locator(question).waitFor());
      const qs = await both((p) => p.locator(question).innerText());
      assert.equal(qs[0], qs[1], `Round ${i} question mismatch`);
      assert.equal(
        new URL(pages[0].url()).pathname,
        new URL(pages[1].url()).pathname,
      );
      await both((p, j) => p.locator(".mk-choices button").nth(j).click());
      await both((p) => p.locator(".mk-feedback").waitFor());
      console.log(i, qs[0]);
      if (i === 2) {
        await pages[0].reload();
        await pages[0].locator(".mk-feedback").waitFor();
        console.log("resume");
      }
    }
    await both((p) =>
      p.getByText("Hasil tersimpan").waitFor({ timeout: 22000 }),
    );
    // A result reopened before its receipt arrives must keep polling D1.
    let reads = 0;
    await pages[0].route("**/api/result", async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      if (data.frame && reads++ === 0) data.frame.saved = false;
      await route.fulfill({ response, json: data });
    });
    await pages[0].reload();
    await pages[0].getByText("Hasil tersimpan").waitFor();
    assert.ok(reads >= 2, "Pending result was not refreshed");
    await pages[0].unroute("**/api/result");
    const scores = await both((p) =>
      p.locator(".mk-stat-col b").allInnerTexts(),
    );
    assert.equal(scores[0][0], "+" + scores[1][2].replace(/^\+/, ""));
    assert.equal(scores[1][0], "+" + scores[0][2].replace(/^\+/, ""));
    console.log(scores);
    await both((p) => p.getByText("Tanding ulang", { exact: true }).click());
    await both((p) => p.locator(".mk-quiz-card").waitFor());
    console.log("Rematch OK");
    pages[0].once("dialog", (d) => d.accept());
    await pages[0].getByRole("button", { name: "Keluar", exact: true }).click();
    await both((p) => p.getByText("Hasil tersimpan").waitFor());
  } finally {
    await b.close();
  }
})();
