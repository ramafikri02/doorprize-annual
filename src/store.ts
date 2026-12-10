import {
  activeAwards,
  activePeople,
  applyAction,
  canToggleRecap,
  defaultBranding,
  drawableGiftUnits,
  initialState,
  uid,
  type Action,
  type State,
} from "./model";

export type PublicState = {
  eventId: string;
  revision: number;
  title: string;
  year: string;
  status: State["status"];
  phase: State["round"]["phase"];
  roundId: string;
  activePeopleCount: number;
  callEndsAt?: number;
  recapOpen?: boolean;
  winners: { personName: string; giftName: string }[];
  giftWheelByType?: true;
  entries: { id: string; label: string }[];
  targetId?: string;
  endsAt?: number;
  duration: number;
  gift?: { name: string };
  winner?: string;
  confirmed: boolean;
  soundEnabled?: boolean;
  branding?: State["branding"];
  celebration?: { id: string; at: number };
};
function publicWheel(entries: PublicState["entries"], targetId?: string) {
  const targetIndex = entries.findIndex((entry) => entry.id === targetId);
  return {
    entries: entries.map(({ label }, index) => ({ id: String(index), label })),
    targetId: targetIndex >= 0 ? String(targetIndex) : undefined,
  };
}
export function publicState(s: State): PublicState {
  const r = s.round,
    giftWheel = r.phase === "idle" || r.phase === "gift-spinning";
  const people = activePeople(s);
  const entries = giftWheel
    ? [...new Map(drawableGiftUnits(s).map(({ id, name }) => [id, name]))]
        .map(([id, label]) => ({ id, label }))
    : people.map((p) => ({ id: p.id, label: p.name }));
  return {
    eventId: s.id,
    revision: s.revision,
    title: s.title,
    year: s.date.slice(0, 4),
    status: s.status,
    phase: r.phase,
    roundId: r.id,
    activePeopleCount: people.length,
    callEndsAt: r.callEndsAt,
    recapOpen: !!s.recapOpen && canToggleRecap(s.status, r.phase),
    winners: activeAwards(s).map(({ personName, giftName }) => ({
      personName,
      giftName,
    })),
    giftWheelByType: true,
    ...publicWheel(entries, giftWheel ? r.unit?.id : r.personId),
    endsAt: r.spinEndsAt,
    duration: s.duration,
    gift: r.unit ? { name: r.unit.name } : undefined,
    winner: ["candidate", "confirmed", "name-spinning"].includes(r.phase)
      ? s.people.find((p) => p.id === r.personId)?.name
      : undefined,
    confirmed: r.phase === "confirmed",
    soundEnabled: s.soundEnabled ?? false,
    branding: s.branding ?? defaultBranding(),
    celebration: r.phase === "confirmed" ? r.celebration : undefined,
  };
}
const DB = "spin-annual-meeting-v1";
let connection: Promise<IDBDatabase> | undefined;
const channel =
  typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("spin-annual-meeting-sync-v1")
    : undefined;
export function db() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("documents");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(
        new Error(
          "Penyimpanan browser tidak tersedia. Gunakan browser biasa dengan penyimpanan diaktifkan.",
        ),
      );
    request.onblocked = () =>
      reject(new Error("Tutup tab SPIN lama, lalu muat ulang."));
  }));
}
export async function read<T>(key: string): Promise<T | undefined> {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction("documents", "readonly"),
      req = tx.objectStore("documents").get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}
