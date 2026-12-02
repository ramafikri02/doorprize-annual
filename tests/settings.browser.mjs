// Browser integration using intercepted requests only. Does not start an HTTP server.
import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { build } from "esbuild";
const bundle = await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  write: false,
  format: "iife",
  loader: { ".css": "empty", ".mp3": "dataurl", ".wav": "dataurl" },
  define: {
    "import.meta.env": JSON.stringify({
      PROD: false,
      VITE_SETTINGS_PASSWORD: "12345",
    }),
  },
});
const css =
  (await fs.readFile("src/styles.css", "utf8")) +
  (await fs.readFile("src/effects.css", "utf8"));
const html = `<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="app"></div><script>${bundle.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script></body></html>`;
const browser = await chromium.launch();
try {
  const context = await browser.newContext();
  await context.route("**/*", (route) =>
    route.fulfill({ contentType: "text/html", body: html }),
  );
  const page = await context.newPage();
  const errors = [];
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  page.on("pageerror", (e) => errors.push(e.message));
  const click = async (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const unlock = async () => {
    await page.getByLabel("Password", { exact: true }).fill("12345");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Buka pengaturan", exact: true })
      .click();
    await expect(page.locator("#branding-form")).toBeVisible();
  };
  const readState = () =>
    page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const r = indexedDB.open("spin-annual-meeting-v1", 1);
          r.onsuccess = () => {
            const db = r.result;
            const q = db
              .transaction("documents")
              .objectStore("documents")
              .get("state");
            q.onsuccess = () => {
              resolve(q.result);
              db.close();
            };
            q.onerror = reject;
          };
          r.onerror = reject;
        }),
    );
  await page.goto("https://spin.test");
  await click("Isi data contoh");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Isi data contoh", exact: true })
    .click();
  await expect(page.getByText("8 peserta terdaftar")).toBeVisible();
  await page.getByLabel("Durasi setiap spin").selectOption("3");
  await click("Simpan pengaturan");
  await click("Pengaturan");
  await expect(page.getByRole("dialog")).toBeVisible();
  assert.equal(await page.locator(".category-settings").count(), 0);
  await page.getByLabel("Password", { exact: true }).fill("wrong");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Buka pengaturan", exact: true })
    .click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Password salah",
  );
  await fs.mkdir("test-results/settings", { recursive: true });
  await page.screenshot({
    path: "test-results/settings/locked.png",
    fullPage: true,
  });
  await unlock();
  await page
    .locator(".category-settings tbody tr")
    .first()
    .getByRole("button", { name: "Atur kategori" })
    .click();
  await page.getByLabel("Kategori", { exact: true }).selectOption("5");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Simpan", exact: true })
    .click();
  assert.equal((await readState()).gifts[0].minYears, 5);
  await page.getByLabel("Teks simbol", { exact: true }).fill("N");
  await page.getByLabel("Nama identitas").fill("NEELO");
  await page.getByLabel("Subjudul").fill("Annual 2026");
  await click("Simpan identitas");
  await expect(page.locator(".brand")).toContainText("NEELO");
  const stage = await context.newPage();
  await stage.goto("https://spin.test/projector");
  await expect(stage.locator(".stage-emblem")).toHaveText("N");
  await page.getByLabel("Tampilan simbol").selectOption("logo");
  await page.locator('input[name="logo"]').setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await click("Simpan identitas");
  await expect(page.locator(".brand .brand-mark img")).toBeVisible();
  await expect(stage.locator(".stage-emblem img")).toBeVisible();
  await page.getByLabel("Tampilan simbol").selectOption("text");
  await click("Simpan identitas");
  await page.screenshot({
    path: "test-results/settings/unlocked.png",
    fullPage: true,
  });
  await click("Hadiah");
  assert.equal(
    await page
      .getByRole("columnheader", { name: "Kategori", exact: true })
      .count(),
    0,
  );
  await page
    .locator("tbody tr")
    .first()
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  assert.equal(
    await page.locator('input[name="photo"],select[name="minYears"]').count(),
    0,
  );
  await page.getByRole("button", { name: "Tutup dialog" }).click();
  await click("Pengaturan");
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  await unlock();
  await page.reload();
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Tutup dialog" }).click();
  assert.equal(await page.locator(".category-settings").count(), 0);
  await click("Persiapan");
  await click("Mulai acara & kunci data");
  await click("Mulai & kunci data");
  await click("Spin hadiah");
  await click("Spin nama");
  await expect(
    page.getByRole("button", { name: "Konfirmasi pemenang", exact: true }),
  ).toBeVisible({ timeout: 6000 });
  assert.doesNotMatch(
    await page.locator("main").textContent(),
    /Kategori|Memenuhi syarat|Aturan aktif|≥[35] tahun/,
  );
  await click("Konfirmasi pemenang");
  const before = await readState();
  assert.equal(before.awards.length, 1);
  await click("Riwayat");
  assert.doesNotMatch(
    await page.locator("main").textContent(),
    /kategori|memenuhi syarat|aturan aktif|≥[35] tahun/,
  );
  await click("Cadangan");
  await click("Reset undian");
  await click("Ya, lanjutkan");
  const after = await readState();
  assert.notEqual(after.id, before.id);
  assert.equal(after.awards.length, 0);
  assert.deepEqual(after.gifts, before.gifts);
  assert.deepEqual(after.branding, before.branding);
  assert.equal(after.status, "setup");
  await click("Lihat arsip lokal");
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Unduh cadangan" }),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "Tutup dialog" }).click();
  await expect(stage.locator(".stage-emblem")).toHaveText("N");
  await click("Persiapan");
  await click("Mulai acara & kunci data");
  await click("Mulai & kunci data");
  await click("Spin hadiah");
  await click("Cadangan");
  await click("Reset undian");
  await click("Ya, lanjutkan");
  await page.waitForTimeout(3500);
  assert.equal((await readState()).round.phase, "idle");
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Pengaturan");
  await unlock();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({
    path: "test-results/settings/mobile.png",
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  console.log(
    "PASS: password gate/relock, category privacy/editing, text/logo sync, no prize photos, reset/archive/retry, mobile. No server started.",
  );
} finally {
  await browser.close();
}
