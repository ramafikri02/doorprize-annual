// Render real stage components directly into Chromium. No HTTP server is started.
import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import { stageHTML } from "../src/stage.ts";
const css =
  (await fs.readFile("src/styles.css", "utf8")) +
  (await fs.readFile("src/effects.css", "utf8"));
const icons = await build({
  stdin: {
    contents:
      'import {createIcons,Gift,Sparkles,PartyPopper} from "lucide"; createIcons({icons:{Gift,Sparkles,PartyPopper}});',
    resolveDir: process.cwd(),
  },
  loader: { ".mp3": "dataurl", ".wav": "dataurl" },
  bundle: true,
  write: false,
  format: "iife",
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await fs.mkdir("test-results/effects", { recursive: true });
  const now = Date.now();
  const base = {
    eventId: "demo",
    revision: 1,
    title: "Annual Meeting",
    year: "2026",
    status: "live",
    phase: "gift-ready",
    roundId: "r1",
    entries: [],
    duration: 5,
    gift: { name: "Rice cooker" },
    confirmed: false,
    soundEnabled: false,
  };
  async function show(p, compact = false, clock = Date.now()) {
    await page.setContent(
      `<style>${css}</style><body class="${compact ? "" : "projector"}">${compact ? '<div style="max-width:420px;margin:20px auto">' : ""}${stageHTML(p, compact, clock)}${compact ? "</div>" : ""}</body>`,
    );
    await page.addScriptTag({ content: icons.outputFiles[0].text });
  }
  await show({ ...base, endsAt: now }, false, now);
  assert.equal(
    await page
      .locator(".gift-reveal-title")
      .evaluate((el) => +getComputedStyle(el).opacity),
    0,
  );
  await page.waitForTimeout(2750);
  assert.equal(
    await page
      .locator(".gift-reveal-title")
      .evaluate((el) => +getComputedStyle(el).opacity),
    1,
  );
  assert.equal(await page.locator("img,.wheel-wrap").count(), 0);
  await page.screenshot({ path: "test-results/effects/gift.png" });
  const candidate = {
    ...base,
    phase: "candidate",
    winner: "Andi Pratama",
    endsAt: Date.now(),
  };
  await show(candidate);
  assert.equal(await page.locator(".confetti").count(), 0);
  await page.waitForTimeout(1000);
  assert.ok(
    (await page
      .locator(".winner-name")
      .evaluate((el) => +getComputedStyle(el).opacity)) > 0.9,
  );
  await page.screenshot({ path: "test-results/effects/candidate.png" });
  const confirmed = {
    ...candidate,
    phase: "confirmed",
    confirmed: true,
    celebration: { id: "c1", at: Date.now() },
  };
  await show(confirmed);
  await page.waitForTimeout(700);
  assert.equal(await page.locator(".confetti i").count(), 56);
  await page.screenshot({ path: "test-results/effects/confirmed.png" });
  await show({ ...base, endsAt: now - 10000 }, true);
  await page.screenshot({ path: "test-results/effects/compact.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await show({ ...base, endsAt: now - 10000 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({ path: "test-results/effects/mobile.png" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await show({ ...confirmed, celebration: { id: "c2", at: Date.now() } });
  assert.equal(
    await page
      .locator(".confetti")
      .evaluate((el) => getComputedStyle(el).display),
    "none",
  );
  await show({ ...base, endsAt: Date.now() });
  assert.equal(
    await page
      .locator(".gift-reveal-title")
      .evaluate((el) => +getComputedStyle(el).opacity),
    1,
  );
  const audio = await build({
    stdin: {
      contents:
        'import {ProjectorAudio} from "./src/audio.ts"; window.testAudio = new ProjectorAudio(() => {}); document.querySelector("button").onclick = async () => { await window.testAudio.unlock(); };',
      resolveDir: process.cwd(),
    },
    loader: { ".mp3": "dataurl", ".wav": "dataurl" },
    bundle: true,
    write: false,
    format: "iife",
  });
  await page.setContent("<button>Siapkan audio</button>");
  await page.addScriptTag({ content: audio.outputFiles[0].text });
  await page.locator("button").click();
  await page.waitForFunction(() => window.testAudio.ready);
  await page.evaluate((p) => {
    const now = Date.now();
    window.testAudio.update(
      { ...p, soundEnabled: true, celebration: { id: "audio-test", at: now } },
      now,
    );
    window.testAudio.update({ ...p, soundEnabled: false }, now + 10);
    window.testAudio.dispose();
  }, confirmed);
  await page.locator("button").click();
  await page.waitForFunction(() => window.testAudio.ready);
  await page.evaluate(() => window.testAudio.dispose());
  assert.deepEqual(errors, []);
  console.log(
    "PASS: gift opening, spotlight, confetti, compact/mobile layout, reduced motion and audio unlock/play/mute/reopen; no server.",
  );
} finally {
  await browser.close();
}
