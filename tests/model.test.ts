import test from "node:test";
import assert from "node:assert/strict";
import {
  activeAwards,
  activePeople,
  applyAction,
  eligibility,
  initialState,
  parseBackup,
  preflight,
  remainingUnits,
  yearsAt,
  type Action,
  type State,
} from "../src/model.ts";
import { publicState } from "../src/store.ts";
import { wheelRotation } from "../src/spin-motion.ts";
function fixture(): State {
  return {
    ...initialState(),
    date: "2026-11-05",
    duration: 3,
    people: [
      { id: "A", name: "Senior A", joined: "2020-01-01", present: true },
      { id: "B", name: "Senior B", joined: "2021-11-05", present: true },
      { id: "C", name: "Senior C", joined: "2021-01-01", present: true },
      { id: "D", name: "Mid D", joined: "2023-11-05", present: true },
      { id: "E", name: "New E", joined: "2026-01-01", present: true },
    ],
    gifts: [
      {
        id: "common",
        name: "Rice cooker",
        quantity: 1,
        minYears: 0,
        photo: "",
      },
      { id: "senior", name: "TV", quantity: 3, minYears: 5, photo: "" },
    ],
  };
}
let now = 1_800_000_000_000;
function act(s: State, action: Action, index = 0) {
  now += 4000;
  return applyAction(s, action, now, () => index);
}
function start() {
  return act(fixture(), { type: "start" });
}
function selectGift(s: State, index = 0) {
  return act(act(s, { type: "spin-gift" }, index), { type: "settle" });
}
function candidate(s: State, index = 0) {
  return act(act(s, { type: "spin-name" }, index), { type: "settle" });
}
function award(s: State, giftIndex = 0, personIndex = 0) {
  return act(candidate(selectGift(s, giftIndex), personIndex), {
    type: "confirm",
  });
}