export async function write<T>(key: string, value: T): Promise<void> {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction("documents", "readwrite");
    tx.oncomplete = () => {
      notify();
      resolve();
    };
    tx.onabort = () => reject(tx.error);
    tx.objectStore("documents").put(value, key);
  });
}
let legacyProjection: PublicState | undefined;
export async function readPublicState(): Promise<PublicState | undefined> {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction("documents", "readonly");
    const store = tx.objectStore("documents");
    const request = store.get("public");
    tx.onabort = () => reject(tx.error);
    request.onsuccess = () => {
      const projected = request.result as PublicState | undefined;
      const legacyControls = projected &&
        (projected.activePeopleCount === undefined || !Array.isArray(projected.winners));
      const legacyGiftWheel = projected && !projected.giftWheelByType &&
        (projected.phase === "idle" || projected.phase === "gift-spinning");
      if (!projected || (!legacyControls && !legacyGiftWheel)) {
        legacyProjection = undefined;
        resolve(projected);
        return;
      }
      if (legacyProjection?.eventId === projected.eventId && legacyProjection.revision === projected.revision) {
        resolve(legacyProjection);
        return;
      }

      // Older public snapshots lack gift IDs. Read the matching state in this transaction.
      const saved = store.get("state");
      saved.onsuccess = () => {
        const state = saved.result as State | undefined;
        legacyProjection = state
          ? publicState(state)
          : {
              ...projected,
              ...publicWheel(projected.entries, projected.targetId),
              activePeopleCount: projected.activePeopleCount ?? 0,
              winners: projected.winners ?? [],
            };
        resolve(legacyProjection);
      };
    };
  });
}
function notify() {
  channel?.postMessage({ type: "changed" });
  try {
    localStorage.setItem("spin-state-changed", uid());
  } catch {
    /* IndexedDB and BroadcastChannel remain authoritative. */
  }
}
export function subscribe(callback: () => void) {
  channel?.addEventListener("message", callback);
  const storage = (event: StorageEvent) => {
    if (event.key === "spin-state-changed") callback();
  };
  window.addEventListener("storage", storage);
  return () => {
    channel?.removeEventListener("message", callback);
    window.removeEventListener("storage", storage);
  };
}
export async function initialize(): Promise<State> {
  const existing = await read<State>("state");
  if (existing) return existing;
  return mutate(undefined, () => initialState(), true);
}
async function mutate(
  expected: number | undefined,
  transform: (s: State) => State,
  onlyIfMissing = false,
): Promise<State> {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction("documents", "readwrite"),
      objectStore = tx.objectStore("documents");
    let result: State;
    let caught: Error | undefined;
    const request = objectStore.get("state");
    request.onsuccess = () => {
      try {
        const current = request.result as State | undefined;
        if (onlyIfMissing && current) {
          result = current;
          return;
        }
        if (expected !== undefined && current?.revision !== expected)
          throw new Error(
            "Sesi berubah di jendela panitia lain. Tampilan diperbarui; periksa hasil sebelum melanjutkan.",
          );
        const before = current ?? initialState();
        result = transform(before);
        if (
          current &&
          (result.id !== current.id ||
            result.audit.some(
              (a) =>
                a.type === "Cadangan dipulihkan" &&
                !current.audit.some((b) => b.id === a.id),
            ))
        )
          objectStore.put(current, `archive:${Date.now()}:${uid()}`);
        objectStore.put(result, "state");
        objectStore.put(publicState(result), "public");
      } catch (e) {
        caught = e as Error;
        tx.abort();
      }
    };
    tx.oncomplete = () => {
      notify();
      resolve(result);
    };
    tx.onabort = () =>
      reject(
        caught ??
          new Error(
            "Perubahan tidak tersimpan. Periksa ruang penyimpanan browser, lalu coba lagi.",
          ),
      );
    tx.onerror = () => {
      caught ??= new Error(
        "Penyimpanan gagal. Hasil sebelumnya tetap tersimpan.",
      );
    };
  });
}
export const dispatch = (expected: number, action: Action) =>
  mutate(expected, (s) => applyAction(s, action));
export const restore = (expected: number, backup: State) =>
  mutate(expected, (previous) => ({
    ...backup,
    revision: previous.revision + 1,
    audit: [
      ...backup.audit,
      {
        id: uid(),
        at: new Date().toISOString(),
        type: "Cadangan dipulihkan",
        detail:
          "Sesi dipulihkan dari berkas cadangan. Sesi sebelumnya diarsipkan di browser ini.",
      },
    ],
  }));
export async function archives(): Promise<{ key: string; state: State }[]> {
  const database = await db();
  return new Promise((resolve, reject) => {
    const out: { key: string; state: State }[] = [];
    const tx = database.transaction("documents"),
      req = tx.objectStore("documents").openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (!c) {
        resolve(out.reverse());
        return;
      }
      if (String(c.key).startsWith("archive:"))
        out.push({ key: String(c.key), state: c.value });
      c.continue();
    };
    req.onerror = () => reject(req.error);
  });
}
