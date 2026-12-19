import { useEffect, useState } from "react";
import { useDeck } from "./Deck";
import {
  candidates,
  passages,
  type Passage,
  type Prompt,
} from "../session/manuscript";
import { qs, tips } from "../session/report";
export const standard: Prompt[] = qs.map((question, i) => ({
  question,
  tip: tips[i],
}));

export function useManuscript(adaptive = false) {
  const pdf = useDeck();
  const [poolAll, store] = useState<Passage[]>([]);
  const [groups, set] = useState<Prompt[][]>([]);
  const [indexes, pick] = useState<number[]>([]);
  const [progress, notify] = useState("");
  const [error, fail] = useState("");
  const [empty, blank] = useState(0);
  function select(file: File | null) {
    store([]);
    set([]);
    pick([]);
    notify("");
    fail("");
    blank(0);
    if (file && file.size > 32 * 1024 * 1024) {
      pdf.select(null);
      fail("Batas naskah 32 MB. Pilih PDF yang lebih kecil.");
      return;
    }
    pdf.select(file);
  }
  useEffect(() => {
    const doc = pdf.doc;
    if (!doc) return;
    let active = true;
    async function extract() {
      if (!doc) return;
      if (doc.numPages > 300) {
        fail("Maksimal 300 halaman. Pilih bab inti atau lepas naskah.");
        return;
      }
      let chars = 0,
        missing = 0;
      const pool: Passage[] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        if (!active) return;
        notify("Membaca halaman " + i + " dari " + doc.numPages);
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        if (!active) return;
        const text = content.items
          .map((item) =>
            "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
          )
          .join("");
        page.cleanup();
        if (text.trim().length < 30) missing++;
        chars += text.length;
        if (chars > 1500000) {
          fail("Teks terlalu panjang. Pilih bab inti atau lepas naskah.");
          return;
        }
        if (
          /^\s*(?:daftar pustaka|bibliography|references)\s*\n/i.test(text) &&
          i > doc.numPages / 2
        )
          break;
        if (!/^\s*daftar (isi|gambar|tabel)/i.test(text))
          pool.push(...passages(text, i));
      }
      if (!active) return;
      blank(missing);
      if (!pool.length) {
        fail(
          "Teks tidak cukup terbaca. Untuk hasil pindai, gunakan PDF dengan OCR atau lepas naskah.",
        );
        return;
      }
      store(pool);
      set(candidates(pool));
    }
    extract().catch(() => {
      if (active) fail("Ekstraksi gagal. Pilih PDF lain atau lepas naskah.");
    });
    return () => {
      active = false;
    };
  }, [pdf.doc]);
  const plan = standard.map(
    (fallback, i) => groups[i]?.[indexes[i] ?? 0] ?? fallback,
  );
  const count = plan.filter((p) => p.page).length;
  const busy = !!pdf.file && !groups.length;
  const ui = (
    <section className="manuscript">
      <label>
        Naskah skripsi atau proposal (opsional)
        <input
          type="file"
          accept=".pdf,application/pdf"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) select(f);
            e.target.value = "";
          }}
        />
      </label>
      <p>
        PDF teks hingga 32 MB dan 300 halaman. Oratio mencari bagian relevan di
        perangkat ini. Kutipan dapat dikirim jika kamu memilih Kimi Cloud.
      </p>
      {pdf.file && (
        <>
          <strong>{pdf.file.name}</strong>
          {busy && !error && !pdf.error && (
            <p role="status">{progress || "Membuka naskah…"}</p>
          )}
          {adaptive && !!groups.length && (
            <p>
              {poolAll.length} bagian naskah tersedia untuk mencocokkan topik
              slide.
            </p>
          )}
          {!adaptive && !!groups.length && (
            <>
              <p role="status">
                {count} dari 3 pertanyaan memakai naskah.{" "}
                {count < 3 ? "Sisanya memakai pertanyaan umum." : ""}{" "}
                {empty > 0 && empty + " halaman minim teks."}
              </p>
              {plan.map((p, i) =>
                p.page ? (
                  <details key={i}>
                    <summary>
                      {p.topic} · PDF hlm. {p.page}
                    </summary>
                    <blockquote>{p.quote}</blockquote>
                    {groups[i].length > 1 && (
                      <button
                        onClick={() =>
                          pick((old) => {
                            const next = [...old];
                            next[i] = ((old[i] ?? 0) + 1) % groups[i].length;
                            return next;
                          })
                        }
                      >
                        Ganti kutipan
                      </button>
                    )}
                  </details>
                ) : null,
              )}
            </>
          )}
          <button onClick={() => select(null)}>Lepas naskah</button>
        </>
      )}
      {(error || pdf.error) && <p role="alert">{error || pdf.error}</p>}
    </section>
  );
  return { ui, poolAll, plan, busy, clear: () => select(null) };
}
export function Evidence({ item }: { item?: Prompt }) {
  if (!item?.page) return null;
  return (
    <details className="evidence" open={!item.slide && !!item.quote}>
      <summary>
        {item.topic} · {item.slide ? "Slide" : "PDF hlm."} {item.page}
      </summary>
      <blockquote>
        {item.quote ?? "Kutipan hanya tersedia di sesi lokal."}
      </blockquote>
    </details>
  );
}
