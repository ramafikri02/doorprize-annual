import type { State } from "./model";

type DownloadCheckpoint = { eventId: string; milestones: string[]; finishId?: string };
const key = "spin-manual-backup-checkpoint";
const awardsPerReminder = 10;
let unsavedCheckpoint: DownloadCheckpoint | undefined;

function finishId(state: State) {
  if (state.status === "finished")
    return state.audit.findLast((entry) => entry.type === "Acara selesai")?.id ?? state.id;
}

function lastDownload() {
  if (unsavedCheckpoint) return unsavedCheckpoint;
  try {
    const saved = localStorage.getItem(key);
    if (saved) return JSON.parse(saved) as DownloadCheckpoint;
  } catch {
    // Reminders still work in the current tab when browser storage is unavailable.
  }
}

export function backupReminder(state: State) {
  const checkpoint = lastDownload();
  const current = checkpoint?.eventId === state.id ? checkpoint : undefined;
  const finish = finishId(state);
  if (finish && current?.finishId !== finish)
    return "Acara selesai. Unduh cadangan untuk menyimpan hasil akhir.";
  const milestoneIndex = Math.floor(state.awards.length / awardsPerReminder) * awardsPerReminder - 1;
  const milestone = state.awards[milestoneIndex];
  if (milestone && !current?.milestones?.includes(milestone.id))
    return `${state.awards.length} kemenangan dikonfirmasi. Unduh cadangan untuk menyimpan hasil terbaru.`;
  return "";
}

export function markBackupDownloaded(state: State) {
  const milestones = state.awards
    .filter((_, index) => (index + 1) % awardsPerReminder === 0)
    .map((award) => award.id);
  const checkpoint = { eventId: state.id, milestones, finishId: finishId(state) };
  try {
    localStorage.setItem(key, JSON.stringify(checkpoint));
    unsavedCheckpoint = undefined;
  } catch {
    unsavedCheckpoint = checkpoint;
  }
}
