import { useLayoutEffect, useRef, useState } from "react";
import type { Prompt } from "../session/manuscript";
export type Follow = {
  question: string;
  anchor: string;
  stt_ms?: number;
  llm_ms: number;
  duration?: number;
};
const limit = 16000 * 120;
const api = "http://127.0.0.1:8000/v1/";
type Input = { ctx: AudioContext; node: AnalyserNode };
export function useDialogue(page: string, input: Input | null, index: number) {
  const [enabled, enable] = useState(false);
  const [text, edit] = useState("");
  const [status, set] = useState("");
  const [busy, wait] = useState(false);
  const [follow, change] = useState<Follow | null>(null);
  const [duration, elapsed] = useState<number | null>(null);
  const [history, record] = useState<Record<number, Follow>>({});
  const pcm = useRef<Int16Array[]>([]);
  const samples = useRef(0);
  const latency = useRef<number | undefined>(undefined);
  const request = useRef<AbortController | null>(null);
  function cancel() {
    request.current?.abort();
    request.current = null;
    wait(false);
  }
  function clear() {
    cancel();
    pcm.current = [];
    samples.current = 0;
    latency.current = undefined;
    edit("");
    change(null);
    elapsed(null);
    set("");
  }
  function reset() {
    clear();
    record({});
  }
  useLayoutEffect(() => {
    if (page !== "review") return;
    return () => {
      cancel();
      set("");
    };
  }, [page]);
  useLayoutEffect(() => {
    if (!enabled || follow || page !== "jawab" || !input) return;
    const { ctx, node } = input;
    let work: AudioWorkletNode | undefined,
      closed = false;
    async function connect() {
      if (ctx.sampleRate !== 16000 || !ctx.audioWorklet) throw Error();
      await ctx.audioWorklet.addModule("/answer.js");
      if (closed) return;
      work = new AudioWorkletNode(ctx, "oratio-answer", {
        channelCount: 1,
        channelCountMode: "explicit",
      });
      work.port.onmessage = ({ data }: { data: Int16Array }) => {
        if (closed || samples.current >= limit) return;
        const block = data.subarray(0, limit - samples.current);
        pcm.current.push(block);
        samples.current += block.length;
        if (samples.current === limit)
          set("Batas dua menit tercapai. Lengkapi transkrip secara manual.");
      };
      node.connect(work).connect(ctx.destination);
    }
    connect().catch(() => {
      if (!closed) set("Audio tidak tersedia. Ketik jawaban setelah selesai.");
    });
    return () => {
      closed = true;
      if (work) {
        node.disconnect(work);
        work.disconnect();
        work.port.close();
      }
    };
  }, [enabled, follow, page, input, index]);
  useLayoutEffect(() => {
    if (!["review", "jawab", "jeda", "akhiri", "bantu", "tanya"].includes(page))
      clear();
  }, [page]);
  async function post(
    path: string,
    body: BodyInit,
    done: (result: any) => void,
  ) {
    cancel();
    const c = new AbortController();
    request.current = c;
    const speech = path === "transcribe";
    const timer = window.setTimeout(() => c.abort(), speech ? 120000 : 70000);
    wait(true);
    set(
      speech
        ? "Whisper sedang menyalin jawaban…"
        : "Pak Arif sedang menyusun pertanyaan…",
    );
    try {
      const res = await fetch(api + path, {
        method: "POST",
        headers: {
          "Content-Type": speech
            ? "application/octet-stream"
            : "application/json",
        },
        body,
        signal: c.signal,
        redirect: "error",
        credentials: "omit",
      });
      const data = await res.json();
      if (request.current !== c) return;
      if (!res.ok) {
        set(
          res.status === 429
            ? "Backend masih sibuk. Coba lagi sebentar."
            : speech
              ? res.status === 422
                ? "Ucapan belum terbaca. Ketik jawaban di bawah."
                : "Whisper belum siap. Ketik jawaban di bawah."
              : res.status === 502
                ? "Pertanyaan belum sesuai jawaban. Coba lagi atau lanjutkan."
                : "Cek Ollama dan model qwen2.5:3b, lalu coba lagi.",
        );
        return;
      }
      set("");
      done(data);
    } catch {
      if (request.current === c)
        set(
          "Layanan lokal tidak merespons. Cek backend atau lanjut tanpa pertanyaan lanjutan.",
        );
    } finally {
      clearTimeout(timer);
      if (request.current === c) {
        request.current = null;
        wait(false);
      }
    }
  }
  function review(seconds: number) {
    elapsed(seconds);
    const total = samples.current;
    const audio = new Int16Array(total);
    let offset = 0;
    for (const block of pcm.current) {
      audio.set(block, offset);
      offset += block.length;
    }
    pcm.current = [];
    samples.current = 0;
    if (total < 8000) {
      set("Ketik jawaban karena audio terlalu pendek atau mikrofon mati.");
      return;
    }
    void post("transcribe", audio.buffer, (data) => {
      if (typeof data.text !== "string") throw Error();
      edit(data.text.slice(0, 3000));
      latency.current = data.stt_ms;
      if (data.truncated || total >= limit)
        set("Sebagian jawaban terpotong. Periksa dan lengkapi teks.");
    });
  }
  function ask(title: string, item: Prompt, show: () => void) {
    const answer = text.trim();
    void post(
      "follow-up",
      JSON.stringify({
        title: title.slice(0, 300),
        question: item.question,
        passage: item.quote ?? "",
        answer,
      }),
      (data) => {
        if (
          typeof data.question !== "string" ||
          !data.anchor ||
          !answer.toLowerCase().includes(data.anchor.toLowerCase())
        )
          throw Error();
        const f: Follow = {
          question: data.question,
          anchor: data.anchor,
          stt_ms: latency.current,
          llm_ms: data.llm_ms,
        };
        record((h) => ({ ...h, [index]: f }));
        change(f);
        edit("");
        show();
      },
    );
  }
  function finish(seconds: number) {
    const updated = follow
      ? { ...history, [index]: { ...follow, duration: seconds } }
      : history;
    record(updated);
    clear();
    return updated;
  }
  return {
    enabled,
    enable,
    text,
    edit,
    busy,
    status,
    reset,
    review,
    ask,
    history,
    follow,
    duration,
    finish,
  };
}