test("tenure boundaries are exact calendar dates, without rounding", () => {
  assert.equal(yearsAt("2023-11-05", "2026-11-05"), 3);
  assert.equal(yearsAt("2023-11-06", "2026-11-05"), 2);
  assert.equal(yearsAt("2021-11-05", "2026-11-05"), 5);
  assert.equal(yearsAt("2021-11-06", "2026-11-05"), 4);
  assert.equal(yearsAt("2024-02-29", "2025-02-28"), 0);
  assert.equal(yearsAt("2024-02-29", "2025-03-01"), 1);
});
test("all gift units participate equally; repeated gifts remain distinct", () => {
  const s = start(),
    units = remainingUnits(s);
  assert.equal(units.length, 4);
  assert.deepEqual(
    units.map((u) => u.unitId),
    ["common:1", "senior:1", "senior:2", "senior:3"],
  );
  for (let i = 0; i < units.length; i++)
    assert.equal(selectGift(s, i).round.unit?.unitId, units[i].unitId);
});
test("grand prizes wait for all regular units, then keep per-unit odds and tenure fallback", () => {
  const setup = fixture();
  setup.people = setup.people.filter(({ id }) => ["A", "D", "E"].includes(id));
  setup.gifts = [
    { id: "grand", name: "TV", quantity: 2, minYears: 5, grandPrize: true },
    { id: "regular", name: "Rice cooker", quantity: 1, minYears: 3 },
    { id: "voucher", name: "Voucher", quantity: 1, minYears: 0, grandPrize: true },
  ];
  const live = act(setup, { type: "start" });
  const early = applyAction(live, { type: "spin-gift" }, now, (choices) => {
    assert.equal(choices, 1);
    return 0;
  });
  assert.equal(early.round.unit?.unitId, "regular:1");
  for (const state of [live, early])
    assert.deepEqual(publicState(state).entries, [{ id: "0", label: "Rice cooker" }]);

  const ready = act(early, { type: "settle" });
  assert.equal(eligibility(ready, ready.round.unit!).effectiveMin, 3);
  const confirmed = act(candidate(ready), { type: "confirm" });
  assert.equal(confirmed.awards[0].personId, "A");
  const finale = act(confirmed, { type: "next" });
  const labels = ["TV", "Voucher"];
  assert.deepEqual(publicState(finale).entries.map(({ label }) => label), labels);
  for (const [index, unitId] of ["grand:1", "grand:2", "voucher:1"].entries()) {
    const spinning = applyAction(finale, { type: "spin-gift" }, now, (choices) => {
      assert.equal(choices, 3);
      return index;
    });
    assert.equal(spinning.round.unit?.unitId, unitId);
    const projected = publicState(spinning);
    assert.equal(projected.entries.find(({ id }) => id === projected.targetId)?.label, labels[index < 2 ? 0 : 1]);
    assert.ok(!JSON.stringify(projected).includes('"grandPrize"'));
  }
  const grand = selectGift(finale, 1);
  assert.ok(eligibility(grand, grand.round.unit!).fallback);
  assert.equal(candidate(grand, 1).round.personId, "E");
  assert.equal(parseBackup(JSON.stringify(grand)).round.unit?.grandPrize, true);
});
test("readiness warns how many grand prizes could remain and the warning clears with enough participants", () => {
  const setup = fixture();
  setup.gifts[0].quantity = 4;
  setup.gifts[1].grandPrize = true;
  assert.match(preflight(setup).stockWarning ?? "", /2 unit hadiah utama bisa tidak terbagi/);
  setup.gifts[0].quantity = 2;
  assert.equal(preflight(setup).stockWarning, undefined);
});
test("live grand prize corrections require a reason, affect the next draw, and preserve the confirmed prize", () => {
  const live = start();
  const gift = { ...live.gifts[0], grandPrize: true };
  const correction = { type: "gift", gift, reason: "Simpan untuk undian akhir" } as const;
  assert.throws(() => act(live, { type: "gift", gift }), /alasan/);
  const waiting = candidate(selectGift(live));
  assert.throws(() => act(waiting, correction), /Selesaikan putaran/);
  const confirmed = act(waiting, { type: "confirm" });
  const edited = act(confirmed, correction);
  assert.match(edited.audit.at(-1)!.detail, /→ .*utama/);
  assert.equal(edited.audit.at(-1)?.reason, correction.reason);
  assert.deepEqual(edited.awards, confirmed.awards);
  assert.equal(edited.round.unit?.grandPrize, undefined);
  assert.equal(parseBackup(JSON.stringify(edited)).gifts[0].grandPrize, true);

  const editedBeforeSpin = act(live, correction);
  assert.equal(selectGift(editedBeforeSpin).round.unit?.id, "senior");
  const unmarked = act(editedBeforeSpin, { ...correction, gift: { ...gift, grandPrize: false } });
  assert.equal(selectGift(unmarked).round.unit?.id, gift.id);
});
test("five units give one gift type five chances while its wheel still has one slice", () => {
  const setup = fixture();
  setup.gifts[1].quantity = 5;
  const live = act(setup, { type: "start" });
  const picked: string[] = [];
  for (let index = 0; index < 6; index++) {
    const spinning = applyAction(live, { type: "spin-gift" }, now, (choices) => {
      assert.equal(choices, 6);
      return index;
    });
    const { entries, targetId } = publicState(spinning);
    assert.deepEqual(entries.map(({ label }) => label), ["Rice cooker", "TV"]);
    const rotation = wheelRotation(entries, targetId) % 360;
    assert.equal(rotation, index === 0 ? 270 : 90);
    picked.push(spinning.round.unit!.unitId);
  }
  assert.deepEqual(picked, ["common:1", "senior:1", "senior:2", "senior:3", "senior:4", "senior:5"]);

  const next = act(award(live), { type: "next" });
  assert.deepEqual(publicState(next).entries, [{ id: "0", label: "TV" }]);
});
test("senior winning common gift leaves restricted surplus that becomes general only when group empty", () => {
  let s = award(start());
  assert.equal(s.awards[0].personId, "A");
  s = act(s, { type: "next" });
  s = selectGift(s);
  assert.equal(eligibility(s, s.round.unit!).people.length, 2);
  assert.equal(eligibility(s, s.round.unit!).fallback, false);
  s = act(candidate(s), { type: "confirm" });
  s = act(s, { type: "next" });
  s = award(s);
  s = act(s, { type: "next" });
  s = selectGift(s);
  const eligible = eligibility(s, s.round.unit!);
  assert.equal(eligible.effectiveMin, 0);
  assert.deepEqual(
    eligible.people.map((p) => p.id),
    ["D", "E"],
  );
  s = act(candidate(s, 1), { type: "confirm" });
  assert.equal(s.awards.at(-1)?.personId, "E");
  s = act(s, { type: "next" });
  assert.equal(s.status, "finished");
  assert.equal(activePeople(s).length, 1);
});
test("five-year employees are eligible for three-year gifts", () => {
  const s = start();
  const unit = { ...s.gifts[0], minYears: 3 as const, unitId: "example" };
  assert.deepEqual(
    eligibility(s, unit).people.map((p) => p.id),
    ["A", "B", "C", "D"],
  );
});
test("empty five-year category falls directly to general, not to three-year group", () => {
  const s = start();
  s.people = s.people.filter((p) => ["D", "E"].includes(p.id));
  assert.deepEqual(
    eligibility(s, { ...s.gifts[1], unitId: "senior:1" }).people.map(
      (p) => p.id,
    ),
    ["D", "E"],
  );
});
test("absent candidate consumes no unit, removes person, and re-evaluates fallback for same gift", () => {
  let s = start();
  s.people = [s.people[0], s.people[4]];
  s = candidate(selectGift(s, 1));
  const unit = s.round.unit?.unitId;
  s = act(s, {
    type: "absent",
    reason: "Tidak merespons tiga kali panggilan.",
  });
  assert.equal(remainingUnits(s).length, 4);
  assert.equal(s.round.unit?.unitId, unit);
  assert.equal(s.round.phase, "gift-ready");
  assert.equal(eligibility(s, s.round.unit!).fallback, true);
  s = candidate(s);
  assert.equal(s.round.personId, "E");
});
test("confirm once only; duplicate actions cannot double-award or consume extra stock", () => {
  const s = award(start());
  assert.throws(() => act(s, { type: "confirm" }), /kandidat/);
  assert.equal(activeAwards(s).length, 1);
  assert.equal(remainingUnits(s).length, 3);
  assert.equal(activePeople(s).length, 4);
});
test("spins cannot be settled early, reselected, or modified while in progress", () => {
  const s = act(start(), { type: "spin-gift" });
  assert.throws(
    () => applyAction(s, { type: "settle" }, s.round.spinEndsAt! - 1),
    /berlangsung/,
  );
  assert.throws(() => act(s, { type: "spin-gift" }), /belum selesai/);
  assert.throws(
    () =>
      act(s, {
        type: "people",
        rows: [s.people[0]],
        reason: "Koreksi tanggal",
      }),
    /Selesaikan/,
  );
  const restored = parseBackup(JSON.stringify(s));
  assert.equal(restored.round.unit?.unitId, s.round.unit?.unitId);
  assert.equal(
    act(restored, { type: "settle" }).round.unit?.unitId,
    s.round.unit?.unitId,
  );
});
test("cancelling an award returns its unit and restores eligibility according to exclusion choice", () => {
  let s = award(start());
  const id = s.awards[0].id;
  s = act(s, {
    type: "void",
    id,
    reason: "Salah konfirmasi oleh operator",
    exclude: false,
  });
  assert.equal(activeAwards(s).length, 0);
  assert.equal(remainingUnits(s).length, 4);
  assert.equal(activePeople(s).length, 5);
  assert.equal(s.awards[0].voidReason, "Salah konfirmasi oleh operator");
  assert.throws(
    () =>
      act(s, { type: "void", id, reason: "Dibatalkan lagi", exclude: false }),
    /sudah dibatalkan/,
  );
  s = award(s);
  s = act(s, {
    type: "void",
    id: s.awards.at(-1)!.id,
    reason: "Peserta sudah pulang",
    exclude: true,
  });
  assert.equal(activePeople(s).length, 4);
});
test("all candidates absent stops gracefully with unconsumed inventory", () => {
  let s = start();
  s.people = [s.people[0]];
  s = candidate(selectGift(s));
  s = act(s, { type: "absent", reason: "Peserta tidak merespons" });
  assert.equal(s.status, "finished");
  assert.equal(remainingUnits(s).length, 4);
});
test("date, participant uniqueness, attendance and quantity validated before start", () => {
  let s = fixture();
  s.people.push({ ...s.people[0] });
  assert.ok(preflight(s).errors.some((e) => e.includes("duplikat")));
  s = fixture();
  s.people[0].joined = "2026-02-30";
  assert.ok(preflight(s).errors.length);
  s = fixture();
  s.people[0].joined = "2027-01-01";
  assert.ok(preflight(s).errors.length);
  s = fixture();
  s.people.forEach((p) => (p.present = false));
  assert.ok(preflight(s).errors.some((e) => e.includes("hadir")));
  s = fixture();
  s.gifts[0].quantity = 1.5;
  assert.ok(preflight(s).errors.length);
});
test("live corrections require reasons and cannot add participants or reduce stock", () => {
  const s = start();
  assert.throws(
    () => act(s, { type: "people", rows: [s.people[0]] }),
    /alasan/,
  );
  assert.throws(
    () =>
      act(s, {
        type: "people",
        rows: [{ ...s.people[0], id: "NEW" }],
        reason: "Tambahkan peserta",
      }),
    /Peserta baru/,
  );
  assert.throws(
    () =>
      act(s, {
        type: "gift",
        gift: { ...s.gifts[1], quantity: 2 },
        reason: "Kurangi stok hadiah",
      }),
    /Jumlah unit/,
  );
  const corrected = act(s, {
    type: "people",
    rows: [{ ...s.people[0], name: "Nama baru" }],
    reason: "Memperbaiki salah ketik",
  });
  assert.equal(corrected.people[0].name, "Nama baru");
  assert.equal(corrected.audit.at(-1)?.reason, "Memperbaiki salah ketik");
});
test("adding stock after confirmation preserves awarded unit IDs and restores from backup", () => {
  const confirmed = award(start(), 3);
  const stock = { ...confirmed.gifts[1], quantity: 5 };
  const added = act(confirmed, { type: "gift", gift: stock, reason: "Tambahan dua unit dari sponsor" });
  assert.equal(added.awards[0].unitId, "senior:3");
  assert.deepEqual(added.round.unit, confirmed.round.unit);
  assert.deepEqual(remainingUnits(added).map(({ unitId }) => unitId), ["common:1", "senior:1", "senior:2", "senior:4", "senior:5"]);
  assert.match(added.audit.at(-1)!.detail, /3 unit.*5 unit/);
  assert.equal(added.audit.at(-1)!.reason, "Tambahan dua unit dari sponsor");
  const restored = parseBackup(JSON.stringify(added));
  assert.deepEqual(restored.gifts, added.gifts);
  assert.deepEqual(restored.awards, confirmed.awards);
  assert.deepEqual(restored.round.unit, confirmed.round.unit);
  assert.throws(
    () => act(added, { type: "gift", gift: { ...stock, quantity: 2 }, reason: "Stok dikoreksi" }),
    /Jumlah unit/,
  );
});
test("a new gift requires a reason and a quiet round, and can reopen a sold-out event", () => {
  const gift = { id: "sponsor", name: "Voucher sponsor", quantity: 2, minYears: 0 as const };
  const add = { type: "gift", gift, reason: "Hadiah dari sponsor" } as const;
  const setup = fixture();
  setup.gifts = setup.gifts.slice(0, 1);
  const live = act(setup, { type: "start" });
  assert.throws(() => act(live, { type: "gift", gift }), /alasan/);
  for (const pending of [act(live, { type: "spin-gift" }), selectGift(live), candidate(selectGift(live))]) {
    assert.throws(() => act(pending, add), /Selesaikan putaran/);
    assert.throws(() => act(pending, { ...add, gift: { ...live.gifts[0], quantity: 2 } }), /Selesaikan putaran/);
  }
  const finished = act(award(live), { type: "next" });
  assert.equal(finished.status, "finished");
  const reopened = act(finished, add);
  assert.equal(reopened.status, "live");
  assert.equal(reopened.audit.at(-1)?.reason, add.reason);
  assert.deepEqual(publicState(reopened).entries, [{ id: "0", label: gift.name }]);
  assert.deepEqual(parseBackup(JSON.stringify(reopened)), reopened);

  const single = act({ ...setup, people: setup.people.slice(0, 1) }, { type: "start" });
  const noParticipants = act(award(single), { type: "next" });
  assert.equal(act(noParticipants, add).status, "finished");
});
test("public projector state contains neither tenure nor categories nor audit nor eligible list", () => {
  const s = candidate(selectGift(start(), 1));
  const publicJson = JSON.stringify(publicState(s));
  for (const key of [
    "joined",
    "minYears",
    "eligibleIds",
    "effectiveMin",
    "audit",
    "inactiveReason",
  ])
    assert.ok(!publicJson.includes('"' + key + '"'));
  assert.equal(publicState(s).entries.length, 5);
});
test("backup rejects duplicate awards and impossible candidate references", () => {
  const s = award(start());
  s.awards.push({ ...s.awards[0], id: uidForTest() });
  assert.throws(() => parseBackup(JSON.stringify(s)), /ganda/);
  const pending = candidate(selectGift(start()));
  pending.round.personId = "MISSING";
  assert.throws(() => parseBackup(JSON.stringify(pending)), /Kandidat/);
});
function uidForTest() {
  return crypto.randomUUID();
}
test("attendance correction ends an idle event when no active participants remain", () => {
  const s = start();
  const corrected = act(s, { type: "people", rows: s.people.map(p => ({ ...p, present: false })), reason: "Daftar hadir dikoreksi panitia" });
  assert.equal(corrected.status, "finished");
  assert.equal(remainingUnits(corrected).length, 4);
});
test("correction after confirmation preserves historical award and remains restorable", () => {
  let s = award(start());
  const before = structuredClone(s.awards[0]);
  s = act(s, {
    type: "gift",
    gift: { ...s.gifts[0], name: "Nama hadiah dikoreksi", minYears: 3 },
    reason: "Koreksi nama dan kategori",
  });
  s = act(s, {
    type: "people",
    rows: [{ ...s.people[0], name: "Nama baru", joined: "2025-01-01" }],
    reason: "Tanggal bergabung dikoreksi",
  });
  assert.deepEqual(s.awards[0], before);
  assert.doesNotThrow(() => parseBackup(JSON.stringify(s)));
});
test("random complete sessions preserve one prize per person and no double-used units", () => {
  for (let trial = 0; trial < 30; trial++) {
    let s = start();
    let guard = 0;
    while (s.status === "live") {
      assert.ok(++guard < 10);
      s = selectGift(s, Math.floor(Math.random() * remainingUnits(s).length));
      s = candidate(
        s,
        Math.floor(Math.random() * eligibility(s, s.round.unit!).people.length),
      );
      s = act(s, { type: "confirm" });
      s = act(s, { type: "next" });
    }
    assert.equal(
      new Set(activeAwards(s).map((a) => a.personId)).size,
      activeAwards(s).length,
    );
    assert.equal(
      new Set(activeAwards(s).map((a) => a.unitId)).size,
      activeAwards(s).length,
    );
    assert.equal(remainingUnits(s).length + activeAwards(s).length, 4);
    parseBackup(JSON.stringify(s));
  }
});

