export const labels = ["anger", "happiness", "sadness"] as const;
type Label = (typeof labels)[number];
export type Scores = Record<Label, number>;
export const settings = {
  alpha: 0.35,
  enter: 0.6,
  immediate: 0.9,
  release: 2,
  retain: 0.5,
  confirmation: 2,
  negative: 0.85,
  consecutive: 4,
  cooldownMs: 60000,
  maxHints: 2,
} as const;

export function createFilter() {
  let ema: Scores | undefined,
    last = -1,
    weak = 0,
    current: Label | undefined,
    candidate: Label | undefined,
    count = 0,
    streak = 0;
  return (seq: number, raw: Scores) => {
    if (seq !== last + 1) {
      ema = undefined;
      current = candidate = undefined;
      weak = count = streak = 0;
    }
    last = seq;
    const smooth: Scores = { ...raw };
    if (ema)
      for (const k of labels)
        smooth[k] = settings.alpha * raw[k] + (1 - settings.alpha) * ema[k];
    ema = smooth;
    const top = labels.reduce((a, b) => (smooth[b] > smooth[a] ? b : a));
    const previous = current;
    if (smooth[top] >= settings.enter) {
      count = top === candidate ? count + 1 : 1;
      candidate = top;
      if (
        count >= settings.confirmation ||
        (!previous && smooth[top] >= settings.immediate)
      )
        current = top;
    } else {
      candidate = undefined;
      count = 0;
    }
    weak =
      current && (current !== top || smooth[current] < settings.retain)
        ? weak + 1
        : 0;
    if (weak >= settings.release) current = undefined;
    const negative =
      !!current &&
      weak === 0 &&
      current !== "happiness" &&
      raw[current] >= settings.enter &&
      1 - smooth.happiness >= settings.negative;
    streak = negative ? (previous === current ? streak + 1 : 1) : 0;
    return {
      ema: smooth,
      stable: current ?? ("uncertain" as Label | "uncertain"),
      held: !!current && weak > 0,
      confidence: current ? smooth[current] : smooth[top],
      streak,
    };
  };
}
export function shouldHint(
  streak: number,
  phase: string,
  question: number | null,
  now: number,
  prior: { at: number; phase: string; question: number | null }[],
) {
  return (
    (phase === "slide" || phase === "jawab") &&
    streak >= settings.consecutive &&
    prior.length < settings.maxHints &&
    !prior.some((h) => h.phase === phase && h.question === question) &&
    (!prior.length || now - prior[prior.length - 1].at >= settings.cooldownMs)
  );
}
