import { SPIN_EASING, wheelRotation } from "./spin-motion";
import { defaultBranding, type Branding } from "./model";
import type { PublicState } from "./store";
import {
  CELEBRATION_MS,
  GIFT_REVEAL_MS,
  SPOTLIGHT_MS,
  effectAge,
  stageScene,
} from "./effects";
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
const NAME_WHEEL_LIMIT = 30;
const WHEEL_LABEL_LENGTH = 23;

function spinTiming(p: PublicState, now: number) {
  const elapsed = Math.max(0, p.duration - ((p.endsAt ?? now) - now) / 1000);
  return `--spin-easing:${SPIN_EASING};--spin-duration:${p.duration}s;--spin-elapsed:-${elapsed}s`;
}

function nameReel(p: PublicState, now: number) {
  const steps = 48;
  const count = p.entries.length;
  const target = p.entries.findIndex(({ id }) => id === p.targetId);
  const first = (target + count - (steps % count)) % count;
  const names = Array.from({ length: steps }, (_, row) => {
    const index = (first + row) % count;
    return `<span style="--row:${row}">${esc(p.entries[index].label)}</span>`;
  }).join("");
  const selected = esc(p.winner ?? p.entries[target]?.label);
  return `<div class="name-reel" style="${spinTiming(p, now)};--reel-travel:-${steps * 100}%"><div class="name-reel-track" aria-hidden="true">${names}<span style="--row:${steps}">${selected}</span></div></div>`;
}