test("recap can be toggled between rounds and closes when a draw resumes", () => {
  const open = { type: "recap", open: true } as const;
  assert.throws(() => act(fixture(), open), /antara putaran/);

  const idle = act(start(), open);
  assert.equal(idle.recapOpen, true);
  assert.equal(parseBackup(JSON.stringify(idle)).recapOpen, true);
  assert.equal(act(idle, { type: "recap", open: false }).recapOpen, false);

  const giftSpin = act(idle, { type: "spin-gift" });
  assert.ok(!giftSpin.recapOpen);
  const gift = act(giftSpin, { type: "settle" });
  const nameSpin = act(gift, { type: "spin-name" });
  const pending = act(nameSpin, { type: "settle" });
  for (const state of [giftSpin, gift, nameSpin, pending]) {
    assert.throws(() => act(state, open), /antara putaran/);
  }

  const confirmed = act(act(pending, { type: "confirm" }), open);
  assert.equal(confirmed.recapOpen, true);
  assert.ok(!act(confirmed, { type: "next" }).recapOpen);
  assert.ok(!act(confirmed, { type: "reset-draw" }).recapOpen);
});

test("public recap lists only valid winners and gifts in confirmation order", () => {
  let s = award(start());
  s = award(act(s, { type: "next" }));
  s = award(act(s, { type: "next" }));
  s = act(s, {
    type: "void",
    id: s.awards[1].id,
    reason: "Konfirmasi pemenang kedua dibatalkan",
    exclude: false,
  });
  const projected = publicState(act(s, { type: "recap", open: true }));
  assert.equal(projected.recapOpen, true);
  assert.deepEqual(projected.winners, [
    { personName: "Senior A", giftName: "Rice cooker" },
    { personName: "Senior C", giftName: "TV" },
  ]);
  const json = JSON.stringify(projected);
  for (const key of ["personId", "unitId", "voidedAt", "voidReason", "joined", "minYears"])
    assert.ok(!json.includes(`"${key}"`));
  for (const person of s.people)
    assert.ok(!json.includes(`"${person.id}"`));
});

