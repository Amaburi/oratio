import { useLayoutEffect, useRef, useState } from "react";
import wasm from "@echogarden/fvad-wasm/fvad.wasm?url";
import {
  labels,
  settings,
  createFilter,
  shouldHint,
  type Scores,
} from "./stability";
type RequestLog = {
  seq: number;
  turn_id: string;
  phase: string;
  question: number | null;
  ready: number;
  sent: number;
  received?: number;
  status: string;
  raw?: Scores;
};
export function newStats() {
  return {
    session_id: crypto.randomUUID(),
    skipped: 0,
    version: "0.9.12.1",
    ollama: [] as import("./ollama").Trace[],
    settings,
    requests: [] as RequestLog[],
    reminders: [] as { phase: string; question: number | null; at: number }[],
    model: null as string | null,
    diagnostics: {
      mic: false,
      attempts: 0,
      connections: 0,
      windows: 0,
      sent: 0,
      replies: 0,
      failures: [] as string[],
      lastReason: "",
    },

    rows: [] as {
      turn_id: string;
      seq: number;
      phase: string;
      question: number | null;
      probabilities: Record<(typeof labels)[number], number>;
      label: (typeof labels)[number];
      ready: number;
      sent: number;
      received: number;
      applied: number;
      server_ms: number;
      feature_ms: number;
      inference_ms: number;
      hint: boolean;
      ema: Scores;
      stable: string;
      confidence: number;
      streak: number;
      held: boolean;
    }[],
  };
}
type Stats = ReturnType<typeof newStats>;
export function useSer(
  input: { ctx: AudioContext; node: AnalyserNode } | null,
  page: string,
  q: number,
  hints: boolean,
) {
  const [on, enable] = useState(true),
    [status, set] = useState(""),
    [retry, reconnect] = useState(0);
  const stats = useRef<Stats | null>(null);
  const active = page === "slide" || page === "jawab" || page === "simpulan";
  useLayoutEffect(() => {
    set("");

    const s = stats.current;
    if (active && input && s) s.diagnostics.mic = true;
    if (!on || !input || (!active && page !== "mic")) return;
    const abort = new AbortController();
    async function health() {
      const res = await fetch("http://127.0.0.1:8000/health", {
        signal: abort.signal,
        cache: "no-store",
        redirect: "error",
      });
      if (!res.ok) throw Error();
      const h = await res.json();
      if (!h.ready) return "Checkpoint HuBERT belum dimuat";
      if (
        h.model !== "H1_42" ||
        h.rate !== 16000 ||
        h.samples !== 40000 ||
        h.hop !== 20000 ||
        h.encoding !== "pcm_s16le_mono"
      )
        return "Konfigurasi HuBERT tidak cocok";
      return "";
    }
    if (page === "mic") {
      set("Memeriksa HuBERT…");
      const timeout = window.setTimeout(() => abort.abort(), 4000);
      let disposed = false;
      health()
        .then((reason) => {
          if (!disposed) set(reason || "HuBERT siap · H1_42");
        })
        .catch(() => {
          if (!disposed) set("Analisis terputus");
        })
        .finally(() => clearTimeout(timeout));
      return () => {
        disposed = true;
        clearTimeout(timeout);
        abort.abort();
      };
    }
    if (!s) return;
    const diag = s.diagnostics;
    diag.attempts++;
    let stage = "health";
    const { ctx, node } = input;
    const turn_id = crypto.randomUUID();
    let dead = false,
      ws: WebSocket | undefined,
      work: AudioWorkletNode | undefined,
      free = () => {};
    const filter = createFilter();
    const question = page === "jawab" ? q + 1 : null;
    let pending: RequestLog | undefined,
      until = 0;
    let timer = window.setTimeout(fail, 8000);
    function close(reason = "turn_ended") {
      if (dead) return;
      dead = true;
      if (pending) {
        pending.status = reason;
        pending = undefined;
      }
      abort.abort();
      clearTimeout(timer);
      if (work) {
        node.disconnect(work);
        work.disconnect();
        work.port.close();
      }
      ws?.close();
      free();
    }
    function fail() {
      if (dead) return;
      diag.failures.push(pending ? "response" : stage);
      close("disconnected");
      set("Analisis terputus");
    }
    async function open() {
      const issue = await health();
      if (dead || !s) return;
      if (issue) {
        diag.lastReason = issue;
        diag.failures.push(stage);
        close();
        set(issue);
        return;
      }
      s.model = "H1_42";
      stage = "audio";
      if (
        ctx.sampleRate !== 16000 ||
        new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1
      )
        throw Error();
      const [m] = await Promise.all([
        import("@echogarden/fvad-wasm").then((x) =>
          x.default({ locateFile: () => wasm }),
        ),
        ctx.audioWorklet.addModule("/pcm.js"),
      ]);
      if (dead || !s) return;
      const v = m._fvad_new(),
        ptr = m._malloc(640);
      free = () => {
        m._fvad_free(v);
        m._free(ptr);
      };
      stage = "connect";
      const socket = (ws = new WebSocket("ws://127.0.0.1:8000/v1/ser"));
      let lastActivity = performance.now();
      socket.onerror = fail;
      socket.onclose = (event) => {
        if (dead) return;
        // After a minute of silence the backend expires the idle turn.
        if (
          event.code === 1008 &&
          !pending &&
          performance.now() - lastActivity >= 59000
        ) {
          close();
          reconnect((x) => x + 1);
        } else fail();
      };
      socket.onopen = () => {
        if (dead) return;
        diag.connections++;
        stage = "stream";
        clearTimeout(timer);
        set("Menunggu suara");
        try {
          work = new AudioWorkletNode(ctx, "oratio-pcm", {
            channelCount: 1,
            channelCountMode: "explicit",
          });
          work.onprocessorerror = fail;
          work.port.onmessage = ({ data: { pcm, seq, end } }) => {
            if (dead || !s) return;
            diag.windows++;
            const now = performance.now(),
              ready = Math.max(
                2500,
                Math.min(now, now + end - ctx.currentTime * 1000),
              );
            m._fvad_reset(v);
            m._fvad_set_sample_rate(v, 16000);
            let voiced = 0;
            for (let i = 0; i < 40000; i += 320) {
              m.HEAP16.set(pcm.subarray(i, i + 320), ptr / 2);
              if (m._fvad_process(v, ptr, 320) === 1) voiced++;
            }
            if (
              voiced < 20 ||
              pending ||
              socket.bufferedAmount ||
              now - ready >= 1000 ||
              socket.readyState !== 1
            ) {
              s.skipped++;

              diag.lastReason = voiced < 20 ? "vad" : "backpressure";
              set(voiced < 20 ? "Menunggu suara" : "Analisis tertunda");
              return;
            }
            pending = {
              seq,
              ready,
              sent: performance.now(),
              phase: page,
              question,
              turn_id,
              status: "pending",
            };
            timer = window.setTimeout(() => {
              if (pending) {
                pending.status = "timeout";
                pending = undefined;
                diag.failures.push("response");
                close();
                set("Analisis terputus");
              }
            }, 5000);
            try {
              socket.send(
                JSON.stringify({
                  session_id: s.session_id,
                  turn_id,
                  seq,
                  record_start_ms: ready - 2500,
                  chunk_ready_ms: ready,
                  student_speaking: true,
                  speech_ok: true,
                }),
              );
              socket.send(pcm);
            } catch {
              fail();
              return;
            }
            s.requests.push(pending);
            lastActivity = performance.now();
            diag.sent++;
          };
          node.connect(work).connect(ctx.destination);
        } catch {
          fail();
        }
      };
      socket.onmessage = (e) => {
        const received = performance.now(),
          r = pending;
        if (dead || !r || r.received !== undefined) return;
        let d;
        try {
          d = JSON.parse(e.data);
        } catch {
          return fail();
        }
        if (
          d?.session_id !== s.session_id ||
          d.turn_id !== turn_id ||
          d.seq !== r.seq
        )
          return;
        diag.replies++;
        r.received = received;
        clearTimeout(timer);
        const p = d.probabilities;
        if (
          d.status !== "ok" ||
          Math.abs(labels.reduce((v, k) => v + p?.[k], 0) - 1) > 1e-5 ||
          !labels.every(
            (k) => Number.isFinite(p?.[k]) && p[k] >= 0 && p[k] <= 1,
          )
        ) {
          pending = undefined;
          r.status =
            d.status === "ok"
              ? "invalid_scores"
              : String(d.status).slice(0, 40);
          s.skipped++;
          diag.lastReason = r.status;
          set(
            d.status === "inference_failed"
              ? "Inferensi HuBERT gagal"
              : d.status === "model_unavailable"
                ? "Checkpoint HuBERT belum dimuat"
                : d.status === "busy"
                  ? "HuBERT sibuk"
                  : "Sinyal belum bisa dinilai",
          );
          return;
        }
        r.raw = p;
        const label = labels.reduce((a, b) => (p[b] > p[a] ? b : a));
        requestAnimationFrame(() => {
          if (dead || !s) return;
          pending = undefined;
          const applied = performance.now();
          if (applied - r.ready >= 1000) {
            r.status = "late";
            s.skipped++;
            diag.lastReason = "late";
            set("Hasil terlambat");
            return;
          }
          r.status = "applied";
          const decision = filter(r.seq, p);
          const hint =
            hints &&
            shouldHint(decision.streak, page, question, applied, s.reminders);
          if (hint) {
            s.reminders.push({ at: applied, phase: page, question });
            until = applied + 6000;
          }
          set(
            applied < until
              ? "Tarik napas dulu. Sidang ini nggak pakai sistem kebut semalam."
              : "HuBERT · prediksi " +
                  {
                    anger: "marah",
                    sadness: "sedih",
                    happiness: "senang",
                    uncertain: "belum pasti",
                  }[decision.stable],
          );
          s.rows.push({
            seq: r.seq,
            ready: r.ready,
            sent: r.sent,
            ...decision,
            turn_id,
            phase: page,
            question: page === "jawab" ? q + 1 : null,
            probabilities: p,
            label,
            received,
            applied,
            server_ms: d.server_ms,
            feature_ms: d.feature_ms,
            inference_ms: d.inference_ms,
            hint,
          });
        });
      };
    }
    set("Menghubungkan…");
    open().catch(fail);
    return () => close();
  }, [input, on, active, page, q, retry, hints]);
  return {
    stats,
    reset: () => {
      stats.current = newStats();
    },
    control: (
      <>
        {(page === "mic" || active) && (
          <label>
            <input
              type="checkbox"
              checked={on}
              onChange={(e) => enable(e.target.checked)}
            />{" "}
            Analisis suara lokal
          </label>
        )}
        {on && (active || page === "mic") && input && (
          <span>
            {status}{" "}
            {[
              "Analisis terputus",
              "Checkpoint HuBERT belum dimuat",
              "Konfigurasi HuBERT tidak cocok",
            ].includes(status) && (
              <button onClick={() => reconnect((x) => x + 1)}>
                Sambungkan lagi
              </button>
            )}
          </span>
        )}
      </>
    ),
  };
}
export function SerReport({ data }: { data?: Stats }) {
  if (!data)
    return (
      <p>
        Log lokal tidak tersedia. Unduh JSON segera setelah latihan, sebelum
        memuat ulang halaman.
      </p>
    );
  const missing = data.requests?.filter((r) => r.received === undefined).length;
  const download = (
    <>
      {" "}
      {missing !== undefined && (
        <p>
          {data.diagnostics.replies} dari {data.diagnostics.sent} respons
          diterima · {missing} tanpa balasan sebelum koneksi ditutup
        </p>
      )}
      <button
        type="button"
        onClick={() => {
          const url = URL.createObjectURL(
            new Blob([JSON.stringify(data, null, 2)], {
              type: "application/json",
            }),
          );
          const a = document.createElement("a");
          a.href = url;
          a.download = "oratio-ser.json";
          document.body.append(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 60000);
        }}
      >
        Unduh log JSON tanpa audio
      </button>
    </>
  );
  if (!data.rows.length) {
    const d = data.diagnostics;
    const reason = !d
      ? "Data diagnostik tidak tersedia."
      : !d.mic
        ? "Mikrofon tidak aktif saat latihan."
        : !d.attempts
          ? "Analisis suara lokal belum diaktifkan. Centang opsi itu setelah mengaktifkan mikrofon."
          : d.lastReason?.includes("HuBERT")
            ? d.lastReason
            : d.lastReason === "vad"
              ? "Suara belum cukup jelas. Coba bicara lebih dekat ke mikrofon."
              : d.lastReason === "late"
                ? "Respons melewati batas satu detik."
                : !d.connections
                  ? d.failures.includes("audio")
                    ? "Pemrosesan audio di browser gagal dimulai."
                    : "Sambungan belum terbentuk. Cek backend di port 8000 dan buka aplikasi lewat localhost:5173."
                  : !d.windows
                    ? "Belum ada potongan audio lengkap. Coba bicara selama 10 detik tanpa jeda sesi."
                    : !d.replies
                      ? "Belum ada respons yang cocok dari backend."
                      : "Lihat alasan penolakan di log JSON.";
    return (
      <>
        <p>Belum ada prediksi. {reason}</p>
        {d && (
          <p>
            {d.windows} jendela audio · {d.sent} dikirim · {d.replies} respons
          </p>
        )}
        {download}
      </>
    );
  }
  const rows = data.rows,
    ms = rows.map((x) => x.applied - x.ready).sort((a, b) => a - b);
  const p95 = ms[Math.ceil(ms.length * 0.95) - 1];
  return (
    <>
      <p>
        {rows.length} jendela suara · {data.skipped} dilewati ·{" "}
        {rows.filter((x) => x.hint).length} pengingat
      </p>
      <p>
        Prediksi mentah ·{" "}
        {labels
          .map(
            (k, i) =>
              ["Marah", "Senang", "Sedih"][i] +
              " " +
              (
                (100 * rows.filter((x) => x.label === k).length) /
                rows.length
              ).toFixed(1) +
              "%",
          )
          .join(" · ")}
      </p>
      <p>
        {data.settings && (
          <>
            Setelah stabilisasi ·{" "}
            {["anger", "happiness", "sadness", "uncertain"]
              .map(
                (k, i) =>
                  ["Marah", "Senang", "Sedih", "Belum pasti"][i] +
                  " " +
                  rows.filter((x) => x.stable === k).length,
              )
              .join(" · ")}
            <br />
          </>
        )}
        Estimasi p95 untuk hasil yang ditampilkan saja, dari audio siap{" "}
        {Math.round(p95)} ms dan dari awal jendela {Math.round(p95 + 2500)} ms.
        Prediksi model tidak menentukan kondisi emosimu atau kualitas jawaban.
      </p>
      {download}
    </>
  );
}
