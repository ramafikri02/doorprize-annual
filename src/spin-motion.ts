/** Wheel travel: cruise, then brake smoothly over the last 45%. */
export function spinProgress(fraction: number): number {
  const p = Math.max(0, Math.min(1, fraction));
  const cruise = 0.55,
    tail = 1 - cruise,
    distance = cruise + tail / 2;
  if (p <= cruise) return p / distance;
  const u = (p - cruise) / tail;
  return (cruise + tail * (u - u ** 3 + 0.5 * u ** 4)) / distance;
}
export function spinSpeed(fraction: number): number {
  const p = Math.max(0, Math.min(1, fraction));
  const u = Math.max(0, (p - 0.55) / 0.45);
  return (1 - 3 * u * u + 2 * u ** 3) / 0.775;
}
export const SPIN_EASING = `linear(${Array.from({ length: 101 }, (_, i) => spinProgress(i / 100).toFixed(7)).join(",")})`;
export function wheelRotation(entries: { id: string }[], targetId?: string) {
  const index = entries.findIndex((e) => e.id === targetId);
  return index < 0
    ? 0
    : 360 * 7 - ((index + 0.5) * 360) / Math.max(1, entries.length);
}
