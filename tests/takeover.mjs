import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome" });
try {
  const first = await browser.newContext();
  const a = await first.newPage();
  await a.goto("http://localhost:5173");
  await a
    .getByRole("button", { name: "Latihan Lawan komputer", exact: true })
    .click();
  await a.locator(".mk-choices button").first().click();
  await a.locator(".mk-choice.chosen").waitFor();

  const second = await browser.newContext({
    storageState: await first.storageState(),
  });
  const b = await second.newPage();
  const conflict = "Pertandingan dibuka di perangkat lain";
  const matchPath = new URL(a.url()).pathname;
  assert.match(matchPath, /^\/match\/[a-f0-9-]{36}$/);
  await b.goto("http://localhost:5173/?match=" + matchPath.split("/")[2]);
  await b.getByText(conflict).waitFor();
  assert.equal(new URL(b.url()).pathname, matchPath);
  assert.equal(await a.locator(".mk-choices").count(), 1);
  await b.getByRole("button", { name: "Kembali ke beranda" }).click();
  await b.getByText("Pertandingan masih berlangsung").waitFor();
  assert.equal(new URL(b.url()).pathname, "/");
  await b.getByRole("button", { name: "Lanjutkan pertandingan" }).click();
  await b.getByText(conflict).waitFor();
  await b.getByRole("button", { name: "Lanjutkan di perangkat ini" }).click();
  await a.getByText(conflict).waitFor();
  await b.locator(".mk-choices").waitFor();
  assert.equal(new URL(a.url()).pathname, new URL(b.url()).pathname);
  assert.equal(await a.locator(".mk-choices").count(), 0);

  await b.reload();
  await b.locator(".mk-choices").waitFor();
  await a.getByText(conflict).waitFor();
  console.log("Concurrent sessions, explicit takeover and reconnect verified");
} finally {
  await browser.close();
}
