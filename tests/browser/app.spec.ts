import { test, expect, type Page } from "@playwright/test";
async function sample(page: Page) {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Isi data contoh", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Isi data contoh", exact: true })
    .click();
  await expect(page.getByText("8 peserta terdaftar")).toBeVisible();
  await page.getByLabel("Durasi setiap spin").selectOption("3");
  await page.getByRole("button", { name: "Simpan pengaturan" }).click();
  await page.getByRole("button", { name: "Mulai acara & kunci data" }).click();
  await page.getByRole("button", { name: "Mulai & kunci data" }).click();
  await expect(
    page.getByRole("button", { name: "Spin hadiah", exact: true }),
  ).toBeVisible();
}
test("separate projector synchronizes, reload preserves selected draw, confirmation persists", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await sample(page);
  const popup = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Buka layar proyektor" }).click();
  const stage = await popup;
  await expect(stage).toHaveURL(/\/projector$/);
  await expect(stage.getByText("Hadiah berikutnya")).toBeVisible();
  await page.getByRole("button", { name: "Spin hadiah", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Mengundi hadiah…" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Spin nama", exact: true }),
  ).toBeVisible();
  const prize = await page.locator(".control-value").textContent();
  await expect(stage.locator(".stage h1")).toHaveText(prize!);
  await page.getByRole("button", { name: "Spin nama", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Mengundi nama…" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Konfirmasi pemenang", exact: true }),
  ).toBeVisible();
  const candidate = await page.locator(".control-value").textContent();
  await expect(stage.locator(".winner-name")).toHaveText(candidate!);
  await page
    .getByRole("button", { name: "Konfirmasi pemenang", exact: true })
    .click();
  await expect(stage.getByText("SELAMAT UNTUK")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Putaran berikutnya", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".statline")).toContainText("7 peserta aktif");
  await expect(page.locator(".statline")).toContainText("5 unit tersisa");
  await expect(stage.locator("body")).not.toContainText("Kategori hadiah");
  await expect(stage.locator("body")).not.toContainText("Masa kerja");
  expect(errors).toEqual([]);
  await page.screenshot({ path: "test-results/panitia.png", fullPage: true });
  await stage.screenshot({
    path: "test-results/proyektor.png",
    fullPage: true,
  });
});
test("absent participant redraws same gift, timer persists, undo returns stock with audit", async ({
  page,
}) => {
  await sample(page);
  await page.getByRole("button", { name: "Spin hadiah", exact: true }).click();
  await page.getByRole("button", { name: "Spin nama", exact: true }).click();
  await page.getByRole("button", { name: "Mulai timer 60 detik" }).click();
  await expect(page.locator("#call-timer")).toContainText("detik");
  await page.reload();
  await expect(page.locator("#call-timer")).toContainText("detik");
  const name = await page.locator(".control-value").textContent();
  await page
    .getByRole("button", { name: "Tidak hadir, undi ulang", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Keluarkan & siapkan undi ulang" })
    .click();
  await expect(page.locator(".statline")).toContainText("6 unit tersisa");
  await expect(page.locator(".statline")).toContainText("7 peserta aktif");
  await page.getByRole("button", { name: "Spin nama", exact: true }).click();
  await page
    .getByRole("button", { name: "Konfirmasi pemenang", exact: true })
    .click();
  await expect(page.locator(".control-value")).not.toHaveText(name!);
  await page.getByRole("button", { name: "Riwayat", exact: true }).click();
  await page
    .getByRole("button", { name: "Batalkan kemenangan", exact: true })
    .click();
  await page
    .getByLabel("Alasan pembatalan")
    .fill("Operator salah melakukan konfirmasi");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Batalkan kemenangan", exact: true })
    .click();
  await expect(page.getByText("Dibatalkan", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Undian", exact: true }).click();
  await expect(page.locator(".statline")).toContainText("6 unit tersisa");
});
test("manual entries, invalid input handling, export/import backup, and mobile layout", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Peserta", exact: true }).click();
  await page.getByRole("button", { name: "Tambah peserta" }).click();
  await page.getByLabel("ID karyawan", { exact: true }).fill("EMP-X");
  await page.getByLabel("Nama lengkap").fill("<script>alert(1)</script>");
  await page.getByLabel("Tanggal bergabung").fill("2020-01-01");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Simpan", exact: true })
    .click();
  await expect(
    page.getByRole("cell", {
      name: "<script>alert(1)</script> EMP-X",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hadiah", exact: true }).click();
  await page.getByRole("button", { name: "Tambah hadiah" }).click();
  await page.getByLabel("Nama hadiah").fill("TV");
  await page.getByLabel("Jumlah unit").fill("3");
  await page.getByLabel("Kategori", { exact: true }).selectOption("5");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Simpan", exact: true })
    .click();
  await page.getByRole("button", { name: "Cadangan", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Unduh cadangan JSON" }).click();
  const backup = await download;
  const file = await backup.path();
  expect(file).toBeTruthy();
  await page
    .getByRole("button", { name: "Buat acara baru", exact: true })
    .click();
  await page.getByRole("button", { name: "Ya, lanjutkan" }).click();
  const choose = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Pulihkan cadangan", exact: true })
    .click();
  await (await choose).setFiles(file!);
  await page.getByRole("button", { name: "Pulihkan sesi" }).click();
  await expect(page.getByText("1 peserta terdaftar")).toBeVisible();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  }
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
});
test("two operator windows serialize draw selection without consuming multiple results", async ({
  page,
  context,
}) => {
  await sample(page);
  const second = await context.newPage();
  await second.goto("/#draw");
  await expect(
    second.getByRole("button", { name: "Spin hadiah", exact: true }),
  ).toBeVisible();
  await Promise.all([
    page.evaluate(() =>
      document
        .querySelector<HTMLButtonElement>("[data-action=spin-gift]")
        ?.click(),
    ),
    second.evaluate(() =>
      document
        .querySelector<HTMLButtonElement>("[data-action=spin-gift]")
        ?.click(),
    ),
  ]);
  await expect(
    page.getByRole("button", { name: "Spin nama", exact: true }),
  ).toBeVisible();
  await expect(
    second.getByRole("button", { name: "Spin nama", exact: true }),
  ).toBeVisible();
  expect(await page.locator(".control-value").textContent()).toEqual(
    await second.locator(".control-value").textContent(),
  );
  await page.getByRole("button", { name: "Riwayat", exact: true }).click();
  await expect(
    page.getByRole("cell", { name: "Hadiah terpilih", exact: true }),
  ).toHaveCount(1);
});
