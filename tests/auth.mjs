import { chromium } from "playwright";
import assert from "node:assert/strict";
import { registerPage } from "./session.mjs";
const b = await chromium.launch({ channel: "chrome" });
const origin = "http://localhost:5173";
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(12000);
  p.on("pageerror", console.error);
  await Promise.all([
    p.waitForResponse((r) => r.url().endsWith("/api/status") && r.ok()),
    p.goto(origin),
  ]);

  assert.equal(
    await p
      .getByRole("button", { name: "Masuk untuk cari lawan", exact: true })
      .isDisabled(),
    true,
  );
  assert.equal(await p.locator(".mk-mode-card.is-locked:disabled").count(), 3);
  await p
    .locator(".mk-board-card")
    .getByRole("button", { name: "Masuk / Daftar", exact: true })
    .click();
  await p.getByRole("button", { name: "Lanjutkan dengan Google" }).waitFor();
  await p.getByRole("button", { name: "Tutup", exact: true }).click();
  await p
    .getByRole("button", { name: "Latihan Lawan komputer", exact: true })
    .click();
  await p.locator(".mk-quiz-card").waitFor();
  const match = new URL(p.url()).pathname.split("/")[2];
  assert.match(
    match,
    /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );

  await p.reload();
  await p.locator(".mk-quiz-card").waitFor();
  assert.equal(new URL(p.url()).pathname.split("/")[2], match);

  p.once("dialog", (d) => d.accept());
  await p.getByRole("button", { name: "Keluar", exact: true }).click();
  await p.getByText("Hasil tersimpan").waitFor();
  await p.getByRole("button", { name: "Keluar", exact: true }).click();
  assert.equal(new URL(p.url()).pathname, "/");

  await p.getByRole("button", { name: "Masuk", exact: true }).click();
  await p.getByText("Masuk untuk menyimpan riwayat permainan.").waitFor();
  assert.equal(
    await p.evaluate(async () => {
      const r = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Tes" }),
      });
      return r.status;
    }),
    403,
  );
  await p.getByRole("button", { name: "Tutup", exact: true }).click();

  await p.goto(origin + "/history");
  await p
    .getByText("Riwayat hanya tersimpan kalau kamu masuk atau daftar.")
    .waitFor();
  await registerPage(p, "Profil Uji Mikiro", origin + "/art/fox.png");
  await p.goto(origin);
  const profile = p.getByRole("button", {
    name: "Profil pemain: Profil Uji Mikiro",
    exact: true,
  });
  await profile.waitFor();
  assert.equal(
    await profile.locator("img").getAttribute("src"),
    origin + "/art/fox.png",
  );
  assert.equal(
    await p
      .getByRole("button", { name: "Cari lawan sekarang", exact: true })
      .isEnabled(),
    true,
  );
  assert.equal(await p.locator(".mk-mode-card:disabled").count(), 0);
  await profile.click();
  await p.getByRole("link", { name: "Riwayat pertandingan" }).waitFor();
  await p.getByRole("button", { name: "Keluar akun" }).waitFor();
  console.log(
    "Guest gates, practice recovery, signed-in profile and mode access verified",
  );
} finally {
  await b.close();
}
