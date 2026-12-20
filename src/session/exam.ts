import { callLocal, describe, type Trace } from "./ollama";
import { backup, retrieve, type Source, type Turn, words } from "./slides";
import type { Prompt, Passage } from "./manuscript";

export type Card = { source: number; question: string };
// One bounded clarification per source, before consuming an unrelated prepared card.
export function clarify(source: Source, history: Turn[]) {
  const turn = history.at(-1);
  if (!turn || !turn.answer.trim() || turn.source !== source.id ||
      history.filter(t => t.source === source.id).length !== 1) return;
  const answer = turn.answer.trim().toLowerCase();
  const n = answer.split(/\s+/).length;
  if (n > 24 || /\d|transaksi|indeks|locking|penguncian|mengunci|validasi|dibanding|pengujian|eksperimen|diukur|mengukur|cross.validation|baseline|rollback/.test(answer)) return;
  if (n > 3 && !/\b(pasti|otomatis|pokoknya|tentu|sepertinya|menurut saya|kurang tahu|tidak tahu|belum tahu|begitu saja|sudah bagus)\b/.test(answer)) return;
  const prompts: [RegExp, string][] = [
    [/nomor|penomoran/, "Saat dua pengajuan diproses bersamaan, bukti apa di basis data yang menunjukkan nomor keduanya berbeda?"],
    [/akurasi|f1|klasifikasi/, "Jika akurasi tinggi tetapi satu kelas sering salah, metrik apa yang akan memperlihatkan masalah itu?"],
    [/latensi|waktu respons/, "Dari peristiwa apa sampai peristiwa apa Anda mengukur waktu respons agar waktu tunggu pengguna ikut terhitung?"],
    [/penutur|inesco|hubert/, "Bagaimana Anda menguji model pada penutur yang suaranya belum pernah dipakai saat pelatihan?"],
    [/akses|otorisasi/, "Jika izin dicabut saat sesi masih aktif, bagaimana Anda membuktikan permintaan berikutnya ditolak?"],
    [/persetujuan|approval/, "Jika dokumen diedit setelah disetujui, bagaimana Anda membuktikan versi mana yang disetujui?"],
    [/impor|excel/, "Bagaimana Anda mendeteksi baris ganda saat impor yang terputus dicoba lagi?"],
  ];
  const match = (text:string) => prompts.find(([pattern])=>pattern.test(text.toLowerCase()))?.[1];
  const question = match(turn.question) ?? match(source.text) ??
    "Hasil pengujian seperti apa yang akan membuat Anda meragukan kesimpulan tadi?";
  const key = words(question);
  if (history.some(t => {
    const old = words(t.question);
    return [...key].filter(k => old.has(k)).length >= .65 * Math.max(1, key.size);
  })) return;
  return question;
}

export function contextSlides(bank: Source[]) {
  const pages = [...new Map(bank.map(s => [s.slide, s])).values()];
  const n = Math.min(24, pages.length);
  return Array.from({ length: n }, (_, i) => {
    const {id, slide, text} = pages[Math.round(i * (pages.length - 1) / Math.max(1, n - 1))];
    return {id, slide, text: text.slice(0, 650)};
  });
}

export function deckOverview(bank: Source[]) {
  const pages = [...new Map(bank.map(s => [s.slide, s])).values()];
  if (!pages.length) return "";
  const count = Math.min(48, pages.length);
  const width = Math.floor(1800 / count) - 6;
  return Array.from({ length: count }, (_, i) => {
    const page = pages[Math.round(i * (pages.length - 1) / Math.max(1, count - 1))];
    return page.slide + " " + page.text.slice(0, width);
  }).join("\n");
}

const followups = new WeakMap<Card[], Card[]>();
const sessions = new WeakMap<Card[],string>();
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
  bank = bank.filter(s => !/\b(?:nim|nip|nomor mahasiswa|disusun oleh|dosen pembimbing|\d{10,16})\b/i.test(s.text));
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
  const queries = turn
    ? [turn.question + " " + turn.answer, current?.text ?? title]
    : candidates.map(s => s.text);
  const lists = cloud ? [] : queries.map(q => retrieve(pool, q, p => p.text, 16));
  const snippets = new Map<string,Passage>();
  for (let i = 0; i < 16 && snippets.size < 16; i++) {
    for (const list of lists) {
      const p = list[i];
      if (!p || snippets.size >= 16) continue;
      const text = p.text.trim().slice(0, 600);
      if (text && p.page > 0) snippets.set(text, {page:p.page,text});
    }
  }
  const manuscript = cloud && !turn
    ? retrieve(pool, query, p => p.text, 2)
        .filter(p => [...words(p.text)].some(k => words(query).has(k)))
        .map(p => "hlm " + p.page + " " + p.text).join("\n").slice(0,850)
    : "";
  if (!cloud && snippets.size && !sessions.has(prepared))
    sessions.set(prepared, crypto.randomUUID());
  const input = {
    adaptive: true,
    cloud,
    prepared: cards,
    ...(!cloud && turn && followups.has(prepared)
      ? {reserves: followups.get(prepared)?.filter(c => c.source === turn.source)}
      : {}),
    title: title.slice(0, 300),
    candidates,
    ...(!cloud ? {context_slides: contextSlides(bank)} : {}),
    current: current ?? null,
    history: history
      .slice(-5)
      .map((t) => (t === turn ? t : { ...t, answer: t.answer.slice(0, 180) })),
    manuscript,
    ...(!cloud && snippets.size ? { passages: [...snippets.values()], rag_session: sessions.get(prepared) } : {}),
    probe_allowed,
    more: unused.length > candidates.length,
    overview: cloud ? unused.map(s => s.slide + " " + s.text.slice(0, 65)).join("\n").slice(0, turn ? 220 : 450) : deckOverview(bank),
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
    if (!cloud && !turn && !signal.aborted && Array.isArray(d.reserves)) {
      const valid = d.reserves.slice(0,5).filter((c: Card) =>
        c && candidates.some(s => s.id === c.source) &&
        typeof c.question === "string" && c.question.length >= 15 &&
        c.question.length <= 165 && c.question.endsWith("?"));
      followups.set(prepared, valid.map((c: Card) => ({source:c.source,question:c.question})));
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
      ? (event.decision_origin === "validated_reserve" ? "validated_reserve" : "probe")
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
    const detail = probe_allowed && current ? clarify(current, history) : undefined;
    if (detail && current) {
      if (trace) trace.used = "rule_probe";
      const prompt: Prompt = {
        question: detail, quote: current.text, page: current.slide, topic: "Pendalaman",
        tip: "Jelaskan mekanisme lalu berikan satu bukti yang bisa diperiksa.",
        slide: {id: current.id, depth: (last?.slide?.depth ?? 0) + 1, mode: "Pendalaman berbasis aturan", reason},
      };
      return {prompt};
    }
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
    const choices = [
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
