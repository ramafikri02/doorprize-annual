import { backupFilename, backupJson } from "./files";
import { uid, type State } from "./model";
import { read, write } from "./store";

type PermissionOptions = { mode: "readwrite" };
type BackupFile = FileSystemFileHandle & {
  queryPermission(options: PermissionOptions): Promise<PermissionState>;
  requestPermission(options: PermissionOptions): Promise<PermissionState>;
};
type SaveFilePicker = (options: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<BackupFile>;
type Target = { id: string; file: BackupFile };
const targetKey = "automatic-backup-target";
const lockName = "spin-automatic-backup";
const readwrite: PermissionOptions = { mode: "readwrite" };

export class AutomaticBackup {
  private picker = (window as Window & { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker;
  readonly supported = typeof this.picker === "function" && !!navigator.locks;
  private target?: Target;
  private enabled = false;
  private awaitingPermission = false;
  private pending = false;
  private requestedRevision = -1;
  private savedRevision = -1;
  savedAt?: Date;
  busy = this.supported;
  error = "";

  constructor(
    private changed: () => void,
    private warn: (message: string) => void,
  ) {}

  get status() {
    if (this.enabled) return "active";
    return this.awaitingPermission ? "permission" : "inactive";
  }

  get hasTarget() {
    return !!this.target;
  }

  async load() {
    if (!this.supported) return;
    try {
      this.adoptTarget(await read<Target>(targetKey));
    } catch {
      this.report("Lokasi cadangan otomatis gagal dibaca.");
    } finally {
      this.busy = false;
      this.changed();
    }
  }

  async syncTarget() {
    if (!this.supported || this.busy) return;
    const previous = this.target;
    const target = await read<Target>(targetKey);
    if (this.busy || previous !== this.target || target?.id === previous?.id) return;
    this.adoptTarget(target);
    this.changed();
  }

  async choose(state: State) {
    if (!this.picker || !this.supported || this.busy) return;
    this.busy = true;
    this.changed();
    try {
      const file = await this.picker.call(window, {
        suggestedName: backupFilename(state),
        types: [{ description: "Cadangan doorprize (JSON)", accept: { "application/json": [".json"] } }],
      });
      const target = { id: uid(), file };
      await navigator.locks.request(lockName, () => write(targetKey, target));
      this.target = target;
      this.enable();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        this.report("Lokasi cadangan otomatis gagal disimpan.");
    } finally {
      this.busy = false;
      this.changed();
    }
  }

  async resume() {
    if (!this.target || this.busy || this.enabled) return;
    this.busy = true;
    this.changed();
    try {
      if (await this.target.file.requestPermission(readwrite) === "granted") {
        this.enable();
      } else {
        this.awaitingPermission = true;
        this.report("Izin tulis file cadangan otomatis belum diberikan.");
      }
    } catch {
      this.awaitingPermission = true;
      this.report("Izin tulis file cadangan otomatis gagal diberikan.");
    } finally {
      this.busy = false;
      this.changed();
    }
  }

  schedule(revision: number) {
    this.requestedRevision = Math.max(this.requestedRevision, revision);
    if (!this.enabled || this.pending || this.requestedRevision <= this.savedRevision)
      return;
    this.pending = true;
    // Keep serialization and disk writes off the path that commits and renders a draw.
    setTimeout(() => void this.flush(), 0);
  }

  private enable() {
    this.enabled = true;
    this.awaitingPermission = false;
    this.savedAt = undefined;
    this.savedRevision = -1;
    this.error = "";
    this.schedule(this.requestedRevision);
  }

  private adoptTarget(target?: Target) {
    this.target = target;
    this.enabled = false;
    this.awaitingPermission = !!target;
    this.error = "";
  }

  private report(message: string) {
    this.error = `${message} Data tetap tersimpan di browser.`;
    this.warn(this.error);
  }

  private async flush() {
    try {
      await navigator.locks.request(lockName, async () => {
        if (!this.enabled) return;
        const target = await read<Target>(targetKey);
        if (!this.enabled) return;
        if (target?.id !== this.target?.id || !target) {
          this.adoptTarget(target);
          return;
        }
        const state = await read<State>("state");
        if (!state || state.revision <= this.savedRevision) return;
        if (await target.file.queryPermission(readwrite) !== "granted")
          throw new DOMException("Izin cadangan otomatis diperlukan.", "NotAllowedError");
        const stream = await target.file.createWritable();
        try {
          await stream.write(backupJson(state));
          await stream.close();
        } catch (error) {
          await stream.abort().catch(() => {});
          throw error;
        }
        this.savedRevision = state.revision;
        this.savedAt = new Date();
      });
    } catch (error) {
      this.enabled = false;
      this.awaitingPermission = error instanceof DOMException &&
        ["NotAllowedError", "SecurityError"].includes(error.name);
      this.report(this.awaitingPermission
        ? "Izin tulis file cadangan otomatis diperlukan lagi."
        : "Cadangan otomatis gagal ditulis. Periksa ruang disk atau lokasi file.");
    } finally {
      this.pending = false;
      this.schedule(this.requestedRevision);
      this.changed();
    }
  }
}
