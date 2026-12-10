import { expect, test, type Page } from "@playwright/test";
import { initialState, type State } from "../../src/model";

const filename = "cadangan-uji.json";
async function mockFilePicker(page: Page, initiallyPermitted = false) {
  await page.addInitScript(({ name, initiallyPermitted }) => {
    let permitted = initiallyPermitted;
    Object.assign(window, {
      showSaveFilePicker: async () => {
        if (!navigator.userActivation.isActive) throw new DOMException("", "SecurityError");
        sessionStorage.setItem("picker-calls", String(Number(sessionStorage.getItem("picker-calls")) + 1));
        permitted = true;
        return (await navigator.storage.getDirectory()).getFileHandle(name, { create: true });
      },
    });
    Object.assign(FileSystemHandle.prototype, {
      queryPermission: async () => permitted && !sessionStorage.getItem("permission-lost") ? "granted" : "prompt",
      requestPermission: async () => {
        if (!navigator.userActivation.isActive) throw new DOMException("", "SecurityError");
        permitted = true;
        sessionStorage.removeItem("permission-lost");
        return "granted";
      },
    });
  }, { name: filename, initiallyPermitted });
}
async function savedFile(page: Page): Promise<string> {
  return page.evaluate(async (name) => {
    const directory = await navigator.storage.getDirectory();
    try {
      const handle = await directory.getFileHandle(name);
      return (await handle.getFile()).text();
    } catch (error) {
      if (error instanceof DOMException && error.name === "NotFoundError") return "";
      throw error;
    }
  }, filename);
}
async function setTitle(page: Page, title: string) {
  await page.getByRole("button", { name: "Persiapan", exact: true }).click();
  await page.getByLabel("Nama acara", { exact: true }).fill(title);
  await page.getByRole("button", { name: "Simpan pengaturan" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Pengaturan acara tersimpan" })).toBeVisible();
}
test("automatic backup follows committed edits and its JSON can be restored", async ({ page }) => {
  await mockFilePicker(page);
  await page.goto("/#backup");
  await expect(page.locator("header")).toContainText("Cadangan otomatis nonaktif");
  await page.getByRole("button", { name: "Aktifkan cadangan otomatis", exact: true }).click();
  await expect(page.locator("header")).toContainText(/Cadangan otomatis aktif · terakhir \d{2}:\d{2}/);

  await setTitle(page, "Cadangan otomatis hari-H");
  await expect.poll(() => savedFile(page)).toContain("Cadangan otomatis hari-H");
  const contents = await savedFile(page);
  expect((JSON.parse(contents) as State).title).toBe("Cadangan otomatis hari-H");

  await setTitle(page, "Judul sementara");
  await page.getByRole("button", { name: "Cadangan", exact: true }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Pulihkan cadangan", exact: true }).click();
  await (await chooser).setFiles({
    name: filename,
    mimeType: "application/json",
    buffer: Buffer.from(contents),
  });
  await page.getByRole("button", { name: "Pulihkan sesi" }).click();
  await expect(page.getByLabel("Nama acara", { exact: true })).toHaveValue("Cadangan otomatis hari-H");
  await expect.poll(() => savedFile(page)).toContain("Cadangan dipulihkan");
  expect(await page.evaluate(() => sessionStorage.getItem("picker-calls"))).toBe("1");
});

async function prepareSample(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Isi data contoh", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Isi data contoh", exact: true }).click();
  await expect(page.getByText("8 peserta terdaftar")).toBeVisible();
  await page.getByLabel("Durasi setiap spin").selectOption("3");
  await page.getByRole("button", { name: "Simpan pengaturan" }).click();
}
async function startWithBackup(page: Page) {
  await prepareSample(page);
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Mulai acara & kunci data" }).click();
  await expect(dialog.getByText("Biarkan panel panitia terbuka agar cadangan terus diperbarui.")).toBeVisible();
  await dialog.getByRole("button", { name: "Aktifkan cadangan otomatis", exact: true }).click();
  await expect(page.locator("header")).toContainText(/Cadangan otomatis aktif · terakhir \d{2}:\d{2}/);
  await dialog.getByRole("button", { name: "Mulai & kunci data" }).click();
  await expect.poll(() => savedFile(page)).toContain('"status": "live"');
}

test("start dialog enables backup and one click resumes the same file after reload", async ({ page }) => {
  await mockFilePicker(page);
  await startWithBackup(page);
  await page.reload();
  const header = page.locator("header");
  await expect(header).toContainText("Perlu izin ulang");
  await page.getByRole("button", { name: "Suara nonaktif", exact: true }).click();
  await expect(page.getByRole("button", { name: "Suara aktif", exact: true })).toBeVisible();
  expect((JSON.parse(await savedFile(page)) as State).soundEnabled).toBe(false);
  await header.getByRole("button", { name: "Izinkan ulang", exact: true }).click();
  await expect.poll(() => savedFile(page)).toContain('"soundEnabled": true');
  await expect(header).toContainText(/Cadangan otomatis aktif · terakhir \d{2}:\d{2}/);
  expect(await page.evaluate(() => sessionStorage.getItem("picker-calls"))).toBe("1");
});

test("a slow or failed file write leaves the draw and browser data usable", async ({ page }) => {
  await mockFilePicker(page);
  await page.addInitScript((name) => {
    const createWritable = FileSystemFileHandle.prototype.createWritable;
    FileSystemFileHandle.prototype.createWritable = async function (options) {
      const stream = await createWritable.call(this, options);
      if (this.name !== name) return stream;
      if (sessionStorage.getItem("hold-write")) {
        sessionStorage.removeItem("hold-write");
        sessionStorage.setItem("write-held", "true");
        await new Promise<void>((resolve) => {
          addEventListener("release-test-write", () => resolve(), { once: true });
        });
      }
      if (sessionStorage.getItem("fail-write")) {
        stream.close = async () => { throw new DOMException("Disk full", "QuotaExceededError"); };
      }
      return stream;
    };
  }, filename);
  await startWithBackup(page);

  await page.evaluate(() => sessionStorage.setItem("hold-write", "true"));
  await page.getByRole("button", { name: "Suara nonaktif", exact: true }).click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("write-held"))).toBe("true");
  await page.getByRole("button", { name: "Spin hadiah", exact: true }).click();
  await expect(page.getByRole("button", { name: "Mengundi hadiah…" })).toBeVisible();
  expect((JSON.parse(await savedFile(page)) as State).round.phase).toBe("idle");
  await page.evaluate(() => dispatchEvent(new Event("release-test-write")));
  await expect.poll(async () => (JSON.parse(await savedFile(page)) as State).round.phase)
    .toMatch(/^gift-(spinning|ready)$/);

  await page.evaluate(() => sessionStorage.setItem("fail-write", "true"));
  await page.getByRole("button", { name: "Suara aktif", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Cadangan otomatis gagal ditulis");
  await expect(page.getByRole("alert")).toContainText("Data tetap tersimpan di browser");
  expect((JSON.parse(await savedFile(page)) as State).soundEnabled).toBe(true);
  await page.reload();
  await expect(page.getByRole("button", { name: "Suara nonaktif", exact: true })).toBeVisible();
  await page.evaluate(() => sessionStorage.removeItem("fail-write"));
  await page.locator("header").getByRole("button", { name: "Izinkan ulang", exact: true }).click();
  await expect.poll(() => savedFile(page)).toContain('"soundEnabled": false');

  await page.evaluate(() => sessionStorage.setItem("permission-lost", "true"));
  await page.getByRole("button", { name: "Suara nonaktif", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Izin tulis file cadangan otomatis diperlukan lagi");
  await page.locator("header").getByRole("button", { name: "Izinkan ulang", exact: true }).click();
  await expect.poll(() => savedFile(page)).toContain('"soundEnabled": true');
});

test("only the operator panel writes projector changes to the backup", async ({ page, context }) => {
  await mockFilePicker(page);
  await startWithBackup(page);
  await page.getByRole("button", { name: "Cadangan", exact: true }).click();
  await expect(page.getByRole("main").getByText("Biarkan panel panitia terbuka agar cadangan terus diperbarui.")).toBeVisible();
  const stage = await context.newPage();
  await mockFilePicker(stage, true);
  await stage.goto("/projector");

  const recap = stage.getByRole("button", { name: "Rekap pemenang", exact: true });
  await recap.click();
  await expect.poll(() => savedFile(stage)).toContain('"recapOpen": true');
  const contents = await savedFile(stage);
  await page.close();

  await recap.click();
  await expect(recap).toHaveAttribute("aria-pressed", "false");
  await stage.getByRole("button", { name: "Spin hadiah", exact: true }).click();
  await expect(stage.getByRole("button", { name: "Spin nama", exact: true })).toBeVisible();
  expect(await savedFile(stage)).toBe(contents);
  expect(await stage.evaluate(() => sessionStorage.getItem("picker-calls"))).toBeNull();
});

test("another open operator tab can resume the selected file without opening the picker", async ({ page, context }) => {
  const other = await context.newPage();
  await mockFilePicker(other);
  await other.goto("/#backup");
  await expect(other.getByRole("button", { name: "Aktifkan cadangan otomatis", exact: true })).toBeEnabled();

  await mockFilePicker(page);
  await page.goto("/#backup");
  await page.getByRole("button", { name: "Aktifkan cadangan otomatis", exact: true }).click();
  await expect(page.locator("header")).toContainText(/Cadangan otomatis aktif · terakhir \d{2}:\d{2}/);
  await page.close();
  await expect(other.locator("header")).toContainText("Perlu izin ulang");
  await other.locator("header").getByRole("button", { name: "Izinkan ulang", exact: true }).click();
  await setTitle(other, "Dilanjutkan dari tab lain");
  await expect.poll(() => savedFile(other)).toContain("Dilanjutkan dari tab lain");
  expect(await other.evaluate(() => sessionStorage.getItem("picker-calls"))).toBeNull();
});

test("a browser without file writing reminds operators at ten confirmations and at the end", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "showSaveFilePicker", { value: undefined });
  });
  const gift = { id: "gift", name: "Voucher", quantity: 10, minYears: 0 } as const;
  const fixture: State = {
    ...initialState(),
    status: "live",
    people: Array.from({ length: 10 }, (_, i) => ({
      id: `P${i + 1}`, name: `Peserta ${i + 1}`, joined: "2020-01-01", present: true,
    })),
    gifts: [gift],
    awards: Array.from({ length: 9 }, (_, i) => ({
      id: `award-${i + 1}`, personId: `P${i + 1}`, personName: `Peserta ${i + 1}`,
      unitId: `gift:${i + 1}`, giftName: gift.name, at: "2026-11-05T08:00:00.000Z",
    })),
    round: {
      id: "round-10", phase: "candidate", personId: "P10", absentCount: 0,
      unit: { ...gift, unitId: "gift:10" }, eligibleIds: ["P10"], effectiveMin: 0,
    },
  };
  await page.goto("/#backup");
  await expect(page.getByRole("button", { name: "Aktifkan cadangan otomatis" })).toHaveCount(0);
  const restoreBeforeTenthConfirmation = async () => {
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Pulihkan cadangan", exact: true }).click();
    await (await chooser).setFiles({
      name: filename, mimeType: "application/json", buffer: Buffer.from(JSON.stringify(fixture)),
    });
    await page.getByRole("button", { name: "Pulihkan sesi" }).click();
  };
  await restoreBeforeTenthConfirmation();
  await page.getByRole("button", { name: "Konfirmasi pemenang", exact: true }).click();
  const milestone = page.getByRole("status").filter({ hasText: "10 kemenangan dikonfirmasi" });
  await expect(milestone).toBeVisible();
  await page.reload();
  await expect(milestone).toBeVisible();
  const download = page.waitForEvent("download");
  await milestone.getByRole("button", { name: "Unduh cadangan JSON" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.json$/);
  await expect(milestone).toBeHidden();
  await page.reload();
  await expect(milestone).toBeHidden();

  await page.getByRole("button", { name: "Cadangan", exact: true }).click();
  await restoreBeforeTenthConfirmation();
  await page.getByRole("button", { name: "Konfirmasi pemenang", exact: true }).click();
  await expect(milestone).toBeVisible();
  await page.getByRole("button", { name: "Putaran berikutnya", exact: true }).click();
  const finished = page.getByRole("status").filter({ hasText: "Acara selesai. Unduh cadangan" });
  await expect(finished).toBeVisible();
  await page.reload();
  await expect(finished).toBeVisible();
});
