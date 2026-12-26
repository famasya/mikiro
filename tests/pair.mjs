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
    let previous = "";
    for (let i = 1; i <= 10; i++) {
      if (previous)
        await both((p) =>
          p.waitForFunction(
            (old) =>
              document.querySelector(".mk-quiz-card h3")?.textContent !== old,
            previous,
          ),
        );
      const qs = await both((p) => p.locator(".mk-quiz-card h3").innerText());
      if (qs[0] !== qs[1]) throw Error("Unequal");
      previous = qs[0];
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
