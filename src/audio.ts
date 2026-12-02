import { SoundGate, soundCue, stageScene } from "./effects";
import { loadSoundSamples, type SoundSamples } from "./audio-samples";
import { playSoundtrack } from "./soundtrack";
import type { PublicState } from "./store";

const MEMORY_KEY = "spin-projector-sound-cues";
/** Projector-only output. Local recordings are preloaded by the user gesture. */
export class ProjectorAudio {
  private context?: AudioContext;
  private samples?: SoundSamples;
  private unlocking?: Promise<void>;
  private generation = 0;
  private playback?: ReturnType<typeof playSoundtrack>;
  private spinId = "";
  private storedCues = "";
  private gate: SoundGate;
  private scene = "";
  private enabled = false;
  private ownsOutput = false;
  private releaseOutput?: () => void;
  private changed: () => void;
  constructor(onChange: () => void) {
    this.changed = onChange;
    let seen: string[] = [];
    try {
      const saved: unknown = JSON.parse(
        sessionStorage.getItem(MEMORY_KEY) ?? "[]",
      );
      if (Array.isArray(saved))
        seen = saved.filter((x): x is string => typeof x === "string");
    } catch {
      /* Storage is optional; sound stays local. */
    }
    this.gate = new SoundGate(seen);
  }
  get ready() {
    return (
      !!this.samples && this.ownsOutput && this.context?.state === "running"
    );
  }
  private async claimOutput() {
    if (this.ownsOutput) return;
    if (!navigator.locks) {
      this.ownsOutput = true;
      return;
    }
    await new Promise<void>((resolve, reject) => {
      void navigator.locks
        .request(
          "spin-projector-audio-output",
          { ifAvailable: true },
          async (lock) => {
            if (!lock) {
              reject(
                new Error(
                  "Audio sedang digunakan jendela proyektor lain. Tutup jendela itu, lalu coba lagi.",
                ),
              );
              return;
            }
            this.ownsOutput = true;
            const held = new Promise<void>((release) => {
              this.releaseOutput = release;
            });
            resolve();
            await held;
            this.ownsOutput = false;
          },
        )
        .catch(reject);
    });
  }
  unlock(): Promise<void> {
    if (this.unlocking) return this.unlocking;
    const pending = this.prepare();
    this.unlocking = pending;
    void pending
      .finally(() => {
        if (this.unlocking === pending) this.unlocking = undefined;
      })
      .catch(() => {});
    return pending;
  }
  private async prepare() {
    const generation = this.generation;
    // Start/resume during the click, before awaiting the cross-window lock.
    if (!this.context || this.context.state === "closed")
      this.context = new AudioContext({ latencyHint: "interactive" });
    this.context.onstatechange = () => {
      if (this.context?.state !== "running") this.stop();
      this.changed();
    };
    const resume = this.context.resume();
    try {
      const results = await Promise.allSettled([
        resume,
        this.claimOutput(),
        loadSoundSamples(this.context),
      ]);
      const failed = results.find((result) => result.status === "rejected");
      if (failed?.status === "rejected") throw failed.reason;
      if (generation !== this.generation)
        throw new Error("Sesi audio sudah ditutup.");
      const samples = (results[2] as PromiseFulfilledResult<SoundSamples>)
        .value;
      this.samples = samples;
    } catch (error) {
      this.releaseOutput?.();
      this.releaseOutput = undefined;
      this.ownsOutput = false;
      this.samples = undefined;
      if (this.context.state !== "closed") await this.context.suspend();
      throw error;
    }
    this.changed();
  }
  update(p: PublicState | undefined, now = Date.now()) {
    const scene = p
      ? `${p.eventId}:${p.roundId}:${stageScene(p, now)}:${p.endsAt}:${p.celebration?.id}`
      : "";
    if (!p?.soundEnabled || scene !== this.scene) this.stop();
    this.scene = scene;
    const enabled = !!p?.soundEnabled;
    if (enabled !== this.enabled) {
      this.enabled = enabled;
      this.changed();
    }
    const current = soundCue(p, now);
    if (current?.kind === "drumroll") {
      if (
        p?.soundEnabled &&
        this.ready &&
        this.context &&
        this.spinId !== current.id
      ) {
        this.playback = playSoundtrack(this.context, current, this.samples!);
        this.spinId = current.id;
      }
      return;
    }
    const cue = this.gate.take(p, this.ready, now);
    const memory = JSON.stringify(this.gate.snapshot());
    if (memory !== this.storedCues) {
      this.storedCues = memory;
      try {
        sessionStorage.setItem(MEMORY_KEY, memory);
      } catch {
        /* Storage is optional. */
      }
    }
    if (cue && this.context)
      this.playback = playSoundtrack(this.context, cue, this.samples!);
  }
  stop() {
    this.playback?.stop();
    this.playback = undefined;
    this.spinId = "";
  }
  dispose() {
    this.generation++;
    this.samples = undefined;
    this.stop();
    this.releaseOutput?.();
    this.releaseOutput = undefined;
    this.ownsOutput = false;
    void this.context?.close();
  }
}
