import test from "node:test";
import assert from "node:assert/strict";
import {
  applyAction,
  initialState,
  parseBackup,
  remainingUnits,
  activePeople,
  type State,
} from "../src/model.ts";
import { publicState } from "../src/store.ts";
import {
  CELEBRATION_MS,
  SoundGate,
  soundCue,
  stageKey,
  stageScene,
} from "../src/effects.ts";
import { stageHTML } from "../src/stage.ts";

function session() {
  const s = initialState();
  s.date = "2026-11-05";
  s.people = [
    { id: "A", name: "Andi <Pratama>", joined: "2020-01-01", present: true },
    { id: "B", name: "Bunga", joined: "2025-01-01", present: true },
  ];
  s.gifts = [
    {
      id: "rice",
      name: "Rice cooker",
      quantity: 2,
      minYears: 0,
      photo: "data:image/png;base64,aGVsbG8=",
    },
  ];
  return applyAction(s, { type: "start" }, 1000);
}
function giftReady() {
  let s = applyAction(session(), { type: "spin-gift" }, 2000, () => 0);
  return applyAction(s, { type: "settle" }, 7000);
}
function candidate() {
  const s = applyAction(giftReady(), { type: "spin-name" }, 10000, () => 0);
  return applyAction(s, { type: "settle" }, 15000);
}
function confirmed() {
  return applyAction(candidate(), { type: "confirm" }, 18000);
}

