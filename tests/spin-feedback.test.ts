import test from "node:test";
import assert from "node:assert/strict";
import { soundCue } from "../src/effects";
import { stageHTML } from "../src/stage";
import type { PublicState } from "../src/store";
const base: PublicState = {
  activePeopleCount: 2,
  winners: [],
  eventId: "e",
  revision: 1,
  title: "Event",
  year: "2026",
  status: "live",
  phase: "gift-spinning",
  roundId: "r",
  entries: [],
  duration: 5,
  endsAt: 15000,
  confirmed: false,
  soundEnabled: true,
};
test("spin audio covers the entire wheel duration, including the first instant", () => {
  for (const duration of [3, 5, 8, 10])
    for (const phase of ["gift-spinning", "name-spinning"] as const) {
      const p = { ...base, duration, phase, endsAt: 10000 + duration * 1000 };
      for (const elapsed of [0, 10, 500, duration * 1000 - 20]) {
        const cue = soundCue(p, 10000 + elapsed);
        assert.equal(
          cue?.kind,
          "drumroll",
          `${phase} ${duration}s at +${elapsed}ms must be audible`,
        );
        assert.equal(cue?.at, 10000);
        assert.equal(cue?.duration, (duration * 1000 - elapsed) / 1000);
      }
      assert.notEqual(soundCue(p, p.endsAt)?.kind, "drumroll");
    }
});
test("after stock shrinks all adjacent wheel segments remain visibly distinct including the wraparound", () => {
  for (const count of [6, 5, 4, 3, 2]) {
    const p = {
      ...base,
      phase: "idle" as const,
      entries: Array.from({ length: count }, (_, i) => ({
        id: String(i),
        label: `Hadiah ${i}`,
      })),
    };
    const html = stageHTML(p);
    const fills = [...html.matchAll(/<path[^>]*fill="([^"]+)"/g)].map(
      (m) => m[1],
    );
    assert.equal(fills.length, count);
    for (let i = 0; i < count; i++)
      assert.notEqual(
        fills[i],
        fills[(i + 1) % count],
        `${count} entries: segments ${i} and ${(i + 1) % count} must not merge`,
      );
  }
});

test("wheel coasts then progressively slows in the final 45%", async () => {
  const { spinProgress, spinSpeed } =
    await import("../src/spin-motion");
  assert.equal(spinProgress(0), 0);
  assert.ok(Math.abs(spinProgress(1) - 1) < 1e-12);
  assert.ok(Math.abs(spinSpeed(1)) < 1e-12);
  assert.equal(spinSpeed(0.2), spinSpeed(0.5));
  assert.ok(spinSpeed(0.65) > spinSpeed(0.8));
  assert.ok(spinSpeed(0.8) > spinSpeed(0.95));
});
