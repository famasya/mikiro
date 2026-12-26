import { chromium } from "playwright";
import assert from "node:assert/strict";
import { registerPage } from "./session.mjs";
const b = await chromium.launch({ channel: "chrome" });
try {
  const pages = await Promise.all(
    [1, 2].map(async () => {
      const p = await b.newPage({ viewport: { width: 375, height: 812 } });
      await registerPage(p);
      p.setDefaultTimeout(12500);
      await Promise.all([
        p.waitForResponse((r) => r.url().endsWith("/api/status")),
        p.goto("http://localhost:5173"),
      ]);
      return p;
    }),
  );
  const [a, bp] = pages;
  const both = (f) => Promise.all(pages.map(f));
  await a
    .getByRole("button", { name: "Ajak teman Ruang privat", exact: true })
    .click();
  const url = await a.locator("[role=dialog] input").inputValue();
  await bp.goto(url);
  await both((p) => p.getByText("Siap", { exact: true }).click());
  await both((p) => p.locator(".mk-quiz-card").waitFor());
  assert.equal(await a.innerText("h3"), await bp.innerText("h3"));
  a.once("dialog", (d) => d.accept());
  await a.getByRole("button", { name: "Keluar", exact: true }).click();
  await both((p) => p.getByText("Hasil tersimpan").waitFor());
  console.log("Private room OK");
  await a.getByRole("button", { name: "Keluar", exact: true }).click();
  await a
    .getByRole("button", { name: "Cari lawan sekarang", exact: true })
    .click();
  await a.getByRole("button", { name: "Duel bot", exact: true }).click();
  await a.locator(".mk-quiz-card").waitFor();
  a.once("dialog", (d) => d.accept());
  await a.getByRole("button", { name: "Keluar", exact: true }).click();
  await a.locator(".mk-result-wrap").waitFor();
  assert.match(await a.locator(".mk-result-wrap").innerText(), /bot/i);
  console.log("Fallback OK");
} finally {
  await b.close();
}
