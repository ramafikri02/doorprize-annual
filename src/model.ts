export type Category = 0 | 3 | 5;
export type Person = {
  id: string;
  name: string;
  joined: string;
  present: boolean;
  absenceReason?: string;
  inactiveReason?: string;
};
export type PeopleImportMode = "add" | "upsert" | "replace";
export type Gift = {
  id: string;
  name: string;
  quantity: number;
  minYears: Category;
  grandPrize?: boolean;
  /** Legacy backups may still contain a photo; it is never displayed. */
  photo?: string;
};
export type Unit = Gift & { unitId: string };
export type Award = {
  id: string;
  personId: string;
  personName: string;
  unitId: string;
  giftName: string;
  at: string;
  pickedUpAt?: string;
  voidedAt?: string;
  voidReason?: string;
};
export type Audit = {
  id: string;
  at: string;
  type: string;
  detail: string;
  reason?: string;
};
export const pickupEvents = {
  recorded: "Hadiah diambil",
  undone: "Pengambilan dibatalkan",
} as const;
export type Phase =
  | "idle"
  | "gift-spinning"
  | "gift-ready"
  | "name-spinning"
  | "candidate"
  | "confirmed";
export type Round = {
  id: string;
  phase: Phase;
  unit?: Unit;
  personId?: string;
  effectiveMin?: Category;
  eligibleIds?: string[];
  spinEndsAt?: number;
  callEndsAt?: number;
  absentCount: number;
  awardId?: string;
  celebration?: { id: string; at: number };
};
export type Branding = {
  mode: "text" | "logo";
  text: string;
  name: string;
  subtitle: string;
  logo: string;
};
export const defaultBranding = (): Branding => ({
  mode: "text",
  text: "S",
  name: "SPIN",
  subtitle: "Annual meeting",
  logo: "",
});
export function validateBranding(b: Branding) {
  assert(
    b && ["text", "logo"].includes(b.mode),
    "Pilihan identitas tidak valid.",
  );
  assert(
    typeof b.text === "string" &&
      b.text.trim().length > 0 &&
      b.text.length <= 16,
    "Teks simbol wajib diisi, maksimal 16 karakter.",
  );
  assert(
    typeof b.name === "string" &&
      b.name.trim().length > 0 &&
      b.name.length <= 40,
    "Nama identitas wajib diisi, maksimal 40 karakter.",
  );
  assert(
    typeof b.subtitle === "string" && b.subtitle.length <= 60,
    "Subjudul maksimal 60 karakter.",
  );
  assert(
    typeof b.logo === "string" &&
      b.logo.length <= 400000 &&
      (!b.logo ||
        /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(b.logo)),
    "Logo harus PNG/JPEG/WebP, maksimal 280 KB.",
  );
  assert(b.mode !== "logo" || b.logo, "Unggah logo terlebih dahulu.");
}
export type State = {
  version: 1;
  id: string;
  revision: number;
  title: string;
  date: string;
  duration: number;
  soundEnabled?: boolean;
  recapOpen?: boolean;
  branding?: Branding;
  status: "setup" | "live" | "finished";
  people: Person[];
  gifts: Gift[];
  awards: Award[];
  audit: Audit[];
  round: Round;
};
export type Action =
  | {
      type: "settings";
      title: string;
      date: string;
      duration: number;
      reason?: string;
    }
  | { type: "people"; rows: Person[]; reason?: string }
  | { type: "replace-people"; rows: Person[] }
  | { type: "gift"; gift: Gift; reason?: string }
  | { type: "gifts"; rows: Gift[] }
  | { type: "delete-person"; id: string }
  | { type: "delete-gift"; id: string }
  | { type: "start" }
  | { type: "spin-gift" }
  | { type: "spin-name" }
  | { type: "settle" }
  | { type: "call" }
  | { type: "confirm" }
  | { type: "pickup"; id: string }
  | { type: "undo-pickup"; id: string; reason: string }
  | { type: "celebrate" }
  | { type: "recap"; open: boolean }
  | { type: "sound"; enabled: boolean }
  | { type: "absent"; reason: string }
  | { type: "next" }
  | { type: "deactivate"; id: string; reason: string }
  | { type: "reactivate"; id: string; reason: string }
  | { type: "attendance"; id: string; present: boolean; reason?: string }
  | { type: "bulk-attendance"; ids: readonly string[]; present: boolean; reason?: string }
  | { type: "bulk-delete-people"; ids: readonly string[] }
  | { type: "void"; id: string; reason: string; exclude: boolean }
  | { type: "branding"; branding: Branding }
  | { type: "reset-draw" }
  | { type: "new-event" };
