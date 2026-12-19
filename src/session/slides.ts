export type Source = { id: number; slide: number; text: string };
export type Turn = { source: number; question: string; answer: string };
export function words(text: string) {
  return new Set(
    text
      .toLowerCase()
      .match(/[\p{L}\p{N}%.-]{3,}/gu)
      ?.filter(
        (w) =>
          ![
            "dan",
            "yang",
            "pada",
            "untuk",
            "ini",
            "dari",
            "dengan",
            "atau",
            "dalam",
            "adalah",
            "saya",
            "penelitian",
            "the",
            "and",
            "for",
          ].includes(w),
      ) ?? [],
  );
}
function common(a: Set<string>, b: Set<string>) {
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n;
}
export function extractSlides(pages: string[]) {
  const out: Source[] = [];
  const seen: Set<string>[] = [];
  const frequencies = new Map<string, number>();
  const rows = pages.map((t) =>
    t
      .split(/\n/)
      .map((v) => v.replace(/\s+/g, " ").trim())
      .filter(Boolean),
  );
  rows.forEach((lines) =>
    new Set(lines).forEach((line) =>
      frequencies.set(line, (frequencies.get(line) ?? 0) + 1),
    ),
  );
  rows.forEach((lines, i) => {
    const relevant = lines.filter(
      (l) =>
        !/^\d+$|@|https?:|\b(?:NIM|NIP|ISBN)\b/i.test(l) &&
        frequencies.get(l)! < Math.max(3, pages.length * 0.6),
    );
    if (
      !relevant.length ||
      /^(?:agenda|daftar isi|terima kasih|thank you|referensi|daftar pustaka|references|q\s*&\s*a|lampiran)\b/i.test(
        relevant[0],
      )
    )
      return;
    const text = relevant.join(" ").slice(0, 3000);
    if (
      i === 0 &&
      pages.length > 1 &&
      /\b(?:disusun oleh|pembimbing|diajukan|program studi|oleh:)\b/i.test(text)
    )
      return;
    for (const part of text.match(/.{1,600}(?:\s|$)|.{600}/gu) ?? []) {
      const key = words(part);
      if (
        key.size < 3 ||
        part.length < 18 ||
        seen.some(
          (old) => common(key, old) / Math.max(key.size, old.size) > 0.84,
        )
      )
        continue;
      seen.push(key);
      out.push({ id: out.length + 1, slide: i + 1, text: part.trim() });
    }
  });
  return out;
}
export function retrieve<T>(
  items: T[],
  query: string,
  text: (v: T) => string,
  n: number,
) {
  const key = words(query);
  return items
    .map((item) => {
      const body = text(item);
      const terms = words(body);
      return {
        item,
        score:
          common(key, terms) / Math.sqrt(1 + terms.size) +
          Number(
            /\d+%|metode|hasil|batasan|dataset|evaluasi|temuan|hipotesis/i.test(
              body,
            ),
          ) *
            0.35,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((x) => x.item);
}
export function backup(s: Source) {
  const subject =
    s.text.length > 98
      ? s.text.slice(0, 98).replace(/\s+\S*$/, "") + "…"
      : s.text;
  const number = s.text.match(
    /\d+(?:[.,]\d+)?\s*(?:%|ms\b|detik\b|responden\b|sampel\b)/i,
  );
  if (number)
    return (
      "Pada slide " +
      s.slide +
      ", bagaimana Saudara memperoleh angka " +
      number[0] +
      " dan apa dasar pembandingnya?"
    );
  if (/metode|pendekatan|algoritma|model/i.test(s.text))
    return (
      "Pada slide " +
      s.slide +
      ", apa alasan pemilihan pendekatan dalam “" +
      subject +
      "” dibanding alternatifnya?"
    );
  return (
    "Apa bukti utama yang mendukung “" +
    subject +
    "” pada slide " +
    s.slide +
    "?"
  );
}
