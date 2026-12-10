// Real Web Audio rendering + wheel geometry in Chromium, with no server.
import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import { spinProgress, wheelRotation } from "../src/spin-motion.ts";
import { stageHTML } from "../src/stage.ts";
const bundle = await build({
  stdin: {
    contents:
      'export {loadSoundSamples} from "./src/audio-samples.ts"; export {playSoundtrack} from "./src/soundtrack.ts"; export {ProjectorAudio} from "./src/audio.ts";',
    resolveDir: process.cwd(),
  },
  loader: { ".mp3": "dataurl", ".wav": "dataurl" },
  bundle: true,
  write: false,
  format: "iife",
  globalName: "spinTest",
});
const css =
  (await fs.readFile("src/styles.css", "utf8")) +
  (await fs.readFile("src/effects.css", "utf8"));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setContent("<button>Enable audio</button>");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const metrics = await page.evaluate(async () => {
    const metrics = [];
    for (const duration of [3, 5, 8, 10]) {
      const rate = 24000,
        context = new OfflineAudioContext(
          1,
          Math.ceil((duration + 0.2) * rate),
          rate,
        );
      const recordings = await spinTest.loadSoundSamples(context);
      context.createOscillator = () => {
        throw Error("Synth oscillator must not be used");
      };
      spinTest.playSoundtrack(
        context,
        {
          id: "roll",
          kind: "drumroll",
          at: 0,
          duration,
          elapsed: 0,
        },
        recordings,
      );
      const samples = (await context.startRendering()).getChannelData(0);
      const rms = (from, to) => {
        const part = samples.subarray(
          Math.floor(from * rate),
          Math.floor(to * rate),
        );
        return Math.sqrt(part.reduce((sum, v) => sum + v * v, 0) / part.length);
      };
      const blocks = [];
      for (let t = 0; t < duration - 0.099; t += 0.1)
        blocks.push(rms(t, t + 0.1));
      metrics.push({
        duration,
        first: rms(0, 0.1),
        minimum: Math.min(...blocks),
        last: rms(duration - 0.1, duration - 0.02),
        tail: rms(duration + 0.02, duration + 0.18),
        peak: samples.reduce((p, v) => Math.max(p, Math.abs(v)), 0),
      });
    }
    return metrics;
  });
  for (const m of metrics) {
    assert.ok(m.first > 0.005, `start silent: ${JSON.stringify(m)}`);
    // Clicks intentionally separate as the wheel slows; silence between them is expected.
    assert.ok(m.tail < 0.0001, `sound overrun: ${JSON.stringify(m)}`);
    assert.ok(m.peak < 1, `clipping: ${JSON.stringify(m)}`);
  }
  // Full recording, exactly one voice, original pitch and seek position for
  // both a fresh spin and an unmute near the end of every supported duration.
  const wholeTracks = await page.evaluate(async () => {
    const context = new OfflineAudioContext(1, 24000 * 11, 24000);
    const recordings = await spinTest.loadSoundSamples(context);
    const starts = [];
    const createSource = context.createBufferSource.bind(context);
    context.createBufferSource = () => {
      const source = createSource();
      const start = source.start.bind(source);
      source.start = (at, offset, length) => {
        starts.push({
          key: Object.entries(recordings).find(([, b]) => b === source.buffer)?.[0],
          trackDuration: source.buffer.duration,
          rate: source.playbackRate.value, offset, length,
        });
        start(at, offset, length);
      };
      return source;
    };
    for (const duration of [3, 5, 8, 10]) {
      for (const elapsed of [0, duration - 0.2]) {
        spinTest.playSoundtrack(context, {
          id: "full", kind: "drumroll", at: 0,
          duration: duration - elapsed, elapsed,
        }, recordings).stop();
      }
    }
    return starts;
  });
  assert.equal(wholeTracks.length, 8, "one full recording per playback");
  for (const [i, voice] of wholeTracks.entries()) {
    const duration = [3, 5, 8, 10][Math.floor(i / 2)];
    const elapsed = i % 2 ? duration - 0.2 : 0;
    assert.equal(voice.key, `spin${duration}`);
    assert.ok(Math.abs(voice.trackDuration - duration) < 0.03);
    assert.equal(voice.rate, 1, "pitch must be preserved");
    assert.equal(voice.offset, elapsed, "resume must seek into the same track");
    assert.ok(Math.abs(voice.length - (duration - elapsed)) < 0.03);
  }
  const previews = await page.evaluate(async () => {
    const out = [];
    for (const kind of ["drumroll", "gift", "name", "celebration"]) {
      const duration = kind === "drumroll" ? 5 : 11;
      const context = new OfflineAudioContext(
        1,
        Math.ceil((duration + 0.1) * 24000),
        24000,
      );
      const recordings = await spinTest.loadSoundSamples(context);
      const played = [];
      const createSource = context.createBufferSource.bind(context);
      context.createBufferSource = () => {
        const source = createSource(),
          start = source.start.bind(source);
        source.start = (...args) => {
          played.push(
            Object.entries(recordings).find(
              ([, buffer]) => buffer === source.buffer,
            )?.[0],
          );
          start(...args);
        };
        return source;
      };
      context.createOscillator = () => {
        throw Error("Synth oscillator must not be used");
      };
      const playback = spinTest.playSoundtrack(
        context,
        {
          id: kind,
          kind,
          at: 0,
          duration,
          elapsed: 0,
        },
        recordings,
      );
      const samples = (await context.startRendering()).getChannelData(0);
      out.push({
        kind,
        played,
        peak: samples.reduce((p, v) => Math.max(p, Math.abs(v)), 0),
        samples: Array.from(
          samples.subarray(0, Math.ceil((playback.end + 0.1) * 24000)),
        ),
      });
    }
    return out;
  });
  assert.deepEqual(previews[1].played, ["gift"]);
  assert.deepEqual(previews[2].played, ["name"]);
  assert.deepEqual(previews[3].played, ["celebration", "impact"]);
  assert.deepEqual(previews[0].played, ["spin5"]);
  previews.forEach((p) =>
    assert.ok(
      p.peak < 1 && p.peak > 0.1,
      `${p.kind}: clipped or silent reveal, peak ${p.peak}`,
    ),
  );
  await fs.mkdir("test-results/spin-feedback", { recursive: true });
  // Audition spin followed by gift, then the reference name cue and celebration.
  const samples = [
    ...previews[0].samples,
    ...new Array(Math.round(1.3 * 24000)).fill(0),
    ...previews[1].samples,
    ...new Array(Math.round(0.7 * 24000)).fill(0),
    ...previews[2].samples,
    ...new Array(Math.round(0.7 * 24000)).fill(0),
    ...previews[3].samples,
  ];
  const wav = Buffer.alloc(44 + samples.length * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(24000, 24);
  wav.writeUInt32LE(48000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) =>
    wav.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, v)) * 32767),
      44 + i * 2,
    ),
  );
  await fs.writeFile(
    "test-results/spin-feedback/preview-spin-ins-flow.wav",
    wav,
  );

  // Exercise the controller: begin immediately, don't restart on repeated frames,
  // mute immediately, resume the remaining spin and stop at its deadline.
  const result = await page.evaluate(() => {
    window.controller = new spinTest.ProjectorAudio(() => {});
    document.querySelector("button").onclick = () => window.controller.unlock();
  });
  await page.locator("button").click();
  await page.waitForFunction(() => window.controller.ready);
  await page.evaluate(() => {
    const p = {
      eventId: "e",
      roundId: "r",
      revision: 1,
      status: "live",
      phase: "gift-spinning",
      duration: 5,
      endsAt: Date.now() + 5000,
      soundEnabled: true,
      entries: [],
    };
    const c = window.controller;
    c.update(p, p.endsAt - 5000);
    if (!c.playback) throw Error("Missing audio at spin start");
    const first = c.playback;
    c.update(p, p.endsAt - 4900);
    if (c.playback !== first) throw Error("Repeated frame restarted audio");
    c.update({ ...p, soundEnabled: false }, p.endsAt - 4000);
    if (c.playback) throw Error("Mute failed");
    c.update(p, p.endsAt - 3000);
    if (!c.playback || c.playback === first) throw Error("Resume failed");
    const remaining = c.playback.end - c.context.currentTime;
    if (Math.abs(remaining - 3) > 0.05) throw Error("Resume out of sync");
    c.update(p, p.endsAt);
    if (c.playback) throw Error("Audio did not stop at spin deadline");
    c.dispose();
  });
  // Failed preload must keep audio unready and release output so retry works.
  await page.evaluate(() => {
    window.originalFetch = window.fetch;
    window.fetch = async () => {
      throw new Error("Simulated missing local asset");
    };
    window.retryAudio = new spinTest.ProjectorAudio(() => {});
    document.querySelector("button").onclick = async () => {
      try {
        await window.retryAudio.unlock();
      } catch (e) {
        window.preloadError = e.message;
      }
    };
  });
  await page.locator("button").click();
  await page.waitForFunction(() => window.preloadError);
  assert.equal(await page.evaluate(() => window.retryAudio.ready), false);
  await page.evaluate(() => {
    window.fetch = window.originalFetch;
  });
  await page.locator("button").click();
  await page.waitForFunction(() => window.retryAudio.ready);
  await page.evaluate(() => window.retryAudio.dispose());
  await fs.mkdir("test-results/spin-feedback", { recursive: true });
  const base = {
    eventId: "e",
    roundId: "r",
    revision: 1,
    status: "live",
    phase: "idle",
    title: "Annual Meeting",
    year: "2026",
    duration: 5,
    confirmed: false,
    entries: [],
  };
  for (const n of [5, 2, 1]) {
    const entries = Array.from({ length: n }, (_, i) => ({
      id: String(i),
      label: [
        "Blender",
        "Rice cooker",
        "Smart TV 43″",
        "Robot vacuum",
        "Tablet",
      ][i],
    }));
    await page.setContent(
      `<style>${css}</style><body class="projector">${stageHTML({ ...base, entries })}</body>`,
    );
    assert.equal(await page.locator(".wheel-rotor text").count(), n);
    const colors = await page
      .locator(".wheel-rotor path")
      .evaluateAll((paths) => paths.map((p) => p.getAttribute("fill")));
    if (n > 1)
      for (let i = 0; i < n; i++)
        assert.notEqual(colors[i], colors[(i + 1) % n]);
    await page.screenshot({
      path: `test-results/spin-feedback/wheel-${n}.png`,
    });
  }
  const longLabels = ["Voucher Belanja Sponsor A", "Voucher Belanja Sponsor B"];
  for (const n of [2, 25]) {
    const entries = Array.from({ length: n }, (_, i) => ({
      id: String(i),
      label: longLabels[i] ?? `Hadiah ${i + 1}`,
    }));
    await page.setContent(`<style>${css}</style>${stageHTML({ ...base, entries })}`);
    const legend = page.getByRole("list", { name: "Jenis hadiah dalam wheel" });
    assert.equal(await legend.getByRole("listitem").count(), n);
    assert.equal(await legend.getByRole("listitem").nth(1).textContent(), `2. ${longLabels[1]}`);
    assert.equal(await page.locator(".wheel-rotor text").nth(1).evaluate((text) => text.lastChild.textContent), "2");
    assert.equal(await page.locator(".wheel-rotor text").count(), n);
  }
  const spinStart = Date.now();
  const spinState = {
    ...base,
    phase: "gift-spinning",
    duration: 5,
    endsAt: spinStart + 5000,
    entries: [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
    ],
    targetId: "b",
  };
  await page.setContent(
    `<style>${css}</style><body>${stageHTML(spinState, false, spinStart)}</body>`,
  );
  for (const p of [0.1, 0.55, 0.75, 0.9, 0.99, 1]) {
    const matrix = await page.locator(".wheel-rotor").evaluate((el, p) => {
      const a = el.getAnimations()[0];
      a.pause();
      a.currentTime = p * 5000;
      const matrix = new DOMMatrix(getComputedStyle(el).transform);
      return { a: matrix.a, b: matrix.b };
    }, p);
    const angle =
      (spinProgress(p) *
        wheelRotation(spinState.entries, spinState.targetId) *
        Math.PI) /
      180;
    assert.ok(
      Math.abs(matrix.a - Math.cos(angle)) < 0.001 &&
        Math.abs(matrix.b - Math.sin(angle)) < 0.001,
      `CSS and audio travel disagree at ${p}`,
    );
  }
  // Verify the actual projector's transitions are driven by animation frames,
  // not the 500ms IndexedDB polling fallback. Requests are fulfilled in memory.
  const appBundle = await build({
    entryPoints: ["src/main.ts"],
    bundle: true,
    write: false,
    format: "iife",
    loader: { ".css": "empty", ".mp3": "dataurl", ".wav": "dataurl" },
    define: { "import.meta.env": JSON.stringify({ PROD: false }) },
  });
  const context = await browser.newContext();
  await context.route("**/*", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: route.request().url().endsWith("/seed")
        ? "<body></body>"
        : `<style>${css}</style><div id="app"></div><script>${appBundle.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script>`,
    }),
  );
  await context.addInitScript(() => {
    const Native = window.AudioContext;
    window.firstAudioAt = 0;
    window.AudioContext = class extends Native {
      createBufferSource() {
        const oscillator = super.createBufferSource(),
          start = oscillator.start.bind(oscillator);
        oscillator.start = (...args) => {
          window.firstAudioAt ||= Date.now();
          start(...args);
        };
        return oscillator;
      }
    };
  });
  const projector = await context.newPage();
  projector.on("pageerror", (e) => errors.push(e.message));
  await projector.goto("https://spin.test/seed");
  const pub = {
    ...base,
    soundEnabled: true,
    entries: [{ id: "gift", label: "TV" }],
  };
  await projector.evaluate(
    (p) =>
      new Promise((resolve) => {
        const r = indexedDB.open("spin-annual-meeting-v1", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("documents");
        r.onsuccess = () => {
          const tx = r.result.transaction("documents", "readwrite");
          tx.objectStore("documents").put(p, "public");
          tx.oncomplete = () => {
            r.result.close();
            resolve();
          };
        };
      }),
    pub,
  );
  await projector.goto("https://spin.test/projector");
  await projector.getByRole("button", { name: "Siapkan audio" }).click();
  await projector.waitForFunction(
    () => document.querySelector("#enable-projector-audio").hidden,
  );
  await projector.evaluate(() => {
    window.spinVisibleAt = 0;
    window.revealAt = 0;
    new MutationObserver(() => {
      if (document.querySelector(".is-spinning"))
        window.spinVisibleAt ||= Date.now();
      if (document.querySelector(".scene-gift-reveal"))
        window.revealAt ||= Date.now();
    }).observe(document.querySelector("#app"), {
      childList: true,
      subtree: true,
    });
  });
  const end = await projector.evaluate(
    (p) =>
      new Promise((resolve) => {
        const endsAt = Date.now() + 1275;
        const r = indexedDB.open("spin-annual-meeting-v1", 1);
        r.onsuccess = () => {
          const tx = r.result.transaction("documents", "readwrite");
          tx.objectStore("documents").put(
            {
              ...p,
              phase: "gift-spinning",
              targetId: "gift",
              revision: 2,
              endsAt,
            },
            "public",
          );
          tx.oncomplete = () => {
            const c = new BroadcastChannel("spin-annual-meeting-sync-v1");
            c.postMessage({ type: "changed" });
            c.close();
            r.result.close();
            resolve(endsAt);
          };
        };
      }),
    pub,
  );
  await projector.waitForFunction(() => window.revealAt > 0);
  const timing = await projector.evaluate(() => ({
    audio: window.firstAudioAt,
    spin: window.spinVisibleAt,
    reveal: window.revealAt,
  }));
  assert.ok(timing.audio > 0 && timing.spin > 0);
  assert.ok(
    Math.abs(timing.audio - timing.spin) < 100,
    `audio/visual onset mismatch: ${JSON.stringify(timing)}`,
  );
  assert.ok(
    timing.reveal >= end && timing.reveal - end < 100,
    `projector waited for polling: ${timing.reveal - end}ms`,
  );
  await context.close();
  console.log(
    `PASS: actual projector audio/visual onset delta ${Math.abs(timing.audio - timing.spin)}ms; reveal ${timing.reveal - end}ms after deadline.`,
  );

  assert.deepEqual(errors, []);
  console.log(
    "PASS: audio starts immediately, complete recordings cover all 3/5/8/10-second spins, stops on deadline, no clipping, mute/resume, wheel 5/2/1. No server.",
  );
  console.log(JSON.stringify(metrics));
} finally {
  await browser.close();
}
