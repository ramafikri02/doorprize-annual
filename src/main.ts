import {
  createIcons,
  Check,
  CheckCircle2,
  Circle,
  CirclePlay,
  ClipboardCheck,
  ClipboardList,
  Download,
  Gift as GiftIcon,
  HardDrive,
  History,
  Inbox,
  LoaderCircle,
  LockKeyhole,
  Maximize,
  Monitor,
  PartyPopper,
  Play,
  Plus,
  Search,
  Unlock,
  Users,
  X,
} from "lucide";
import {
  activeAwards,
  activePeople,
  assert,
  category,
  eligibility,
  initialState,
  localDate,
  parseBackup,
  preflight,
  remainingUnits,
  uid,
  yearsAt,
  type Action,
  type Gift,
  type Person,
  type State,
} from "./model";
import {
  archives,
  dispatch,
  initialize,
  publicState,
  read,
  restore,
  subscribe,
  type PublicState,
} from "./store";
import {
  backup,
  exportResults,
  importGifts,
  importPeople,
  photoData,
  template,
} from "./files";
import { esc, icon, stageHTML } from "./stage";
import "./styles.css";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
const icons = {
  Check,
  CheckCircle2,
  Circle,
  CirclePlay,
  ClipboardCheck,
  ClipboardList,
  Download,
  Gift: GiftIcon,
  HardDrive,
  History,
  Inbox,
  LoaderCircle,
  LockKeyhole,
  Maximize,
  Monitor,
  PartyPopper,
  Play,
  Plus,
  Search,
  Unlock,
  Users,
  X,
};

const app = document.querySelector<HTMLDivElement>("#app")!;
const projector = location.pathname.replace(/\/$/, "") === "/projector";
let state: State,
  publicData: PublicState | undefined,
  lastPublicKey = "",
  saving = false,
  dialogBusy = false,
  writes = 0;
const screens = [
  "setup",
  "draw",
  "people",
  "gifts",
  "history",
  "backup",
] as const;
type Screen = (typeof screens)[number];
let screen: Screen = screens.includes(location.hash.slice(1) as Screen)
  ? (location.hash.slice(1) as Screen)
  : "setup";
let search = "",
  peoplePage = 0,
  historyPage = 0;