test("public wheels select the correct entry using positions without private IDs", () => {
  const giftSpin = act(start(), { type: "spin-gift" }, 1);
  const nameSpin = act(act(giftSpin, { type: "settle" }), { type: "spin-name" }, 1);
  for (const [round, label] of [[giftSpin, "TV"], [nameSpin, "Senior B"]] as const) {
    const projected = publicState(round);
    assert.equal(projected.entries.find((entry) => entry.id === projected.targetId)?.label, label);
    assert.notEqual(projected.targetId, round.round.personId ?? round.round.unit?.unitId);
  }
});

test("reactivating a participant from an older backup requires a reason and reopens the event if a gift remains", () => {
  const setup = fixture();
  setup.people = setup.people.slice(0, 1);
  const single = act(setup, { type: "start" });
  const finished = act(single, { type: "deactivate", id: "A", reason: "Salah pilih status" });
  assert.equal(finished.status, "finished");
  const restored = parseBackup(JSON.stringify(finished));
  assert.throws(() => act(restored, { type: "reactivate", id: "A", reason: "    " }), /alasan/);
  const corrected = act(restored, {
    type: "reactivate",
    id: "A",
    reason: "  Peserta masih di lokasi  ",
  });
  assert.equal(corrected.status, "live");
  assert.equal(corrected.round.phase, "idle");
  assert.deepEqual(activePeople(corrected).map((p) => p.id), ["A"]);
  assert.deepEqual(corrected.awards, finished.awards);
  assert.equal(remainingUnits(corrected).length, remainingUnits(finished).length);
  assert.equal(corrected.audit.at(-1)?.type, "Peserta diaktifkan kembali");
  assert.equal(corrected.audit.at(-1)?.reason, "Peserta masih di lokasi");
  assert.match(corrected.audit.at(-1)?.detail ?? "", /Senior A \(A\)/);
});

