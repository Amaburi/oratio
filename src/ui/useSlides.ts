import { useState, useEffect, useMemo } from "react";
import { useDeck } from "./Deck";
import { extractSlides } from "../session/slides";

async function pptx(file: File) {
  const { unzipSync, strFromU8 } = await import("fflate");
  let total = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) => {
      if (
        !/^ppt\/(presentation\.xml|_rels\/presentation\.xml\.rels|slides\/slide\d+\.xml)$/.test(
          f.name,
        )
      )
        return false;
      total += f.originalSize;
      if (total > 16000000) throw Error();
      return true;
    },
  });
  function xml(path: string) {
    if (!files[path]) throw Error();
    const raw = strFromU8(files[path]);
    if (/<!DOCTYPE/i.test(raw)) throw Error();
    const doc = new DOMParser().parseFromString(raw, "application/xml");
    if (doc.querySelector("parsererror")) throw Error();
    return doc;
  }
  const rel = new Map(
    Array.from(
      xml("ppt/_rels/presentation.xml.rels").getElementsByTagNameNS(
        "*",
        "Relationship",
      ),
      (n) => [n.getAttribute("Id"), n.getAttribute("Target")],
    ),
  );
  const ids = Array.from(
    xml("ppt/presentation.xml").getElementsByTagNameNS("*", "sldId"),
  );
  if (!ids.length || ids.length > 300) throw Error();
  return ids.map((n) => {
    const path = rel.get(n.getAttribute("r:id"))?.replace(/^\/ppt\//, "");
    if (!path || !/^slides\/slide\d+\.xml$/.test(path)) throw Error();
    const doc = xml("ppt/" + path);
    return Array.from(doc.getElementsByTagNameNS("*", "p"), (p) =>
      Array.from(p.getElementsByTagNameNS("*", "t"), (t) => t.textContent).join(
        "",
      ),
    )
      .join("\n")
      .slice(0, 12000);
  });
}
export function useSlides() {
  const pdf = useDeck();
  const [file, choose] = useState<File | null>(null),
    [pages, put] = useState<string[]>([]),
    [error, fail] = useState("");
  const native = !!file?.name.toLowerCase().endsWith(".pptx");
  function select(f: File | null) {
    put([]);
    fail("");
    choose(f);
    pdf.select(
      f && f.size <= 48 * 1024 * 1024 && !f.name.toLowerCase().endsWith(".pptx")
        ? f
        : null,
    );
  }
  useEffect(() => {
    if (!file) return;
    let active = true;
    const doc = pdf.doc;
    async function load(f: File) {
      if (f.size > 48 * 1024 * 1024 || (doc && doc.numPages > 300)) {
        fail("Batas presentasi 48 MB dan 300 slide.");
        return;
      }
      const data: string[] = [];
      if (native) data.push(...(await pptx(f)));
      else if (doc)
        for (let i = 1; i <= doc.numPages; i++) {
          if (!active) return;
          const page = await doc.getPage(i);
          const text = await page.getTextContent();
          data.push(
            text.items
              .map((item) =>
                "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
              )
              .join("")
              .slice(0, 12000),
          );
        }
      if (active) put(data);
    }
    void load(file).catch(() => {
      if (active) fail("Slide gagal dibaca. Coba ekspor ke PDF teks.");
    });
    return () => {
      active = false;
    };
  }, [file, pdf.doc]);
  const bank = useMemo(() => extractSlides(pages), [pages]);
  return {
    file,
    select,
    doc: pdf.doc,
    error: error || pdf.error,
    pages,
    native,
    bank,
    busy: !!file && !pages.length,
  };
}
