import { useLayoutEffect, useRef, useState } from "react";
import wasm from "@echogarden/fvad-wasm/fvad.wasm?url";
const labels = ["anger", "happiness", "sadness"] as const;
export function newStats() {
  return {
    session_id: crypto.randomUUID(),
    skipped: 0,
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
    lastHint: -30000,
    rows: [] as {
      turn_id: string;
      seq: number;
      label: (typeof labels)[number];
      ready: number;
      sent: number;
      received: number;
      applied: number;
      server_ms: number;
      feature_ms: number;
      inference_ms: number;
      hint: boolean;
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
  const [on, enable] = useState(false),
    [status, set] = useState(""),
    [retry, reconnect] = useState(0);
  const stats = useRef<Stats | null>(null);
  const active = page === "slide" || page === "jawab" || page === "simpulan";
  useLayoutEffect(() => {
    set("");
    if (!input) enable(false);
    const s = stats.current;
    if (active && input && s) s.diagnostics.mic = true;
    if (!on || !active || !input || !s) return;
    const diag = s.diagnostics;
    diag.attempts++;
    let stage = "audio";
    const { ctx, node } = input;
    const turn_id = crypto.randomUUID();
    let dead = false,
      ws: WebSocket | undefined,
      work: AudioWorkletNode | undefined,
      free = () => {};
    let pending: { seq: number; ready: number; sent: number } | undefined,
      streak = 0,
      until = 0;
    let timer = window.setTimeout(fail, 8000);
    function close() {
      if (dead) return;
      dead = true;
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
      close();
      set("Analisis terputus");
    }
    async function open() {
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
      socket.onclose = socket.onerror = fail;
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
              streak = 0;
              diag.lastReason = voiced < 20 ? "vad" : "backpressure";
              set(voiced < 20 ? "Menunggu suara" : "Analisis tertunda");
              return;
            }
            pending = { seq, ready, sent: performance.now() };
            timer = window.setTimeout(fail, 5000);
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
        if (dead || !r) return;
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
        pending = undefined;
        clearTimeout(timer);
        const p = d.probabilities;
        if (
          d.status !== "ok" ||
          !labels.every(
            (k) => Number.isFinite(p?.[k]) && p[k] >= 0 && p[k] <= 1,
          )
        ) {
          streak = 0;
          s.skipped++;
          diag.lastReason = String(d.status).slice(0, 40);
          set("Sinyal belum bisa dinilai");
          return;
        }
        const label = labels.reduce((a, b) => (p[b] > p[a] ? b : a));
        requestAnimationFrame(() => {
          if (dead || !s) return;
          const applied = performance.now();
          if (applied - r.ready >= 1000) {
            streak = 0;
            s.skipped++;
            diag.lastReason = "late";
            set("Hasil terlambat");
            return;
          }
          streak = p.anger + p.sadness >= 0.8 ? streak + 1 : 0;
          const hint = hints && streak >= 3 && applied - s.lastHint >= 30000;
          if (hint) {
            s.lastHint = applied;
            until = applied + 6000;
            streak = 0;
          }
          set(
            applied < until
              ? "Tarik napas dulu. Sidang ini nggak pakai sistem kebut semalam."
              : "Analisis aktif · " +
                  { anger: "marah", sadness: "sedih", happiness: "senang" }[
                    label
                  ],
          );
          s.rows.push({
            ...r,
            turn_id,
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
    return close;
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
        {on && active && input && (
          <span>
            {status}{" "}
            {status === "Analisis terputus" && (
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
  const download = (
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
  );
  if (!data.rows.length) {
    const d = data.diagnostics;
    const reason = !d
      ? "Data diagnostik tidak tersedia."
      : !d.mic
        ? "Mikrofon tidak aktif saat latihan."
        : !d.attempts
          ? "Analisis suara lokal belum diaktifkan. Centang opsi itu setelah mengaktifkan mikrofon."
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
        Estimasi p95 untuk hasil yang ditampilkan saja, dari audio siap{" "}
        {Math.round(p95)} ms dan dari awal jendela {Math.round(p95 + 2500)} ms.
        Prediksi model tidak menentukan kondisi emosimu atau kualitas jawaban.
      </p>
      {download}
    </>
  );
}
