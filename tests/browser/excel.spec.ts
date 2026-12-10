import { test, expect } from "@playwright/test";
import ExcelJS from "exceljs";
async function workbook(headers: string[], rows: (string | number | Date)[][]) {
  const book = new ExcelJS.Workbook(),
    sheet = book.addWorksheet("Data");
  sheet.addRow(headers);
  rows.forEach((r) => sheet.addRow(r));
  return Buffer.from(await book.xlsx.writeBuffer());
}
test("Excel import validates whole batch, preserves dates and rejects duplicate IDs", async ({
  page,
}) => {
  await page.goto("/#people");
  const first = await workbook(
    ["id", "nama", "tanggal_bergabung", "hadir"],
    [
      ["P-01", "Peserta Senior", new Date("2020-01-01T00:00:00Z"), "Ya"],
      ["P-02", "Peserta Baru", "2026-01-01", "Tidak"],
    ],
  );
  let chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Impor Excel", exact: true }).click();
  await (
    await chooser
  ).setFiles({
    name: "peserta.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: first,
  });
  await expect(page.getByRole("dialog")).toContainText(
    "2 peserta; 1 berstatus hadir",
  );
  await page.getByRole("button", { name: "Tambahkan data" }).click();
  await expect(
    page.getByRole("cell", { name: "2020-01-01", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "Tidak hadir", exact: true }),
  ).toBeVisible();
  const invalid = await workbook(
    ["id", "nama", "tanggal_bergabung", "hadir"],
    [
      ["P-03", "Valid", "2020-01-01", "Ya"],
      ["P-04", "Invalid", "2099-01-01", "Ya"],
    ],
  );
  chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Impor Excel", exact: true }).click();
  await (
    await chooser
  ).setFiles({
    name: "invalid.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: invalid,
  });
  await expect(page.getByRole("alert")).toContainText("Tanggal bergabung");
  await expect(page.getByText("2 peserta", { exact: true })).toBeVisible();
  chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Impor Excel", exact: true }).click();
  await (
    await chooser
  ).setFiles({
    name: "duplicate.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: first,
  });
  await expect(page.getByRole("alert")).toContainText("sudah ada");
  await page.getByRole("button", { name: "Pengaturan", exact: true }).click();
  await page.getByLabel("Password", { exact: true }).fill("12345");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Buka pengaturan", exact: true })
    .click();
  const giftFile = await workbook(
    ["nama", "jumlah", "kategori"],
    [
      ["Rice cooker", 2, "Umum"],
      ["TV", 3, 5],
    ],
  );
  chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Impor Excel", exact: true }).click();
  await (
    await chooser
  ).setFiles({
    name: "hadiah.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: giftFile,
  });
  await expect(page.getByRole("dialog")).toContainText(
    "2 jenis hadiah; 5 unit",
  );
  await page.getByRole("button", { name: "Tambahkan data" }).click();
  await expect(page.locator(".category-settings tbody tr")).toHaveCount(2);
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
  ]);
});
