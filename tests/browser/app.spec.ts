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

test("projector runs a round and protects the gift reveal and celebration", async ({
  page,
  context,
}) => {
  await sample(page);
  const stage = await context.newPage();
  await stage.goto("/projector");
  await expect(stage.getByText("Hadiah berikutnya")).toBeVisible();
  await page.close();

  const clickStage = () =>
    stage.getByRole("region", { name: "Layar acara" }).click({
      position: { x: 40, y: 110 },
    });
  const shortcutHint = stage.getByText("atau klik layar / Spasi");

  await clickStage();
  await expect(stage.getByRole("button", { name: "Spin nama" })).toBeVisible();
  await expect(shortcutHint).toBeHidden();
  await clickStage();
  await stage.keyboard.press("Space");
  await stage.keyboard.press("Enter");
  await expect(shortcutHint).toBeVisible();
  await expect(stage.getByText("HADIAH PUTARAN INI")).toBeVisible();

  await stage.keyboard.press("Space");
  const confirm = stage.getByRole("button", { name: "Konfirmasi pemenang" });
  await expect(confirm).toBeVisible();
  await stage.keyboard.press("Enter");
  await expect(confirm).toBeVisible();
  await stage.getByRole("button", { name: "Mulai timer 60 detik" }).click();
  await expect(stage.getByRole("timer")).toHaveText(/MC · \d+ detik/);
  await stage.reload();
  await expect(stage.getByRole("timer")).toHaveText(/MC · \d+ detik/);
  await confirm.click();

  const celebrate = stage.getByRole("button", { name: "Rayakan lagi" });
  await expect(celebrate).toBeVisible();
  await expect(stage.getByRole("timer")).toBeHidden();
  await expect(shortcutHint).toBeHidden();
  await clickStage();
  await stage.keyboard.press("Space");
  await stage.keyboard.press("Enter");
  await expect(shortcutHint).toBeVisible();
  await expect(stage.getByText("SELAMAT UNTUK")).toBeVisible();

  await celebrate.click();
  await expect(shortcutHint).toBeHidden();
  await stage.getByRole("button", { name: "Putaran berikutnya" }).click();
  await expect(stage.getByText("Hadiah berikutnya")).toBeVisible();
  await expect(stage.getByRole("alert")).toBeHidden();
});

test("Space runs the admin draw action and leaves an open dialog alone", async ({
  page,
}) => {
  await sample(page);
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Spin nama" })).toBeVisible();
  await page.keyboard.press("Space");
  const confirm = page.getByRole("button", { name: "Konfirmasi pemenang" });
  await expect(confirm).toBeVisible();
  await page.getByRole("button", { name: "Tidak hadir, undi ulang" }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("dialog", { name: "Peserta tidak hadir?" })).toBeVisible();
  const reason = page.getByRole("textbox", { name: "Alasan" });
  await reason.fill("Sedang");
  await reason.press("End");
  await page.keyboard.press("Space");
  await expect(reason).toHaveValue("Sedang ");
  await page.getByRole("dialog").getByRole("heading").click();
  await page.keyboard.press("Space");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("heading", { name: "Jalankan undian" }).click();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Putaran berikutnya" })).toBeVisible();
});