test("a candidate excluded as absent can be reactivated only between rounds", () => {
  const ready = selectGift(start());
  const pending = candidate(ready);
  const excluded = act(pending, { type: "absent", reason: "Panggilan terlewat" });
  const reactivate = { type: "reactivate", id: "A", reason: "Peserta sudah ditemukan" } as const;
  const drawing = act(excluded, { type: "spin-name" });
  for (const phase of [excluded, drawing, act(drawing, { type: "settle" })]) {
    assert.throws(() => act(phase, reactivate), /Selesaikan putaran/);
  }
  const awarded = act(act(drawing, { type: "settle" }), { type: "confirm" });
  const corrected = act(awarded, reactivate);
  assert.equal(corrected.round.phase, "confirmed");
  assert.deepEqual(corrected.awards, awarded.awards);
  assert.ok(activePeople(corrected).some((p) => p.id === "A"));
});

test("reactivating with no prizes left keeps the event finished", () => {
  const setup = fixture();
  setup.gifts = setup.gifts.slice(0, 1);
  const live = act(act(setup, { type: "start" }), {
    type: "deactivate",
    id: "B",
    reason: "Salah pilih status",
  });
  const finished = act(award(live), { type: "next" });
  const corrected = act(finished, {
    type: "reactivate",
    id: "B",
    reason: "Peserta datang kembali",
  });
  assert.equal(corrected.status, "finished");
  assert.deepEqual(corrected.awards, finished.awards);
  assert.equal(corrected.people.find((p) => p.id === "B")?.inactiveReason, undefined);
});

