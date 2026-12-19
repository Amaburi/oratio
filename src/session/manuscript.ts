export type SlideMeta = {
  id: number;
  depth: number;
  mode: string;
  ms?: number;
  reason?: string;
  stt?: number;
  transcribed?: boolean;
};
export type Prompt = {
  slide?: SlideMeta;
  question: string;
  tip: string;
  page?: number;
  topic?: string;
  quote?: string;
};
export type Passage = { page: number; text: string };
const topics = [
  {
    name: "Masalah dan tujuan",
    key: /\b(?:tujuan|bertujuan|masalah|tantangan|kesenjangan|kendala|motivasi|gap|objective|aims?|problem)\b/i,
    ask: "Masalah apa yang paling penting di sini, dan bagaimana Saudara menentukan bahwa masalah itu layak diteliti?",
    tip: "Hubungkan masalah dengan bukti awal dan tujuan penelitian.",
  },
  {
    name: "Metode dan data",
    key: /\b(?:metode|pendekatan|menggunakan|memilih|HuBERT|Wav2Vec|INESCO|CNN|MFCC|SVM|LSTM|sampel|dataset|algoritma|model|method|proposed|participants)\b/i,
    ask: "Mengapa Saudara memilih pendekatan ini dibanding alternatif yang paling masuk akal?",
    tip: "Sebutkan satu alternatif dan bandingkan dengan kebutuhan penelitian.",
  },
  {
    name: "Evaluasi dan batasan",
    key: /\b(?:pengujian|evaluasi|diukur|hasil|akurasi|validasi|pengukuran|keterbatasan|batasan|metrik|latensi|results?|evaluation|limitations?|accuracy|f1)\b/i,
    ask: "Bukti apa yang diperlukan untuk menilai pernyataan ini, dan sejauh mana kesimpulannya bisa berlaku?",
    tip: "Berikan ukuran keberhasilan, pembanding, serta satu batas generalisasi.",
  },
];
export function passages(text: string, page: number): Passage[] {
  const lines = text
    .normalize("NFC")
    .split(/\n/)
    .map((s) => s.trim())
    .filter((s) => s && !/^\d+$|\.{3,}|^bab\s+[ivx]+$/i.test(s));
  const clean = lines.join(" ").replace(/\s+/g, " ");
  return clean
    .split(/(?<=[.!?])\s+/)
    .filter(
      (t) =>
        t.length >= 36 &&
        t.length <= 600 &&
        t.split(" ").length >= 6 &&
        !/https?:|doi\.org|@|\b(?:NIM|NIP|ISBN)\b/i.test(t),
    )
    .map((text) => ({ page, text }));
}
export function candidates(all: Passage[]): Prompt[][] {
  const used = new Set<string>();
  const groups = topics.map(({ name, key, ask, tip }, i) => {
    const score = (s: string) =>
      Number(/penelitian ini|studi ini|kami|this study/i.test(s)) * 5 +
      Number(i === 1 && /metode|pendekatan|dataset|model|algoritma/i.test(s)) *
        4 +
      Number(i === 1 && /evaluasi|hasil|latensi/i.test(s)) * -4 +
      Number(s.length >= 65 && s.length <= 215) * 3 +
      Number(/\d/.test(s) && i === 2) * 2 -
      Number(/\[\d+\]|et al\./i.test(s)) * 4;
    const ranked = all
      .filter((p) => key.test(p.text) && !used.has(p.text))
      .sort((a, b) => score(b.text) - score(a.text));
    const choices: Prompt[] = [];
    for (const { page, text } of ranked) {
      if (choices.some((p) => p.quote === text)) continue;
      const term = text.match(
        /\b(?:HuBERT|Wav2Vec(?: 2\.0)?|INESCO|CNN(?:[-–](?:Bi)?LSTM)?|MFCC|SVM|Random Forest|K-Means|Transformer|ResNet\d*|Whisper|BERT|YOLOv?\d*|LSTM)\b/i,
      )?.[0];
      const question =
        i === 1 && term
          ? "Dalam konteks penelitian ini, apa kelebihan dan keterbatasan " +
            term +
            " dibanding alternatifnya?"
          : i === 2 && /latensi/i.test(text)
            ? "Bagaimana Saudara mengukur latensi, dari titik mana sampai titik mana, dan mengapa?"
            : i === 2 && /akurasi|accuracy/i.test(text)
              ? "Apakah akurasi saja cukup untuk menilai hasil ini? Jelaskan ukuran pembandingnya."
              : i === 0 && /kecemasan/i.test(text)
                ? "Bagaimana Saudara mendefinisikan kecemasan dalam penelitian ini dan apa batas pengukurannya?"
                : ask;
      choices.push({ question, tip, page, topic: name, quote: text });
      if (choices.length === 5) break;
    }
    if (choices.length) used.add(choices[0].quote!);
    return choices;
  });
  // Reserve each first choice, then assign alternatives to one topic only.
  return groups.map((group) =>
    group.filter((entry, index) => {
      if (!index) return true;
      if (!entry.quote || used.has(entry.quote)) return false;
      used.add(entry.quote);
      return true;
    }),
  );
}
