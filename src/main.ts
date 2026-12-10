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
  Volume2,
  VolumeX,
  Sparkles,
  X,
} from "lucide";
import { AutomaticBackup } from "./automatic-backup";
import { backupReminder, markBackupDownloaded } from "./backup-reminder";
import {
  activeAwards,
  activePeople,
  assert,
  bulkPeopleTargets,
  canToggleRecap,
  category,
  defaultBranding,
  hasAttendanceException,
  initialState,
  localDate,
  parseBackup,
  pickupEvents,
  planPeopleImport,
  preflight,
  remainingUnits,
  uid,
  yearsAt,
  type Action,
  type Gift,
  type PeopleImportMode,
  type Person,
  type State,
} from "./model";
import {
  archives,
  dispatch,
  initialize,
  publicState,
  read,
  readPublicState,
  restore,
  subscribe,
  type PublicState,
} from "./store";
import {
  backup,
  exportResults,
  importGifts,
  importPeople,
  logoData,
  template,
} from "./files";
import { brandMark, esc, icon, stageHTML } from "./stage";
import { stageKey, stageScene } from "./effects";
import { ProjectorAudio } from "./audio";
import { bindProjectorControls, callTimer } from "./projector-controls";
import { scrollRecap } from "./recap-scroll";
import "./styles.css";
import "./effects.css";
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
  Volume2,
  VolumeX,
  Sparkles,
  X,
};

const app = document.querySelector<HTMLDivElement>("#app")!;
const projector = location.pathname.replace(/\/$/, "") === "/projector";
const projectorAudio = projector
  ? new ProjectorAudio(updateAudioControls)
  : undefined;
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
  "settings",
] as const;
type Screen = (typeof screens)[number];
let screen: Screen = screens.includes(location.hash.slice(1) as Screen)
  ? (location.hash.slice(1) as Screen)
  : "setup";
let settingsUnlocked = false;
const settingsPassword = import.meta.env.VITE_SETTINGS_PASSWORD || "12345";
const peopleStatusLabels = {
  all: "Semua",
  present: "Hadir",
  absent: "Tidak hadir",
  won: "Sudah menang",
  inactive: "Nonaktif",
};
type PeopleFilter = keyof typeof peopleStatusLabels;
let peopleFilter: PeopleFilter = "all";
const selectedPeople = new Set<string>();
let search = "",
  peoplePage = 0,
  historyPage = 0;
let unclaimedOnly = false;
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
const automaticBackup = projector ? undefined : new AutomaticBackup(
  updateAutomaticBackup,
  (message) => toast(message, true),
);
const backupTime = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function updateAutomaticBackup() {
  if (!automaticBackup) return;
  const { status, savedAt, supported, hasTarget, busy, error } = automaticBackup;
  const label = status === "active"
    ? `Cadangan otomatis aktif${savedAt ? ` · terakhir ${backupTime.format(savedAt).replace(".", ":")}` : ""}`
    : status === "permission" ? "Perlu izin ulang" : "Cadangan otomatis nonaktif";
  const disabled = busy ? ' disabled=""' : "";
  const choose = `<button type="button" data-backup-choice="choose"${disabled}>${hasTarget ? "Ganti lokasi cadangan" : "Aktifkan cadangan otomatis"}</button>`;
  const resume = hasTarget && status !== "active"
    ? `<button type="button" data-backup-choice="resume"${disabled}>${status === "permission" ? "Izinkan ulang" : "Coba lagi"}</button>`
    : "";
  for (const container of document.querySelectorAll<HTMLElement>("[data-automatic-backup]")) {
    const content = container.dataset.automaticBackup === "header"
      ? `<span role="status">${label}</span>${resume}`
      : !supported
        ? (container.dataset.automaticBackup === "backup" ? "<small>Browser ini mendukung cadangan lewat unduhan JSON.</small>" : "")
        : status === "active" ? `<small>${label}</small>` : resume + choose;
    const detail = container.dataset.automaticBackup !== "header" && supported
      ? `<small>Biarkan panel panitia terbuka agar cadangan terus diperbarui.</small>${error ? `<small>${esc(error)}</small>` : ""}`
      : "";
    if (container.innerHTML !== content + detail) container.innerHTML = content + detail;
  }
}
document.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLButtonElement>("[data-backup-choice]");
  if (!button || button.disabled || !automaticBackup) return;
  if (button.dataset.backupChoice === "resume") void automaticBackup.resume();
  else void automaticBackup.choose(state);
});
function setState(next: State) {
  state = next;
  automaticBackup?.schedule(next.revision);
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
  checkRevision = true,
) {
  const openedRevision = state?.revision;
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
        !checkRevision || state?.revision === openedRevision,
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
    setState(await dispatch(state.revision, action));
    if (action.type === "bulk-attendance" || action.type === "bulk-delete-people" || action.type === "replace-people")
      selectedPeople.clear();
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
      if (current.id !== state.id) selectedPeople.clear();
      setState(current);
      render();
    }
  } finally {
    saving = false;
  }
}
function navigate(next: Screen) {
  if (screen !== next) {
    selectedPeople.clear();
    settingsUnlocked = false;
    if (dialog.open && !dialogBusy) dialog.close();
  }
  screen = next;
  history.replaceState(null, "", `#${next}`);
  render();
}
function quiet() {
  return ["idle", "confirmed"].includes(state.round.phase);
}

function stockWarningHTML(warning?: string) {
  return warning ? `<div class="notice amber">${esc(warning)}</div>` : "";
}

