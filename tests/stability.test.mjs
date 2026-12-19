import { test } from "node:test";
import assert from "node:assert/strict";
import { createFilter, shouldHint } from "../src/session/stability.ts";
const a = { anger: 1, happiness: 0, sadness: 0 },
  h = { anger: 0, happiness: 1, sadness: 0 };
test("EMA confirms twice, resists spikes and resets after missing windows", () => {
  const f = createFilter();
  assert.equal(f(0, a).stable, "anger");
  assert.equal(f(1, a).stable, "anger");
  const spike = f(2, h);
  assert.equal(spike.ema.anger, 0.65);
  assert.equal(spike.stable, "anger");
  assert.equal(spike.streak, 0);
  assert.equal(
    f(4, { anger: 0.2, happiness: 0.8, sadness: 0 }).stable,
    "uncertain",
  );
  assert.equal(f(5, h).stable, "happiness");
});
test("hold the leading label in the hysteresis band only after confirmation", () => {
  const f = createFilter(),
    p = { anger: 0.55, happiness: 0.45, sadness: 0 };
  assert.equal(f(0, p).stable, "uncertain");
  f(1, a);
  f(2, a);
  for (let i = 3; i < 15; i++) assert.equal(f(i, p).stable, "anger");
  assert.equal(f(15, h).held, true);
  assert.equal(f(16, h).stable, "happiness");
});
test("humor requires sustained agreement, cooldown and a new eligible turn", () => {
  const f = createFilter();
  for (let i = 0; i < 5; i++)
    assert.equal(
      shouldHint(f(i, a).streak, "slide", null, i * 1250, []),
      i >= 3,
    );
  const past = [{ at: 1000, phase: "jawab", question: 1 }];
  assert.equal(shouldHint(4, "jawab", 2, 60999, past), false);
  assert.equal(shouldHint(4, "jawab", 1, 61000, past), false);
  assert.equal(shouldHint(4, "simpulan", null, 61000, past), false);
  assert.equal(shouldHint(4, "jawab", 2, 61000, past), true);
  assert.equal(
    shouldHint(4, "jawab", 3, 180000, [
      ...past,
      { at: 61000, phase: "jawab", question: 2 },
    ]),
    false,
  );
});
test("two diffuse windows release a held prediction and break the hint streak", () => {
  const f = createFilter(),
    p = { anger: 0, happiness: 0.5, sadness: 0.5 };
  f(0, a);
  f(1, p);
  const held = f(2, p);
  assert.equal(held.held, true);
  assert.equal(held.streak, 0);
  assert.equal(f(3, p).stable, "uncertain");
});
