import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
const server = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "preview",
    "--host",
    "127.0.0.1",
    "--port",
    "4174",
    "--strictPort",
  ],
  { stdio: ["ignore", "pipe", "pipe"] },
);
let browser, page;
try {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Preview server did not start")),
      10000,
    );
    server.stdout.on("data", (data) => {
      if (String(data).includes("4174")) {
        clearTimeout(timeout);
        resolve();
      }
    });
    server.once("exit", (code) => reject(new Error(`Preview exited ${code}`)));
  });
  browser = await chromium.launch();
  const context = await browser.newContext();
  page = await context.newPage();
  page.on("pageerror", (e) => console.error("Browser error:", e.message));
  page.on("requestfailed", (r) =>
    console.error("Failed request:", r.url(), r.failure()),
  );
  await page.goto("http://127.0.0.1:4174");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener("controllerchange", resolve, {
          once: true,
        }),
      );
  });
  await page
    .getByRole("button", { name: "Isi data contoh", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Isi data contoh", exact: true })
    .click();
  await page.getByText("8 peserta terdaftar").waitFor();
  await page.getByLabel("Durasi setiap spin").selectOption("3");
  await page.getByRole("button", { name: "Simpan pengaturan" }).click();
  await page.getByRole("button", { name: "Mulai acara & kunci data" }).click();
  await page.getByRole("button", { name: "Mulai & kunci data" }).click();
  await page.getByRole("button", { name: "Spin hadiah", exact: true }).click();
  await page.getByRole("button", { name: "Mengundi hadiah…" }).waitFor();
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("button", { name: "Spin nama", exact: true }).waitFor();
  const popup = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Buka layar proyektor" }).click();
  const stage = await popup;
  await stage.locator(".stage h1").waitFor();
  assert.match(stage.url(), /\/projector$/);
  await page.getByRole("button", { name: "Spin nama", exact: true }).click();
  await page
    .getByRole("button", { name: "Konfirmasi pemenang", exact: true })
    .click();
  await stage.getByText("SELAMAT UNTUK").waitFor();
  await page.getByRole("button", { name: "Riwayat", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Ekspor hasil Excel" }).click();
  const result = await download;
  assert.match(result.suggestedFilename(), /\.xlsx$/);
  assert.equal(await result.failure(), null);
  console.log(
    "PASS: production offline reload mid-spin, separate projector, confirmed winner and lazy-loaded Excel export.",
  );
} catch (error) {
  console.error("Offline state:", page ? await page.content() : "No page");
  console.error(
    "Cache:",
    page
      ? await page.evaluate(async () => {
          const keys = await caches.keys();
          return Promise.all(
            keys.map(async (k) => [
              k,
              (await (await caches.open(k)).keys()).map((r) => r.url),
            ]),
          );
        })
      : [],
  );
  throw error;
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