test("gift gets a dedicated reveal; name wheel appears only after operator spins names", () => {
  const s = giftReady(),
    p = publicState(s),
    html = stageHTML(p, false, 7500);
  assert.equal(stageScene(p, 7500), "gift-reveal");
  assert.match(html, /present-box/);
  assert.match(html, /HADIAH PUTARAN INI/);
  assert.doesNotMatch(html, /wheel-wrap|<img|data:image/);
  const spinning = publicState(
    applyAction(s, { type: "spin-name" }, 10000, () => 0),
  );
  assert.equal(stageScene(spinning, 11000), "name-wheel");
  assert.match(stageHTML(spinning, false, 11000), /stage-prize-chip/);
  assert.match(stageHTML(spinning, false, 11000), /wheel-wrap/);
});
test("projector reveals persisted selections at spin deadline even before admin settles", () => {
  const p = publicState(
    applyAction(session(), { type: "spin-gift" }, 2000, () => 0),
  );
  assert.equal(stageScene(p, 6999), "gift-wheel");
  assert.equal(stageScene(p, 7000), "gift-reveal");
});
test("unconfirmed candidate has spotlight and invitation but never confetti or celebration", () => {
  const p = publicState(candidate()),
    html = stageHTML(p, false, 15500);
  assert.match(html, /is-spotlighting/);
  assert.match(html, /NAMA TERPILIH/);
  assert.match(html, /Silakan menuju panggung/);
  assert.match(html, /Andi &lt;Pratama&gt;/);
  assert.doesNotMatch(html, /class="confetti"|SELAMAT UNTUK|<img/);
  assert.equal(soundCue(p, 15500)?.kind, "name");
  assert.throws(
    () => applyAction(candidate(), { type: "celebrate" }, 16000),
    /Konfirmasikan/,
  );
});
test("replay changes only celebration metadata and revision, never invokes random selection", () => {
  const before = confirmed();
  const after = applyAction(before, { type: "celebrate" }, 24000, () => {
    throw new Error("Must never draw again");
  });
  assert.deepEqual(after.awards, before.awards);
  assert.deepEqual(after.people, before.people);
  assert.deepEqual(after.gifts, before.gifts);
  assert.deepEqual(after.audit, before.audit);
  assert.equal(after.round.awardId, before.round.awardId);
  assert.equal(after.round.personId, before.round.personId);
  assert.equal(remainingUnits(after).length, remainingUnits(before).length);
  assert.equal(activePeople(after).length, activePeople(before).length);
  assert.notEqual(after.round.celebration?.id, before.round.celebration?.id);
  assert.equal(after.round.celebration?.at, 24000);
  const p = publicState(after);
  assert.match(stageHTML(p, false, 24000), /class="confetti"/);
  assert.equal(soundCue(p, 24000)?.kind, "celebration");
  assert.doesNotMatch(
    stageHTML(p, false, 24000 + CELEBRATION_MS),
    /class="confetti"/,
  );
  assert.equal(soundCue(p, 30000), undefined);
});
test("cancelled or advanced award cannot be celebrated again", () => {
  const s = confirmed();
  const cancelled = applyAction(
    s,
    {
      type: "void",
      id: s.awards[0].id,
      reason: "Koreksi operator",
      exclude: false,
    },
    20000,
  );
  assert.throws(
    () => applyAction(cancelled, { type: "celebrate" }, 21000),
    /Konfirmasikan/,
  );
  assert.throws(
    () =>
      applyAction(
        applyAction(s, { type: "next" }, 20000),
        { type: "celebrate" },
        21000,
      ),
    /Konfirmasikan/,
  );
});
test("old backups remain compatible; new audio and effect fields round-trip", () => {
  const old = confirmed();
  delete old.soundEnabled;
  delete old.round.celebration;
  const restored = parseBackup(JSON.stringify(old));
  assert.equal(publicState(restored).soundEnabled, false);
  let s = applyAction(confirmed(), { type: "sound", enabled: true }, 20000);
  assert.deepEqual(
    parseBackup(JSON.stringify(s)),
    JSON.parse(JSON.stringify(s)),
  );
  (s as unknown as { soundEnabled: string }).soundEnabled = "yes";
  assert.throws(() => parseBackup(JSON.stringify(s)), /suara/);
  s = confirmed();
  s.round.celebration!.at = NaN;
  assert.throws(() => parseBackup(JSON.stringify(s)), /perayaan/);
});
test("audio disabled or locked suppresses cues without replaying them when enabled later", () => {
  const p = publicState(confirmed()),
    gate = new SoundGate();
  assert.equal(gate.take(p, true, 18000), undefined);
  p.soundEnabled = true;
  assert.equal(gate.take(p, true, 18100), undefined);
  const locked = new SoundGate();
  assert.equal(locked.take(p, false, 18000), undefined);
  assert.equal(locked.take(p, true, 18100), undefined);
});
test("one audible cue per event across duplicate snapshots and projector reload", () => {
  const p = publicState(confirmed());
  p.soundEnabled = true;
  const gate = new SoundGate();
  assert.equal(gate.take(p, true, 18000)?.kind, "celebration");
  assert.equal(gate.take(p, true, 18500), undefined);
  assert.equal(new SoundGate(gate.snapshot()).take(p, true, 18600), undefined);
  p.celebration = { id: "replay", at: 20000 };
  assert.equal(gate.take(p, true, 20000)?.kind, "celebration");
});
test("sound and MC timer changes do not restart stage animations", () => {
  const s = candidate(),
    before = stageKey(publicState(s), 15500);
  const sound = applyAction(s, { type: "sound", enabled: true }, 15600);
  const timer = applyAction(sound, { type: "call" }, 15700);
  assert.equal(stageKey(publicState(timer), 15800), before);
  assert.notEqual(stageKey(publicState(confirmed()), 18000), before);
});
test("late gift reload and absent redraw keep the gift visible without reopening the box", () => {
  assert.doesNotMatch(
    stageHTML(publicState(giftReady()), false, 15000),
    /is-revealing/,
  );
  const absent = applyAction(
    candidate(),
    { type: "absent", reason: "Tidak merespons panggilan" },
    17000,
  );
  assert.equal(stageScene(publicState(absent), 18000), "gift-reveal");
  assert.doesNotMatch(
    stageHTML(publicState(absent), false, 18000),
    /is-revealing|confetti/,
  );
});
