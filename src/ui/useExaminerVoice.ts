import { useEffect, useLayoutEffect, useRef, useState } from "react";

export function useExaminerVoice(
  page: string,
  question: string,
  enabled: boolean,
) {
  const synth = window.speechSynthesis;
  const [voices, list] = useState<SpeechSynthesisVoice[]>([]);
  const [choice, select] = useState("");
  const [speaking, show] = useState(false);
  const [error, warn] = useState("");
  const current = useRef<SpeechSynthesisUtterance | null>(null);
  useEffect(() => {
    if (!synth) return;
    const refresh = () =>
      list(synth.getVoices().filter((v) => /^id([-_]|$)/i.test(v.lang)));
    refresh();
    synth.addEventListener("voiceschanged", refresh);
    return () => synth.removeEventListener("voiceschanged", refresh);
  }, [synth]);
  const voice =
    voices.find((v) => v.voiceURI === choice) ??
    voices.find((v) => /ardi|andika/i.test(v.name)) ??
    voices.find((v) => v.localService) ??
    voices[0];
  function stop() {
    if (current.current) {
      current.current = null;
      synth?.cancel();
    }
    show(false);
  }
  function speak(text: string) {
    stop();
    warn("");
    if (!synth || !window.SpeechSynthesisUtterance) {
      warn("Pembaca suara tidak tersedia di browser ini.");
      return;
    }
    const line = new SpeechSynthesisUtterance(text);
    current.current = line;
    line.lang = "id-ID";
    if (voice) line.voice = voice;
    line.rate = 0.9;
    line.pitch = 0.86;
    line.onstart = () => {
      if (current.current === line) show(true);
    };
    line.onend = () => {
      if (current.current === line) {
        current.current = null;
        show(false);
      }
    };
    line.onerror = () => {
      if (current.current === line) {
        current.current = null;
        show(false);
        warn("Suara gagal diputar. Coba lagi atau baca teks di layar.");
      }
    };
    try {
      synth.speak(line);
    } catch {
      stop();
      warn("Suara tidak tersedia.");
    }
  }
  // Cancel synchronously before the microphone effect enables the student track.
  useLayoutEffect(() => {
    warn("");
    return stop;
  }, [page, question, enabled, choice]);
  useEffect(() => {
    if (page === "tanya" && enabled) speak("Saudara, " + question);
  }, [page, question, enabled]);
  return { voices, voice, select, speaking, error, speak, stop };
}
