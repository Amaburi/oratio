import { readFileSync } from "node:fs";
import { createFilter, shouldHint, labels } from "../src/session/stability.ts";
const { rows } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const counts = {},
  prior = [];
let filter,
  previous,
  pairs = 0,
  rawChanges = 0,
  emaChanges = 0,
  stateChanges = 0;
for (const r of rows) {
  if (!previous || previous.turn_id !== r.turn_id) filter = createFilter();
  const { stable, ema, streak } = filter(r.seq, r.probabilities);
  const top = labels.reduce((a, b) => (ema[a] >= ema[b] ? a : b));
  counts[stable] = (counts[stable] ?? 0) + 1;
  if (previous?.turn_id === r.turn_id && r.seq === previous.seq + 1) {
    pairs++;
    rawChanges += Number(previous.label !== r.label);
    emaChanges += Number(previous.top !== top);
    stateChanges += Number(previous.stable !== stable);
  }
  if (shouldHint(streak, r.phase, r.question, r.applied, prior))
    prior.push({ at: r.applied, phase: r.phase, question: r.question });
  previous = { ...r, stable, top };
}
console.log({
  windows: rows.length,
  counts,
  pairs,
  rawChanges,
  emaChanges,
  stateChanges,
  originalHints: rows.filter((r) => r.hint).length,
  replayedHints: prior,
});
