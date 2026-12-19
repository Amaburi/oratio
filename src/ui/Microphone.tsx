import { useRef, useEffect, useState } from "react";
type Input = { stream: MediaStream; ctx: AudioContext; node: AnalyserNode };
export function useInput(page: string, live: boolean) {
  const [input, set] = useState<Input | null>(null);
  const [error, fail] = useState("");
  const [waiting, wait] = useState(false);
  const token = useRef(0);
  const current = useRef<Input | null>(null);
  const enabled = ["mic", "slide", "jawab", "simpulan"].includes(page);
  function release() {
    token.current++;
    current.current?.stream.getTracks().forEach((t) => t.stop());
    void current.current?.ctx.close();
    current.current = null;
  }
  function stop() {
    release();
    set(null);
    wait(false);
    fail("");
  }
  useEffect(() => {
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      release();
    };
  }, []);
  useEffect(() => {
    if (page === "tutup" || page === "selesai" || (!live && page !== "mic")) {
      stop();
      return;
    }
    input?.stream.getTracks().forEach((t) => (t.enabled = enabled));
  }, [page, input]);
  async function start() {
    stop();
    if (!navigator.mediaDevices?.getUserMedia) {
      fail(
        "Gunakan HTTPS atau localhost dan peramban yang mendukung mikrofon.",
      );
      return;
    }
    const id = token.current;
    wait(true);
    let ctx: AudioContext | undefined, stream: MediaStream | undefined;
    try {
      ctx = new AudioContext({ sampleRate: 16000 });
      await ctx.resume();
      if (id !== token.current) {
        void ctx.close();
        return;
      }
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (id !== token.current) {
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
        return;
      }
      const node = ctx.createAnalyser();
      node.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(node);
      stream.getAudioTracks()[0].onended = () => {
        if (id === token.current) {
          stop();
          fail("Mikrofon terputus. Sambungkan lalu coba lagi.");
        }
      };
      current.current = { ctx, stream, node };
      set(current.current);
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close();
      if (id === token.current)
        fail(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "Izin ditolak. Izinkan mikrofon di pengaturan situs."
            : "Mikrofon tidak tersedia. Periksa perangkat.",
        );
    } finally {
      if (id === token.current) wait(false);
    }
  }
  return { input, error, waiting, start, stop };
}
export function Meter({ node }: { node: AnalyserNode }) {
  const [level, set] = useState(0);
  useEffect(() => {
    const data = new Float32Array(node.fftSize);
    const id = setInterval(() => {
      node.getFloatTimeDomainData(data);
      set(
        Math.min(
          100,
          Math.round(
            500 * Math.sqrt(data.reduce((s, n) => s + n * n, 0) / data.length),
          ),
        ),
      );
    }, 90);
    return () => clearInterval(id);
  }, [node]);
  return (
    <div className="meter">
      <meter aria-label="Level mikrofon" max={100} value={level} />
      {level > 1 ? "Sinyal terdeteksi" : "Mikrofon aktif · Sinyal rendah"}
    </div>
  );
}