function wheel(p: PublicState, now: number, isNameWheel: boolean) {
  const n = p.entries.length,
    step = 360 / Math.max(1, n);
  const showGiftLegend = !isNameWheel &&
    (n > 24 || p.entries.some(({ label }) => label.length > WHEEL_LABEL_LENGTH));
  const numberSize = Math.max(5, Math.min(14, Math.floor(900 / Math.max(1, n))));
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
        : `<path d="M200 200 L${x[0]} ${x[1]} A184 184 0 ${step > 180 ? 1 : 0} 1 ${y[0]} ${y[1]} Z" fill="${palette[i === n - 1 && i % palette.length === 0 ? 1 : i % palette.length]}" stroke="#142438" stroke-width="1"/>`;
    if (n <= NAME_WHEEL_LIMIT || showGiftLegend) {
      const label = showGiftLegend
        ? String(i + 1)
        : entry.label.length > WHEEL_LABEL_LENGTH
          ? entry.label.slice(0, WHEEL_LABEL_LENGTH - 1) + "…"
          : entry.label;
      const fullName = label !== entry.label
        ? `<title>${esc(entry.label)}</title>`
        : "";
      const flip = middle > 90 && middle < 270;
      paths += `<text transform="translate(200 200) rotate(${middle})${flip ? " rotate(180)" : ""}" x="${flip ? -173 : 173}" y="5" text-anchor="${flip ? "start" : "end"}"${showGiftLegend ? ` style="font-size:${numberSize}px"` : ""}>${fullName}${esc(label)}</text>`;
    }
  });
  const spinning = p.phase.endsWith("spinning") && !!p.endsAt && p.endsAt > now;
  const rotation = wheelRotation(p.entries, p.targetId);
  const legend = showGiftLegend
    ? `<ol class="wheel-names" role="list" aria-label="Jenis hadiah dalam wheel">${p.entries.map(({ label }, i) => `<li><strong>${i + 1}.</strong> ${esc(label)}</li>`).join("")}</ol>`
    : "";
  return `<div class="wheel-wrap${spinning ? " is-spinning" : ""}" ${spinning ? "data-spinning" : ""}><svg viewBox="0 0 400 400" role="img" aria-label="${isNameWheel ? "Wheel nama peserta" : "Wheel jenis hadiah"}"><g class="wheel-rotor" style="${spinTiming(p, now)};--rotation:${rotation}deg;transform:rotate(${spinning ? 0 : rotation}deg)">${paths}</g><circle cx="200" cy="200" r="40" fill="#efd396"/><text class="wheel-center" x="200" y="205" text-anchor="middle">SPIN</text></svg></div>${legend}`;
}
export function brandMark(branding?: Branding, stage = false) {
  const b = branding ?? defaultBranding();
  return `<span class="${stage ? "stage-emblem" : "brand-mark"} ${b.mode === "logo" ? "is-logo" : ""}">${b.mode === "logo" && b.logo ? `<img src="${esc(b.logo)}" alt="${esc(b.name)}">` : `<span class="brand-text" style="--mark-length:${Math.max(1, b.text.length)}">${esc(b.text)}</span>`}</span>`;
}
function giftReveal(p: PublicState, now: number) {
  const age = effectAge(p.endsAt, now);
  return `<div class="gift-reveal ${age < GIFT_REVEAL_MS ? "is-revealing" : ""}" style="--effect-age:-${Math.min(age, GIFT_REVEAL_MS)}ms">
    <div class="gift-halo" aria-hidden="true"></div>
    <span class="stage-kicker">HADIAH PUTARAN INI</span>
    <div class="present-box" aria-hidden="true"><div class="present-light"></div><div class="present-base"><span></span></div><div class="present-lid"><span></span><b class="present-bow bow-left"></b><b class="present-bow bow-right"></b></div><i class="present-spark spark-left"></i><i class="present-spark spark-right"></i></div>
    <h1 class="gift-reveal-title">${esc(p.gift?.name)}</h1>
    <p class="gift-reveal-caption">Hadiah ini akan segera menemukan pemiliknya.</p>
  </div>`;
}
function confetti(at: number | undefined, now: number) {
  const age = effectAge(at, now);
  if (age >= CELEBRATION_MS) return "";
  const pieces = Array.from(
    { length: 56 },
    (_, i) =>
      `<i style="--x:${(i * 37) % 101}%;--drift:${((i * 53) % 240) - 120}px;--lag:${(i % 7) * 85}ms;--turn:${(i % 2 ? 1 : -1) * (180 + i * 23)}deg;--piece:${["#efd396", "#fff3d5", "#c49a4c", "#d5dfef"][i % 4]}"></i>`,
  ).join("");
  return `<div class="confetti" aria-hidden="true" style="--effect-age:-${age}ms">${pieces}</div>`;
}
function recapHTML(winners: PublicState["winners"]) {
  if (!winners.length) return "<p>Belum ada pemenang.</p>";
  return `<div class="recap-viewport"><ol class="recap-list" role="list" aria-label="Daftar pemenang">${winners
    .map(
      ({ personName, giftName }) =>
        `<li><strong>${esc(personName)}</strong><span>${esc(giftName)}</span></li>`,
    )
    .join("")}</ol></div>`;
}
export function stageHTML(
  p: PublicState | undefined,
  compact = false,
  now = Date.now(),
) {
  if (!p)
    return '<section class="stage"><div class="stage-center"><span class="stage-kicker">SPIN · ANNUAL MEETING</span><h1>Menunggu panitia</h1><p>Layar acara siap terhubung.</p></div></section>';
  const scene = stageScene(p, now),
    candidate = scene === "candidate",
    winner = scene === "winner",
    recap = scene === "recap" || scene === "ended";
  const nameAge = effectAge(p.endsAt, now);
  const spotlight = candidate || winner
    ? `<div class="spotlight-beam ${candidate && nameAge < SPOTLIGHT_MS ? "is-spotlighting" : ""}" aria-hidden="true" style="--effect-age:-${Math.min(nameAge, SPOTLIGHT_MS)}ms"></div>`
    : "";
  let content = "";
  if (scene === "waiting")
    content = `${brandMark(p.branding, true)}<span class="stage-kicker">DOORPRIZE</span><h1>Sebentar lagi dimulai</h1><p>Mari rayakan kebersamaan kita.</p>`;
  else if (recap) {
    const heading = scene === "ended"
      ? `<div class="recap-closing">${brandMark(p.branding, true)}<h1>Sampai jumpa!</h1></div><h2>Rekap pemenang</h2>`
      : "<h1>Rekap pemenang</h1>";
    content = heading + recapHTML(p.winners ?? []);
  } else if (scene === "gift-reveal") content = giftReveal(p, now);
  else if (candidate || winner)
    content = `<div class="winner-reveal ${candidate && nameAge < SPOTLIGHT_MS ? "is-spotlighting" : ""}" style="--effect-age:-${Math.min(nameAge, SPOTLIGHT_MS)}ms"><div class="winner-mark">${icon(winner ? "party-popper" : "sparkles")}</div><span class="stage-kicker">${winner ? "SELAMAT UNTUK" : "NAMA TERPILIH"}</span><h1 class="winner-name">${esc(p.winner)}</h1><div class="winner-gift">${esc(p.gift?.name)}</div>${candidate ? '<p class="candidate-invitation">Silakan menuju panggung</p>' : ""}</div>`;
  else {
    const isNameSpin = scene === "name-wheel";
    const spin = isNameSpin && p.entries.length > NAME_WHEEL_LIMIT
      ? nameReel(p, now)
      : wheel(p, now, isNameSpin);
    const selected = isNameSpin && p.winner
      ? `<div class="name-spin-selected"><span>${esc(p.winner)}</span></div>`
      : "";
    const odds = isNameSpin ? "" : '<small>Peluang tiap jenis mengikuti jumlah unit tersisa.</small>';
    content = `${isNameSpin ? `<div class="stage-prize-chip">${icon("gift")}<span>${esc(p.gift?.name)}</span></div>` : ""}<span class="stage-kicker">${isNameSpin ? "SAATNYA MENCARI PEMENANG" : "DOORPRIZE"}</span><h1>${isNameSpin ? "Siapa yang beruntung?" : "Hadiah berikutnya"}</h1>${spin}${selected}${odds}`;
  }
  return `<section class="stage ${compact ? "stage-compact" : ""} scene-${scene}${recap ? " stage-with-recap" : ""}" aria-label="Layar acara" data-scene="${scene}">${spotlight}${winner ? confetti(p.celebration?.at, now) : ""}<div class="stage-header"><strong>${esc(p.title)} · ${esc(p.year)}</strong><span>A moment to celebrate</span></div><div class="stage-center">${content}</div><div class="stage-footer"><span>${winner ? "Selamat menikmati hadiahnya" : candidate ? "Kami tunggu di panggung" : "Rayakan kebersamaan kita"}</span><span>DOORPRIZE</span></div></section>`;
}