function setupView() {
  const check = preflight(state),
    live = state.status !== "setup";
  return `<div class="setup-grid"><section class="panel"><div class="section-head"><h3>Pengaturan acara</h3><span class="badge">${live ? "Dikunci" : "Persiapan"}</span></div><form id="settings-form">${field("Nama acara", `<input name="title" required maxlength="100" value="${esc(state.title)}" ${live ? "disabled" : ""}>`)}<div class="field-row">${field("Tanggal acara", `<input name="date" type="date" required value="${esc(state.date)}" ${live ? "disabled" : ""}>`)}${field("Durasi setiap spin", `<select name="duration" ${live ? "disabled" : ""}>${[3, 5, 8, 10].map((n) => `<option value="${n}" ${state.duration === n ? "selected" : ""}>${n} detik</option>`).join("")}</select>`)}</div>${live ? btn("Koreksi pengaturan", "edit-settings", "", !quiet()) : '<button class="primary" type="submit">Simpan pengaturan</button>'}</form></section><section class="panel"><h3>Kesiapan acara</h3><div class="check-row">${icon(state.people.length ? "check-circle-2" : "circle")}<span>${state.people.length} peserta terdaftar<small>${activePeople(state).length} hadir dan belum menang</small></span>${btn("Kelola", "go-people", "text-button")}</div><div class="check-row">${icon(state.gifts.length ? "check-circle-2" : "circle")}<span>${state.gifts.length} jenis hadiah<small>${remainingUnits(state).length} unit tersedia</small></span>${btn("Kelola", "go-gifts", "text-button")}</div><div class="check-row">${icon("monitor")}<span>Layar proyektor<small>Mode Extend atau Duplicate. Di layar proyektor, klik layar atau tekan Spasi untuk spin.</small></span>${btn("Buka", "projector", "text-button")}</div>${check.errors.map((e) => `<div class="notice">${esc(e)}</div>`).join("")}${stockWarningHTML(check.stockWarning)}${live ? btn("Ke ruang undian", "go-draw", "primary block") : btn(icon("play") + " Mulai acara & kunci data", "start", "primary block", !!check.errors.length)}</section></div><section class="panel storage-note"><div>${icon("hard-drive")}<strong>Tersimpan di browser laptop ini</strong><p>Gunakan browser dan profil yang sama untuk panel panitia dan proyektor. Unduh cadangan sebelum acara dan setelah perubahan penting.</p></div>${btn("Cadangan & pemulihan", "go-backup")}${!state.people.length && !state.gifts.length && !live ? btn("Isi data contoh", "sample") : ""}</section>`;
}
function drawView() {
  if (state.status === "setup")
    return `<section class="panel empty">${icon("clipboard-check")}<h3>Siapkan acara terlebih dahulu</h3><p>Lengkapi peserta dan hadiah, lalu mulai acara untuk mengunci data.</p>${btn("Buka persiapan", "go-setup", "primary")}</section>`;
  const r = state.round,
    unit = r.unit,
    candidate = state.people.find((p) => p.id === r.personId);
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
  const activeCount = activePeople(state).length;
  const noSpin =
    !activeCount && (action === "spin-gift" || action === "spin-name");
  const latest = activeAwards(state).at(-1);
  const recapButton = canToggleRecap(state.status, r.phase)
    ? `<button type="button" data-action="recap" aria-pressed="${!!state.recapOpen}">Rekap pemenang</button>`
    : "";
  return `<div class="statline"><span><strong>${activeCount}</strong> peserta aktif</span><span><strong>${remainingUnits(state).length}</strong> unit tersisa</span><span><strong>${activeAwards(state).length}</strong> pemenang</span></div><div class="draw-grid"><div class="stage-preview"><div class="preview-label"><span>PRATINJAU LAYAR ACARA</span><span>Tampilan publik</span></div>${stageHTML(publicState(state), true)}</div><section class="panel draw-control"><div class="steps"><span class="${["idle", "gift-spinning"].includes(r.phase) ? "on" : ""}">1 Hadiah</span><span class="${["gift-ready", "name-spinning"].includes(r.phase) ? "on" : ""}">2 Nama</span><span class="${pending || confirmed ? "on" : ""}">3 Konfirmasi</span></div><div><span class="overline">${ended ? "ACARA SELESAI" : confirmed ? "KEMENANGAN DICATAT" : pending ? "MENUNGGU KONFIRMASI" : "PUTARAN " + (state.awards.length + 1)}</span><h3 class="control-value">${ended ? "Terima kasih!" : pending || confirmed ? esc(candidate?.name) : r.phase === "gift-spinning" ? "Hadiah sedang diundi" : unit ? esc(unit.name) : "Belum ada hadiah"}</h3>${pending || confirmed ? `<p>${esc(candidate?.id)} · ${esc(unit?.name)}</p>` : ""}</div>${ended ? `<div class="notice">${!remainingUnits(state).length ? "Seluruh hadiah telah dibagikan." : "Peserta aktif sudah habis. Hadiah tersisa tetap tercatat."}</div>${btn("Lihat hasil", "go-history")}` : confirmed ? '<div class="notice success">Peserta keluar dari undian. Satu unit hadiah sudah dibagikan.</div>' : "<p>Siapkan putaran, lalu konfirmasikan pemenang setelah hadir di panggung.</p>"}<div class="draw-actions">${pending ? `<div class="timer-panel"><span>Panggilan MC · maksimal 3 kali</span><strong id="call-timer">${callTimer(r.callEndsAt)}</strong></div>${btn(r.callEndsAt ? "Ulangi timer 60 detik" : "Mulai timer 60 detik", "call")}` : ""}${btn(spinning ? icon("loader-circle") + label : label, action, "primary block", ended || spinning || noSpin)}${recapButton}${confirmed && !ended && !state.recapOpen ? btn(icon("party-popper") + " Rayakan lagi", "celebrate", "celebrate-button") : ""}${pending ? `${btn("Tidak hadir, undi ulang", "absent", "danger")}<small>Peserta dikeluarkan; hadiah tetap sama.</small>` : ""}</div></section></div><div class="recent"><span>HASIL TERAKHIR</span><strong>${latest ? esc(latest.personName + " · " + latest.giftName) : "Belum ada kemenangan dikonfirmasi"}</strong></div>`;
}
function filterPeople() {
  const winners = new Set(activeAwards(state).map((award) => award.personId));
  const query = search.trim().toLowerCase();
  const counts = { all: 0, present: 0, absent: 0, won: 0, inactive: 0 };
  const filtered: { person: Person; status: Exclude<PeopleFilter, "all"> }[] = [];
  for (const person of state.people) {
    if (!`${person.id} ${person.name}`.toLowerCase().includes(query)) continue;
    const status = winners.has(person.id)
      ? "won"
      : person.inactiveReason
        ? "inactive"
        : person.present
          ? "present"
          : "absent";
    counts.all++;
    counts[status]++;
    if (peopleFilter === "all" || peopleFilter === status)
      filtered.push({ person, status });
  }
  return { counts, filtered };
}
function peopleView() {
  const live = state.status !== "setup";
  const locked = !quiet();
  if (selectedPeople.size) {
    const currentIds = new Set(state.people.map((person) => person.id));
    for (const id of selectedPeople) {
      if (!currentIds.has(id)) selectedPeople.delete(id);
    }
  }
  const { counts, filtered } = filterPeople();
  const selectedMatches = filtered.filter(({ person }) => selectedPeople.has(person.id)).length;
  const allSelected = filtered.length > 0 && selectedMatches === filtered.length;
  const selectedElsewhere = selectedPeople.size - selectedMatches;
  const noSelection = selectedPeople.size === 0;
  const filters = (Object.keys(peopleStatusLabels) as PeopleFilter[])
    .map((status) =>
      `<button type="button" data-action="people-filter" data-id="${status}" aria-pressed="${peopleFilter === status}">${peopleStatusLabels[status]} <span class="badge">${counts[status]}</span></button>`,
    )
    .join("");
  const pages = Math.max(1, Math.ceil(filtered.length / 50));
  peoplePage = Math.min(peoplePage, pages - 1);
  const rows = filtered
    .slice(peoplePage * 50, peoplePage * 50 + 50)
    .map(({ person, status }) => {
      const { id, name, joined, inactiveReason, present } = person;
      const attendance = status === "won"
        ? ""
        : status === "inactive"
          ? btn("Aktifkan kembali", "reactivate", "", locked, id)
          : btn(
              present ? "Tandai tidak hadir" : "Tandai hadir",
              present ? "mark-absent" : "mark-present",
              "",
              locked,
              id,
            );
      const otherAction = !live
        ? btn("Hapus", "delete-person", "danger", false, id)
        : status === "present" || status === "absent"
          ? btn("Nonaktifkan", "deactivate", "", locked || state.status === "finished", id)
          : "";
      return [
        `<input type="checkbox" data-select-person="${esc(id)}" aria-label="Pilih ${esc(name)} (${esc(id)})" ${selectedPeople.has(id) ? "checked" : ""}>`,
        esc(name) + `<small>${esc(id)}</small>`,
        esc(joined),
        `${Math.max(0, yearsAt(joined, state.date))} tahun`,
        `<span class="badge ${status === "won" ? "green" : ""}">${peopleStatusLabels[status]}</span>${inactiveReason ? `<small>${esc(inactiveReason)}</small>` : ""}`,
        `<div class="row-actions">${attendance}${btn(live ? "Koreksi" : "Edit", "edit-person", "", locked, id)}${otherAction}</div>`,
      ];
    });
  return `<div class="toolbar"><label class="search">${icon("search")}<input id="people-search" aria-label="Cari nama atau ID karyawan" placeholder="Cari nama atau ID karyawan" value="${esc(search)}"></label><div class="actions">${btn("Template Excel", "template-people")}${btn("Impor Excel", "import-people", "", locked)}${btn(icon("plus") + " Tambah peserta", "add-person", "primary", live)}</div></div>
  <div class="people-filters" role="group" aria-label="Filter status peserta">${filters}</div>
  ${live ? `<div class="notice compact">${locked ? "Selesaikan putaran untuk mengubah status peserta." : "Koreksi peserta setelah acara dimulai memerlukan alasan."}</div>` : ""}
  <div class="toolbar people-selection" role="group" aria-label="Aksi massal peserta">
    <div class="selection-controls">
      <label class="checkbox"><input id="people-select-all" type="checkbox" ${allSelected ? "checked" : ""} ${selectedMatches && !allSelected ? "data-partial" : ""} ${filtered.length ? "" : "disabled"}> Pilih semua hasil filter</label>
      <p><strong>${selectedPeople.size} peserta dipilih</strong>${selectedElsewhere ? ` · ${selectedElsewhere} di luar filter` : ""}</p>
    </div>
    <div class="actions">
      ${btn("Kosongkan pilihan", "clear-people-selection", "", noSelection)}
      ${btn("Tandai hadir", "bulk-present", "", noSelection || locked)}
      ${btn("Tandai tidak hadir", "bulk-absent", "", noSelection || locked)}
      ${live ? "" : btn("Hapus yang dipilih", "bulk-delete", "danger", noSelection || locked)}
    </div>
  </div>
  ${table(["Pilih", "Karyawan", "Tanggal bergabung", "Masa kerja", "Status", "Tindakan"], rows, "Belum ada peserta yang cocok")}
  <div class="pagination"><span>${filtered.length} peserta${pages > 1 ? ` · halaman ${peoplePage + 1}/${pages}` : ""}</span>${pages > 1 ? `<div>${btn("Sebelumnya", "people-prev", "", peoplePage === 0)}${btn("Berikutnya", "people-next", "", peoplePage >= pages - 1)}</div>` : ""}</div>`;
}
function giftsView() {
  const live = state.status !== "setup",
    locked = live && !quiet(),
    remaining = remainingUnits(state);
  return `<div class="toolbar"><p>${state.gifts.length} jenis · ${remaining.length} unit tersisa</p><div class="actions">${btn(icon("lock-keyhole") + " Impor Excel", "import-gifts", "", live)}${btn(icon("plus") + " Tambah hadiah", "add-gift", "primary", locked)}</div></div>${live ? `<div class="notice compact">${locked ? "Selesaikan putaran berjalan sebelum mengubah stok." : "Tambah jenis lewat Tambah hadiah atau tambah unit lewat Koreksi."}</div>` : ""}${table(
    ["Hadiah", "Jumlah", "Tersisa", "Tindakan"],
    state.gifts.map((g) => [
      `<div class="gift-cell"><span class="gift-placeholder">${icon("gift")}</span><strong>${esc(g.name)}</strong></div>`,
      String(g.quantity),
      String(remaining.filter((u) => u.id === g.id).length),
      `<div class="row-actions">${btn(live ? "Koreksi" : "Edit", "edit-gift", "", locked, g.id)}${!live ? btn("Hapus", "delete-gift", "danger", false, g.id) : ""}</div>`,
    ]),
    "Belum ada hadiah. Tambahkan hadiah pertama.",
  )}`;
}
function historyView(privateDetails = false) {
  const logs = [...state.audit].reverse(),
    pages = Math.max(1, Math.ceil(logs.length / 50));
  historyPage = Math.min(historyPage, pages - 1);
  const validAwards = activeAwards(state);
  const unclaimed = validAwards.filter((a) => !a.pickedUpAt);
  const shownAwards = unclaimedOnly ? unclaimed : state.awards;
  const hasExportData = state.audit.length || state.awards.length ||
    state.people.some(hasAttendanceException);
  return `<div class="toolbar"><p>${validAwards.length} kemenangan sah · ${state.audit.length} catatan aktivitas</p>${btn(icon("download") + " Ekspor hasil Excel", "export-results", "", !hasExportData)}</div><h3 class="table-title">Pemenang</h3><div class="toolbar"><p>${validAwards.length - unclaimed.length} sudah diambil · ${unclaimed.length} belum diambil</p><button type="button" data-action="filter-unclaimed" aria-pressed="${unclaimedOnly}" class="${unclaimedOnly ? "primary" : ""}">Hanya belum diambil</button></div>${table(
    ["Pemenang", "Hadiah", "Status", "Pengambilan", "Tindakan"],
    [...shownAwards]
      .reverse()
      .map((a) => [
        esc(a.personName) + `<small>${esc(a.personId)} · ${time(a.at)}</small>`,
        esc(a.giftName),
        `<span class="badge ${a.voidedAt ? "" : "green"}">${a.voidedAt ? "Dibatalkan" : "Sah"}</span>${a.voidReason ? `<small>${esc(a.voidReason)}</small>` : ""}`,
        a.voidedAt ? "—" : a.pickedUpAt
          ? `Sudah diambil<small><time datetime="${esc(a.pickedUpAt)}">${time(a.pickedUpAt)} WIB</time></small>${btn("Batalkan pengambilan", "undo-pickup", "", !quiet(), a.id)}`
          : btn("Sudah diambil", "pickup", "", false, a.id),
        !a.voidedAt
          ? btn("Batalkan kemenangan", "void", "danger", !quiet(), a.id)
          : "—",
      ]),
    unclaimedOnly ? "Tidak ada hadiah yang belum diambil" : "Belum ada kemenangan",
  )}<h3 class="table-title section-title">Catatan aktivitas</h3>${table(
    privateDetails
      ? ["Waktu · WIB", "Kejadian", "Keterangan"]
      : ["Waktu · WIB", "Kejadian"],
    logs
      .slice(historyPage * 50, historyPage * 50 + 50)
      .map((a) => [
        time(a.at),
        esc(a.type) + (!privateDetails &&
          (a.type === pickupEvents.recorded || a.type === pickupEvents.undone)
          ? `<small>${esc(a.detail)}</small>` : ""),
        ...(privateDetails
          ? [
              esc(a.detail) +
                (a.reason ? `<small>Alasan: ${esc(a.reason)}</small>` : ""),
            ]
          : []),
      ]),
    "Belum ada aktivitas",
  )}${pages > 1 ? `<div class="pagination"><span>Halaman ${historyPage + 1}/${pages}</span><div>${btn("Sebelumnya", "history-prev", "", historyPage === 0)}${btn("Berikutnya", "history-next", "", historyPage >= pages - 1)}</div></div>` : ""}`;
}
function backupView() {
  return `<div class="setup-grid"><section class="panel"><h3>Cadangan sesi</h3><p>Menyimpan peserta, hadiah, putaran berjalan, hasil, dan riwayat koreksi. Simpan berkas di tempat yang hanya diakses panitia.</p><div class="actions">${btn(icon("download") + " Unduh cadangan JSON", "backup", "primary")}${btn("Pulihkan cadangan", "restore", "", !quiet())}${btn("Lihat arsip lokal", "archives", "text-button")}</div><div class="backup-status" data-automatic-backup="backup"></div><div class="notice">Data hanya ada di browser dan alamat aplikasi ini. Profil atau alamat lain tidak membawa data otomatis — gunakan cadangan untuk memindahkannya.</div></section><section class="panel danger-zone"><h3>Mulai ulang</h3><div class="danger-row"><div><strong>Reset undian</strong><p>Stok kembali penuh, hasil dikosongkan, peserta yang dikeluarkan aktif lagi. Data peserta, hadiah, dan pengaturan tetap. Sesi lama diarsipkan.</p></div>${btn("Reset undian", "reset-draw", "danger")}</div><div class="danger-row"><div><strong>Acara baru</strong><p>Mulai dari data kosong. Sesi saat ini diarsipkan di browser sebelum diganti.</p></div>${btn("Buat acara baru", "new-event", "danger", !quiet())}</div></section></div>`;
}
function openSettingsGate() {
  if (screen !== "settings" || settingsUnlocked || dialog.open) return;
  modal(
    "Buka pengaturan panitia",
    `<p>Masukkan password untuk mengakses pengaturan.</p>${field("Password", '<input name="password" type="password" autocomplete="current-password" required autofocus>')}${modalActions("Buka pengaturan")}`,
    async (f) => {
      assert(
        String(f.get("password")) === settingsPassword,
        "Password salah. Coba lagi.",
      );
      assert(screen === "settings", "Buka kembali menu Pengaturan.");
      settingsUnlocked = true;
      render();
    },
    false,
  );
}
function settingsView() {
  if (!settingsUnlocked)
    return `<section class="settings-locked"><div class="settings-placeholder" aria-hidden="true" inert><div class="panel"><div class="skeleton-line"></div><div class="skeleton-field"></div><div class="skeleton-field"></div></div><div class="panel"><div class="skeleton-line"></div><div class="skeleton-field"></div><div class="skeleton-field"></div></div></div><div class="settings-lock-message">${icon("lock-keyhole")}<h3>Pengaturan terkunci</h3><p>Masukkan password untuk melanjutkan.</p>${btn("Buka pengaturan", "unlock-settings", "primary")}</div></section>`;
  const brand = state.branding ?? defaultBranding();
  const checks = preflight(state);
  const live = state.status !== "setup";
  return `<div class="toolbar"><p>Akses akan dikunci kembali saat meninggalkan halaman ini.</p>${btn(icon("lock-keyhole") + " Kunci pengaturan", "lock-settings")}</div>
    <section class="panel branding-settings"><h3>Logo & teks</h3><p>Identitas ini dipakai pada header panitia serta layar pembuka dan penutup proyektor.</p><div class="branding-preview">${brandMark(brand)}<strong>${esc(brand.name)}<small>${esc(brand.subtitle)}</small></strong></div>
    <form id="branding-form">${field("Tampilan simbol", `<select name="mode"><option value="text" ${brand.mode === "text" ? "selected" : ""}>Teks</option><option value="logo" ${brand.mode === "logo" ? "selected" : ""}>Logo gambar</option></select>`)}
    ${field("Teks simbol", `<input name="text" required maxlength="16" value="${esc(brand.text)}">`)}<div class="field-row">${field("Nama identitas", `<input name="name" required maxlength="40" value="${esc(brand.name)}">`)}${field("Subjudul", `<input name="subtitle" maxlength="60" value="${esc(brand.subtitle)}">`)}</div>
    <div id="logo-upload" ${brand.mode === "logo" ? "" : "hidden"}>${field("Logo · PNG, JPEG, WebP, maksimal 280 KB", '<input name="logo" type="file" accept="image/png,image/jpeg,image/webp">')}<p class="muted">Logo yang sudah disimpan tetap tersedia saat berganti ke mode teks.</p></div><button class="primary" type="submit">Simpan identitas</button></form></section>
    <section class="panel category-settings"><div class="section-head"><h3>Kategori dan urutan hadiah</h3><div class="actions">${btn("Template Excel", "template-gifts")}${btn("Impor Excel", "import-gifts", "", live)}</div></div><p>Umum, masa kerja ≥3 tahun, atau ≥5 tahun. Jika kelompok sudah kosong, hadiah otomatis berlaku umum. Hadiah utama diundi setelah hadiah lain habis. Perubahan saat acara berlangsung berlaku untuk putaran berikutnya.</p>
    ${checks.warnings.map((w) => `<div class="notice amber">${esc(w)}</div>`).join("")}
    ${table(
      ["Hadiah", "Kategori", "Hadiah utama", "Unit tersisa", "Tindakan"],
      state.gifts.map((g) => [
        esc(g.name),
        category(g.minYears),
        g.grandPrize ? "Ya" : "Tidak",
        String(remainingUnits(state).filter((u) => u.id === g.id).length),
        btn("Atur hadiah", "edit-gift-settings", "", live && !quiet(), g.id),
      ]),
      "Tambahkan hadiah terlebih dahulu.",
    )}</section>
    <section class="panel private-audit"><h3>Riwayat rinci panitia</h3>${historyView(true)}</section>`;
}
function bindPrivateSettings() {
  const form = app.querySelector<HTMLFormElement>("#branding-form");
  if (!form) return;
  form.querySelector<HTMLSelectElement>('[name="mode"]')!.onchange = (
    event,
  ) => {
    const mode = (event.target as HTMLSelectElement).value;
    app.querySelector<HTMLElement>("#logo-upload")!.hidden = mode !== "logo";
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    const f = new FormData(form);
    void safe(async () => {
      assert(
        screen === "settings" && settingsUnlocked,
        "Pengaturan sudah dikunci.",
      );
      const revision = state.revision;
      const file = f.get("logo") as File;
      const logo = file?.size
        ? await logoData(file)
        : (state.branding?.logo ?? "");
      assert(
        screen === "settings" && settingsUnlocked,
        "Pengaturan sudah dikunci.",
      );
      assert(
        state.revision === revision,
        "Sesi berubah. Periksa pengaturan lalu simpan lagi.",
      );
      await commit({
        type: "branding",
        branding: {
          mode: String(f.get("mode")) as "text" | "logo",
          text: String(f.get("text")).trim(),
          name: String(f.get("name")).trim(),
          subtitle: String(f.get("subtitle")).trim(),
          logo,
        },
      });
      toast("Identitas panitia dan proyektor tersimpan.");
    });
  };
}
function editGiftSettings(id: string) {
  const gift = state.gifts.find((g) => g.id === id);
  if (!gift) return;
  const live = state.status !== "setup";
  modal(
    "Atur hadiah",
    `<p><strong>${esc(gift.name)}</strong></p>${field("Kategori", `<select name="minYears">${[0, 3, 5].map((n) => `<option value="${n}" ${gift.minYears === n ? "selected" : ""}>${category(n as Gift["minYears"])}</option>`).join("")}</select>`)}<label class="checkbox"><input name="grandPrize" type="checkbox" ${gift.grandPrize ? "checked" : ""}> Hadiah utama</label>${live ? reasonField() : ""}${modalActions()}`,
    async (f) => {
      assert(
        settingsUnlocked && screen === "settings",
        "Pengaturan sudah dikunci.",
      );
      await commit({
        type: "gift",
        gift: {
          ...gift,
          minYears: Number(f.get("minYears")) as Gift["minYears"],
          grandPrize: f.has("grandPrize"),
        },
        reason: String(f.get("reason") ?? ""),
      });
    },
  );
}

