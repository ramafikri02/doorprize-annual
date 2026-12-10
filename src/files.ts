import {
  activeAwards,
  assert,
  hasAttendanceException,
  uid,
  validatePeople,
  validateGifts,
  type Person,
  type Gift,
  type State,
} from "./model";
async function excel() {
  return (await import("exceljs")).default;
}
function cellText(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (value && typeof value === "object")
    throw new Error(
      "Formula, tautan, atau teks terformat tidak didukung. Tempel data sebagai nilai biasa.",
    );
  return String(value ?? "").trim();
}
async function rows(file: File) {
  assert(file.size <= 5 * 1024 * 1024, "Ukuran Excel maksimal 5 MB.");
  assert(
    /\.xlsx$/i.test(file.name),
    "Gunakan berkas .xlsx dari template yang disediakan.",
  );
  const Excel = await excel(),
    workbook = new Excel.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const sheet = workbook.worksheets[0];
  assert(sheet, "Excel tidak memiliki lembar kerja.");
  assert(sheet.rowCount <= 10001, "Excel maksimal 10.000 baris data.");
  const header = (sheet.getRow(1).values as unknown[])
    .slice(1)
    .map((v) => cellText(v).toLowerCase());
  const result: { rowNumber: number; record: Record<string, string> }[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const values = (row.values as unknown[]).slice(1);
    if (!values.some((v) => v !== null && v !== undefined && v !== "")) return;
    const record: Record<string, string> = {};
    header.forEach((key, i) => {
      if (key) record[key] = cellText(row.getCell(i + 1).value);
    });
    result.push({ rowNumber, record });
  });
  assert(result.length, "Excel belum memiliki baris data.");
  return { header, result };
}
export async function importPeople(
  file: File,
  date: string,
): Promise<Person[]> {
  const { header, result } = await rows(file);
  for (const col of ["id", "nama", "tanggal_bergabung", "hadir"])
    assert(
      header.includes(col),
      `Kolom ${col} tidak ditemukan. Gunakan template peserta.`,
    );
  const people = result.map(({ record: r, rowNumber }) => {
    assert(
      ["ya", "tidak"].includes(r.hadir.toLowerCase()),
      `Baris ${rowNumber}: hadir harus Ya atau Tidak.`,
    );
    return {
      id: r.id,
      name: r.nama,
      joined: r.tanggal_bergabung,
      present: r.hadir.toLowerCase() === "ya",
    };
  });
  validatePeople(people, date);
  return people;
}
export async function importGifts(file: File): Promise<Gift[]> {
  const { header, result } = await rows(file);
  for (const col of ["nama", "jumlah", "kategori"])
    assert(
      header.includes(col),
      `Kolom ${col} tidak ditemukan. Gunakan template hadiah.`,
    );
  const gifts = result.map(({ record: r, rowNumber }) => {
    const c = r.kategori.toLowerCase();
    const grandPrize = r.utama?.toLowerCase() ?? "";
    assert(
      ["umum", "0", "3", "5", "≥3 tahun", "≥5 tahun"].includes(c),
      `Baris ${rowNumber}: kategori harus Umum, 3, atau 5.`,
    );
    assert(
      ["", "ya", "tidak"].includes(grandPrize),
      `Baris ${rowNumber}: utama harus Ya, Tidak, atau kosong.`,
    );
    return {
      id: uid(),
      name: r.nama,
      quantity: Number(r.jumlah),
      minYears: (c.includes("3")
        ? 3
        : c.includes("5")
          ? 5
          : 0) as Gift["minYears"],
      ...(grandPrize === "ya" ? { grandPrize: true } : {}),
    };
  });
  validateGifts(gifts);
  return gifts;
}
export function download(data: BlobPart, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function template(kind: "people" | "gifts") {
  const Excel = await excel(),
    workbook = new Excel.Workbook(),
    sheet = workbook.addWorksheet(kind === "people" ? "Peserta" : "Hadiah");
  const headers =
    kind === "people"
      ? ["id", "nama", "tanggal_bergabung", "hadir"]
      : ["nama", "jumlah", "kategori", "utama"];
  sheet.addRow(headers);
  sheet.addRow(
    kind === "people"
      ? ["EMP-001", "Nama Karyawan", "2020-01-15", "Ya"]
      : ["Rice cooker", 2, "Umum", "Tidak"],
  );
  sheet.getRow(1).font = { bold: true };
  sheet.columns.forEach((c) => {
    c.width = 25;
  });
  const buffer = await workbook.xlsx.writeBuffer();
  download(
    buffer as BlobPart,
    `template-${kind === "people" ? "peserta" : "hadiah"}.xlsx`,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
}
function legacyAbsenceReasons(state: State) {
  const knownIds = new Set(state.people.map((person) => person.id));
  const reasons = new Map<string, string>();
  // Older versions recorded attendance corrections only in the audit text.
  for (const entry of state.audit) {
    if (!entry.reason) continue;
    if (entry.type === "Perubahan kehadiran") {
      const participant = entry.detail.match(/^(.*)\): Hadir → Tidak hadir$/s)?.[1];
      if (!participant) continue;
      const ids = [...participant.matchAll(/ \(/g)]
        .map(({ index }) => participant.slice(index + 2))
        .filter((id) => knownIds.has(id));
      if (ids.length === 1) reasons.set(ids[0], entry.reason);
    } else if (entry.type === "Perubahan kehadiran massal") {
      const change = entry.detail.match(/^(\d+) peserta ditandai tidak hadir\. ID: (.*)\.$/s);
      if (!change) continue;
      const count = Number(change[1]);
      const list = change[2];
      let ids = count === 1 ? [list] : list.split(", ");
      if (ids.length !== count) {
        // IDs may contain the separator. Match whole IDs in the original participant order.
        const delimited = `, ${list}, `;
        ids = [...knownIds].filter((id) => delimited.includes(`, ${id}, `));
      }
      if (ids.length === count && ids.join(", ") === list && ids.every((id) => knownIds.has(id))) {
        for (const id of ids) reasons.set(id, entry.reason);
      }
    } else if (entry.type === "Koreksi peserta" &&
      /, \d{4}-\d{2}-\d{2}, hadir=true → .*, \d{4}-\d{2}-\d{2}, hadir=false$/s.test(entry.detail)) {
      const ids = [...entry.detail.matchAll(/: /g)]
        .map(({ index }) => entry.detail.slice(0, index))
        .filter((id) => knownIds.has(id));
      if (ids.length === 1) reasons.set(ids[0], entry.reason);
    }
  }
  return reasons;
}
export async function exportResults(state: State) {
  const Excel = await excel(),
    workbook = new Excel.Workbook();
  const result = workbook.addWorksheet("Pemenang");
  result.addRow([
    "ID karyawan",
    "Nama",
    "Hadiah",
    "Unit",
    "Waktu konfirmasi",
    "Status",
    "Alasan pembatalan",
  ]);
  state.awards.forEach((a) =>
    result.addRow([
      a.personId,
      a.personName,
      a.giftName,
      a.unitId,
      a.at,
      a.voidedAt ? "Dibatalkan" : "Sah",
      a.voidReason ?? "",
    ]),
  );
  const log = workbook.addWorksheet("Riwayat");
  log.addRow(["Waktu", "Kejadian", "Keterangan", "Alasan"]);
  state.audit.forEach((a) =>
    log.addRow([a.at, a.type, a.detail, a.reason ?? ""]),
  );
  workbook.worksheets.forEach((s) => {
    s.getRow(1).font = { bold: true };
    s.columns.forEach((c) => {
      c.width = 28;
    });
  });
  const receipts = workbook.addWorksheet("Tanda terima", {
    pageSetup: {
      paperSize: 9, // A4
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: "1:1",
    },
  });
  const jakartaTime = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const receiptColumns = [
    { header: "Nama", width: 30 },
    { header: "ID", width: 18 },
    { header: "Hadiah", width: 30 },
    { header: "Waktu menang (WIB)", width: 24 },
    { header: "Status diambil", width: 19 },
    { header: "Tanda tangan", width: 26 },
  ];
  receipts.columns = receiptColumns;
  receipts.getRow(1).height = 24;
  receipts.getRow(1).font = { bold: true };
  for (const award of activeAwards(state)) {
    const awardDetails = [award.personName, award.personId, award.giftName];
    const row = receipts.addRow([
      ...awardDetails,
      jakartaTime.format(new Date(award.at)),
      award.pickedUpAt ? "Sudah diambil" : "Belum diambil",
      null,
    ]);
    // Allow wrapped names, IDs, and gifts while leaving room for a signature.
    const lines = awardDetails.map((value, index) =>
      value.split(/\r?\n/).reduce((count, line) =>
        count + Math.max(1, Math.ceil(line.length / (receiptColumns[index].width * 0.6))),
      0),
    );
    row.height = Math.min(409, Math.max(34, 16 * Math.max(...lines) + 4));
  }
  receipts.eachRow((row) => {
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.alignment = { vertical: "middle", wrapText: true };
      cell.border = {
        top: { style: "thin" },
        bottom: { style: "thin" },
        left: { style: "thin" },
        right: { style: "thin" },
      };
    });
  });
  const attendance = workbook.addWorksheet("Tidak hadir & nonaktif");
  attendance.columns = [
    { header: "Nama", width: 32 },
    { header: "ID", width: 22 },
    { header: "Status", width: 18 },
    { header: "Alasan", width: 60 },
  ];
  attendance.getRow(1).font = { bold: true };
  attendance.getColumn(4).alignment = { wrapText: true };
  const oldReasons = legacyAbsenceReasons(state);
  for (const person of state.people) {
    if (!hasAttendanceException(person)) continue;
    attendance.addRow([
      person.name,
      person.id,
      person.inactiveReason ? "Nonaktif" : "Tidak hadir",
      person.inactiveReason || person.absenceReason || oldReasons.get(person.id) || "",
    ]);
  }
  download(
    (await workbook.xlsx.writeBuffer()) as BlobPart,
    `hasil-doorprize-${state.date}.xlsx`,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
}
export const backupFilename = (state: State) =>
  `cadangan-spin-${state.date}-${state.id.slice(0, 8)}.json`;
export const backupJson = (state: State) => JSON.stringify(state, null, 2);
export function backup(state: State) {
  download(backupJson(state), backupFilename(state), "application/json");
}
export async function logoData(file: File): Promise<string> {
  assert(
    ["image/png", "image/jpeg", "image/webp"].includes(file.type),
    "Logo harus PNG, JPEG, atau WebP.",
  );
  assert(file.size <= 290000, "Ukuran logo maksimal 280 KB.");
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const image = new Image();
  image.src = data;
  await image.decode();
  return data;
}