test("attendance is immediate in setup and audited with a reason after an event starts", () => {
  const absent = { type: "attendance", id: "A", present: false } as const;
  const prepared = act(fixture(), absent);
  assert.equal(prepared.people[0].present, false);
  assert.equal(prepared.audit.length, 0);
  const live = act(prepared, { type: "start" });
  const present = { ...absent, present: true } as const;
  assert.throws(() => act(live, present), /alasan/);
  const checkedIn = act(live, { ...present, reason: "  Peserta sudah check-in  " });
  assert.ok(activePeople(checkedIn).some((p) => p.id === "A"));
  assert.equal(checkedIn.audit.at(-1)?.type, "Perubahan kehadiran");
  assert.equal(checkedIn.audit.at(-1)?.reason, "Peserta sudah check-in");
  assert.match(checkedIn.audit.at(-1)?.detail ?? "", /Senior A \(A\).*Tidak hadir → Hadir/);
});

test("attendance cannot change during an active round or for winners and inactive participants", () => {
  const update = { type: "attendance", id: "A", present: false, reason: "Koreksi daftar hadir" } as const;
  const live = start();
  const spinning = act(live, { type: "spin-gift" });
  const ready = act(spinning, { type: "settle" });
  const selectingName = act(ready, { type: "spin-name" });
  const pending = act(selectingName, { type: "settle" });
  for (const state of [spinning, ready, selectingName, pending]) {
    assert.throws(() => act(state, update), /Selesaikan putaran/);
  }
  const confirmed = act(pending, { type: "confirm" });
  assert.throws(() => act(confirmed, update), /sudah menang/);
  assert.throws(
    () => act(confirmed, {
      type: "people",
      rows: [{ ...confirmed.people[0], present: false }],
      reason: "Koreksi data pemenang",
    }),
    /sudah menang/,
  );
  const inactive = act(live, { type: "deactivate", id: "A", reason: "Peserta sudah pulang" });
  assert.throws(() => act(inactive, update), /nonaktif/);
});