function soundControls() {
  return `<div class="sound-control"><button type="button" data-action="toggle-sound" aria-pressed="${!!state.soundEnabled}">${icon(state.soundEnabled ? "volume-2" : "volume-x")}Suara ${state.soundEnabled ? "aktif" : "nonaktif"}</button>${state.soundEnabled ? "<small>Siapkan audio sekali di jendela proyektor.</small>" : ""}</div>`;
}
let stopRecapScroll: (() => void) | undefined;
function updateRecapScroll() {
  stopRecapScroll?.();
  stopRecapScroll = scrollRecap(app);
}
function watchPreviewNameSpin() {
  const preview = app.querySelector('.stage-preview [data-scene="name-wheel"]');
  if (!preview) return;
  const projected = publicState(state);

  const frame = () => {
    if (!preview.isConnected) return;
    const now = Date.now();
    if (stageScene(projected, now) === "name-wheel") {
      requestAnimationFrame(frame);
      return;
    }
    preview.outerHTML = stageHTML(projected, true, now);
    enhance();
  };
  requestAnimationFrame(frame);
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
    ["settings", "lock-keyhole", "Pengaturan"],
  ];
  const names: Record<Screen, string> = {
    setup: "Siapkan acara",
    draw: "Jalankan undian",
    people: "Daftar peserta",
    gifts: "Stok hadiah",
    history: "Hasil & riwayat",
    backup: "Cadangan & pemulihan",
    settings: "Pengaturan panitia",
  };
  const brand = state.branding ?? defaultBranding();
  const reminder = automaticBackup && !automaticBackup.supported ? backupReminder(state) : "";
  app.innerHTML = `<div class="admin-app"><header class="app-header"><a class="brand" href="#setup">${brandMark(brand)}<strong>${esc(brand.name)} <small>${brand.subtitle ? "/ " + esc(brand.subtitle) : ""}</small></strong></a><div class="header-meta"><span class="saved">${icon("check")} Tersimpan di browser</span><div class="backup-status" data-automatic-backup="header"></div><span class="badge">${state.status === "setup" ? "Persiapan" : state.status === "live" ? "Acara berlangsung" : "Acara selesai"}</span></div></header><div class="app-layout"><nav class="sidebar" aria-label="Menu panitia"><span class="overline">RUANG PANITIA</span>${navItems.map(([key, symbol, label]) => `<button type="button" data-action="go-${key}" ${screen === key ? 'aria-current="page"' : ""}>${icon(symbol)}${label}</button>`).join("")}<div class="sidebar-footer">${icon(state.status === "setup" ? "unlock" : "lock-keyhole")}<span>${state.status === "setup" ? "Data bisa disiapkan" : "Data acara dikunci"}<small>Hanya untuk panitia</small></span></div></nav><main class="main"><div class="page-title"><div><span class="overline">${esc(state.title)} · ${esc(state.date)}</span><h1>${names[screen]}</h1></div>${soundControls()}${btn(icon("monitor") + " Buka layar proyektor", "projector")}</div>${reminder ? `<div class="notice compact backup-reminder" role="status"><span>${esc(reminder)}</span>${btn("Unduh cadangan JSON", "backup")}</div>` : ""}${{ setup: setupView, draw: drawView, people: peopleView, gifts: giftsView, history: historyView, backup: backupView, settings: settingsView }[screen]()}</main></div></div>`;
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
  const selectAll = app.querySelector<HTMLInputElement>("#people-select-all");
  if (selectAll) selectAll.indeterminate = selectAll.hasAttribute("data-partial");
  bindPrivateSettings();
  updateAutomaticBackup();
  updateRecapScroll();
  watchPreviewNameSpin();
  enhance();
  if (screen === "settings" && !settingsUnlocked && !dialog.open)
    openSettingsGate();
}
function editPerson(id?: string) {
  const old = state.people.find((p) => p.id === id),
    live = state.status !== "setup";
  const hasWon =
    !!old && activeAwards(state).some((award) => award.personId === old.id);
  modal(
    old ? (live ? "Koreksi peserta" : "Edit peserta") : "Tambah peserta",
    `${field("ID karyawan", `<input name="id" required maxlength="80" value="${esc(old?.id)}" ${old ? "readonly" : ""}>`)}${field("Nama lengkap", `<input name="name" required maxlength="150" value="${esc(old?.name)}">`)}${field("Tanggal bergabung", `<input type="date" name="joined" required max="${esc(state.date)}" value="${esc(old?.joined)}">`)}<label class="checkbox"><input name="present" type="checkbox" ${(old?.present ?? true) ? "checked" : ""} ${hasWon ? "disabled" : ""}> Sudah dikonfirmasi hadir</label>${live ? reasonField() : ""}${modalActions()}`,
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
            present: hasWon && old ? old.present : f.has("present"),
          },
        ],
        reason: String(f.get("reason") ?? ""),
      });
    },
  );
}
function changePersonStatus(
  id: string,
  action: "mark-present" | "mark-absent" | "reactivate",
) {
  const person = state.people.find((p) => p.id === id);
  if (!person) return;

  const reactivating = action === "reactivate";
  const present = action === "mark-present";
  const label = reactivating
    ? "Aktifkan kembali"
    : present ? "Tandai hadir" : "Tandai tidak hadir";
  const change = (reason = ""): Action =>
    reactivating
      ? { type: "reactivate", id, reason }
      : { type: "attendance", id, present, reason };
  if (state.status === "setup" && !reactivating) {
    void safe(() => commit(change()));
    return;
  }
  const note = reactivating && !person.present
    ? "<p>Tandai hadir jika peserta sudah datang.</p>"
    : "";
  modal(
    `${label} peserta?`,
    `<p><strong>${esc(person.name)}</strong> · ${esc(person.id)}</p>${note}${reasonField()}${modalActions(label)}`,
    async (form) => commit(change(String(form.get("reason")))),
  );
}
function changeSelectedPeople(action: "bulk-present" | "bulk-absent" | "bulk-delete") {
  const ids = [...selectedPeople];
  const deleting = action === "bulk-delete";
  const present = action === "bulk-present";
  const label = deleting ? "Hapus yang dipilih" : present ? "Tandai hadir" : "Tandai tidak hadir";
  const needsReason = state.status !== "setup";
  const save = async (reason?: string) => {
    const count = bulkPeopleTargets(state, ids).length;
    await commit(
      deleting ? { type: "bulk-delete-people", ids } : { type: "bulk-attendance", ids, present, reason },
    );
    const result = deleting ? "dihapus" : present ? "ditandai hadir" : "ditandai tidak hadir";
    toast(`${count} peserta ${result}. ${ids.length - count} peserta dilewati.`);
  };
  if (!deleting && !needsReason) {
    void safe(() => save());
    return;
  }
  modal(
    deleting ? "Hapus peserta yang dipilih?" : `${label} peserta yang dipilih?`,
    `<p>${ids.length} peserta dipilih.</p>${needsReason ? reasonField() : ""}${modalActions(label, deleting)}`,
    async (form) => save(String(form.get("reason") ?? "")),
  );
}
function editGift(id?: string) {
  const old = state.gifts.find((g) => g.id === id),
    live = state.status !== "setup",
    minimum = live ? old?.quantity ?? 1 : 1;
  modal(
    old ? (live ? "Koreksi hadiah" : "Edit hadiah") : "Tambah hadiah",
    `${field("Nama hadiah", `<input name="name" required maxlength="150" value="${esc(old?.name)}">`)}<div class="field-row">${field("Jumlah unit", `<input name="quantity" type="number" min="${minimum}" max="5000" required value="${old?.quantity ?? 1}">`)}</div>${live ? reasonField() : ""}${modalActions()}`,
    async (f) => {
      await commit({
        type: "gift",
        gift: {
          ...old,
          id: old?.id ?? uid(),
          name: String(f.get("name")).trim(),
          quantity: Number(f.get("quantity")),
          minYears: old?.minYears ?? 0,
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
async function previewPeopleImport(file: File) {
  const source = state;
  const live = source.status !== "setup";
  assert(quiet(), "Selesaikan putaran berjalan sebelum mengimpor peserta.");
  const people = await importPeople(file, source.date);
  assert(
    screen === "people" && state.revision === source.revision,
    "Sesi berubah saat berkas diperiksa. Buka kembali impor.",
  );
  const modes = live
    ? '<option value="upsert">Perbarui peserta terdaftar</option>'
    : '<option value="add">Tambah baru saja</option><option value="upsert">Tambah &amp; perbarui</option><option value="replace">Ganti seluruh daftar</option>';
  modal(
    "Periksa impor Excel",
    `<p>${esc(file.name)}</p>
    ${field("Mode impor", `<select name="mode">${modes}</select>`)}
    <div class="notice" role="status"></div>
    <label class="checkbox" hidden><input type="checkbox" name="confirmReplace" disabled> Konfirmasi penggantian daftar peserta</label>
    ${live ? reasonField() : ""}
    ${modalActions("Simpan impor")}`,
    async (form) => {
      const mode = form.get("mode") as PeopleImportMode;
      if (mode === "replace") {
        assert(form.has("confirmReplace"), "Konfirmasi penggantian daftar peserta.");
        await commit({ type: "replace-people", rows: people });
        return;
      }
      const plan = planPeopleImport(source, people, mode);
      if (plan.changes.length)
        await commit({
          type: "people",
          rows: plan.changes,
          reason: String(form.get("reason") ?? "").trim(),
        });
    },
  );
  const mode = dialog.querySelector<HTMLSelectElement>('[name="mode"]')!;
  const summary = dialog.querySelector<HTMLElement>('[role="status"]')!;
  const submit = dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const confirmReplace = dialog.querySelector<HTMLInputElement>('[name="confirmReplace"]')!;
  const updateSummary = () => {
    const replacing = mode.value === "replace";
    confirmReplace.closest("label")!.hidden = !replacing;
    confirmReplace.disabled = !replacing;
    try {
      const plan = planPeopleImport(source, people, mode.value as PeopleImportMode);
      summary.textContent = `${plan.added} baru · ${plan.updated} diperbarui · ${plan.skipped} dilewati`;
      if (replacing) summary.textContent += ` · ${plan.removed} akan dihapus`;
      if (plan.protectedAttendance) summary.textContent += ". Status hadir pemenang dipertahankan.";
      submit.disabled = replacing ? !confirmReplace.checked : !plan.changes.length;
    } catch (e) {
      summary.textContent = (e as Error).message;
      submit.disabled = true;
    }
  };
  mode.addEventListener("change", () => {
    confirmReplace.checked = false;
    updateSummary();
  });
  confirmReplace.addEventListener("change", updateSummary);
  updateSummary();
}
function startDialog() {
  const check = preflight(state);
  modal(
    "Mulai acara?",
    `<p>Daftar peserta, hadiah, dan tanggal acuan akan dikunci.</p><div class="notice">${activePeople(state).length} peserta aktif · ${remainingUnits(state).length} unit hadiah<br>Tanggal acuan: ${esc(state.date)}</div>${stockWarningHTML(check.stockWarning)}<div class="backup-status" data-automatic-backup="start"></div>${modalActions("Mulai & kunci data")}`,
    async () => {
      await commit({ type: "start" });
      navigate("draw");
      void navigator.storage?.persist?.().catch(() => {});
    },
  );
  updateAutomaticBackup();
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

app.addEventListener("change", (event) => {
  if (projector || screen !== "people" || !(event.target instanceof HTMLInputElement)) return;
  const input = event.target;
  const id = input.dataset.selectPerson;
  const all = input.id === "people-select-all";
  if (!all && id === undefined) return;
  const ids = all ? filterPeople().filtered.map(({ person }) => person.id) : [id!];
  for (const personId of ids) {
    if (input.checked) selectedPeople.add(personId);
    else selectedPeople.delete(personId);
  }
  render();
  app.querySelector<HTMLInputElement>(
    all ? "#people-select-all" : `[data-select-person="${CSS.escape(id!)}"]`,
  )?.focus();
});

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
  if (action === "unlock-settings") {
    openSettingsGate();
    return;
  }
  if (action === "lock-settings") {
    settingsUnlocked = false;
    navigate(state.status === "setup" ? "setup" : "draw");
    return;
  }
  if (action === "edit-gift-settings") {
    if (settingsUnlocked && screen === "settings") editGiftSettings(id!);
    return;
  }
  if (action === "reset-draw") {
    confirmation(
      "Reset undian untuk mencoba lagi?",
      "Hasil dan putaran saat ini diarsipkan. Stok kembali penuh, peserta yang dikeluarkan aktif kembali sesuai status hadir, dan acara kembali ke persiapan dengan data serta pengaturan yang sama.",
      { type: "reset-draw" },
      true,
    );
    return;
  }
  if (
    ["import-gifts", "template-gifts"].includes(action) &&
    (!settingsUnlocked || screen !== "settings")
  ) {
    navigate("settings");
    return;
  }
  if (action === "recap") {
    void safe(() => commit({ type: "recap", open: !state.recapOpen }));
    return;
  }
  if (action === "toggle-sound") {
    void safe(() => commit({ type: "sound", enabled: !state.soundEnabled }));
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
        "Extend: pindahkan jendela ke proyektor. Duplicate: cukup Layar penuh lalu klik layar untuk spin.",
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
  if (action === "mark-present" || action === "mark-absent" || action === "reactivate") {
    if (id) changePersonStatus(id, action);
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
  if (action === "import-people") {
    selectFile(".xlsx", previewPeopleImport);
    return;
  }
  if (action === "import-gifts") {
    selectFile(".xlsx", async (file) => {
      const gifts = await importGifts(file);
      assert(
        settingsUnlocked && screen === "settings",
        "Buka pengaturan kembali untuk melanjutkan impor.",
      );
      modal(
        "Periksa impor Excel",
        `<p>${esc(file.name)}</p><div class="notice">${gifts.length} jenis hadiah; ${gifts.reduce((n, g) => n + g.quantity, 0)} unit.</div><p>Seluruh data sudah diperiksa. Data akan ditambahkan ke daftar yang ada.</p>${modalActions("Tambahkan data")}`,
        async () => {
          assert(
            settingsUnlocked && screen === "settings",
            "Pengaturan sudah dikunci.",
          );
          await commit({ type: "gifts", rows: gifts });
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
          setState(await restore(state.revision, parsed));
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
            },
            {
              id: uid(),
              name: "Smart TV 43″",
              quantity: 1,
              minYears: 3,
            },
            {
              id: uid(),
              name: "Sepeda lipat",
              quantity: 1,
              minYears: 5,
            },
            {
              id: uid(),
              name: "Robot vacuum",
              quantity: 1,
              minYears: 5,
            },
            { id: uid(), name: "Tablet", quantity: 1, minYears: 5 },
          ],
        });
      },
    );
    return;
  }
  if (action === "people-filter" && id && Object.hasOwn(peopleStatusLabels, id)) {
    peopleFilter = id as PeopleFilter;
    peoplePage = 0;
    render();
    app.querySelector<HTMLButtonElement>(
      `[data-action="people-filter"][data-id="${peopleFilter}"]`,
    )?.focus();
    return;
  }
  if (action === "people-prev" || action === "people-next") {
    peoplePage += action.endsWith("next") ? 1 : -1;
    render();
    return;
  }
  if (action === "clear-people-selection") {
    selectedPeople.clear();
    render();
    return;
  }
  if (action === "bulk-present" || action === "bulk-absent" || action === "bulk-delete") {
    changeSelectedPeople(action);
    return;
  }
  if (action === "history-prev" || action === "history-next") {
    historyPage += action.endsWith("next") ? 1 : -1;
    render();
    return;
  }
  if (action === "filter-unclaimed") {
    unclaimedOnly = !unclaimedOnly;
    render();
    app.querySelector<HTMLButtonElement>('[data-action="filter-unclaimed"]')?.focus();
    return;
  }
  if (action === "undo-pickup" && id) {
    const award = state.awards.find((a) => a.id === id);
    if (!award) return;
    modal(
      "Batalkan pengambilan hadiah?",
      `<p>${esc(award.personName)} — ${esc(award.giftName)}</p>${reasonField()}${modalActions("Batalkan pengambilan")}`,
      async (form) => commit({ type: "undo-pickup", id, reason: String(form.get("reason")) }),
    );
    return;
  }
  void safe(async () => {
    if (action === "pickup" && id) {
      await commit({ type: "pickup", id });
      const selector = unclaimedOnly || !quiet()
        ? '[data-action="filter-unclaimed"]'
        : `[data-action="undo-pickup"][data-id="${CSS.escape(id)}"]`;
      app.querySelector<HTMLButtonElement>(selector)?.focus();
      return;
    }
    if (
      [
        "spin-gift",
        "spin-name",
        "call",
        "confirm",
        "celebrate",
        "next",
      ].includes(action)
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
      if (automaticBackup && !automaticBackup.supported) markBackupDownloaded(state);
      const reminder = app.querySelector<HTMLElement>(".backup-reminder");
      if (reminder) reminder.hidden = true;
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
document.addEventListener("keydown", (event) => {
  if (
    projector ||
    screen !== "draw" ||
    state?.recapOpen ||
    dialog.open ||
    event.defaultPrevented ||
    event.code !== "Space" ||
    !(event.target instanceof Element) ||
    event.target.closest("button, a[href], input, textarea, select, [contenteditable]")
  )
    return;

  const primary = app.querySelector<HTMLButtonElement>(".draw-actions .primary");
  if (!primary) return;
  event.preventDefault();
  if (!event.repeat) primary.click();
});
window.addEventListener("hashchange", () => {
  const next = location.hash.slice(1) as Screen;
  if (screens.includes(next)) {
    navigate(next);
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
    const next = await readPublicState();
    // Older asynchronous reads must not overwrite a more recent projection.
    if (next && publicData && next.revision <= publicData.revision) return;
    publicData = next;
    updateProjection();
    updateAudioControls();
  } else {
    const latest = await read<State>("state");
    if (latest && latest.revision > (state?.revision ?? -1)) {
      if (latest.id !== state?.id) selectedPeople.clear();
      setState(latest);
      render();
    }
  }
}
// Render and sound share one clock, independently of the storage polling interval.
let lastProjectionData: PublicState | undefined;
let lastProjectionScene = "";
let updateProjectorControls: ReturnType<typeof bindProjectorControls>;
function updateProjection(now = Date.now()) {
  const scene = publicData ? stageScene(publicData, now) : "waiting";
  if (publicData !== lastProjectionData || scene !== lastProjectionScene) {
    lastProjectionData = publicData;
    lastProjectionScene = scene;
    const key = stageKey(publicData, now);
    if (key !== lastPublicKey) {
      lastPublicKey = key;
      app.querySelector("#projector-stage")!.innerHTML = stageHTML(
        publicData,
        false,
        now,
      );
      updateRecapScroll();
      enhance();
    }
  }
  updateProjectorControls(publicData, now);
  projectorAudio?.update(publicData, now);
}
function projectorFrame() {
  updateProjection();
  requestAnimationFrame(projectorFrame);
}
function updateAudioControls() {
  const button = app.querySelector<HTMLButtonElement>(
    "#enable-projector-audio",
  );
  const status = app.querySelector<HTMLElement>("#projector-audio-status");
  if (!button || !status || !projectorAudio) return;
  const ready = projectorAudio.ready;
  button.hidden = ready;
  status.textContent = ready
    ? publicData?.soundEnabled
      ? "Suara aktif"
      : "Audio siap · suara nonaktif"
    : "Klik sekali untuk menyiapkan audio";
  app
    .querySelector(".projector-tools")
    ?.classList.toggle("needs-audio", !!publicData?.soundEnabled && !ready);
}
let projectorBusy = false;
async function projectorCommit(action: Action) {
  if (!publicData || projectorBusy) return;
  projectorBusy = true;
  try {
    await dispatch(publicData.revision, action);
  } catch (e) {
    toast((e as Error).message, true);
  } finally {
    try {
      await refresh();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      projectorBusy = false;
    }
  }
}
function projectorAbsent() {
  if (!publicData || publicData.phase !== "candidate") return;
  const revision = publicData.revision;
  modal(
    "Peserta tidak hadir?",
    `<p><strong>${esc(publicData.winner)}</strong> dikeluarkan dari undian. Hadiah <strong>${esc(publicData.gift?.name)}</strong> tetap sama dan siap diundi ulang.</p>${field("Alasan", '<textarea name="reason" required minlength="5" maxlength="500">Tidak merespons setelah tiga kali panggilan MC.</textarea>')}${modalActions("Keluarkan & undi ulang", true)}`,
    async (f) => {
      await dispatch(revision, {
        type: "absent",
        reason: String(f.get("reason")),
      });
      await refresh();
    },
    false,
  );
}
function mountProjector() {
  app.innerHTML = `<div id="projector-stage"></div><output id="projector-call-timer" role="timer" hidden></output><div class="projector-tools"><div id="projector-controls"></div><button type="button" id="projector-recap" aria-pressed="false" hidden>Rekap pemenang</button><span id="projector-shortcut" hidden>atau klik layar / Spasi</span><button id="enable-projector-audio">${icon("volume-2")} Siapkan audio</button><span id="projector-audio-status"></span><button id="fullscreen">${icon("maximize")} Layar penuh</button></div>`;
  updateProjectorControls = bindProjectorControls(
    app,
    dialog,
    (action) => void projectorCommit(action),
    projectorAbsent,
    enhance,
  );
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
  app
    .querySelector<HTMLButtonElement>("#enable-projector-audio")
    ?.addEventListener("click", async (event) => {
      const button = event.currentTarget as HTMLButtonElement;
      button.disabled = true;
      button.textContent = "Memuat efek suara…";
      try {
        await projectorAudio?.unlock();
        updateProjection();
      } catch (error) {
        toast((error as Error).message, true);
      } finally {
        button.disabled = false;
        button.textContent = "Siapkan audio";
        updateAudioControls();
      }
    });
  updateAudioControls();
  enhance();
}
window.addEventListener("pagehide", () => projectorAudio?.dispose());
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshDocuments();
});
function refreshDocuments() {
  void refresh().catch((e) => toast(e.message, true));
  void automaticBackup?.syncTarget().catch((e) => toast(e.message, true));
}
async function boot() {
  try {
    if (projector) {
      document.body.classList.add("projector");
      mountProjector();
      await refresh();
      requestAnimationFrame(projectorFrame);
    } else {
      setState(await initialize());
      if (state.status !== "setup" && !location.hash) screen = "draw";
      render();
      void automaticBackup?.load();
    }
    subscribe(refreshDocuments);
    let settling = false;
    setInterval(() => {
      void refresh().catch(() => {});
      const timer = document.querySelector("#call-timer");
      if (timer) timer.textContent = callTimer(state.round.callEndsAt);
      // Either window may settle a finished spin, so duplicate mode works with the panel hidden or closed.
      const spin = projector
        ? publicData && {
            status: publicData.status,
            phase: publicData.phase,
            endsAt: publicData.endsAt,
            revision: publicData.revision,
          }
        : state && {
            status: state.status,
            phase: state.round.phase,
            endsAt: state.round.spinEndsAt,
            revision: state.revision,
          };
      if (
        spin?.status === "live" &&
        spin.phase.endsWith("spinning") &&
        (spin.endsAt ?? Infinity) <= Date.now() &&
        !saving &&
        !projectorBusy &&
        !settling
      ) {
        settling = true;
        // A race with the other window only means it settled first.
        void dispatch(spin.revision, { type: "settle" })
          .catch(() => {})
          .then(refresh)
          .catch(() => {})
          .finally(() => (settling = false));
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