const dialog = document.createElement("dialog");
dialog.className = "modal";
document.body.append(dialog);
const notification = document.createElement("div");
notification.className = "toast";
notification.setAttribute("role", "status");
notification.hidden = true;
document.body.append(notification);
let toastTimer: ReturnType<typeof setTimeout>;
function toast(message: string, error = false) {
  clearTimeout(toastTimer);
  notification.innerHTML = `<span>${esc(message)}</span><button type="button" aria-label="Tutup pemberitahuan">×</button>`;
  notification.className = `toast ${error ? "toast-error" : ""}`;
  notification.setAttribute("role", error ? "alert" : "status");
  notification.hidden = false;
  notification.querySelector("button")!.onclick = () =>
    (notification.hidden = true);
  toastTimer = setTimeout(
    () => (notification.hidden = true),
    error ? 15000 : 5000,
  );
}
function enhance() {
  createIcons({ icons, attrs: { "stroke-width": 1.6 } });
}
function btn(
  label: string,
  action: string,
  cls = "",
  disabled = false,
  id = "",
) {
  return `<button type="button" class="${cls}" data-action="${action}" ${disabled ? "disabled" : ""} ${id ? `data-id="${esc(id)}"` : ""}>${label}</button>`;
}
function field(label: string, content: string) {
  const id = `label-${uid()}`;
  return `<label class="field"><span id="${id}">${label}</span>${content.replace(/<(input|select|textarea)\b/, `<$1 aria-labelledby="${id}"`)}</label>`;
}
function reasonField() {
  return field(
    "Alasan koreksi",
    '<textarea name="reason" required minlength="5" maxlength="500" placeholder="Jelaskan perubahan yang diperlukan"></textarea>',
  );
}
function time(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
function table(headers: string[], rows: string[][], empty: string) {
  return rows.length
    ? `<div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
    : `<div class="empty">${icon("inbox")}<h3>${empty}</h3></div>`;
}
function modal(
  title: string,
  content: string,
  onSubmit?: (form: FormData) => Promise<void>,
) {
  const openedRevision = state.revision;
  dialog.innerHTML = `<form id="dialog-form"><div class="modal-head"><h2 id="modal-title">${esc(title)}</h2><button type="button" data-close aria-label="Tutup dialog">${icon("x")}</button></div><div class="modal-body">${content}</div><div class="form-error" role="alert" hidden></div></form>`;
  dialog.setAttribute("aria-labelledby", "modal-title");
  dialog.querySelectorAll("[data-close]").forEach((b) =>
    b.addEventListener("click", () => {
      if (!dialogBusy) dialog.close();
    }),
  );
  dialog.querySelector("form")!.onsubmit = async (event) => {
    event.preventDefault();
    if (!onSubmit || dialogBusy) return;
    const data = new FormData(event.currentTarget as HTMLFormElement);
    dialogBusy = true;
    dialog
      .querySelectorAll<HTMLButtonElement>("button")
      .forEach((b) => (b.disabled = true));
    try {
      assert(
        state.revision === openedRevision,
        "Sesi berubah sejak dialog dibuka. Tutup dialog dan buka kembali untuk memeriksa data terbaru.",
      );
      await onSubmit(data);
      dialog.close();
    } catch (e) {
      const el = dialog.querySelector<HTMLDivElement>(".form-error")!;
      el.textContent = (e as Error).message;
      el.hidden = false;
    } finally {
      dialogBusy = false;
      dialog
        .querySelectorAll<HTMLButtonElement>("button")
        .forEach((b) => (b.disabled = false));
    }
  };
  if (!dialog.open) dialog.showModal();
  enhance();
}
dialog.addEventListener("cancel", (event) => {
  if (dialogBusy) event.preventDefault();
});
const modalActions = (label = "Simpan", danger = false) =>
  `<div class="modal-actions"><button type="button" data-close>Batal</button><button type="submit" class="${danger ? "danger-solid" : "primary"}">${label}</button></div>`;
async function commit(action: Action) {
  writes++;
  const label = app.querySelector(".saved");
  if (label) label.textContent = "Menyimpan…";
  try {
    state = await dispatch(state.revision, action);
    render();
  } finally {
    writes--;
    const current = app.querySelector(".saved");
    if (current && !writes)
      current.innerHTML = `${icon("check")} Tersimpan di browser`;
    enhance();
  }
}
async function safe(task: () => Promise<void>) {
  if (saving) return;
  saving = true;
  try {
    await task();
  } catch (e) {
    toast((e as Error).message, true);
    const current = await read<State>("state");
    if (current) {
      state = current;
      render();
    }
  } finally {
    saving = false;
  }
}
function navigate(next: Screen) {
  screen = next;
  history.replaceState(null, "", `#${next}`);
  render();
}
function quiet() {
  return ["idle", "confirmed"].includes(state.round.phase);
}

function setupView() {
  const check = preflight(state),
    live = state.status !== "setup";
  return `<div class="setup-grid"><section class="panel"><div class="section-head"><h3>Pengaturan acara</h3><span class="badge">${live ? "Dikunci" : "Persiapan"}</span></div><form id="settings-form">${field("Nama acara", `<input name="title" required maxlength="100" value="${esc(state.title)}" ${live ? "disabled" : ""}>`)}<div class="field-row">${field("Tanggal acara · acuan masa kerja", `<input name="date" type="date" required value="${esc(state.date)}" ${live ? "disabled" : ""}>`)}${field("Durasi setiap spin", `<select name="duration" ${live ? "disabled" : ""}>${[3, 5, 8, 10].map((n) => `<option value="${n}" ${state.duration === n ? "selected" : ""}>${n} detik</option>`).join("")}</select>`)}</div>${live ? btn("Koreksi pengaturan", "edit-settings", "", !quiet()) : '<button class="primary" type="submit">Simpan pengaturan</button>'}</form></section><section class="panel"><h3>Kesiapan acara</h3><div class="check-row">${icon(state.people.length ? "check-circle-2" : "circle")}<span>${state.people.length} peserta terdaftar<small>${activePeople(state).length} hadir dan belum menang</small></span>${btn("Kelola", "go-people", "text-button")}</div><div class="check-row">${icon(state.gifts.length ? "check-circle-2" : "circle")}<span>${state.gifts.length} jenis hadiah<small>${remainingUnits(state).length} unit tersedia</small></span>${btn("Kelola", "go-gifts", "text-button")}</div><div class="check-row">${icon("monitor")}<span>Layar proyektor<small>Buka, pindahkan ke proyektor, lalu layar penuh</small></span>${btn("Buka", "projector", "text-button")}</div>${check.errors.map((e) => `<div class="notice">${esc(e)}</div>`).join("")}${check.warnings.map((e) => `<div class="notice amber">${esc(e)}</div>`).join("")}${live ? btn("Ke ruang undian", "go-draw", "primary block") : btn(icon("play") + " Mulai acara & kunci data", "start", "primary block", !!check.errors.length)}</section></div><section class="panel storage-note"><div>${icon("hard-drive")}<strong>Tersimpan di browser laptop ini</strong><p>Gunakan browser dan profil yang sama untuk panel panitia dan proyektor. Unduh cadangan sebelum acara dan setelah perubahan penting.</p></div>${btn("Cadangan & pemulihan", "go-backup")}${!state.people.length && !state.gifts.length && !live ? btn("Isi data contoh", "sample") : ""}</section>`;
}
function drawView() {
  if (state.status === "setup")
    return `<section class="panel empty">${icon("clipboard-check")}<h3>Siapkan acara terlebih dahulu</h3><p>Lengkapi peserta dan hadiah, lalu mulai acara untuk mengunci data.</p>${btn("Buka persiapan", "go-setup", "primary")}</section>`;
  const r = state.round,
    unit = r.unit,
    candidate = state.people.find((p) => p.id === r.personId),
    e = unit ? eligibility(state, unit) : undefined;
  const ended = state.status === "finished",
    confirmed = r.phase === "confirmed",
    pending = r.phase === "candidate",
    spinning = r.phase.endsWith("spinning");
  const label = ended
    ? "Undian selesai"
    : r.phase === "idle"
      ? "Spin hadiah"
      : r.phase === "gift-spinning"
        ? "Mengundi hadiah…"
        : r.phase === "gift-ready"
          ? "Spin nama"
          : r.phase === "name-spinning"
            ? "Mengundi nama…"
            : pending
              ? "Konfirmasi pemenang"
              : "Putaran berikutnya";
  const action =
    r.phase === "idle"
      ? "spin-gift"
      : r.phase === "gift-ready"
        ? "spin-name"
        : pending
          ? "confirm"
          : "next";
  const latest = activeAwards(state).at(-1);
  return `<div class="statline"><span><strong>${activePeople(state).length}</strong> peserta aktif</span><span><strong>${remainingUnits(state).length}</strong> unit tersisa</span><span><strong>${activeAwards(state).length}</strong> pemenang</span></div><div class="draw-grid"><div class="stage-preview"><div class="preview-label"><span>PRATINJAU LAYAR ACARA</span><span>Tampilan publik</span></div>${stageHTML(publicState(state), true)}</div><section class="panel draw-control"><div class="steps"><span class="${["idle", "gift-spinning"].includes(r.phase) ? "on" : ""}">1 Hadiah</span><span class="${["gift-ready", "name-spinning"].includes(r.phase) ? "on" : ""}">2 Nama</span><span class="${pending || confirmed ? "on" : ""}">3 Konfirmasi</span></div><div><span class="overline">${ended ? "ACARA SELESAI" : confirmed ? "KEMENANGAN DICATAT" : pending ? "MENUNGGU KONFIRMASI" : "PUTARAN " + (state.awards.length + 1)}</span><h3 class="control-value">${ended ? "Terima kasih!" : pending || confirmed ? esc(candidate?.name) : r.phase === "gift-spinning" ? "Hadiah sedang diundi" : unit ? esc(unit.name) : "Belum ada hadiah"}</h3>${pending || confirmed ? `<p>${esc(candidate?.id)} · ${esc(unit?.name)}</p>` : ""}</div>${ended ? `<div class="notice">${!remainingUnits(state).length ? "Seluruh hadiah telah dibagikan." : "Peserta aktif sudah habis. Hadiah tersisa tetap tercatat."}</div>${btn("Lihat hasil", "go-history")}` : confirmed ? '<div class="notice success">Peserta keluar dari undian. Satu unit hadiah sudah dibagikan.</div>' : unit && r.phase !== "gift-spinning" ? `<dl class="draw-details"><div><dt>Kategori hadiah</dt><dd>${category(unit.minYears)}</dd></div><div><dt>Memenuhi syarat</dt><dd>${pending ? r.eligibleIds?.length : e!.people.length} peserta</dd></div><div><dt>Aturan aktif</dt><dd>${category(pending ? r.effectiveMin! : e!.effectiveMin)}</dd></div></dl>${(pending ? r.effectiveMin === 0 && unit.minYears > 0 : e!.fallback) ? '<div class="notice amber">Kategori kosong. Unit ini otomatis berlaku umum.</div>' : ""}` : "<p>Semua hadiah bercampur. Setiap unit memiliki kesempatan yang sama untuk keluar.</p>"}<div class="draw-actions">${pending ? `<div class="timer-panel"><span>Panggilan MC · maksimal 3 kali</span><strong id="call-timer">${callTimer()}</strong></div>${btn(r.callEndsAt ? "Ulangi timer 60 detik" : "Mulai timer 60 detik", "call")}` : ""}${btn(spinning ? icon("loader-circle") + label : label, action, "primary block", ended || spinning)}${pending ? `${btn("Tidak hadir, undi ulang", "absent", "danger")}<small>Peserta dikeluarkan; hadiah tetap sama.</small>` : ""}</div></section></div><div class="recent"><span>HASIL TERAKHIR</span><strong>${latest ? esc(latest.personName + " · " + latest.giftName) : "Belum ada kemenangan dikonfirmasi"}</strong></div>`;
}
function callTimer() {
  const end = state.round.callEndsAt;
  if (!end) return "Belum dimulai";
  const seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  return seconds ? `${seconds} detik` : "Waktu habis · keputusan panitia";
}
function peopleView() {
  const live = state.status !== "setup",
    winners = new Set(activeAwards(state).map((a) => a.personId));
  const filtered = state.people.filter((p) =>
    `${p.id} ${p.name}`.toLowerCase().includes(search.toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 50));
  peoplePage = Math.min(peoplePage, pages - 1);
  return `<div class="toolbar"><label class="search">${icon("search")}<input id="people-search" aria-label="Cari nama atau ID karyawan" placeholder="Cari nama atau ID karyawan" value="${esc(search)}"></label><div class="actions">${btn("Template Excel", "template-people")}${btn("Impor Excel", "import-people", "", live)}${btn(icon("plus") + " Tambah peserta", "add-person", "primary", live)}</div></div>${live ? '<div class="notice compact">Data dikunci. Koreksi memerlukan alasan dan tidak mengubah hasil kemenangan sebelumnya.</div>' : ""}${table(
    ["Karyawan", "Tanggal bergabung", "Masa kerja", "Status", "Tindakan"],
    filtered
      .slice(peoplePage * 50, peoplePage * 50 + 50)
      .map((p) => [
        esc(p.name) + `<small>${esc(p.id)}</small>`,
        esc(p.joined),
        `${Math.max(0, yearsAt(p.joined, state.date))} tahun`,
        `<span class="badge ${winners.has(p.id) ? "green" : ""}">${winners.has(p.id) ? "Sudah menang" : p.inactiveReason ? "Nonaktif" : p.present ? "Hadir" : "Tidak hadir"}</span>${p.inactiveReason ? `<small>${esc(p.inactiveReason)}</small>` : ""}`,
        `<div class="row-actions">${btn(live ? "Koreksi" : "Edit", "edit-person", "", live && !quiet(), p.id)}${!live ? btn("Hapus", "delete-person", "danger", false, p.id) : !p.inactiveReason && !winners.has(p.id) ? btn("Nonaktifkan", "deactivate", "", !quiet() || state.status === "finished", p.id) : ""}</div>`,
      ]),
    "Belum ada peserta yang cocok",
  )}<div class="pagination"><span>${filtered.length} peserta · halaman ${peoplePage + 1}/${pages}</span><div>${btn("Sebelumnya", "people-prev", "", peoplePage === 0)}${btn("Berikutnya", "people-next", "", peoplePage >= pages - 1)}</div></div>`;
}
function giftsView() {
  const live = state.status !== "setup",
    remaining = remainingUnits(state);
  return `<div class="toolbar"><p>${state.gifts.length} jenis · ${remaining.length} unit tersisa</p><div class="actions">${btn("Template Excel", "template-gifts")}${btn("Impor Excel", "import-gifts", "", live)}${btn(icon("plus") + " Tambah hadiah", "add-gift", "primary", live)}</div></div>${live ? '<div class="notice compact">Kategori dikunci. Setiap koreksi dicatat; jumlah unit tidak dapat diubah setelah acara dimulai.</div>' : ""}${table(
    ["Hadiah", "Kategori", "Jumlah", "Tersisa", "Tindakan"],
    state.gifts.map((g) => [
      `<div class="gift-cell">${g.photo ? `<img src="${esc(g.photo)}" alt="">` : `<span class="gift-placeholder">${icon("gift")}</span>`}<strong>${esc(g.name)}</strong></div>`,
      category(g.minYears),
      String(g.quantity),
      String(remaining.filter((u) => u.id === g.id).length),
      `<div class="row-actions">${btn(live ? "Koreksi" : "Edit", "edit-gift", "", live && !quiet(), g.id)}${!live ? btn("Hapus", "delete-gift", "danger", false, g.id) : ""}</div>`,
    ]),
    "Belum ada hadiah. Tambahkan hadiah pertama.",
  )}`;
}
function historyView() {
  const logs = [...state.audit].reverse(),
    pages = Math.max(1, Math.ceil(logs.length / 50));
  historyPage = Math.min(historyPage, pages - 1);
  return `<div class="toolbar"><p>${activeAwards(state).length} kemenangan sah · ${state.audit.length} catatan aktivitas</p>${btn(icon("download") + " Ekspor hasil Excel", "export-results", "", !state.audit.length)}</div><h3>Pemenang</h3>${table(
    ["Pemenang", "Hadiah", "Status", "Tindakan"],
    [...state.awards]
      .reverse()
      .map((a) => [
        esc(a.personName) + `<small>${esc(a.personId)} · ${time(a.at)}</small>`,
        esc(a.giftName),
        `<span class="badge ${a.voidedAt ? "" : "green"}">${a.voidedAt ? "Dibatalkan" : "Sah"}</span>${a.voidReason ? `<small>${esc(a.voidReason)}</small>` : ""}`,
        !a.voidedAt
          ? btn("Batalkan kemenangan", "void", "danger", !quiet(), a.id)
          : "—",
      ]),
    "Belum ada kemenangan",
  )}<h3 class="section-title">Catatan aktivitas</h3>${table(
    ["Waktu · WIB", "Kejadian", "Keterangan"],
    logs
      .slice(historyPage * 50, historyPage * 50 + 50)
      .map((a) => [
        time(a.at),
        esc(a.type),
        esc(a.detail) +
          (a.reason ? `<small>Alasan: ${esc(a.reason)}</small>` : ""),
      ]),
    "Belum ada aktivitas",
  )}<div class="pagination"><span>Halaman ${historyPage + 1}/${pages}</span><div>${btn("Sebelumnya", "history-prev", "", historyPage === 0)}${btn("Berikutnya", "history-next", "", historyPage >= pages - 1)}</div></div>`;
}
function backupView() {
  return `<div class="setup-grid"><section class="panel"><h3>Cadangan sesi</h3><p>Cadangan menyimpan peserta, hadiah, putaran yang sedang berjalan, hasil, dan riwayat koreksi. Simpan berkas ini di tempat yang hanya diakses panitia.</p><div class="actions">${btn(icon("download") + " Unduh cadangan JSON", "backup", "primary")}${btn("Pulihkan cadangan", "restore", "", !quiet())}</div><div class="notice">Data tersimpan pada browser dan alamat aplikasi ini. Membuka alamat lain atau profil browser lain tidak membawa data secara otomatis. Gunakan cadangan untuk memindahkannya.</div></section><section class="panel"><h3>Acara berikutnya</h3><p>Mulai acara kosong. Sesi saat ini otomatis diarsipkan pada browser ini sebelum diganti.</p>${btn("Buat acara baru", "new-event", "", !quiet())}<div class="section-title">${btn("Lihat arsip lokal", "archives")}</div></section></div>`;
}
function render() {
  if (projector) return;
  const navItems: [Screen, string, string][] = [
    ["setup", "clipboard-list", "Persiapan"],
    ["draw", "circle-play", "Undian"],
    ["people", "users", "Peserta"],
    ["gifts", "gift", "Hadiah"],
    ["history", "history", "Riwayat"],
    ["backup", "hard-drive", "Cadangan"],
  ];
  const names: Record<Screen, string> = {
    setup: "Siapkan acara",
    draw: "Jalankan undian",
    people: "Daftar peserta",
    gifts: "Stok hadiah",
    history: "Hasil & riwayat",
    backup: "Cadangan & pemulihan",
  };
  app.innerHTML = `<div class="admin-app"><header class="app-header"><a class="brand" href="#setup"><span class="brand-mark">S</span><strong>SPIN <small>/ Annual meeting</small></strong></a><div class="header-meta"><span class="saved">${icon("check")} Tersimpan di browser</span><span class="badge">${state.status === "setup" ? "Persiapan" : state.status === "live" ? "Acara berlangsung" : "Acara selesai"}</span></div></header><div class="app-layout"><nav class="sidebar" aria-label="Menu panitia"><span class="overline">RUANG PANITIA</span>${navItems.map(([key, symbol, label]) => `<button type="button" data-action="go-${key}" ${screen === key ? 'aria-current="page"' : ""}>${icon(symbol)}${label}</button>`).join("")}<div class="sidebar-footer">${icon(state.status === "setup" ? "unlock" : "lock-keyhole")}<span>${state.status === "setup" ? "Data bisa disiapkan" : "Data acara dikunci"}<small>Hanya untuk panitia</small></span></div></nav><main class="main"><div class="page-title"><div><span class="overline">${esc(state.title)} · ${esc(state.date)}</span><h1>${names[screen]}</h1></div>${btn(icon("monitor") + " Buka layar proyektor", "projector")}</div>${{ setup: setupView, draw: drawView, people: peopleView, gifts: giftsView, history: historyView, backup: backupView }[screen]()}</main></div></div>`;
  app
    .querySelector<HTMLFormElement>("#settings-form")
    ?.addEventListener("submit", (event) => {
      event.preventDefault();
      const f = new FormData(event.currentTarget as HTMLFormElement);
      void safe(async () => {
        await commit({
          type: "settings",
          title: String(f.get("title")),
          date: String(f.get("date")),
          duration: Number(f.get("duration")),
        });
        toast("Pengaturan acara tersimpan.");
      });
    });
  app
    .querySelector<HTMLInputElement>("#people-search")
    ?.addEventListener("input", (event) => {
      const input = event.target as HTMLInputElement,
        position = input.selectionStart;
      search = input.value;
      peoplePage = 0;
      render();
      const next = app.querySelector<HTMLInputElement>("#people-search")!;
      next.focus();
      if (position !== null) next.setSelectionRange(position, position);
    });
  enhance();
}
function editPerson(id?: string) {
  const old = state.people.find((p) => p.id === id),
    live = state.status !== "setup";
  modal(
    old ? (live ? "Koreksi peserta" : "Edit peserta") : "Tambah peserta",
    `${field("ID karyawan", `<input name="id" required maxlength="80" value="${esc(old?.id)}" ${old ? "readonly" : ""}>`)}${field("Nama lengkap", `<input name="name" required maxlength="150" value="${esc(old?.name)}">`)}${field("Tanggal bergabung", `<input type="date" name="joined" required max="${esc(state.date)}" value="${esc(old?.joined)}">`)}<label class="checkbox"><input name="present" type="checkbox" ${old ? (old.present ? "checked" : "") : "checked"}> Sudah dikonfirmasi hadir</label>${live ? reasonField() : ""}${modalActions()}`,
    async (f) => {
      if (!old)
        assert(
          !state.people.some((p) => p.id === String(f.get("id")).trim()),
          "ID karyawan sudah terdaftar. Gunakan Edit untuk memperbaruinya.",
        );
      await commit({
        type: "people",
        rows: [
          {
            id: String(f.get("id")).trim(),
            name: String(f.get("name")).trim(),
            joined: String(f.get("joined")),
            present: f.has("present"),
          },
        ],
        reason: String(f.get("reason") ?? ""),
      });
    },
  );
}
function editGift(id?: string) {
  const old = state.gifts.find((g) => g.id === id),
    live = state.status !== "setup";
  modal(
    old ? (live ? "Koreksi hadiah" : "Edit hadiah") : "Tambah hadiah",
    `${field("Nama hadiah", `<input name="name" required maxlength="150" value="${esc(old?.name)}">`)}<div class="field-row">${field("Jumlah unit", `<input name="quantity" type="number" min="1" max="5000" required value="${old?.quantity ?? 1}" ${live ? "readonly" : ""}>`)}${field("Kategori", `<select name="minYears">${[0, 3, 5].map((n) => `<option value="${n}" ${old?.minYears === n ? "selected" : ""}>${category(n as Gift["minYears"])}</option>`).join("")}</select>`)}</div>${field("Foto hadiah · opsional, maksimal 280 KB", '<input type="file" name="photo" accept="image/png,image/jpeg,image/webp">')}${old?.photo ? `<img class="photo-preview" src="${esc(old.photo)}" alt="Foto saat ini"><label class="checkbox"><input type="checkbox" name="removePhoto"> Hapus foto saat ini</label>` : ""}${live ? reasonField() : ""}${modalActions()}`,
    async (f) => {
      const file = f.get("photo") as File;
      const photo = file?.size
        ? await photoData(file)
        : f.has("removePhoto")
          ? ""
          : (old?.photo ?? "");
      await commit({
        type: "gift",
        gift: {
          id: old?.id ?? uid(),
          name: String(f.get("name")).trim(),
          quantity: Number(f.get("quantity")),
          minYears: Number(f.get("minYears")) as Gift["minYears"],
          photo,
        },
        reason: String(f.get("reason") ?? ""),
      });
    },
  );
}
function selectFile(accept: string, action: (file: File) => Promise<void>) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = accept;
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) void safe(() => action(file));
  };
  input.click();
}
function startDialog() {
  const check = preflight(state);
  modal(
    "Mulai acara?",
    `<p>Daftar peserta, kategori hadiah, dan tanggal acuan akan dikunci.</p><div class="notice">${activePeople(state).length} peserta aktif · ${remainingUnits(state).length} unit hadiah<br>Tanggal acuan: ${esc(state.date)}</div>${check.warnings.map((w) => `<div class="notice amber">${esc(w)}</div>`).join("")}${modalActions("Mulai & kunci data")}`,
    async () => {
      await commit({ type: "start" });
      navigate("draw");
      void navigator.storage?.persist?.().catch(() => {});
    },
  );
}
function confirmation(
  title: string,
  text: string,
  action: Action,
  danger = false,
) {
  modal(
    title,
    `<p>${esc(text)}</p>${modalActions("Ya, lanjutkan", danger)}`,
    async () => commit(action),
  );
}

