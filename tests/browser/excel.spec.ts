import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import ExcelJS from "exceljs";
import { initialState, type State } from "../../src/model";
async function workbook(headers: string[], rows: (string | number | Date)[][]) {
  const book = new ExcelJS.Workbook(),
    sheet = book.addWorksheet("Data");
  sheet.addRow(headers);
  rows.forEach((r) => sheet.addRow(r));
  return Buffer.from(await book.xlsx.writeBuffer());
}
const peopleHeaders = ["id", "nama", "tanggal_bergabung", "hadir"];

async function importPeople(page: Page, rows: (string | number | Date)[][]) {
  const buffer = await workbook(peopleHeaders, rows);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Impor Excel", exact: true }).click();
  await (await chooser).setFiles({
    name: "peserta.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer,
  });
}

test("add-only import validates the whole file and skips existing IDs", async ({
  page,
}) => {
  await page.goto("/#people");
  const dialog = page.getByRole("dialog");
  await importPeople(page, [
    ["P-01", "Peserta Senior", new Date("2020-01-01T00:00:00Z"), "Ya"],
    ["P-02", "Peserta Baru", "2026-01-01", "Tidak"],
  ]);
  await expect(dialog.getByLabel("Mode impor")).toHaveValue("add");
  await expect(dialog.getByRole("status")).toContainText("2 baru · 0 diperbarui · 0 dilewati");
  await dialog.getByRole("button", { name: "Simpan impor" }).click();
  await expect(
    page.getByRole("cell", { name: "2020-01-01", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "Tidak hadir", exact: true }),
  ).toBeVisible();
  await importPeople(page, [
    ["P-03", "Valid", "2020-01-01", "Ya"],
    ["P-01", "ID lama dengan tanggal salah", "2099-01-01", "Ya"],
  ]);
  await expect(page.getByRole("alert")).toContainText("Tanggal bergabung P-01");
  await expect(dialog).toBeHidden();
  await expect(page.getByText("2 peserta", { exact: true })).toBeVisible();
  await importPeople(page, [
    ["P-03", "Valid", "2020-01-01", "Ya"],
    ["P-03", "Baris duplikat", "2020-01-01", "Ya"],
  ]);
  await expect(page.getByRole("alert")).toContainText("ID karyawan duplikat: P-03");
  await expect(dialog).toBeHidden();
  await importPeople(page, [
    ["P-03", "Valid", "2020-01-01", "Ya"],
    [],
    ["P-04", "Hadir Tidak Valid", "2020-01-01", "Mungkin"],
  ]);
  await expect(page.getByRole("alert")).toContainText("Baris 4: hadir harus Ya atau Tidak.");
  await expect(dialog).toBeHidden();
  await importPeople(page, [
    ["P-01", "Nama dari Excel", "2020-01-01", "Tidak"],
    ["P-03", "Peserta Tambahan", "2020-01-01", "Ya"],
  ]);
  await expect(dialog.getByRole("status")).toContainText("1 baru · 0 diperbarui · 1 dilewati");
  await dialog.getByRole("button", { name: "Simpan impor" }).click();
  await expect(page.getByText("Peserta Senior", { exact: false })).toBeVisible();
  await expect(page.getByText("Peserta Tambahan", { exact: false })).toBeVisible();
  await expect(page.getByText("Nama dari Excel", { exact: false })).toHaveCount(0);
});