test("reactivation preserves attendance, and check-in can reopen an event with stock", () => {
  const s = fixture();
  const absent = act(s, { type: "attendance", id: "A", present: false });
  const live = act({ ...absent, people: absent.people.slice(0, 2) }, { type: "start" });
  const inactive = act(live, { type: "deactivate", id: "A", reason: "Salah memilih peserta" });
  const finished = act(inactive, {
    type: "attendance", id: "B", present: false, reason: "Peserta telah pulang",
  });
  assert.equal(finished.status, "finished");
  const restored = act(finished, { type: "reactivate", id: "A", reason: "Koreksi status nonaktif" });
  assert.equal(restored.people[0].present, false);
  assert.equal(restored.status, "finished");
  const corrections: Action[] = [
    { type: "attendance", id: "A", present: true, reason: "Peserta hadir kembali" },
    {
      type: "people",
      rows: [{ ...restored.people[0], present: true }],
      reason: "Peserta hadir kembali",
    },
  ];
  for (const correction of corrections) {
    const checkedIn = act(restored, correction);
    assert.equal(checkedIn.status, "live");
    assert.deepEqual(activePeople(checkedIn).map((p) => p.id), ["A"]);
  }
});

test("bulk attendance records one reason and skips winners and inactive people", () => {
  const s = act(award(start()), {
    type: "deactivate",
    id: "B",
    reason: "Peserta pulang",
  });
  const action = {
    type: "bulk-attendance",
    ids: ["A", "B", "C", "D"],
    present: false,
    reason: "Belum tiba di lokasi",
  } as const;

  assert.throws(() => act(s, { ...action, reason: "  " }), /alasan/i);
  const next = act(s, action);
  assert.equal(next.revision, s.revision + 1);
  assert.deepEqual(s.people.map((p) => p.present), [true, true, true, true, true]);
  assert.deepEqual(next.people.map((p) => p.present), [true, true, false, false, true]);
  assert.deepEqual(
    next.audit.slice(s.audit.length).map(({ type, detail, reason }) => ({ type, detail, reason })),
    [{
      type: "Perubahan kehadiran massal",
      detail: "2 peserta ditandai tidak hadir. ID: C, D.",
      reason: "Belum tiba di lokasi",
    }],
  );
});