export const uid = () => crypto.randomUUID();
export const localDate = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const idleRound = (): Round => ({
  id: uid(),
  phase: "idle",
  absentCount: 0,
});
export function initialState(): State {
  return {
    version: 1,
    id: uid(),
    revision: 0,
    title: "Annual Meeting",
    date: localDate(),
    duration: 5,
    soundEnabled: false,
    branding: defaultBranding(),
    status: "setup",
    people: [],
    gifts: [],
    awards: [],
    audit: [],
    round: idleRound(),
  };
}
export function assert(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T00:00:00Z");
  return !isNaN(d.valueOf()) && d.toISOString().slice(0, 10) === value;
}
export function yearsAt(joined: string, date: string): number {
  if (!validDate(joined) || !validDate(date)) return -1;
  let n = +date.slice(0, 4) - +joined.slice(0, 4);
  if (date.slice(5) < joined.slice(5)) n--;
  return n;
}
export const category = (n: Category) => (n ? `≥${n} tahun` : "Umum");
export function canToggleRecap(status: State["status"], phase: Phase) {
  return status === "live" && (phase === "idle" || phase === "confirmed");
}
export const activeAwards = (s: State) => s.awards.filter((a) => !a.voidedAt);
export const hasAttendanceException = (person: Person) =>
  !person.present || !!person.inactiveReason;