test("add and update previews changed rows without changing participants absent from the file", async ({ page }) => {
  await page.goto("/#people");
  const dialog = page.getByRole("dialog");
  const save = dialog.getByRole("button", { name: "Simpan impor" });
  await importPeople(page, [
    ["P-01", "Nama Lama", "2020-01-01", "Ya"],
    ["P-02", "Sama", "2020-01-01", "Ya"],
    ["P-03", "Di Luar Berkas", "2020-01-01", "Ya"],
  ]);
  await save.click();
  await expect(dialog).toBeHidden();
  await importPeople(page, [
    ["P-01", "Nama Baru", "2021-02-03", "Tidak"],
    ["P-02", "Sama", "2020-01-01", "Ya"],
    ["P-04", "Peserta Tambahan", "2020-01-01", "Ya"],
  ]);
  await dialog.getByLabel("Mode impor").selectOption({ label: "Tambah & perbarui" });
  await expect(dialog.getByRole("status")).toContainText("1 baru · 1 diperbarui · 1 dilewati");
  await expect(page.getByRole("row").filter({ hasText: "Nama Lama" })).toBeVisible();
  await save.click();
  await expect(dialog).toBeHidden();
  await page.reload();
  const corrected = page.getByRole("row").filter({ hasText: "Nama Baru" });
  await expect(corrected).toContainText("2021-02-03");
  await expect(corrected).toContainText("Tidak hadir");
  await expect(page.getByRole("row").filter({ hasText: "Di Luar Berkas" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Peserta Tambahan" })).toBeVisible();
});

test("replace previews removed IDs and requires separate confirmation", async ({ page }) => {
  await page.goto("/#people");
  const dialog = page.getByRole("dialog");
  const save = dialog.getByRole("button", { name: "Simpan impor" });
  await importPeople(page, [
    ["P-01", "Nama Lama", "2020-01-01", "Ya"],
    ["P-02", "Peserta Akan Hilang", "2020-01-01", "Ya"],
  ]);
  await save.click();
  await expect(dialog).toBeHidden();

  const replacement = [
    ["P-01", "Nama Baru", "2020-01-01", "Ya"],
    ["P-03", "Peserta Tambahan", "2020-01-01", "Tidak"],
  ];
  await importPeople(page, replacement);
  const mode = dialog.getByLabel("Mode impor");
  const confirmation = dialog.getByRole("checkbox", { name: "Konfirmasi penggantian daftar peserta" });
  await expect(confirmation).toBeHidden();
  await mode.selectOption({ label: "Ganti seluruh daftar" });
  await expect(dialog.getByRole("status")).toContainText("1 baru · 1 diperbarui · 0 dilewati · 1 akan dihapus");
  await expect(save).toBeDisabled();
  await confirmation.check();
  await mode.selectOption({ label: "Tambah baru saja" });
  await mode.selectOption({ label: "Ganti seluruh daftar" });
  await expect(confirmation).not.toBeChecked();
  await expect(save).toBeDisabled();
  await dialog.getByRole("button", { name: "Batal" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Peserta Akan Hilang" })).toBeVisible();

  await importPeople(page, replacement);
  await mode.selectOption({ label: "Ganti seluruh daftar" });
  await confirmation.check();
  await save.click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: "Nama Baru" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Peserta Tambahan" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Peserta Akan Hilang" })).toHaveCount(0);
});

test("live import updates registered participants with one reason and keeps protected statuses", async ({ page }) => {
  const fixture: State = {
    ...initialState(),
    status: "live",
    duration: 10,
    people: [
      { id: "A", name: "Peserta Aktif", joined: "2020-01-01", present: true },
      { id: "B", name: "Peserta Nonaktif", joined: "2020-01-01", present: false, inactiveReason: "Sudah pulang" },
      { id: "C", name: "Pemenang", joined: "2020-01-01", present: true },
      { id: "D", name: "Peserta Lain", joined: "2020-01-01", present: true },
    ],
    gifts: [{ id: "voucher", name: "Voucher", quantity: 2, minYears: 0 }],
    awards: [{
      id: "award",
      personId: "C",
      personName: "Pemenang",
      unitId: "voucher:1",
      giftName: "Voucher",
      at: "2026-11-05T08:00:00.000Z",
    }],
  };
  await page.goto("/#backup");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Pulihkan cadangan" }).click();
  await (await chooser).setFiles({
    name: "peserta.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await page.getByRole("button", { name: "Pulihkan sesi" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "Peserta", exact: true }).click();

  await importPeople(page, [
    ["A", "Nama Aktif Dikoreksi", "2020-02-01", "Tidak"],
    ["B", "Nama Nonaktif Dikoreksi", "2020-01-01", "Ya"],
    ["C", "Nama Pemenang Dikoreksi", "2020-01-01", "Tidak"],
    ["E", "ID Baru", "2020-01-01", "Ya"],
  ]);
  const dialog = page.getByRole("dialog");
  const save = dialog.getByRole("button", { name: "Simpan impor" });
  const reason = dialog.getByRole("textbox", { name: "Alasan koreksi" });
  await expect(dialog.getByLabel("Mode impor").locator("option")).toHaveText(["Perbarui peserta terdaftar"]);
  await expect(dialog.getByRole("status")).toContainText("0 baru · 3 diperbarui · 1 dilewati");
  await expect(dialog.getByRole("status")).toContainText("Status hadir pemenang dipertahankan");
  await expect(reason).toHaveCount(1);
  await save.click();
  await expect(dialog).toBeVisible();
  await reason.fill("Koreksi daftar panitia");
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("row").filter({ hasText: "Nama Aktif Dikoreksi" })).toContainText("Tidak hadir");
  const inactive = page.getByRole("row").filter({ hasText: "Nama Nonaktif Dikoreksi" });
  await expect(inactive).toContainText("Nonaktif");
  await expect(inactive).toContainText("Sudah pulang");
  await expect(page.getByRole("row").filter({ hasText: "ID Baru" })).toHaveCount(0);

  await page.getByRole("button", { name: "Cadangan", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Unduh cadangan JSON" }).click();
  const saved: State = JSON.parse(await readFile((await (await download).path())!, "utf8"));
  expect(saved.people.find((person) => person.id === "C")?.present).toBe(true);
  expect(saved.audit.filter((entry) => entry.type === "Koreksi peserta").map((entry) => entry.reason))
    .toEqual(Array(3).fill("Koreksi daftar panitia"));

  await page.getByRole("button", { name: "Undian", exact: true }).click();
  await page.getByRole("button", { name: "Spin hadiah", exact: true }).click();
  await page.getByRole("button", { name: "Peserta", exact: true }).click();
  await expect(page.getByRole("button", { name: "Impor Excel", exact: true })).toBeDisabled();
});

test("Excel gift import and template remain available in settings", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Pengaturan", exact: true }).click();
  await page.getByLabel("Password", { exact: true }).fill("12345");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Buka pengaturan", exact: true })
    .click();
  const upload = async (headers: string[], rows: (string | number)[][]) => {
    const buffer = await workbook(headers, rows);
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Impor Excel", exact: true }).click();
    await (await chooser).setFiles({
      name: "hadiah.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer,
    });
  };
  const headers = ["nama", "jumlah", "kategori"];
  await upload(headers, [["Rice cooker", 2, "Umum"], ["TV", 3, 5]]);
  await expect(page.getByRole("dialog")).toContainText(
    "2 jenis hadiah; 5 unit",
  );
  await page.getByRole("button", { name: "Tambahkan data" }).click();
  await expect(page.locator(".category-settings tbody tr")).toHaveCount(2);
  await expect(page.getByRole("row", { name: /Rice cooker/ }).getByRole("cell", { name: "Tidak" })).toBeVisible();
  await upload([...headers, "utama"], [["Laptop", 1, 5, " Ya "], ["Voucher", 1, "Umum", ""]]);
  await page.getByRole("button", { name: "Tambahkan data" }).click();
  await expect(page.getByRole("row", { name: /Laptop/ }).getByRole("cell", { name: "Ya" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Voucher/ }).getByRole("cell", { name: "Tidak" })).toBeVisible();
  await upload([...headers, "utama"], [["Koper", 1, "Umum", "Kadang"]]);
  await expect(page.getByRole("alert")).toContainText("utama harus Ya, Tidak, atau kosong");
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Template Excel", exact: true })
    .click();
  const path = await (await download).path();
  const template = new ExcelJS.Workbook();
  await template.xlsx.readFile(path!);
  expect(template.worksheets[0].getRow(1).values).toEqual([
    ,
    "nama",
    "jumlah",
    "kategori",
    "utama",
  ]);
});
