import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import ExcelJS from "exceljs";
import { initialState, type State } from "../../src/model";

const gift = { id: "voucher", name: "Voucher", quantity: 3, minYears: 0 } as const;
const wonAt = "2026-11-05T08:00:00.000Z";

function fixture(): State {
  return {
    ...initialState(),
    date: "2026-11-05",
    duration: 3,
    status: "live",
    people: [
      { id: "A", name: "Pemenang Sah", joined: "2020-01-01", present: true },
      { id: "B", name: "Peserta Berikutnya", joined: "2020-01-01", present: true },
    ],
    gifts: [gift],
    awards: [
      { id: "first", personId: "A", personName: "Pemenang Sah", unitId: "voucher:1", giftName: "Voucher", at: wonAt },
      { id: "old", personId: "B", personName: "Pemenang Batal", unitId: "voucher:2", giftName: "Voucher", at: wonAt, voidedAt: wonAt, voidReason: "Koreksi panitia" },
    ],
    round: { id: "next", phase: "gift-ready", unit: { ...gift, unitId: "voucher:2" }, absentCount: 0 },
  };
}

async function restoreBackup(page: Page, state: State) {
  await page.goto("/#backup");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Pulihkan cadangan" }).click();
  await (await chooser).setFiles({
    name: "cadangan.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.getByRole("button", { name: "Pulihkan sesi" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "Riwayat", exact: true }).click();
}

async function downloadBackup(page: Page): Promise<State> {
  await page.getByRole("button", { name: "Cadangan", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("main").getByRole("button", { name: "Unduh cadangan JSON", exact: true }).last().click();
  return JSON.parse(await readFile((await (await download).path())!, "utf8"));
}

test("operators can record and undo pickup, with audit and backup compatibility", async ({ page }) => {
  const original = fixture();
  await restoreBackup(page, original);
  const winner = page.getByRole("row", { name: /Pemenang Sah/ }).filter({
    has: page.getByRole("cell", { name: "Voucher", exact: true }),
  });
  const voided = page.getByRole("row", { name: /Pemenang Batal/ });
  const filter = page.getByRole("button", { name: "Hanya belum diambil" });
  await expect(page.getByText("0 sudah diambil · 1 belum diambil")).toBeVisible();
  await expect(voided.getByRole("button", { name: "Sudah diambil" })).toHaveCount(0);

  await winner.getByRole("button", { name: "Sudah diambil", exact: true }).click();
  await expect(winner.locator("time[datetime]")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}T/);
  await expect(winner.getByRole("button", { name: "Batalkan pengambilan" })).toBeDisabled();
  await expect(page.getByText("1 sudah diambil · 0 belum diambil")).toBeVisible();
  await expect(page.getByRole("row", { name: /Hadiah diambil.*Pemenang Sah/ })).toBeVisible();
  await filter.click();
  await expect(filter).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Tidak ada hadiah yang belum diambil")).toBeVisible();
  await expect(winner).toHaveCount(0);
  await expect(voided).toHaveCount(0);

  const saved = await downloadBackup(page);
  const { pickedUpAt, ...award } = saved.awards[0];
  expect(pickedUpAt).toBeTruthy();
  expect([award, saved.awards[1]]).toEqual(original.awards);
  expect(saved.round).toEqual(original.round);
  expect(saved.people).toEqual(original.people);
  expect(saved.gifts).toEqual(original.gifts);
  expect(saved.status).toBe("live");

  await page.getByRole("button", { name: "Undian", exact: true }).click();
  await page.getByRole("button", { name: "Spin nama", exact: true }).click();
  await page.getByRole("button", { name: "Konfirmasi pemenang", exact: true }).click();
  await page.getByRole("button", { name: "Putaran berikutnya", exact: true }).click();
  await expect(page.getByRole("button", { name: "Undian selesai", exact: true })).toBeDisabled();
  const finished = { ...saved, status: "finished" as const, round: initialState().round };
  await restoreBackup(page, finished);
  await filter.click();
  await expect(winner.locator("time[datetime]")).toHaveAttribute("datetime", pickedUpAt!);
  await winner.getByRole("button", { name: "Batalkan pengambilan" }).click();
  const dialog = page.getByRole("dialog");
  const undo = dialog.getByRole("button", { name: "Batalkan pengambilan" });
  await undo.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("textbox", { name: "Alasan koreksi" }).fill("Salah menandai pemenang");
  await undo.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("0 sudah diambil · 1 belum diambil")).toBeVisible();
  await expect(page.getByRole("row", { name: /Pengambilan dibatalkan.*Pemenang Sah/ })).toBeVisible();
  await filter.click();
  await expect(winner).toBeVisible();
  const undone = await downloadBackup(page);
  expect(undone.status).toBe("finished");
  expect(undone.awards).toEqual(original.awards);
  expect(undone.audit.at(-1)?.reason).toBe("Salah menandai pemenang");
  await page.getByRole("button", { name: "Riwayat", exact: true }).click();
  await winner.getByRole("button", { name: "Sudah diambil", exact: true }).click();
  await expect(page.getByText("1 sudah diambil · 0 belum diambil")).toBeVisible();
});

test("Excel results include printable receipts and current attendance exceptions", async ({ page }) => {
  const state = fixture();
  state.round = initialState().round;
  state.awards[0].pickedUpAt = "2026-11-05T08:30:00.000Z";
  state.people.push(
    { id: "C", name: "Pemenang Lain", joined: "2020-01-01", present: true },
    { id: "D", name: "Peserta Nonaktif", joined: "2020-01-01", present: false, inactiveReason: "Sudah pulang" },
    { id: "E", name: "Izin Acara", joined: "2020-01-01", present: true },
    { id: "F", name: "Belum Check-in", joined: "2020-01-01", present: false },
    { id: "G", name: "Peserta Lama", joined: "2020-01-01", present: false },
    { id: "H, 1", name: "Peserta Massal 1", joined: "2020-01-01", present: false },
    { id: "I", name: "Peserta Massal 2", joined: "2020-01-01", present: false },
    { id: "J", name: "Peserta Dikoreksi", joined: "2020-01-01", present: false },
  );
  state.audit.push(
    { id: "attendance", at: wonAt, type: "Perubahan kehadiran", detail: "Nama Lama (G): Hadir → Tidak hadir", reason: "Tugas luar kota" },
    { id: "bulk", at: wonAt, type: "Perubahan kehadiran massal", detail: "2 peserta ditandai tidak hadir. ID: H, 1, I.", reason: "Izin bersama" },
    { id: "edit", at: wonAt, type: "Koreksi peserta", detail: "J: Nama Lama, 2020-01-01, hadir=true → Peserta Dikoreksi, 2020-01-01, hadir=false", reason: "Koreksi daftar lama" },
  );
  state.awards.push({
    id: "second", personId: "C", personName: "Pemenang Lain", unitId: "voucher:3",
    giftName: "Voucher", at: wonAt,
  });
  await restoreBackup(page, state);
  await page.getByRole("button", { name: "Peserta", exact: true }).click();
  await page.getByRole("row", { name: /Izin Acara/ })
    .getByRole("button", { name: "Tandai tidak hadir", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Alasan koreksi" }).fill("Izin keluarga");
  await dialog.getByRole("button", { name: "Tandai tidak hadir", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Riwayat", exact: true }).click();
  await page.getByRole("button", { name: "Hanya belum diambil" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Ekspor hasil Excel" }).click();
  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile((await (await download).path())!);
  expect(book.worksheets.map((sheet) => sheet.name)).toEqual([
    "Pemenang", "Riwayat", "Tanda terima", "Tidak hadir & nonaktif",
  ]);
  const receipts = book.getWorksheet("Tanda terima")!;
  expect(receipts.getRow(1).values).toEqual([
    , "Nama", "ID", "Hadiah", "Waktu menang (WIB)", "Status diambil", "Tanda tangan",
  ]);
  expect(receipts.rowCount).toBe(3);
  expect(receipts.getRow(2).values).toEqual([
    , "Pemenang Sah", "A", "Voucher", "05/11/2026, 15.00.00", "Sudah diambil",
  ]);
  expect(receipts.getRow(3).getCell(5).value).toBe("Belum diambil");
  expect(receipts.getCell("F2").value).toBeNull();
  expect(receipts.getCell("F3").value).toBeNull();
  expect(receipts.getCell("F2").border?.bottom?.style).toBe("thin");
  expect(receipts.getRow(2).height).toBeGreaterThanOrEqual(30);
  expect(receipts.pageSetup).toMatchObject({
    paperSize: 9, orientation: "landscape", fitToPage: true,
    fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:1",
  });
  const attendance = book.getWorksheet("Tidak hadir & nonaktif")!;
  expect(attendance.getSheetValues().slice(1)).toEqual([
    [, "Nama", "ID", "Status", "Alasan"],
    [, "Peserta Nonaktif", "D", "Nonaktif", "Sudah pulang"],
    [, "Izin Acara", "E", "Tidak hadir", "Izin keluarga"],
    [, "Belum Check-in", "F", "Tidak hadir", ""],
    [, "Peserta Lama", "G", "Tidak hadir", "Tugas luar kota"],
    [, "Peserta Massal 1", "H, 1", "Tidak hadir", "Izin bersama"],
    [, "Peserta Massal 2", "I", "Tidak hadir", "Izin bersama"],
    [, "Peserta Dikoreksi", "J", "Tidak hadir", "Koreksi daftar lama"],
  ]);
});
