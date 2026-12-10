import { wheelRotation } from "./spin-motion";
import type { PublicState } from "./store";

export const GIFT_OPEN_MS = 1400;
export const GIFT_REVEAL_MS = 2600;
export const SPOTLIGHT_MS = 2300;
export const CELEBRATION_MS = 3200;
export type StageScene =
  | "waiting"
  | "ended"
  | "recap"
  | "gift-wheel"
  | "gift-reveal"
  | "name-wheel"
  | "candidate"
  | "winner";

/** Both displays use persisted timestamps, so re-renders never restart a reveal. */
export function stageScene(p: PublicState, now = Date.now()): StageScene {
  if (p.status === "setup") return "waiting";
  if (p.status === "finished") return "ended";
  if (p.recapOpen) return "recap";
  if (p.phase === "confirmed") return "winner";
  if (
    p.phase === "candidate" ||
    (p.phase === "name-spinning" && (p.endsAt ?? Infinity) <= now)
  )
    return "candidate";
  if (
    p.phase === "gift-ready" ||
    (p.phase === "gift-spinning" && (p.endsAt ?? Infinity) <= now)
  )
    return "gift-reveal";
  return p.phase === "name-spinning" ? "name-wheel" : "gift-wheel";
}
export function effectAge(at: number | undefined, now = Date.now()): number {
  return at === undefined ? Infinity : Math.max(0, now - at);
}
/** UI invalidation deliberately excludes sound and MC timer updates. */
export function stageKey(p: PublicState | undefined, now = Date.now()): string {
  if (!p) return "waiting";
  const scene = stageScene(p, now);
  if (scene === "recap" || scene === "ended")
    return JSON.stringify([p.eventId, scene, p.title, p.year, p.winners, p.branding]);
  return [
    p.eventId,
    p.roundId,
    scene,
    p.title,
    p.year,
    p.endsAt,
    p.targetId,
    p.winner,
    p.gift?.name,
    p.celebration?.id,
    JSON.stringify(p.entries),
    JSON.stringify(p.branding),
  ].join("|");
}
export type SoundCue = {
  id: string;
  kind: "drumroll" | "gift" | "name" | "celebration";
  at: number;
  duration: number;
  elapsed?: number;
  rotation?: number;
};
export function soundCue(
  p: PublicState | undefined,
  now = Date.now(),
): SoundCue | undefined {
  if (!p || p.status !== "live") return;
  const scene = stageScene(p, now),
    base = `${p.eventId}:${p.roundId}`;
  if (
    (scene === "gift-wheel" || scene === "name-wheel") &&
    p.phase.endsWith("spinning") &&
    p.endsAt !== undefined &&
    now >= p.endsAt - p.duration * 1000 &&
    now < p.endsAt
  ) {
    return {
      id: `${base}:${p.endsAt}:roll`,
      kind: "drumroll",
      rotation: wheelRotation(p.entries, p.targetId) || 360 * 7,
      at: p.endsAt - p.duration * 1000,
      elapsed: (now - (p.endsAt - p.duration * 1000)) / 1000,
      duration: (p.endsAt - now) / 1000,
    };
  }
  let cue: SoundCue | undefined;
  if (scene === "gift-reveal" && p.endsAt !== undefined)
    cue = {
      id: `${base}:${p.endsAt}:gift`,
      kind: "gift",
      at: p.endsAt + GIFT_OPEN_MS,
      duration: 2.6,
    };
  if (scene === "candidate" && p.endsAt !== undefined)
    cue = {
      id: `${base}:${p.endsAt}:name`,
      kind: "name",
      at: p.endsAt + 500,
      duration: 2.2,
    };
  if (scene === "winner" && p.celebration)
    cue = {
      id: `${base}:${p.celebration.id}:celebration`,
      kind: "celebration",
      at: p.celebration.at,
      duration: 2.5,
    };
  if (cue && now >= cue.at && now - cue.at <= 1200) return cue;
}

/** Pure gate, separate from Web Audio to test duplicate delivery and muted transitions. */
export class SoundGate {
  private played: Set<string>;
  constructor(previous: string[] = []) {
    this.played = new Set(previous.slice(-64));
  }
  take(
    p: PublicState | undefined,
    ready: boolean,
    now = Date.now(),
  ): SoundCue | undefined {
    const cue = soundCue(p, now);
    if (!cue || this.played.has(cue.id)) return;
    this.played.add(cue.id);
    while (this.played.size > 64)
      this.played.delete(this.played.values().next().value!);
    return p?.soundEnabled && ready ? cue : undefined;
  }
  snapshot() {
    return [...this.played];
  }
}
