import { callLocal, type Trace } from "../session/ollama";
import { useLayoutEffect, useRef, useState } from "react";
import type { Prompt } from "../session/manuscript";
import wasm from "@echogarden/fvad-wasm/fvad.wasm?url";
export type Follow = {
  question: string;
  anchor: string;
  stt_ms?: number;
  llm_ms?: number;
  duration?: number;
  clip: number;
};
const limit = 16000 * 120;
const api = "http://127.0.0.1:8000/v1/";
type Input = { ctx: AudioContext; node: AnalyserNode };
export function useDialogue(
  page: string,
  input: Input | null,
  index: number,
  title: string,
  item: Prompt,
  done: () => void,
  show: () => void,
  log: Trace[],
  adaptive?: (answer: string, stt?: number) => void,
) {
  const [follow, change] = useState<Follow | null>(null);
  const [duration, elapsed] = useState<number | null>(null);
  const [history, record] = useState<Record<number, Follow>>({});
  const pcm = useRef<Int16Array[]>([]),
    samples = useRef(0);
  const end = useRef(done);
  useLayoutEffect(() => {
    end.current = done;
  });
  function clear() {
    pcm.current = [];
    samples.current = 0;
    change(null);
    elapsed(null);
  }
  function reset() {
    clear();
    record({});
  }
  useLayoutEffect(() => {
    if ((page !== "jawab" && page !== "simpulan") || !input) return;
    const { ctx, node } = input;
    let work: AudioWorkletNode | undefined,
      closed = false,
      free = () => {};
    async function connect() {
      const [m] = await Promise.all([
        import("@echogarden/fvad-wasm").then((x) =>
          x.default({ locateFile: () => wasm }),
        ),
        ctx.audioWorklet.addModule("/answer.js"),
      ]);
      if (closed) return;
      const v = m._fvad_new(),
        ptr = m._malloc(640);
      free = () => {
        m._fvad_free(v);
        m._free(ptr);
      };
      m._fvad_set_sample_rate(v, 16000);
      let voiced = 0,
        silence = 0,
        finished = false;
      work = new AudioWorkletNode(ctx, "oratio-answer", {
        channelCount: 1,
        channelCountMode: "explicit",
      });
      work.port.onmessage = ({ data }: { data: Int16Array }) => {
        if (closed || finished) return;
        if (page === "jawab" && !follow) pcm.current.push(data);
        samples.current += data.length;
        m.HEAP16.set(data, ptr / 2);
        if (m._fvad_process(v, ptr, 320) === 1) {
          voiced++;
          silence = 0;
        } else silence++;
        if ((voiced >= 25 && silence >= 100) || samples.current >= limit) {
          finished = true;
          end.current();
        }
      };
      node.connect(work).connect(ctx.destination);
    }
    connect().catch(() => {
      /* The manual finish button remains available. */
    });
    return () => {
      closed = true;
      if (work) {
        node.disconnect(work);
        work.disconnect();
        work.port.close();
      }
      free();
    };
  }, [page, input, index, follow]);
  useLayoutEffect(() => {
    if (
      page === "jeda" ||
      page === "akhiri" ||
      page === "bantu" ||
      page === "jawab" ||
      page === "tanya"
    )
      return;
    if (page !== "review") {
      clear();
      return;
    }
    const started = performance.now();
    const c = new AbortController();
    let expired = false;
    const timer = window.setTimeout(() => {
      expired = true;
      c.abort(new DOMException("timeout", "TimeoutError"));
    }, 18000);
    async function respond() {
      const buffer = new Int16Array(samples.current);
      let offset = 0;
      for (const a of pcm.current) {
        buffer.set(a, offset);
        offset += a.length;
      }
      if (adaptive) {
        let answer = "",
          ms: number | undefined;
        try {
          if (buffer.length >= 8000) {
            const r = await fetch(api + "transcribe", {
              method: "POST",
              headers: { "Content-Type": "application/octet-stream" },
              body: buffer.buffer,
              signal: c.signal,
              redirect: "error",
            });
            if (r.ok) {
              const data = await r.json();
              answer = String(data.text ?? "").trim();
              ms = data.stt_ms;
            }
          }
        } catch {
        } finally {
          clearTimeout(timer);
        }
        if (!c.signal.aborted || expired) adaptive(answer, ms);
        return;
      }
      let clip = [11, 12, 13][index];
      let result: Follow = {
        anchor: "",
        clip,
        question: [
          "Sebentar, bisa berikan satu contoh konkret dari penelitian Saudara?",
          "Kalau batasan itu berubah, bagaimana pengaruhnya terhadap kesimpulan Saudara?",
          "Bagaimana Saudara memastikan hasilnya tetap konsisten ketika pengujian diulang?",
        ][index],
      };
      try {
        if (buffer.length < 8000) throw Error();
        const stt = await fetch(api + "transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: buffer.buffer,
          signal: c.signal,
          redirect: "error",
        });
        if (!stt.ok) throw Error();
        const { text, stt_ms } = await stt.json();
        result.stt_ms = stt_ms;
        if (typeof text !== "string" || text.trim().length < 12) throw Error();
        if (/(?:begini|begitu)(?:[ ,.-]+(?:begini|begitu)){2,}/i.test(text)) {
          result = {
            ...result,
            clip: 11,
            question:
              "Sebentar, bisa berikan satu contoh konkret dari penelitian Saudara?",
          };
        } else if (
          /metode|algoritma|pendekatan/i.test(text) &&
          /paling sesuai|paling tepat|terbaik/i.test(text)
        ) {
          result = {
            ...result,
            clip: 15,
            question:
              "Apa yang membuat Saudara yakin metode ini paling sesuai? Coba jelaskan dengan satu contoh saja.",
          };
        } else {
          const { data: d, event } = await callLocal(
            "follow-up",
            index + 1,
            log,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                title: title.slice(0, 300),
                question: item.question,
                passage: item.quote ?? "",
                answer: text.slice(0, 3000),
              }),
              signal: c.signal,
              redirect: "error",
            },
          );
          if (event.result !== "ok") throw Error();
          if (
            typeof d.question === "string" &&
            d.anchor &&
            text.toLowerCase().includes(d.anchor.toLowerCase())
          )
            result = {
              ...result,
              anchor: d.anchor,
              question: d.question,
              clip: 10,
              llm_ms: d.llm_ms,
            };
        }
      } catch {
        /* Use a spoken follow-up when the local services are unavailable. */
      } finally {
        clearTimeout(timer);
      }
      const elapsedMs = performance.now() - started;
      if (elapsedMs >= 250 && elapsedMs < 1620)
        await new Promise((resolve) =>
          window.setTimeout(resolve, 1620 - elapsedMs),
        );
      if (c.signal.aborted && !expired) return;
      pcm.current = [];
      samples.current = 0;
      record((h) => ({ ...h, [index]: result }));
      change(result);
      show();
    }
    void respond();
    return () => {
      clearTimeout(timer);
      expired = false;
      c.abort();
    };
  }, [page, index]);
  function finish(seconds: number) {
    const updated = follow
      ? { ...history, [index]: { ...follow, duration: seconds } }
      : history;
    record(updated);
    clear();
    return updated;
  }
  return { reset, review: elapsed, history, follow, duration, finish };
}
