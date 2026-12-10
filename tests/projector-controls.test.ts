import test from "node:test";
import assert from "node:assert/strict";
import { projectorStep } from "../src/projector-controls";

const idle = { status: "live", phase: "idle", activePeopleCount: 2 } as const;

test("idle can spin a gift only while active participants remain", () => {
  assert.equal(projectorStep(idle, 1000)?.type, "spin-gift");
  assert.equal(projectorStep(idle, 1000)?.stageEnabled, true);
  assert.equal(projectorStep({ ...idle, activePeopleCount: 0 }, 1000), undefined);
});

test("gift-ready can spin a name from the corner before it can spin from the stage", () => {
  const ready = { ...idle, phase: "gift-ready", endsAt: 1000 } as const;
  assert.equal(projectorStep(ready, 3599)?.type, "spin-name");
  assert.equal(projectorStep(ready, 3599)?.stageEnabled, false);
  assert.equal(projectorStep(ready, 3600)?.stageEnabled, true);
  assert.equal(projectorStep({ ...ready, activePeopleCount: 0 }, 3600), undefined);
});

test("candidate requires an explicit confirmation button", () => {
  const step = projectorStep({ ...idle, phase: "candidate" }, 1000);
  assert.equal(step?.type, "confirm");
  assert.equal(step?.stageEnabled, false);
});

test("confirmed can advance from the corner even during confetti or after the last participant wins", () => {
  const confirmed = {
    ...idle,
    phase: "confirmed",
    activePeopleCount: 0,
    celebration: { id: "celebration", at: 1000 },
  } as const;
  assert.equal(projectorStep(confirmed, 4199)?.type, "next");
  assert.equal(projectorStep(confirmed, 4199)?.stageEnabled, false);
  assert.equal(projectorStep(confirmed, 4200)?.stageEnabled, true);
});

for (const phase of ["gift-spinning", "name-spinning"] as const) {
  test(`${phase} does not offer a step before the spin settles`, () => {
    assert.equal(projectorStep({ ...idle, phase, endsAt: 1000 }, 1200), undefined);
  });
}

for (const status of ["finished", "setup"] as const) {
  test(`${status} does not offer a step`, () => {
    assert.equal(projectorStep({ ...idle, status }, 1000), undefined);
  });
}
