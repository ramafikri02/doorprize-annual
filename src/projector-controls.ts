import { CELEBRATION_MS, effectAge, GIFT_REVEAL_MS } from "./effects";
import { canToggleRecap, type Action } from "./model";
import { icon } from "./stage";
import type { PublicState } from "./store";

type StepState = Pick<
  PublicState,
  | "status"
  | "phase"
  | "activePeopleCount"
  | "endsAt"
  | "celebration"
  | "recapOpen"
>;

export function projectorStep(data: StepState | undefined, now: number) {
  if (data?.status !== "live" || data.recapOpen) return;

  switch (data.phase) {
    case "idle":
      if (!data.activePeopleCount) return;
      return {
        type: "spin-gift",
        label: "Spin hadiah",
        stageEnabled: true,
      } as const;
    case "gift-ready":
      if (!data.activePeopleCount) return;
      return {
        type: "spin-name",
        label: "Spin nama",
        stageEnabled: effectAge(data.endsAt, now) >= GIFT_REVEAL_MS,
      } as const;
    case "candidate":
      return {
        type: "confirm",
        label: "Konfirmasi pemenang",
        stageEnabled: false,
      } as const;
    case "confirmed":
      return {
        type: "next",
        label: "Putaran berikutnya",
        stageEnabled: effectAge(data.celebration?.at, now) >= CELEBRATION_MS,
      } as const;
  }
}

export function callTimer(end?: number, now = Date.now()) {
  if (end === undefined) return "Belum dimulai";
  const seconds = Math.max(0, Math.ceil((end - now) / 1000));
  return seconds ? `${seconds} detik` : "Waktu habis · keputusan panitia";
}

export function bindProjectorControls(
  app: HTMLElement,
  dialog: HTMLDialogElement,
  commit: (action: Action) => void,
  absent: () => void,
  enhance: () => void,
) {
  const box = app.querySelector<HTMLElement>("#projector-controls")!;
  const timer = app.querySelector<HTMLOutputElement>("#projector-call-timer")!;
  const recap = app.querySelector<HTMLButtonElement>("#projector-recap")!;
  const hint = app.querySelector<HTMLElement>("#projector-shortcut")!;
  let data: PublicState | undefined;
  let lastControlsKey = "";

  app.addEventListener("click", (event) => {
    if (dialog.open || !(event.target instanceof Element)) return;
    if (event.target.closest("#projector-recap")) {
      if (data && canToggleRecap(data.status, data.phase))
        commit({ type: "recap", open: !data.recapOpen });
      return;
    }
    const step = projectorStep(data, Date.now());
    if (!step) return;

    const control = event.target.closest<HTMLButtonElement>("[data-projector]");
    if (control) {
      switch (control.dataset.projector) {
        case "step":
          commit({ type: step.type });
          break;
        case "call":
          if (step.type === "confirm") commit({ type: "call" });
          break;
        case "absent":
          if (step.type === "confirm") absent();
          break;
        case "celebrate":
          if (step.type === "next") commit({ type: "celebrate" });
          break;
      }
    } else if (step.stageEnabled && event.target.closest(".stage")) {
      commit({ type: step.type });
    }
  });

  document.addEventListener("keydown", (event) => {
    if (
      dialog.open ||
      event.defaultPrevented ||
      !["Space", "Enter"].includes(event.code) ||
      !(event.target instanceof Element) ||
      event.target === recap ||
      event.target.closest("input, textarea, select, [contenteditable]")
    )
      return;

    const step = projectorStep(data, Date.now());
    if (
      (step?.type === "spin-name" || step?.type === "next") &&
      !step.stageEnabled
    ) {
      event.preventDefault();
      return;
    }
    if (!step?.stageEnabled || event.target.closest("button, a[href]")) return;
    event.preventDefault();
    if (!event.repeat) commit({ type: step.type });
  });

  return (projection: PublicState | undefined, now: number) => {
    if (data !== projection) {
      recap.hidden =
        !projection || !canToggleRecap(projection.status, projection.phase);
      recap.setAttribute("aria-pressed", String(!!projection?.recapOpen));
    }
    data = projection;
    const step = projectorStep(data, now);
    const callEndsAt = step?.type === "confirm" ? data?.callEndsAt : undefined;
    const key = `${step?.type}|${callEndsAt !== undefined}`;
    if (key !== lastControlsKey) {
      lastControlsKey = key;
      const primary = step
        ? `<button type="button" data-projector="step" class="projector-primary">${icon(step.type === "confirm" ? "check" : "play")} ${step.label}</button>`
        : "";
      const extra = step?.type === "confirm"
        ? `<button type="button" data-projector="call">${callEndsAt === undefined ? "Mulai" : "Ulangi"} timer 60 detik</button><button type="button" data-projector="absent">Tidak hadir, undi ulang</button>`
        : step?.type === "next"
          ? `<button type="button" data-projector="celebrate">${icon("party-popper")} Rayakan lagi</button>`
          : "";
      box.innerHTML = primary + extra;
      enhance();
    }

    hint.hidden = !step?.stageEnabled;
    app.classList.toggle("is-actionable", !!step?.stageEnabled);
    timer.hidden = callEndsAt === undefined;
    if (callEndsAt !== undefined) {
      const text = `MC · ${callTimer(callEndsAt, now)}`;
      if (timer.textContent !== text) timer.textContent = text;
    }
  };
}