export function bulkPeopleTargets(s: State, ids: readonly string[]) {
  const selected = new Set(ids);
  const winners = new Set(activeAwards(s).map((award) => award.personId));
  return s.people.filter(
    (person) =>
      selected.has(person.id) && !person.inactiveReason && !winners.has(person.id),
  );
}
export function activePeople(s: State): Person[] {
  const winners = new Set(activeAwards(s).map((a) => a.personId));
  return s.people.filter(
    (p) => p.present && !p.inactiveReason && !winners.has(p.id),
  );
}
const giftUnitId = (giftId: string, ordinal: number) => `${giftId}:${ordinal}`;
export function remainingUnits(s: State): Unit[] {
  const used = new Set(activeAwards(s).map((a) => a.unitId));
  return s.gifts
    .flatMap((g) =>
      Array.from({ length: g.quantity }, (_, i) => ({
        ...g,
        unitId: giftUnitId(g.id, i + 1),
      })),
    )
    .filter((u) => !used.has(u.unitId));
}
export function drawableGiftUnits(s: State): Unit[] {
  const remaining = remainingUnits(s);
  const regular = remaining.filter((unit) => !unit.grandPrize);
  return regular.length ? regular : remaining;
}
export function eligibility(s: State, unit: Unit) {
  const active = activePeople(s);
  const eligible = active.filter(
    (p) => yearsAt(p.joined, s.date) >= unit.minYears,
  );
  return {
    people: eligible.length ? eligible : active,
    effectiveMin: (eligible.length ? unit.minYears : 0) as Category,
    fallback: eligible.length === 0 && unit.minYears > 0,
  };
}
function validatePeopleCount(count: number) {
  assert(count <= 5000, "Maksimal 5.000 peserta per acara.");
}
export function validatePeople(rows: Person[], date: string) {
  const ids = new Set<string>();
  for (const p of rows) {
    assert(
      typeof p.id === "string" && p.id.trim() && p.id.length <= 80,
      "ID karyawan wajib diisi (maksimal 80 karakter).",
    );
    assert(!ids.has(p.id), `ID karyawan duplikat: ${p.id}.`);
    ids.add(p.id);
    assert(
      typeof p.name === "string" && p.name.trim() && p.name.length <= 150,
      `Nama untuk ${p.id} wajib diisi (maksimal 150 karakter).`,
    );
    assert(typeof p.present === "boolean", `Status hadir ${p.id} tidak valid.`);
    assert(
      validDate(p.joined) && p.joined <= date,
      `Tanggal bergabung ${p.id} harus valid dan tidak melewati tanggal acara.`,
    );
    assert(
      !p.inactiveReason || typeof p.inactiveReason === "string",
      "Alasan nonaktif tidak valid.",
    );
    assert(
      p.absenceReason === undefined ||
        (!p.present && typeof p.absenceReason === "string" && p.absenceReason.trim()),
      "Alasan tidak hadir tidak valid.",
    );
  }
  validatePeopleCount(rows.length);
}
export function planPeopleImport(s: State, rows: Person[], mode: PeopleImportMode) {
  const live = s.status !== "setup";
  assert(!live || mode === "upsert", "Setelah acara dimulai hanya peserta terdaftar yang dapat diperbarui.");
  const replacing = mode === "replace";
  const existing = new Map(s.people.map((p) => [p.id, p]));
  const winners = new Set(activeAwards(s).map((award) => award.personId));
  const changes: Person[] = [];
  let added = 0, updated = 0;
  let protectedAttendance = false;
  for (const imported of rows) {
    const old = existing.get(imported.id);
    if (!old && live) continue;
    let person = imported;
    if (old && winners.has(old.id) && old.present !== person.present) {
      person = { ...person, present: old.present };
      protectedAttendance = true;
    }
    if (!old) {
      added++;
    } else if (
      mode === "add" ||
      (person.name === old.name && person.joined === old.joined &&
        person.present === old.present && !(replacing && old.inactiveReason))
    ) {
      continue;
    } else {
      updated++;
    }
    changes.push(person);
  }
  const removed = replacing ? s.people.length - (rows.length - added) : 0;
  validatePeopleCount(s.people.length + added - removed);
  return { changes, added, updated, skipped: rows.length - changes.length, removed, protectedAttendance };
}
export function validateGifts(rows: Gift[]) {
  const ids = new Set<string>();
  for (const g of rows) {
    assert(
      typeof g.id === "string" && g.id && !ids.has(g.id),
      "ID hadiah kosong atau duplikat.",
    );
    ids.add(g.id);
    assert(
      typeof g.name === "string" && g.name.trim() && g.name.length <= 150,
      "Nama hadiah wajib diisi (maksimal 150 karakter).",
    );
    assert(
      Number.isInteger(g.quantity) && g.quantity > 0 && g.quantity <= 5000,
      "Jumlah hadiah harus bilangan bulat 1–5.000.",
    );
    assert(
      [0, 3, 5].includes(g.minYears),
      "Kategori harus Umum, ≥3 tahun, atau ≥5 tahun.",
    );
    assert(
      g.grandPrize === undefined || typeof g.grandPrize === "boolean",
      "Tanda hadiah utama harus Ya atau Tidak.",
    );
  }
  assert(
    rows.reduce((n, g) => n + g.quantity, 0) <= 10000,
    "Maksimal 10.000 unit hadiah.",
  );
}
export function preflight(s: State) {
  const errors: string[] = [],
    warnings: string[] = [];
  try {
    assert(s.title.trim(), "Nama acara wajib diisi.");
    assert(validDate(s.date), "Tanggal acara tidak valid.");
    validatePeople(s.people, s.date);
    validateGifts(s.gifts);
  } catch (e) {
    errors.push((e as Error).message);
  }
  const people = activePeople(s),
    units = remainingUnits(s);
  if (!people.length) errors.push("Belum ada peserta berstatus hadir.");
  if (!units.length) errors.push("Belum ada hadiah tersedia.");
  for (const min of [3, 5] as const) {
    const count = units.filter((g) => g.minYears === min).length;
    const n = people.filter((p) => yearsAt(p.joined, s.date) >= min).length;
    if (count && !n)
      warnings.push(
        `${count} unit kategori ≥${min} tahun akan berlaku umum karena tidak ada peserta yang memenuhi syarat.`,
      );
    else if (count > n && n)
      warnings.push(
        `${count} unit kategori ≥${min} tahun, ${n} peserta memenuhi syarat. Sisa unit berlaku umum saat kelompok kosong.`,
      );
  }
  const surplus = units.length - people.length;
  const grandPrizesLeft = units.filter((unit) => unit.grandPrize).length;
  const grandPrizesAtRisk = Math.min(surplus, grandPrizesLeft);
  let stockWarning: string | undefined;
  if (grandPrizesAtRisk > 0)
    stockWarning = `Jumlah hadiah melebihi peserta aktif. ${grandPrizesAtRisk} unit hadiah utama bisa tidak terbagi.`;
  else if (surplus > 0 && people.length)
    stockWarning = "Jumlah hadiah melebihi peserta. Undian berhenti ketika peserta habis.";
  if (stockWarning) warnings.push(stockWarning);
  return { errors, warnings, stockWarning };
}
/** Rejection sampling avoids modulo bias. Called only inside a serialized state transaction. */
export function secureIndex(length: number): number {
  assert(Number.isInteger(length) && length > 0, "Tidak ada pilihan undian.");
  const limit = Math.floor(0x100000000 / length) * length;
  const array = new Uint32Array(1);
  do {
    crypto.getRandomValues(array);
  } while (array[0] >= limit);
  return array[0] % length;
}
export function applyAction(
  source: State,
  action: Action,
  now = Date.now(),
  pick = secureIndex,
): State {
  const s = structuredClone(source),
    stamp = new Date(now).toISOString();
  const log = (type: string, detail: string, reason?: string) =>
    s.audit.push({
      id: uid(),
      at: stamp,
      type,
      detail,
      ...(reason ? { reason } : {}),
    });
  const setup = () =>
    assert(
      s.status === "setup",
      "Data dikunci. Gunakan Koreksi data dengan alasan.",
    );
  const quiet = () =>
    assert(
      ["idle", "confirmed"].includes(s.round.phase),
      "Selesaikan putaran berjalan sebelum mengubah data.",
    );
  const reason = (r?: string) => {
    assert(r && r.trim().length >= 5, "Tuliskan alasan minimal 5 karakter.");
    return r.trim();
  };
  const setAttendance = (person: Person, present: boolean, explanation?: string) => {
    if (person.present === present) return;
    person.present = present;
    if (!present && explanation) person.absenceReason = explanation;
    else delete person.absenceReason;
  };
  const reopenIfReady = () => {
    if (
      s.status === "finished" &&
      activePeople(s).length &&
      remainingUnits(s).length
    )
      s.status = "live";
  };
  const live = () =>
    assert(s.status === "live", "Undian belum dimulai atau sudah selesai.");
  const choose = <T>(list: T[]) => {
    assert(list.length, "Tidak ada pilihan undian.");
    const i = pick(list.length);
    assert(
      Number.isInteger(i) && i >= 0 && i < list.length,
      "Pemilihan acak tidak valid.",
    );
    return list[i];
  };
  switch (action.type) {
    case "settings": {
      assert(validDate(action.date), "Tanggal acara tidak valid.");
      assert(
        action.title.trim() && action.title.length <= 100,
        "Nama acara wajib diisi (maksimal 100 karakter).",
      );
      assert(
        [3, 5, 8, 10].includes(action.duration),
        "Durasi spin tidak valid.",
      );
      if (s.status !== "setup") {
        quiet();
        reason(action.reason);
        log(
          "Koreksi acara",
          `${s.title} / ${s.date} → ${action.title.trim()} / ${action.date}`,
          action.reason,
        );
      }
      validatePeople(s.people, action.date);
      s.title = action.title.trim();
      s.date = action.date;
      s.duration = action.duration;
      break;
    }
    case "replace-people":
      setup();
      validatePeople(action.rows, s.date);
      s.people = structuredClone(action.rows);
      break;
    case "people": {
      const byId = new Map(s.people.map((p) => [p.id, p]));
      const rows = action.rows.map(({ absenceReason, ...person }) => person);
      let explanation: string | undefined;
      if (s.status !== "setup") {
        quiet();
        explanation = reason(action.reason);
        assert(
          rows.every((p) => byId.has(p.id)),
          "Peserta baru tidak dapat ditambahkan setelah acara dimulai.",
        );
      }
      validatePeople(rows, s.date);
      const winners = new Set(activeAwards(s).map((award) => award.personId));
      let checkedIn = false;
      for (const p of rows) {
        const old = byId.get(p.id);
        assert(
          !winners.has(p.id) || old?.present === p.present,
          "Status hadir peserta yang sudah menang tidak dapat diubah.",
        );
        if (old && !old.present && p.present && !old.inactiveReason) checkedIn = true;
        const updated = {
          ...p,
          ...(old?.inactiveReason
            ? { inactiveReason: old.inactiveReason }
            : {}),
          ...(old?.absenceReason
            ? { absenceReason: old.absenceReason }
            : {}),
        };
        if (old) {
          updated.present = old.present;
          setAttendance(updated, p.present, explanation);
        }
        byId.set(p.id, updated);
        if (s.status !== "setup")
          log(
            "Koreksi peserta",
            `${p.id}: ${old?.name}, ${old?.joined}, hadir=${old?.present} → ${p.name}, ${p.joined}, hadir=${p.present}`,
            action.reason,
          );
      }
      s.people = [...byId.values()];
      validatePeople(s.people, s.date);
      if (checkedIn) reopenIfReady();
      break;
    }
    case "gift": {
      const gift = action.gift;
      const index = s.gifts.findIndex((g) => g.id === gift.id);
      const previous = s.gifts[index];
      if (s.status !== "setup") {
        quiet();
        const explanation = reason(action.reason);
        assert(
          !previous || gift.quantity >= previous.quantity,
          "Jumlah unit tidak dapat dikurangi setelah acara dimulai.",
        );
        const describe = (g: Gift) => `${g.name} (${category(g.minYears)}, ${g.quantity} unit${g.grandPrize ? ", utama" : ""})`;
        if (previous) {
          log(
            gift.quantity > previous.quantity ? "Stok hadiah ditambah" : "Koreksi hadiah",
            `${describe(previous)} → ${describe(gift)}`,
            explanation,
          );
        } else {
          log("Hadiah ditambahkan", describe(gift), explanation);
        }
      }
      if (previous) s.gifts[index] = gift;
      else s.gifts.push(gift);
      validateGifts(s.gifts);
      reopenIfReady();
      break;
    }
    case "gifts":
      setup();
      s.gifts.push(...action.rows);
      validateGifts(s.gifts);
      break;
    case "delete-person":
      setup();
      s.people = s.people.filter((p) => p.id !== action.id);
      break;
    case "bulk-delete-people": {
      setup();
      const targets = new Set(bulkPeopleTargets(s, action.ids).map((p) => p.id));
      if (!targets.size) return source;
      s.people = s.people.filter((p) => !targets.has(p.id));
      break;
    }
    case "delete-gift":
      setup();
      s.gifts = s.gifts.filter((g) => g.id !== action.id);
      break;
    case "start": {
      setup();
      const checks = preflight(s);
      assert(!checks.errors.length, checks.errors.join(" "));
      s.status = "live";
      log(
        "Acara dimulai",
        `${s.people.length} peserta, ${remainingUnits(s).length} unit. Tanggal acuan ${s.date}.`,
      );
      break;
    }
    case "spin-gift": {
      live();
      assert(s.round.phase === "idle", "Putaran sebelumnya belum selesai.");
      assert(activePeople(s).length, "Peserta aktif sudah habis.");
      const unit = choose(drawableGiftUnits(s));
      s.round = {
        id: uid(),
        phase: "gift-spinning",
        unit,
        spinEndsAt: now + s.duration * 1000,
        absentCount: 0,
      };
      log(
        "Hadiah terpilih",
        `${unit.name} (${unit.unitId}), kategori ${category(unit.minYears)}.`,
      );
      break;
    }
    case "settle": {
      live();
      assert(
        s.round.spinEndsAt !== undefined && now >= s.round.spinEndsAt,
        "Spin masih berlangsung.",
      );
      if (s.round.phase === "gift-spinning") s.round.phase = "gift-ready";
      else if (s.round.phase === "name-spinning") s.round.phase = "candidate";
      else throw new Error("Tidak ada spin yang harus diselesaikan.");
      break;
    }
    case "spin-name": {
      live();
      assert(
        s.round.phase === "gift-ready" && s.round.unit,
        "Pilih hadiah terlebih dahulu.",
      );
      const e = eligibility(s, s.round.unit),
        p = choose(e.people);
      s.round = {
        ...s.round,
        phase: "name-spinning",
        personId: p.id,
        effectiveMin: e.effectiveMin,
        eligibleIds: e.people.map((p) => p.id),
        spinEndsAt: now + s.duration * 1000,
        callEndsAt: undefined,
      };
      log(
        "Nama terpilih",
        `${p.name} (${p.id}) untuk ${s.round.unit!.name}; ${e.people.length} peserta memenuhi syarat, aturan aktif ${category(e.effectiveMin)}.`,
      );
      break;
    }
    case "call":
      live();
      assert(s.round.phase === "candidate", "Belum ada nama untuk dipanggil.");
      s.round.callEndsAt = now + 60000;
      log("Panggilan MC", `Timer 60 detik untuk ${s.round.personId}.`);
      break;
    case "confirm": {
      live();
      assert(
        s.round.phase === "candidate" && s.round.unit && s.round.personId,
        "Belum ada kandidat untuk dikonfirmasi.",
      );
      const p = activePeople(s).find((p) => p.id === s.round.personId);
      assert(
        p && s.round.eligibleIds?.includes(p.id),
        "Peserta tidak lagi memenuhi syarat putaran ini.",
      );
      assert(
        remainingUnits(s).some((u) => u.unitId === s.round.unit!.unitId),
        "Hadiah sudah diberikan.",
      );
      const award: Award = {
        id: uid(),
        personId: p.id,
        personName: p.name,
        unitId: s.round.unit.unitId,
        giftName: s.round.unit.name,
        at: stamp,
      };
      s.awards.push(award);
      s.round.phase = "confirmed";
      s.round.awardId = award.id;
      s.round.celebration = { id: uid(), at: now };
      s.round.callEndsAt = undefined;
      log(
        "Kemenangan dikonfirmasi",
        `${p.name} (${p.id}) — ${award.giftName}.`,
      );
      break;
    }
    case "pickup":
    case "undo-pickup": {
      const award = s.awards.find((a) => a.id === action.id && !a.voidedAt);
      assert(award, "Kemenangan tidak ditemukan atau sudah dibatalkan.");
      const detail = `${award.personName} (${award.personId}) — ${award.giftName}.`;
      if (action.type === "undo-pickup") {
        quiet();
        if (!award.pickedUpAt) return source;
        const explanation = reason(action.reason);
        delete award.pickedUpAt;
        log(pickupEvents.undone, detail, explanation);
      } else {
        if (award.pickedUpAt) return source;
        award.pickedUpAt = stamp;
        log(pickupEvents.recorded, detail);
      }
      s.revision++;
      return s;
    }
    case "celebrate": {
      live();
      assert(
        s.round.phase === "confirmed" &&
          s.awards.some((a) => a.id === s.round.awardId && !a.voidedAt),
        "Konfirmasikan kemenangan sebelum merayakan.",
      );
      s.round.celebration = { id: uid(), at: now };
      break;
    }
    case "recap":
      assert(
        canToggleRecap(s.status, s.round.phase),
        "Rekap pemenang hanya bisa dibuka di antara putaran.",
      );
      s.recapOpen = action.open;
      break;
    case "sound": {
      assert(
        typeof action.enabled === "boolean",
        "Pengaturan suara tidak valid.",
      );
      s.soundEnabled = action.enabled;
      break;
    }
    case "absent": {
      live();
      assert(
        s.round.phase === "candidate" && s.round.personId,
        "Belum ada kandidat.",
      );
      const r = reason(action.reason),
        p = s.people.find((p) => p.id === s.round.personId)!;
      p.inactiveReason = r;
      log(
        "Tidak hadir",
        `${p.name} (${p.id}); ${s.round.unit!.name} tetap tersedia.`,
        r,
      );
      s.round = {
        id: s.round.id,
        phase: "gift-ready",
        unit: s.round.unit,
        absentCount: s.round.absentCount + 1,
      };
      if (!activePeople(s).length) {
        s.status = "finished";
        s.round = idleRound();
        log(
          "Acara selesai",
          "Peserta aktif habis. Hadiah yang belum diberikan tetap tersedia.",
        );
      }
      break;
    }
    case "next": {
      live();
      assert(
        s.round.phase === "confirmed",
        "Konfirmasikan pemenang terlebih dahulu.",
      );
      s.round = idleRound();
      if (!remainingUnits(s).length || !activePeople(s).length) {
        s.status = "finished";
        log(
          "Acara selesai",
          !remainingUnits(s).length
            ? "Seluruh hadiah sudah dibagikan."
            : "Peserta aktif habis.",
        );
      }
      break;
    }
    case "deactivate": {
      assert(s.status !== "finished", "Acara sudah selesai.");
      quiet();
      const p = s.people.find((p) => p.id === action.id);
      assert(
        p && !p.inactiveReason,
        "Peserta tidak ditemukan atau sudah nonaktif.",
      );
      p.inactiveReason = reason(action.reason);
      log("Peserta dinonaktifkan", `${p.name} (${p.id}).`, action.reason);
      if (s.status === "live" && !activePeople(s).length) {
        s.status = "finished";
        s.round = idleRound();
        log("Acara selesai", "Peserta aktif habis.");
      }
      break;
    }
    case "bulk-attendance": {
      quiet();
      assert(typeof action.present === "boolean", "Status hadir tidak valid.");
      const explanation = s.status === "setup" ? undefined : reason(action.reason);
      const targets = bulkPeopleTargets(s, action.ids);
      if (!targets.length) return source;
      for (const person of targets) setAttendance(person, action.present, explanation);
      if (explanation) {
        const status = action.present ? "hadir" : "tidak hadir";
        log(
          "Perubahan kehadiran massal",
          `${targets.length} peserta ditandai ${status}. ID: ${targets.map((p) => p.id).join(", ")}.`,
          explanation,
        );
      }
      reopenIfReady();
      break;
    }
    case "attendance":
    case "reactivate": {
      quiet();
      const person = s.people.find((p) => p.id === action.id);
      assert(person, "Peserta tidak ditemukan.");
      assert(
        !activeAwards(s).some((a) => a.personId === person.id),
        "Peserta sudah menang.",
      );
      const participant = `${person.name} (${person.id})`;
      if (action.type === "reactivate") {
        assert(person.inactiveReason, "Peserta sudah aktif.");
        const explanation = reason(action.reason);
        delete person.inactiveReason;
        log("Peserta diaktifkan kembali", participant, explanation);
      } else {
        assert(
          !person.inactiveReason,
          "Aktifkan kembali peserta yang nonaktif terlebih dahulu.",
        );
        assert(typeof action.present === "boolean", "Status hadir tidak valid.");
        const explanation = s.status === "setup" ? undefined : reason(action.reason);
        if (s.status !== "setup") {
          const before = person.present ? "Hadir" : "Tidak hadir";
          const after = action.present ? "Hadir" : "Tidak hadir";
          log(
            "Perubahan kehadiran",
            `${participant}: ${before} → ${after}`,
            explanation,
          );
        }
        setAttendance(person, action.present, explanation);
      }
      reopenIfReady();
      break;
    }
    case "void": {
      assert(s.status !== "setup", "Belum ada kemenangan.");
      quiet();
      const a = s.awards.find((a) => a.id === action.id && !a.voidedAt);
      assert(a, "Kemenangan tidak ditemukan atau sudah dibatalkan.");
      a.voidedAt = stamp;
      a.voidReason = reason(action.reason);
      const p = s.people.find((p) => p.id === a.personId)!;
      if (action.exclude) p.inactiveReason = action.reason;
      log(
        "Kemenangan dibatalkan",
        `${a.personName} — ${a.giftName}. Stok dikembalikan; peserta ${action.exclude ? "dinonaktifkan" : "kembali mengikuti status kehadirannya"}.`,
        action.reason,
      );
      if (s.round.awardId === a.id) s.round = idleRound();
      reopenIfReady();
      break;
    }
    case "branding": {
      validateBranding(action.branding);
      s.branding = structuredClone(action.branding);
      break;
    }
    case "reset-draw": {
      s.id = uid();
      s.status = "setup";
      s.round = idleRound();
      s.awards = [];
      s.audit = [];
      s.people = s.people.map(({ inactiveReason, ...person }) => person);
      log(
        "Undian direset",
        "Data peserta, hadiah, dan pengaturan dipertahankan. Sesi sebelumnya diarsipkan.",
      );
      break;
    }
    case "new-event": {
      quiet();
      const next = initialState();
      next.revision = s.revision + 1;
      return next;
    }
  }
  if (
    s.status === "live" &&
    s.round.phase === "idle" &&
    !activePeople(s).length
  ) {
    s.status = "finished";
    log("Acara selesai", "Tidak ada lagi peserta aktif setelah koreksi data.");
  }
  if (
    s.recapOpen &&
    (action.type === "next" || !canToggleRecap(s.status, s.round.phase))
  )
    delete s.recapOpen;
  s.revision++;
  return s;
}

