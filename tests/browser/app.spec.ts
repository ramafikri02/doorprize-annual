import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { initialState, type State } from "../../src/model";
async function prepareSample(page: Page) {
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
}
async function startEvent(page: Page) {
  await page.getByRole("button", { name: "Mulai acara & kunci data" }).click();
  await page.getByRole("button", { name: "Mulai & kunci data" }).click();
  await expect(
    page.getByRole("button", { name: "Spin hadiah", exact: true }),
  ).toBeVisible();
}
async function sample(page: Page) {
  await prepareSample(page);
  await startEvent(page);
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

test("admin and projector toggle a shared recap between rounds", async ({
  page,
  context,
}) => {
  await sample(page);
  const first = await context.newPage();
  const second = await context.newPage();
  await Promise.all([first.goto("/projector"), second.goto("/projector")]);

  const recap = (view: Page) => view.getByRole("button", { name: "Rekap pemenang" });
  const heading = (view: Page) => view.getByRole("heading", { name: "Rekap pemenang" });
  await recap(page).click();
  await expect(heading(first)).toBeVisible();
  await expect(heading(second)).toBeVisible();

  await first.getByRole("region", { name: "Layar acara" }).click();
  await first.keyboard.press("Space");
  await first.keyboard.press("Enter");
  await first.reload();
  await expect(recap(first)).toHaveAttribute("aria-pressed", "true");
  await expect(first.getByText("Belum ada pemenang.")).toBeVisible();

  await recap(first).click();
  await expect(heading(second)).toBeHidden();
  await expect(recap(page)).toHaveAttribute("aria-pressed", "false");
  await first.getByRole("button", { name: "Spin hadiah" }).click();
  await expect(recap(first)).toBeHidden();
  await expect(recap(page)).toBeHidden();
  await first.getByRole("button", { name: "Spin nama" }).click();
  const confirm = first.getByRole("button", { name: "Konfirmasi pemenang" });
  await expect(confirm).toBeVisible();
  await expect(recap(first)).toBeHidden();
  const winner = await first.locator(".winner-name").innerText();
  const gift = await first.locator(".winner-gift").innerText();
  await confirm.click();
  await expect(recap(first)).toBeVisible();
  await expect(first.getByText("atau klik layar / Spasi")).toBeHidden();
  await recap(first).press("Enter");
  const winners = second.getByRole("list", { name: "Daftar pemenang" });
  await expect(winners.getByRole("listitem")).toHaveCount(1);
  await expect(winners.getByText(winner, { exact: true })).toBeVisible();
  await expect(winners.getByText(gift, { exact: true })).toBeVisible();
  await expect(winners).not.toContainText(/EMP-|Kategori|Masa kerja/);
});

test("closing screen automatically shows and scrolls a long recap", async ({
  page,
  context,
}) => {
  const date = "2026-11-05";
  const people = Array.from({ length: 90 }, (_, i) => ({
    id: `Private-${i + 1}`,
    name: `Pemenang ${i + 1}`,
    joined: "2020-01-01",
    present: true,
  }));
  const state: State = {
    ...initialState(),
    date,
    status: "finished",
    people,
    gifts: [{ id: "voucher", name: "Voucher", quantity: 90, minYears: 0 }],
    awards: people.map((person, i) => ({
      id: `award-${i + 1}`,
      personId: person.id,
      personName: person.name,
      unitId: `voucher:${i + 1}`,
      giftName: "Voucher",
      at: `${date}T08:00:00.000Z`,
      ...(i === 1
        ? { voidedAt: `${date}T09:00:00.000Z`, voidReason: "Hasil dibatalkan" }
        : {}),
    })),
  };
  await page.goto("/#backup");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Pulihkan cadangan" }).click();
  await (await chooser).setFiles({
    name: "cadangan-lama.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.getByRole("button", { name: "Pulihkan sesi" }).click();
  await expect(page.getByText("Undian selesai")).toBeVisible();

  const stage = await context.newPage();
  await stage.goto("/projector");
  await expect(stage.getByRole("heading", { name: "Sampai jumpa!" })).toBeVisible();
  const winners = stage.getByRole("list", { name: "Daftar pemenang" });
  const rows = winners.getByRole("listitem");
  await expect(rows).toHaveCount(89);
  await expect(rows.nth(0)).toContainText("Pemenang 1");
  await expect(rows.nth(1)).toContainText("Pemenang 3");
  await expect(rows.last()).toContainText("Pemenang 90");
  await expect(winners.getByText("Pemenang 2", { exact: true })).toHaveCount(0);
  await expect(winners).not.toContainText("Private-");
  const originalY = await rows.first().evaluate((row) => row.getBoundingClientRect().top);
  await expect
    .poll(() => rows.first().evaluate((row) => row.getBoundingClientRect().top))
    .toBeLessThan(originalY - 12);

  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await stage.setViewportSize({ width, height });
    expect(await stage.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    }))).toEqual({ width, height });
  }
});

