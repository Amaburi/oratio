import { readFileSync } from "node:fs";
import {
  createFilter,
  shouldHint,
  labels,
  settings,
} from "../src/session/stability.ts";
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

// Supply the first and last question number to isolate one known source.
if (process.argv[3]) {
  const lo = Number(process.argv[3]),
    hi = Number(process.argv[4] ?? lo);
  const answers = rows.filter(
    (r) => r.phase === "jawab" && r.question >= lo && r.question <= hi,
  );
  if (!answers.length) throw Error("No matching answer windows");
  const summary = { belowEntry: 0, waitingConfirmation: 0, stable: 0, held: 0 };
  let turn, f;
  for (const r of answers) {
    if (turn !== r.turn_id) {
      turn = r.turn_id;
      f = createFilter();
    }
    const x = f(r.seq, r.probabilities);
    if (x.stable === "uncertain") {
      if (x.confidence < settings.enter) summary.belowEntry++;
      else summary.waitingConfirmation++;
    } else {
      summary.stable++;
      if (x.held) summary.held++;
    }
  }
  console.log({
    firstQuestion: lo,
    lastQuestion: hi,
    windows: answers.length,
    ...summary,
  });
}