export function parseBackup(text: string): State {
  const s = JSON.parse(text) as State;
  assert(
    s &&
      s.version === 1 &&
      typeof s.id === "string" &&
      Number.isInteger(s.revision) &&
      s.revision >= 0 &&
      typeof s.title === "string" &&
      s.title.trim() &&
      validDate(s.date) &&
      [3, 5, 8, 10].includes(s.duration),
    "Format cadangan tidak valid.",
  );
  assert(
    ["setup", "live", "finished"].includes(s.status) &&
      Array.isArray(s.people) &&
      Array.isArray(s.gifts) &&
      Array.isArray(s.awards) &&
      Array.isArray(s.audit),
    "Struktur cadangan tidak valid.",
  );
  validatePeople(s.people, s.date);
  validateGifts(s.gifts);
  if (s.branding !== undefined) validateBranding(s.branding);
  assert(
    s.soundEnabled === undefined || typeof s.soundEnabled === "boolean",
    "Pengaturan suara cadangan tidak valid.",
  );
  const units = new Set(
      s.gifts.flatMap((g) =>
        Array.from({ length: g.quantity }, (_, i) => giftUnitId(g.id, i + 1)),
      ),
    ),
    persons = new Set(s.people.map((p) => p.id));
  const seenPersons = new Set<string>(),
    seenUnits = new Set<string>(),
    awardIds = new Set<string>();
  for (const a of s.awards) {
    assert(
      typeof a.id === "string" &&
        !awardIds.has(a.id) &&
        persons.has(a.personId) &&
        units.has(a.unitId) &&
        typeof a.personName === "string" &&
        typeof a.giftName === "string" &&
        !isNaN(Date.parse(a.at)) &&
        (a.pickedUpAt === undefined ||
          (typeof a.pickedUpAt === "string" && Number.isFinite(Date.parse(a.pickedUpAt)))),
      "Data kemenangan cadangan tidak valid.",
    );
    awardIds.add(a.id);
    if (!a.voidedAt) {
      assert(
        !seenPersons.has(a.personId) && !seenUnits.has(a.unitId),
        "Cadangan memiliki kemenangan ganda.",
      );
      seenPersons.add(a.personId);
      seenUnits.add(a.unitId);
    } else
      assert(
        !isNaN(Date.parse(a.voidedAt)) && typeof a.voidReason === "string",
        "Pembatalan cadangan tidak valid.",
      );
  }
  for (const a of s.audit)
    assert(
      typeof a.id === "string" &&
        typeof a.type === "string" &&
        typeof a.detail === "string" &&
        (!a.reason || typeof a.reason === "string") &&
        !isNaN(Date.parse(a.at)),
      "Riwayat cadangan tidak valid.",
    );
  assert(
    s.round &&
      typeof s.round.id === "string" &&
      [
        "idle",
        "gift-spinning",
        "gift-ready",
        "name-spinning",
        "candidate",
        "confirmed",
      ].includes(s.round.phase) &&
      Number.isInteger(s.round.absentCount) &&
      s.round.absentCount >= 0,
    "Putaran cadangan tidak valid.",
  );
  assert(
    s.recapOpen === undefined ||
      (typeof s.recapOpen === "boolean" &&
        (!s.recapOpen || canToggleRecap(s.status, s.round.phase))),
    "Tampilan rekap cadangan tidak valid.",
  );
  if (s.round.phase !== "idle") {
    const u = s.round.unit;
    const gift = s.gifts.find((g) => g.id === u?.id);
    const confirmed = s.round.phase === "confirmed";
    assert(
      u &&
        gift &&
        units.has(u.unitId) &&
        (confirmed ? gift.quantity >= u.quantity : gift.quantity === u.quantity),
      "Hadiah putaran tidak valid.",
    );
    validateGifts([u]);
    const ordinal = Number(u.unitId.slice(u.id.length + 1));
    assert(
      ordinal <= u.quantity && giftUnitId(u.id, ordinal) === u.unitId,
      "Hadiah putaran tidak valid.",
    );
    if (!confirmed) {
      assert(
        gift.name === u.name && gift.minYears === u.minYears &&
          !!gift.grandPrize === !!u.grandPrize && gift.photo === u.photo,
        "Hadiah putaran tidak cocok dengan stok.",
      );
      assert(!seenUnits.has(u.unitId), "Hadiah putaran sudah dimenangkan.");
      assert(drawableGiftUnits(s).some(({ unitId }) => unitId === u.unitId), "Hadiah belum masuk giliran undian.");
    }
  }
  if (["name-spinning", "candidate", "confirmed"].includes(s.round.phase)) {
    assert(
      s.round.personId && persons.has(s.round.personId),
      "Kandidat cadangan tidak valid.",
    );
    if (s.round.phase !== "confirmed") {
      assert(
        activePeople(s).some((p) => p.id === s.round.personId),
        "Kandidat tidak aktif.",
      );
      assert(
        s.round.eligibleIds?.includes(s.round.personId) &&
          s.round.eligibleIds.every((id) =>
            eligibility(s, s.round.unit!).people.some((p) => p.id === id),
          ),
        "Kelayakan kandidat tidak valid.",
      );
    }
  }
  if (s.round.phase.endsWith("spinning"))
    assert(Number.isFinite(s.round.spinEndsAt), "Waktu spin tidak valid.");
  if (s.round.callEndsAt !== undefined)
    assert(Number.isFinite(s.round.callEndsAt), "Waktu panggilan tidak valid.");
  if (s.round.celebration !== undefined)
    assert(
      s.round.phase === "confirmed" &&
        typeof s.round.celebration.id === "string" &&
        s.round.celebration.id.length > 0 &&
        Number.isFinite(s.round.celebration.at),
      "Data perayaan cadangan tidak valid.",
    );
  if (s.round.phase === "confirmed")
    assert(
      s.awards.some(
        (a) =>
          a.id === s.round.awardId &&
          !a.voidedAt &&
          a.personId === s.round.personId &&
          a.unitId === s.round.unit?.unitId,
      ),
      "Konfirmasi tidak cocok dengan kemenangan.",
    );
  if (s.status === "setup")
    assert(
      s.round.phase === "idle" && !s.awards.length,
      "Acara persiapan memiliki hasil undian.",
    );
  if (s.status === "finished")
    assert(
      ["idle", "confirmed"].includes(s.round.phase),
      "Acara selesai memiliki putaran tertunda.",
    );
  return s;
}