app.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLButtonElement>(
    "[data-action]",
  );
  if (!button || button.disabled || projector) return;
  const action = button.dataset.action!,
    id = button.dataset.id;
  if (action.startsWith("go-")) {
    navigate(action.slice(3) as Screen);
    return;
  }
  if (action === "projector") {
    const target = window.open(
      new URL("/projector", location.origin),
      "spin-projector",
    );
    if (!target)
      toast(
        "Jendela diblokir browser. Izinkan pop-up untuk membuka layar proyektor.",
        true,
      );
    else {
      target.focus();
      toast(
        "Pindahkan jendela ke proyektor dalam mode Extend, lalu pilih Layar penuh.",
      );
    }
    return;
  }
  if (action === "add-person" || action === "edit-person") {
    editPerson(id);
    return;
  }
  if (action === "add-gift" || action === "edit-gift") {
    editGift(id);
    return;
  }
  if (action === "start") {
    startDialog();
    return;
  }
  if (action === "delete-person") {
    confirmation(
      "Hapus peserta?",
      "Peserta akan dihapus dari daftar persiapan.",
      { type: "delete-person", id: id! },
      true,
    );
    return;
  }
  if (action === "delete-gift") {
    confirmation(
      "Hapus hadiah?",
      "Seluruh unit hadiah ini akan dihapus dari daftar persiapan.",
      { type: "delete-gift", id: id! },
      true,
    );
    return;
  }
  if (action === "edit-settings") {
    modal(
      "Koreksi pengaturan acara",
      `${field("Nama acara", `<input name="title" required maxlength="100" value="${esc(state.title)}">`)}${field("Tanggal acuan", `<input name="date" type="date" required value="${esc(state.date)}">`)}${reasonField()}<p>Koreksi hanya memengaruhi putaran berikutnya. Kemenangan sebelumnya tetap berlaku.</p>${modalActions()}`,
      async (f) =>
        commit({
          type: "settings",
          title: String(f.get("title")),
          date: String(f.get("date")),
          duration: state.duration,
          reason: String(f.get("reason")),
        }),
    );
    return;
  }
  if (action === "absent") {
    const name = state.people.find((p) => p.id === state.round.personId)?.name;
    modal(
      "Peserta tidak hadir?",
      `<p><strong>${esc(name)}</strong> akan dikeluarkan dari seluruh undian berikutnya. Hadiah <strong>${esc(state.round.unit?.name)}</strong> tetap sama.</p>${!state.round.callEndsAt || Date.now() < state.round.callEndsAt ? '<div class="notice amber">Timer belum selesai. Pastikan MC sudah melakukan panggilan sesuai ketentuan acara.</div>' : ""}${field("Alasan", '<textarea name="reason" required minlength="5" maxlength="500">Tidak merespons setelah tiga kali panggilan MC.</textarea>')}${modalActions("Keluarkan & siapkan undi ulang", true)}`,
      async (f) => commit({ type: "absent", reason: String(f.get("reason")) }),
    );
    return;
  }
  if (action === "deactivate") {
    modal(
      "Nonaktifkan peserta",
      `${field("Alasan", '<textarea name="reason" required minlength="5" maxlength="500" placeholder="Contoh: peserta sudah pulang"></textarea>')}${modalActions("Nonaktifkan", true)}`,
      async (f) =>
        commit({
          type: "deactivate",
          id: id!,
          reason: String(f.get("reason")),
        }),
    );
    return;
  }
  if (action === "void") {
    const award = state.awards.find((a) => a.id === id)!;
    modal(
      "Batalkan kemenangan",
      `<p>${esc(award.personName)} — ${esc(award.giftName)}. Satu unit hadiah akan dikembalikan ke undian.</p>${field("Alasan pembatalan", '<textarea name="reason" required minlength="5" maxlength="500"></textarea>')}<label class="checkbox"><input type="checkbox" name="exclude"> Keluarkan peserta dari undian berikutnya</label><p class="muted">Jika tidak dicentang, peserta kembali mengikuti status kehadirannya. Peserta yang sudah nonaktif tetap nonaktif.</p>${modalActions("Batalkan kemenangan", true)}`,
      async (f) =>
        commit({
          type: "void",
          id: id!,
          reason: String(f.get("reason")),
          exclude: f.has("exclude"),
        }),
    );
    return;
  }
  if (action === "import-people" || action === "import-gifts") {
    selectFile(".xlsx", async (file) => {
      const people =
          action === "import-people"
            ? await importPeople(file, state)
            : undefined,
        gifts = action === "import-gifts" ? await importGifts(file) : undefined;
      modal(
        "Periksa impor Excel",
        `<p>${esc(file.name)}</p><div class="notice">${people ? `${people.length} peserta; ${people.filter((p) => p.present).length} berstatus hadir.` : `${gifts!.length} jenis hadiah; ${gifts!.reduce((n, g) => n + g.quantity, 0)} unit.`}</div><p>Seluruh data sudah diperiksa. Data akan ditambahkan ke daftar yang ada.</p>${modalActions("Tambahkan data")}`,
        async () => {
          if (people) {
            const existing = new Set(state.people.map((p) => p.id));
            assert(
              !people.some((p) => existing.has(p.id)),
              "Daftar berubah dan ada ID yang sudah terdaftar. Impor ulang berkas.",
            );
            await commit({ type: "people", rows: people });
          } else await commit({ type: "gifts", rows: gifts! });
        },
      );
    });
    return;
  }
  if (action === "restore") {
    selectFile(".json", async (file) => {
      assert(file.size <= 20 * 1024 * 1024, "Cadangan maksimal 20 MB.");
      const parsed = parseBackup(await file.text());
      modal(
        "Pulihkan cadangan?",
        `<p><strong>${esc(parsed.title)}</strong> · ${esc(parsed.date)}</p><div class="notice">${parsed.people.length} peserta · ${activeAwards(parsed).length} pemenang · status ${esc(parsed.status)}</div><p>Sesi saat ini akan diarsipkan sebelum diganti. Hasil dan putaran dari berkas akan dipulihkan.</p>${modalActions("Pulihkan sesi")}`,
        async () => {
          assert(quiet(), "Selesaikan putaran berjalan sebelum pemulihan.");
          state = await restore(state.revision, parsed);
          navigate(state.status === "setup" ? "setup" : "draw");
        },
      );
    });
    return;
  }
  if (action === "new-event") {
    confirmation(
      "Buat acara baru?",
      "Sesi ini diarsipkan di browser dan aplikasi kembali ke persiapan kosong. Unduh cadangan untuk salinan di luar browser.",
      { type: "new-event" },
    );
    return;
  }
  if (action === "sample") {
    modal(
      "Isi data contoh?",
      `<p>Tambahkan delapan peserta dan enam unit hadiah untuk mencoba aplikasi. Gunakan acara baru untuk data acara sebenarnya.</p>${modalActions("Isi data contoh")}`,
      async () => {
        assert(
          !state.people.length &&
            !state.gifts.length &&
            state.status === "setup",
          "Data contoh hanya dapat diisi pada acara kosong.",
        );
        const eventDate = state.date;
        const offsets = [6, 5, 5, 3, 3, 2, 0, 0];
        const names = [
          "Andi Pratama",
          "Budi Santoso",
          "Citra Dewi",
          "Dimas Putra",
          "Eka Lestari",
          "Farah Aulia",
          "Gilang Aditya",
          "Hana Putri",
        ];
        await commit({
          type: "people",
          rows: names.map((name, i) => ({
            id: `EMP-${String(i + 1).padStart(3, "0")}`,
            name,
            joined: `${Number(eventDate.slice(0, 4)) - offsets[i]}-01-01`,
            present: true,
          })),
        });
        await commit({
          type: "gifts",
          rows: [
            {
              id: uid(),
              name: "Rice cooker",
              quantity: 2,
              minYears: 0,
              photo: "",
            },
            {
              id: uid(),
              name: "Smart TV 43″",
              quantity: 1,
              minYears: 3,
              photo: "",
            },
            {
              id: uid(),
              name: "Sepeda lipat",
              quantity: 1,
              minYears: 5,
              photo: "",
            },
            {
              id: uid(),
              name: "Robot vacuum",
              quantity: 1,
              minYears: 5,
              photo: "",
            },
            { id: uid(), name: "Tablet", quantity: 1, minYears: 5, photo: "" },
          ],
        });
      },
    );
    return;
  }
  if (action === "people-prev" || action === "people-next") {
    peoplePage += action.endsWith("next") ? 1 : -1;
    render();
    return;
  }
  if (action === "history-prev" || action === "history-next") {
    historyPage += action.endsWith("next") ? 1 : -1;
    render();
    return;
  }
  void safe(async () => {
    if (
      ["spin-gift", "spin-name", "call", "confirm", "next"].includes(action)
    ) {
      await commit({ type: action } as Action);
      return;
    }
    if (action === "template-people" || action === "template-gifts") {
      await template(action.endsWith("people") ? "people" : "gifts");
      return;
    }
    if (action === "export-results") {
      await exportResults(state);
      return;
    }
    if (action === "backup") {
      backup(state);
      return;
    }
    if (action === "archives") {
      const list = await archives();
      modal(
        "Arsip sesi pada browser ini",
        list.length
          ? `${table(
              ["Acara", "Tanggal", "Tindakan"],
              list.map((entry, index) => [
                esc(entry.state.title),
                esc(entry.state.date),
                `<button type="button" data-archive="${index}">Unduh cadangan</button>`,
              ]),
              "",
            )}<p>Unduh cadangan, lalu gunakan Pulihkan cadangan untuk melanjutkan sesi tersebut.</p>`
          : "<p>Belum ada sesi yang diarsipkan.</p>",
      );
      dialog
        .querySelectorAll<HTMLButtonElement>("[data-archive]")
        .forEach(
          (b) =>
            (b.onclick = () => backup(list[Number(b.dataset.archive)].state)),
        );
    }
  });
});
window.addEventListener("hashchange", () => {
  const next = location.hash.slice(1) as Screen;
  if (screens.includes(next)) {
    screen = next;
    render();
  }
});
window.addEventListener("beforeunload", (event) => {
  if (writes || dialogBusy) {
    event.preventDefault();
    event.returnValue = "";
  }
});
async function refresh() {
  if (projector) {
    const next = await read<PublicState>("public");
    const matured = !!next?.endsAt && next.endsAt <= Date.now();
    const key = `${next?.eventId}:${next?.revision}:${matured}`;
    if (key !== lastPublicKey) {
      publicData = next;
      lastPublicKey = key;
      renderProjector();
    }
  } else {
    const latest = await read<State>("state");
    if (latest && latest.revision > (state?.revision ?? -1)) {
      state = latest;
      render();
    }
  }
}
function renderProjector() {
  app.innerHTML = `${stageHTML(publicData)}<div class="projector-tools"><button id="fullscreen">${icon("maximize")} Layar penuh</button><span id="projector-status">${publicData ? "Tersinkron dengan panel panitia" : "Menunggu sesi di browser ini"}</span></div>`;
  app.querySelector("#fullscreen")?.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast(
        "Gunakan tombol layar penuh browser untuk menampilkan acara.",
        true,
      );
    }
  });
  enhance();
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void refresh().catch((e) => toast(e.message, true));
});
async function boot() {
  try {
    if (projector) {
      document.body.classList.add("projector");
      await refresh();
      renderProjector();
    } else {
      state = await initialize();
      if (state.status !== "setup" && !location.hash) screen = "draw";
      render();
    }
    subscribe(() => void refresh().catch((e) => toast(e.message, true)));
    setInterval(() => {
      void refresh().catch(() => {});
      if (!projector && state) {
        const timer = document.querySelector("#call-timer");
        if (timer) timer.textContent = callTimer();
        if (
          state.status === "live" &&
          state.round.phase.endsWith("spinning") &&
          (state.round.spinEndsAt ?? Infinity) <= Date.now() &&
          !saving
        )
          void safe(() => commit({ type: "settle" }));
      }
    }, 500);
  } catch (e) {
    app.innerHTML = `<div class="fatal"><h1>Aplikasi belum bisa dibuka</h1><p>${esc((e as Error).message)}</p><button onclick="location.reload()">Coba lagi</button></div>`;
  }
}
void boot();
if ("serviceWorker" in navigator && import.meta.env.PROD)
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
