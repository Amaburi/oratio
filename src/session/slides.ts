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
// Offline only. Prefer failure cases supported by the material over reading a heading.
const challenges: [RegExp, string][] = [
  [
    /nomor unik|penomoran/i,
    "Jika dua petugas mengajukan dokumen bersamaan, bagaimana sistem mencegah keduanya mendapat nomor yang sama?",
  ],
  [
    /approval|persetujuan bertahap/i,
    "Jika isi dokumen berubah setelah disetujui, bagaimana sistem memastikan persetujuan berlaku untuk versi yang benar?",
  ],
  [
    /kontrol akses|hak akses/i,
    "Jika hak akses dicabut saat pengguna masih masuk, bagaimana Anda menguji bahwa permintaan berikutnya ditolak?",
  ],
  [
    /impor.*excel/i,
    "Jika impor Excel terputus di tengah, bagaimana Anda mencegah baris yang sudah tersimpan masuk dua kali saat dicoba ulang?",
  ],
  [
    /jejak audit/i,
    "Jika dua perubahan terjadi hampir bersamaan, bagaimana jejak audit menunjukkan urutan dan pelaku tiap perubahan?",
  ],
  [
    /latensi|real.time/i,
    "Jika waktu pengumpulan audio ikut dihitung, apakah target latensi masih tercapai pada perangkat paling lambat?",
  ],
  [
    /inesco|hubert|wav2vec/i,
    "Jika penutur dalam data uji belum pernah muncul saat pelatihan, bagaimana Anda mengukur perubahan kinerja model?",
  ],
  [
    /sampel|sampling|responden/i,
    "Kelompok mana yang paling mungkin terlewat saat pengambilan sampel, dan ke arah mana hasilnya akan bias?",
  ],
  [
    /derau|noise/i,
    "Bagaimana Anda menguji ketahanan model terhadap jenis derau yang belum pernah muncul saat pelatihan?",
  ],
  [
    /uji fungsional|pengujian fungsional/i,
    "Kasus gagal apa yang masih mungkin lolos meski seluruh pengujian fungsional berhasil?",
  ],
];
export function backup(s: Source, previous: string[] = []) {
  const options = challenges
    .filter(([pattern]) => pattern.test(s.text))
    .map(([, q]) => q);
  const pct = s.text.match(/\d+(?:[.,]\d+)?\s*%/);
  if (pct)
    options.unshift(
      /akurasi|klasifikasi/i.test(s.text)
        ? "Jika model selalu memilih kelas terbanyak, seberapa jauh akurasinya dari " +
            pct[0] +
            "?"
        : "Jika dasar perhitungannya berubah, seberapa stabil angka " +
            pct[0] +
            "?",
    );
  if (!options.length) {
    const topic = s.text
      .replace(/^\s*\d*\s*[/.)-]?\s*/, "")
      .replace(
        /^(?:(?:tujuan|metode|hasil|latar belakang|kesimpulan|pembahasan)\s+)+/i,
        "",
      )
      .split(/[.!?:;]/)[0]
      .trim()
      .split(/\s+/)
      .slice(0, 6)
      .join(" ")
      .replace(/\s+(dan|yang|untuk|di|ke|pada)$/i, "");
    if (topic.length < 5 || topic.length > 65) return "";
    options.push(
      "Dalam pembahasan " +
        topic +
        ", temuan apa yang akan membuat Anda mengubah kesimpulan?",
    );
  }
  return (
    options.find(
      (q) =>
        !previous.some(
          (old) =>
            old === q ||
            old.split(" ").slice(-6).join(" ") ===
              q.split(" ").slice(-6).join(" "),
        ),
    ) ?? ""
  );
}
