import { backup, retrieve, type Source, type Turn, words } from "./slides";
import type { Prompt, Passage } from "./manuscript";

export async function decide(
  bank: Source[],
  pool: Passage[],
  title: string,
  history: Turn[],
  last: Prompt | undefined,
  signal: AbortSignal,
) {
  const turn = history.at(-1);
  const current = bank.find((s) => s.id === turn?.source);
  const unused = bank.filter((s) => !history.some((t) => t.source === s.id));
  const probe_allowed = !!turn?.answer && (last?.slide?.depth ?? 0) < 2;
  if (!unused.length && !probe_allowed)
    return { reason: "Tidak ada topik baru yang tersisa" };
  const query = [turn?.answer, current?.text, title].filter(Boolean).join(" ");
  const candidates = retrieve(unused, query, (s) => s.text, 8);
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
    title: title.slice(0, 300),
    candidates,
    current: current ?? null,
    history: history.slice(-5),
    manuscript,
    probe_allowed,
    more: unused.length > candidates.length,
    overview: unused
      .filter((s) => !candidates.includes(s))
      .map((s) => s.slide + " " + s.text.slice(0, 65))
      .join("\n")
      .slice(0, 1800),
  };
  let reason = "Backend lokal tidak terhubung";
  try {
    const res = await fetch("http://127.0.0.1:8000/v1/examine", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal,
      redirect: "error",
    });
    if (!res.ok) {
      reason =
        (
          {
            404: "Backend perlu diperbarui",
            429: "Layanan sibuk",
            502: "Pertanyaan gagal diverifikasi",
            503: "Ollama tidak tersedia",
          } as Record<number, string>
        )[res.status] ?? "Kesalahan " + res.status;
      throw Error();
    }
    const d = await res.json();
    if (d.action === "finish" && turn)
      return { reason: "Ollama menilai pembahasan cukup" };
    const probe = d.action === "probe" && probe_allowed;
    const source = probe ? current : candidates.find((s) => s.id === d.source);
    reason = "Pertanyaan berulang atau sumber tidak sesuai";
    if (
      !source ||
      source.id !== d.source ||
      typeof d.question !== "string" ||
      !d.question.endsWith("?") ||
      history.some((h) => h.question.toLowerCase() === d.question.toLowerCase())
    )
      throw Error();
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
        mode: "Ollama",
        ms: d.llm_ms,
      },
    };
    return { prompt };
  } catch {
    if (signal.aborted) reason = "Batas waktu terlewati";
    const source = candidates.find(
      (s) => !history.some((h) => h.question === backup(s)),
    );
    if (!source) return { reason: "Topik habis · " + reason };
    const prompt: Prompt = {
      question: backup(source),
      quote: source.text,
      page: source.slide,
      topic: "Presentasi",
      tip: "Jelaskan kaitan klaim di slide ini dengan bukti penelitian.",
      slide: { id: source.id, depth: 0, mode: "Cadangan", reason },
    };
    return { prompt };
  }
}