test("table attendance saves in setup and status counts follow search", async ({ page }) => {
  await prepareSample(page);
  await page.getByRole("button", { name: "Peserta", exact: true }).click();
  const filters = page.getByRole("group", { name: "Filter status peserta" });
  const andi = page.getByRole("row").filter({ hasText: "Andi Pratama" });

  await expect(filters.getByRole("button", { name: "Semua 8" })).toHaveAttribute("aria-pressed", "true");
  await andi.getByRole("button", { name: "Tandai tidak hadir", exact: true }).click();
  await expect(andi.getByRole("button", { name: "Tandai hadir", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.reload();

  await expect(filters.getByRole("button", { name: "Hadir 7", exact: true })).toBeVisible();
  await filters.getByRole("button", { name: "Tidak hadir 1", exact: true }).click();
  await expect(andi).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Budi Santoso" })).toHaveCount(0);

  const search = page.getByRole("textbox", { name: "Cari nama atau ID karyawan" });
  await search.fill("EMP-002");
  await expect(page.getByText("Belum ada peserta yang cocok")).toBeVisible();
  await expect(filters.getByRole("button", { name: "Tidak hadir 0", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(filters.getByRole("button", { name: "Sudah menang 0", exact: true })).toBeVisible();
  await expect(filters.getByRole("button", { name: "Nonaktif 0", exact: true })).toBeVisible();
  await filters.getByRole("button", { name: "Hadir 1", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "Budi Santoso" })).toBeVisible();
  await expect(andi).toHaveCount(0);
});

test("table protects active draws and winners, logs corrections, and reopens the event", async ({ page }) => {
  const fixture: State = {
    ...initialState(),
    date: "2026-11-05",
    duration: 3,
    people: [
      { id: "A", name: "Andi Pratama", joined: "2020-01-01", present: true },
      { id: "B", name: "Budi Santoso", joined: "2020-01-01", present: true },
    ],
    gifts: [{ id: "voucher", name: "Voucher", quantity: 2, minYears: 0 }],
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
  await startEvent(page);

  const andi = page.getByRole("row").filter({ hasText: "Andi Pratama" });
  const budi = page.getByRole("row").filter({ hasText: "Budi Santoso" });
  const people = page.getByRole("button", { name: "Peserta", exact: true });
  const draw = page.getByRole("button", { name: "Undian", exact: true });
  const dialog = page.getByRole("dialog");
  const reason = dialog.getByRole("textbox", { name: "Alasan koreksi" });
  const completeCorrection = async (label: string, value: string) => {
    await expect(reason).toBeVisible();
    await reason.fill(value);
    await dialog.getByRole("button", { name: label, exact: true }).click();
    await expect(dialog).toBeHidden();
  };

  await people.click();
  await budi.getByRole("button", { name: "Tandai tidak hadir", exact: true }).click();
  await expect(reason).toHaveAttribute("required", "");
  await dialog.getByRole("button", { name: "Tandai tidak hadir", exact: true }).click();
  await expect(dialog).toBeVisible();
  await completeCorrection("Tandai tidak hadir", "Peserta belum datang");

  await draw.click();
  await page.getByRole("button", { name: "Spin hadiah", exact: true }).click();
  await people.click();
  await expect(budi.getByRole("button", { name: "Tandai hadir", exact: true })).toBeDisabled();
  await draw.click();
  await page.getByRole("button", { name: "Spin nama", exact: true }).click();
  await page.getByRole("button", { name: "Konfirmasi pemenang", exact: true }).click();

  await people.click();
  await expect(andi.getByText("Sudah menang", { exact: true })).toBeVisible();
  await expect(andi.getByRole("button", { name: /Tandai/ })).toHaveCount(0);
  await andi.getByRole("button", { name: "Koreksi", exact: true }).click();
  await expect(dialog.getByRole("checkbox", { name: "Sudah dikonfirmasi hadir" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Batal", exact: true }).click();
  await budi.getByRole("button", { name: "Tandai hadir", exact: true }).click();
  await completeCorrection("Tandai hadir", "Peserta sudah datang");

  await draw.click();
  await page.getByRole("button", { name: "Putaran berikutnya", exact: true }).click();
  await page.getByRole("button", { name: "Spin hadiah", exact: true }).click();
  await page.getByRole("button", { name: "Spin nama", exact: true }).click();
  await page.getByRole("button", { name: "Tidak hadir, undi ulang", exact: true }).click();
  await dialog.getByRole("button", { name: "Keluarkan & siapkan undi ulang" }).click();
  await expect(page.getByRole("button", { name: "Undian selesai", exact: true })).toBeVisible();

  await people.click();
  await page.getByRole("button", { name: "Nonaktif 1", exact: true }).click();
  await budi.getByRole("button", { name: "Aktifkan kembali", exact: true }).click();
  await expect(reason).toHaveAttribute("required", "");
  await completeCorrection("Aktifkan kembali", "Peserta ternyata ada di lokasi");
  await expect(page.getByRole("button", { name: "Nonaktif 0", exact: true })).toBeVisible();
  await draw.click();
  await expect(page.getByRole("button", { name: "Spin hadiah", exact: true })).toBeEnabled();

  await page.getByRole("button", { name: "Riwayat", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Perubahan kehadiran", exact: true })).toHaveCount(2);
  await expect(page.getByRole("cell", { name: "Peserta diaktifkan kembali", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: /Andi Pratama/ })).toBeVisible();
});

test("selecting all filtered participants spans pages and bulk deletion requires confirmation", async ({ page }) => {
  const fixture: State = {
    ...initialState(),
    people: [
      ...Array.from({ length: 52 }, (_, i) => ({
        id: `A-${i + 1}`,
        name: `Tim A ${i + 1}`,
        joined: "2020-01-01",
        present: true,
        ...(i === 51 ? { inactiveReason: "Sudah pulang" } : {}),
      })),
      { id: "A-53", name: "Tim A 53", joined: "2020-01-01", present: false },
      { id: "B-1", name: "Tim B 1", joined: "2020-01-01", present: true },
    ],
  };
  await restoreParticipants(page, fixture);

  const search = page.getByRole("textbox", { name: "Cari nama atau ID karyawan" });
  await search.fill("Tim A");
  await page.getByRole("button", { name: "Hadir 51", exact: true }).click();
  const all = page.getByRole("checkbox", { name: "Pilih semua hasil filter" });
  const first = page.getByRole("checkbox", { name: "Pilih Tim A 1 (A-1)", exact: true });
  await first.check();
  await expect(page.getByText("1 peserta dipilih", { exact: true })).toBeVisible();
  await expect(all).toHaveJSProperty("indeterminate", true);
  await all.click();
  await expect(page.getByText("51 peserta dipilih", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Berikutnya", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Pilih Tim A 51 (A-51)" })).toBeChecked();

  const remove = page.getByRole("button", { name: "Hapus yang dipilih", exact: true });
  const dialog = page.getByRole("dialog");
  await remove.click();
  await expect(dialog).toContainText("51 peserta");
  await dialog.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(page.getByText("51 peserta dipilih", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Persiapan", exact: true }).click();
  await page.getByRole("button", { name: "Peserta", exact: true }).click();
  await expect(page.getByText("0 peserta dipilih", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Semua 53", exact: true }).click();
  await all.check();
  await remove.click();
  await expect(dialog).toContainText("53 peserta");
  await dialog.getByRole("button", { name: "Hapus yang dipilih", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "52 peserta dihapus. 1 peserta dilewati." })).toBeVisible();
  await expect(page.getByText("0 peserta dipilih", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: "Tim A 52" })).toContainText("Nonaktif");
  await expect(page.getByRole("row").filter({ hasText: "Tim A 51" })).toHaveCount(0);
  const otherTeam = page.getByRole("row").filter({ hasText: "Tim B 1" });
  await otherTeam.getByRole("checkbox").check();
  await otherTeam.getByRole("button", { name: "Hapus", exact: true }).click();
  await dialog.getByRole("button", { name: "Ya, lanjutkan", exact: true }).click();
  await expect(otherTeam).toHaveCount(0);
  await expect(page.getByText("0 peserta dipilih", { exact: true })).toBeVisible();
  await expect(remove).toBeDisabled();
});

test("bulk attendance rolls back a failed save and records one correction on retry", async ({ page }) => {
  const fixture: State = {
    ...initialState(),
    status: "live",
    people: ["A", "B", "C", "D", "E"].map((id) => ({
      id,
      name: id === "E" ? "Tim lain" : `Tim A ${id}`,
      joined: "2020-01-01",
      present: true,
      ...(id === "B" ? { inactiveReason: "Sudah pulang" } : {}),
    })),
    gifts: [{ id: "voucher", name: "Voucher", quantity: 2, minYears: 0 }],
    awards: [{
      id: "award",
      personId: "A",
      personName: "Tim A A",
      unitId: "voucher:1",
      giftName: "Voucher",
      at: "2026-11-05T08:00:00.000Z",
    }],
  };
  await restoreParticipants(page, fixture);

  const bulk = page.getByRole("group", { name: "Aksi massal peserta" });
  const all = bulk.getByRole("checkbox", { name: "Pilih semua hasil filter" });
  const search = page.getByRole("textbox", { name: "Cari nama atau ID karyawan" });
  const dialog = page.getByRole("dialog");
  const reason = dialog.getByRole("textbox", { name: "Alasan koreksi" });
  const absent = dialog.getByRole("button", { name: "Tandai tidak hadir", exact: true });
  const explanation = "Belum tiba di lokasi";
  await expect(bulk.getByRole("button", { name: "Hapus yang dipilih" })).toHaveCount(0);
  await search.fill("Tim A");
  await all.check();
  await bulk.getByRole("button", { name: "Tandai tidak hadir", exact: true }).click();
  await expect(reason).toHaveCount(1);
  await absent.click();
  await expect(dialog).toBeVisible();
  await expect(reason).toHaveAttribute("required", "");
  await reason.fill(explanation);

  // Abort at the storage boundary after the private and public writes are queued.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      const request = put.call(this, value, key);
      if (this.name === "documents" && key === "public") {
        IDBObjectStore.prototype.put = put;
        this.transaction.abort();
      }
      return request;
    };
  });
  await absent.click();
  await expect(dialog.getByRole("alert")).toContainText("Penyimpanan gagal");
  await dialog.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(bulk.getByText("4 peserta dipilih")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Hadir 3", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Tidak hadir 0", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Riwayat", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Perubahan kehadiran massal" })).toHaveCount(0);
  await page.getByRole("button", { name: "Peserta", exact: true }).click();

  await search.fill("Tim A");
  await all.check();
  await bulk.getByRole("button", { name: "Tandai tidak hadir", exact: true }).click();
  await reason.fill(explanation);
  await absent.click();
  await expect(page.getByRole("status").filter({
    hasText: "2 peserta ditandai tidak hadir. 2 peserta dilewati.",
  })).toBeVisible();
  await expect(bulk.getByText("0 peserta dipilih")).toBeVisible();
  await page.getByRole("button", { name: "Riwayat", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Perubahan kehadiran massal" })).toHaveCount(1);

  await page.getByRole("button", { name: "Cadangan", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Unduh cadangan JSON" }).click();
  const saved: State = JSON.parse(await readFile((await (await download).path())!, "utf8"));
  expect(saved.people.map((person) => person.present)).toEqual([true, true, false, false, true]);
  expect(saved.audit.filter((entry) => entry.type === "Perubahan kehadiran massal")).toEqual([
    expect.objectContaining({ detail: "2 peserta ditandai tidak hadir. ID: C, D.", reason: explanation }),
  ]);

  await page.getByRole("button", { name: "Peserta", exact: true }).click();
  await page.getByRole("button", { name: "Tidak hadir 2", exact: true }).click();
  await all.check();
  await bulk.getByRole("button", { name: "Tandai hadir", exact: true }).click();
  await reason.fill("Peserta sudah tiba");
  await dialog.getByRole("button", { name: "Tandai hadir", exact: true }).click();
  await expect(page.getByRole("button", { name: "Hadir 2", exact: true })).toBeVisible();
});

async function restoreParticipants(page: Page, fixture: State) {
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
}
