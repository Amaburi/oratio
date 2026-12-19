import { callLocal, describe, type Trace } from "./ollama";
import { backup, retrieve, type Source, type Turn, words } from "./slides";
import type { Prompt, Passage } from "./manuscript";

export type Card = { source: number; question: string };
export async function decide(
  bank: Source[],
  pool: Passage[],
  title: string,
  history: Turn[],
  last: Prompt | undefined,
  signal: AbortSignal,
  log: Trace[],
  prepared: Card[],
  cloud: boolean,
) {
  const turn = history.at(-1);
  const current = bank.find((s) => s.id === turn?.source);
  const unused = bank.filter((s) => !history.some((t) => t.source === s.id));
  const probe_allowed = !!turn?.answer && (last?.slide?.depth ?? 0) < 2;
  if (!unused.length && !probe_allowed)
    return {
      reason:
        "Sesi tanya jawab selesai. Semua topik yang tersedia sudah dibahas.",
    };
  const query = [turn?.answer, current?.text, title].filter(Boolean).join(" ");
  const ranked = retrieve(unused, query, (s) => s.text, unused.length);
  const available = prepared.filter(
    (c) =>
      unused.some((s) => s.id === c.source) &&
      !history.some((t) => t.question === c.question),
  );
  const ready = available.map((c) => unused.find((s) => s.id === c.source)!);
  const distinct = ranked.filter(
    (s, i) => ranked.findIndex((t) => t.slide === s.slide) === i,
  );
  const candidates = Array.from(
    new Set([...ready, ...distinct, ...ranked]),
  ).slice(0, turn ? 4 : 8);
  const cards = available.filter((c) =>
    candidates.some((s) => s.id === c.source),
  );
  const terms = words(query + " " + (candidates[0]?.text ?? ""));
  const manuscript = retrieve(
    pool,
    Array.from(terms).join(" "),
    (v) => v.text,
    2,
  )
    .filter((v) => [...words(v.text)].some((k) => terms.has(k)))
    .map((v) => "hlm " + v.page + " " + v.text)
    .join("\n")
    .slice(0, 850);
  const input = {
    adaptive: true,
    cloud,
    prepared: cards,
    title: title.slice(0, 300),
    candidates,
    current: current ?? null,
    history: history
      .slice(-5)
      .map((t) => (t === turn ? t : { ...t, answer: t.answer.slice(0, 180) })),
    manuscript: turn ? "" : manuscript,
    probe_allowed,
    more: unused.length > candidates.length,
    overview: unused
      .filter((s) => !candidates.includes(s))
      .map((s) => s.slide + " " + s.text.slice(0, 65))
      .join("\n")
      .slice(0, turn ? 220 : 450),
  };
  let trace: Trace | undefined;
  let reason = "Backend lokal tidak terhubung";
  try {
    const { data: d, event } = await callLocal(
      "examine",
      history.length + 1,
      log,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal,
      },
    );
    trace = event;
    if (event.result !== "ok") {
      reason = describe(event.result);
      throw Error();
    }
    if (d.action === "finish" && turn) event.used = "finish";
    if (d.action === "finish" && turn)
      return { reason: "Pak Arif telah menyelesaikan sesi tanya jawab." };
    const probe = d.action === "probe" && probe_allowed;
    const source = probe ? current : candidates.find((s) => s.id === d.source);
    reason = "Pertanyaan berulang atau sumber tidak sesuai";
    if (
      !(d.action === "ask" || probe) ||
      !source ||
      source.id !== d.source ||
      typeof d.question !== "string" ||
      !d.question.endsWith("?") ||
      d.question.length > 165 ||
      /apa bukti utama yang mendukung|contoh konkret dari penelitian|\d+\s*\/\s*[A-Z]{3}/i.test(
        d.question,
      ) ||
      history.some((h) => h.question.toLowerCase() === d.question.toLowerCase())
    ) {
      event.result = "client_validation";
      throw Error();
    }
    if (!turn && !signal.aborted && Array.isArray(d.bank)) {
      for (const c of d.bank.slice(0, 7)) {
        if (
          c &&
          candidates.some((s) => s.id === c.source) &&
          c.source !== source.id &&
          typeof c.question === "string" &&
          c.question.length <= 165 &&
          c.question.endsWith("?") &&
          c.question !== d.question &&
          !prepared.some(
            (v) => v.source === c.source || v.question === c.question,
          )
        )
          prepared.push({ source: c.source, question: c.question });
      }
    }
    event.used = probe
      ? "probe"
      : cards.some((c) => c.question === d.question)
        ? "bank"
        : "generated";
    const prompt: Prompt = {
      question: d.question,
      quote: source.text,
      page: source.slide,
      topic: probe ? "Pendalaman" : "Presentasi",
      tip:
        "Jelaskan alasan, bukti, dan batas kesimpulan pada slide " +
        source.slide +
        ".",
      slide: {
        id: source.id,
        depth: probe ? (last?.slide?.depth ?? 0) + 1 : 0,
        mode: cloud ? "Kimi Cloud" : "Qwen lokal",
        ms: d.llm_ms,
      },
    };
    return { prompt };
  } catch {
    if (cards.length) {
      const chosen = cards[0],
        src = candidates.find((s) => s.id === chosen.source)!;
      if (trace) trace.used = "bank_fallback";
      const prompt: Prompt = {
        question: chosen.question,
        quote: src.text,
        page: src.slide,
        topic: "Presentasi",
        tip: "Jelaskan keputusan dan bukti yang mendukungnya.",
        slide: {
          id: src.id,
          depth: 0,
          mode: cloud ? "Kimi Cloud" : "Qwen lokal",
          reason: "Bank pertanyaan · " + reason,
        },
      };
      return { prompt };
    }
    const asked = history.map((h) => h.question);
    const probe =
      probe_allowed &&
      current &&
      /tidak tahu|belum diuji|belum tahu|belum pernah/i.test(turn.answer);
    const choices = [
      ...(probe && current ? [current] : []),
      ...candidates,
      ...unused.filter((s) => !candidates.includes(s)),
    ];
    const source = choices.find((s) => backup(s, asked));
    if (!source && trace) trace.used = "end_fallback";
    if (!source)
      return {
        reason:
          "Sesi tanya jawab ditutup karena tidak ada pertanyaan cadangan baru. " +
          reason +
          ".",
      };
    if (trace) trace.used = "rule_fallback";
    const depth = source === current ? (last?.slide?.depth ?? 0) + 1 : 0;
    const prompt: Prompt = {
      question: backup(source, asked),
      quote: source.text,
      page: source.slide,
      topic: depth ? "Pendalaman" : "Presentasi",
      tip: "Jelaskan kaitan klaim di slide ini dengan bukti penelitian.",
      slide: { id: source.id, depth, mode: "Cadangan", reason },
    };
    return { prompt };
  }
}
