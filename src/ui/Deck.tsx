import { useEffect, useState, useRef } from "react";
import type {
  PDFDocumentProxy,
  PDFDocumentLoadingTask,
  RenderTask,
} from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

export function useDeck() {
  const [file, choose] = useState<File | null>(null);
  const [doc, set] = useState<PDFDocumentProxy | null>(null);
  const [error, fail] = useState("");
  function select(f: File | null) {
    set(null);
    fail("");
    choose(f);
  }
  useEffect(() => {
    if (!file) return;
    let active = true,
      task: PDFDocumentLoadingTask | undefined;
    async function load(f: File) {
      try {
        const [pdf, data] = await Promise.all([
          import("pdfjs-dist"),
          f.arrayBuffer(),
        ]);
        if (!active) return;
        pdf.GlobalWorkerOptions.workerSrc = worker;
        task = pdf.getDocument({ data });
        task.onPassword = () => {
          if (active) fail("PDF terkunci. Pilih salinan tanpa kata sandi.");
          void task?.destroy();
        };
        const doc = await task.promise;
        if (active) set(doc);
      } catch {
        if (active)
          fail((old) => old || "PDF tidak bisa dibaca. Pilih berkas lain.");
      }
    }
    void load(file);
    return () => {
      active = false;
      void task?.destroy();
    };
  }, [file]);
  return { select, doc, error, file };
}

export function Sheet({
  doc,
  index,
}: {
  doc: PDFDocumentProxy;
  index: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, set] = useState("Memuat halaman…");
  useEffect(() => {
    let active = true,
      render: RenderTask | undefined;
    set("Memuat halaman…");
    async function draw() {
      try {
        const page = await doc.getPage(index + 1);
        if (!active || !canvas.current) return;
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(2200 / size.width, 1700 / size.height),
        });
        const c = canvas.current;
        c.width = Math.ceil(viewport.width);
        c.height = Math.ceil(viewport.height);
        render = page.render({ canvas: c, viewport });
        await render.promise;
        if (active) set("");
      } catch {
        if (active) set("Halaman gagal dimuat. Coba halaman lain.");
      }
    }
    void draw();
    return () => {
      active = false;
      render?.cancel();
    };
  }, [doc, index]);
  return (
    <figure className="sheet">
      <canvas
        hidden={!!status}
        ref={canvas}
        aria-label={"Halaman " + (index + 1)}
      />
      <figcaption aria-live="polite">
        {status || "Halaman " + (index + 1) + " / " + doc.numPages}
      </figcaption>
    </figure>
  );
}
