import test from "node:test";
import assert from "node:assert/strict";
import {
  applyAction,
  initialState,
  activePeople,
  remainingUnits,
  defaultBranding,
  parseBackup,
} from "../src/model";
import { publicState } from "../src/store";
import { stageHTML } from "../src/stage";
import { stageKey } from "../src/effects";
function seeded() {
  const s = initialState();
  s.date = "2026-11-05";
  s.people = [
    { id: "a", name: "A", joined: "2019-01-01", present: true },
    { id: "b", name: "B", joined: "2019-01-01", present: true },
    { id: "c", name: "C", joined: "2025-01-01", present: false },
  ];
  s.gifts = [{ id: "g", name: "TV", quantity: 2, minYears: 5 }];
  s.branding = { ...defaultBranding(), text: "N", name: "Neelo" };
  return applyAction(s, { type: "start" });
}
function candidate() {
  let s = applyAction(seeded(), { type: "spin-gift" }, 0, () => 0);
  s = applyAction(s, { type: "settle" }, 5000);
  s = applyAction(s, { type: "spin-name" }, 6000, () => 0);
  return applyAction(s, { type: "settle" }, 11000);
}
test("reset returns stock and excluded participants, preserves data/preferences and rotates session for archiving", () => {
  let s = applyAction(
    candidate(),
    { type: "absent", reason: "Tidak datang setelah panggilan" },
    12000,
  );
  s = applyAction(s, { type: "spin-name" }, 13000, () => 0);
  s = applyAction(s, { type: "settle" }, 18000);
  s = applyAction(s, { type: "confirm" }, 19000);
  const reset = applyAction(s, { type: "reset-draw" }, 20000);
  assert.notEqual(reset.id, s.id);
  assert.equal(reset.revision, s.revision + 1);
  assert.equal(reset.status, "setup");
  assert.equal(reset.round.phase, "idle");
  assert.equal(reset.awards.length, 0);
  assert.equal(reset.audit.length, 1);
  assert.equal(activePeople(reset).length, 2);
  assert.equal(reset.people[2].present, false);
  assert.equal(remainingUnits(reset).length, 2);
  assert.deepEqual(reset.gifts, s.gifts);
  assert.deepEqual(reset.branding, s.branding);
  assert.equal(reset.date, s.date);
  assert.equal(s.awards.length, 1);
  assert.doesNotThrow(() => parseBackup(JSON.stringify(reset)));
});
test("reset can safely discard an unfinished spin or candidate and start a fresh draw", () => {
  for (const s of [
    candidate(),
    applyAction(seeded(), { type: "spin-gift" }, 0, () => 0),
  ]) {
    const reset = applyAction(s, { type: "reset-draw" });
    const live = applyAction(reset, { type: "start" });
    assert.equal(live.round.phase, "idle");
    assert.equal(activePeople(live).length, 2);
    assert.equal(remainingUnits(live).length, 2);
  }
});
test("branding validates uploads and text, synchronizes to projector, and survives backup", () => {
  const s = seeded();
  const brand = {
    ...defaultBranding(),
    text: "N",
    name: "Neelo",
    subtitle: "Annual Meeting",
  };
  const next = applyAction(s, { type: "branding", branding: brand });
  const pub = publicState(next);
  assert.notEqual(stageKey(publicState(s)), stageKey(pub));
  assert.deepEqual(pub.branding, brand);
  assert.match(stageHTML({ ...pub, status: "setup" }), />N<\/span>/);
  assert.doesNotThrow(() => parseBackup(JSON.stringify(next)));
  assert.throws(() =>
    applyAction(s, { type: "branding", branding: { ...brand, mode: "logo" } }),
  );
  assert.throws(() =>
    applyAction(s, {
      type: "branding",
      branding: { ...brand, mode: "logo", logo: "javascript:alert(1)" },
    }),
  );
  assert.throws(() =>
    applyAction(s, {
      type: "branding",
      branding: { ...brand, text: "a".repeat(17) },
    }),
  );
  const logo = "data:image/png;base64,aGVsbG8=";
  const image = applyAction(s, {
    type: "branding",
    branding: { ...brand, mode: "logo", logo },
  });
  assert.match(
    stageHTML({ ...publicState(image), status: "finished" }),
    /<img/,
  );
  const old = initialState();
  delete old.branding;
  assert.equal(
    publicState(parseBackup(JSON.stringify(old))).branding?.text,
    "S",
  );
});
