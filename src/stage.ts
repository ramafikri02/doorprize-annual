import type { PublicState } from "./store";
export const esc = (s: unknown) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export const icon = (name: string) =>
  `<i data-lucide="${name}" aria-hidden="true"></i>`;
function wheel(p: PublicState) {
  const n = p.entries.length,
    step = 360 / Math.max(1, n),
    index = p.entries.findIndex((e) => e.id === p.targetId);
  const palette = ["#30455d", "#506179", "#243951", "#665b4c"];
  const point = (a: number) => [
    200 + 184 * Math.cos((a * Math.PI) / 180),
    200 + 184 * Math.sin((a * Math.PI) / 180),
  ];
  let paths = "";
  p.entries.forEach((entry, i) => {
    const a = -90 + i * step,
      b = a + step,
      x = point(a),
      y = point(b),
      middle = a + step / 2;
    paths +=
      n === 1
        ? '<circle cx="200" cy="200" r="184" fill="#30455d"/>'
        : `<path d="M200 200 L${x[0]} ${x[1]} A184 184 0 ${step > 180 ? 1 : 0} 1 ${y[0]} ${y[1]} Z" fill="${palette[i % palette.length]}"/>`;
    if (n <= 24) {
      const label =
        entry.label.length > 23 ? entry.label.slice(0, 22) + "…" : entry.label;
      const flip = middle > 90 && middle < 270;
      paths += `<text transform="translate(200 200) rotate(${middle})${flip ? " rotate(180)" : ""}" x="${flip ? -173 : 173}" y="5" text-anchor="${flip ? "start" : "end"}">${esc(label)}</text>`;
    }
  });
  const spinning =
    p.phase.endsWith("spinning") && !!p.endsAt && p.endsAt > Date.now();
  const rotation = index >= 0 ? 360 * 7 - (index + 0.5) * step : 0;
  const elapsed = Math.max(
    0,
    p.duration - ((p.endsAt ?? 0) - Date.now()) / 1000,
  );
  return `<div class="wheel-wrap${spinning ? " is-spinning" : ""}" ${spinning ? "data-spinning" : ""}><svg viewBox="0 0 400 400" role="img" aria-label="${p.phase === "idle" || p.phase === "gift-spinning" ? "Wheel hadiah, setiap unit satu bagian" : "Wheel nama peserta"}"><g class="wheel-rotor" style="--rotation:${rotation}deg;--spin-duration:${p.duration}s;--spin-elapsed:-${elapsed}s;transform:rotate(${spinning ? 0 : rotation}deg)">${paths}</g><circle cx="200" cy="200" r="40" fill="#efd396"/><text class="wheel-center" x="200" y="205" text-anchor="middle">SPIN</text></svg></div>${n > 24 ? `<div class="wheel-names" aria-label="Nama dalam wheel">${p.entries.map((e) => `<span>${esc(e.label)}</span>`).join("")}</div>` : ""}`;
}
export function stageHTML(p: PublicState | undefined, compact = false) {
  if (!p)
    return '<section class="stage"><div class="stage-center"><span class="stage-kicker">SPIN · ANNUAL MEETING</span><h1>Menunggu panitia</h1><p>Layar acara siap terhubung.</p></div></section>';
  const settledName =
    p.phase === "name-spinning" && (p.endsAt ?? Infinity) <= Date.now();
  const winner = ["candidate", "confirmed"].includes(p.phase) || settledName;
  const setup = p.status === "setup",
    ended = p.status === "finished";
  const giftMode = p.phase === "idle" || p.phase === "gift-spinning";
  return `<section class="stage ${compact ? "stage-compact" : ""}" aria-label="Layar acara"><div class="stage-header"><strong>${esc(p.title)} · ${esc(p.year)}</strong><span>A moment to celebrate</span></div><div class="stage-center">${setup ? '<div class="stage-emblem">S</div><span class="stage-kicker">DOORPRIZE</span><h1>Sebentar lagi dimulai</h1><p>Mari rayakan kebersamaan kita.</p>' : ended ? '<div class="stage-emblem">S</div><span class="stage-kicker">TERIMA KASIH</span><h1>Sampai jumpa!</h1><p>Selamat untuk para pemenang.</p>' : winner ? `<div class="winner-mark">${icon("party-popper")}</div><span class="stage-kicker">${p.confirmed ? "SELAMAT UNTUK" : "NAMA TERPILIH"}</span><h1 class="winner-name">${esc(p.winner)}</h1><div class="winner-gift">${esc(p.gift?.name)}</div>${p.gift?.photo ? `<img class="stage-photo" src="${esc(p.gift.photo)}" alt="${esc(p.gift.name)}">` : ""}` : `<span class="stage-kicker">${giftMode ? "DOORPRIZE" : "SIAPA YANG BERUNTUNG?"}</span><h1>${giftMode ? "Hadiah berikutnya" : esc(p.gift?.name)}</h1>${!giftMode && p.gift?.photo ? `<img class="gift-thumb" src="${esc(p.gift.photo)}" alt="${esc(p.gift.name)}">` : ""}${wheel(p)}`}</div><div class="stage-footer"><span>${winner && !ended ? (p.confirmed ? "Selamat menikmati hadiahnya" : "Silakan menuju panggung") : "Rayakan kebersamaan kita"}</span><span>DOORPRIZE</span></div></section>`;
}
