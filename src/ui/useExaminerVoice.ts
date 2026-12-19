import { qs } from "../session/report";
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
  const clip = useRef<HTMLAudioElement | null>(null);
  const timer = useRef<number>(0);
  const [local, setLocal] = useState(false);
  function stop() {
    clearTimeout(timer.current);
    const audio = clip.current;
    clip.current = null;
    audio?.pause();
    if (current.current) {
      current.current = null;
      synth?.cancel();
    }
    show(false);
  }
  function playLocal() {
    stop();
    warn("");
    const index = page === "tanya" ? qs.indexOf(question) + 1 : 0;
    if (page === "tanya" && !index) {
      warn("Audio belum tersedia untuk pertanyaan ini.");
      return;
    }
    const audio = new Audio("/voice/" + index + ".mp3");
    clip.current = audio;
    audio.onplaying = () => {
      if (clip.current === audio) show(true);
    };
    audio.onended = () => {
      if (clip.current === audio) stop();
    };
    void audio.play().catch(() => {
      if (clip.current === audio) {
        stop();
        warn(
          "Audio belum bisa diputar. Tekan Putar audio lokal dan cek volume tab.",
        );
      }
    });
  }
  function speak(text: string) {
    stop();
    warn("");
    if (page === "tanya" && !qs.includes(question) && !voice?.localService) {
      warn(
        "Pertanyaan naskah tersedia dalam teks. Untuk suara, pilih suara Indonesia di perangkat.",
      );
      return;
    }
    if (
      (local && (page !== "tanya" || qs.includes(question))) ||
      !voice ||
      !synth ||
      !window.SpeechSynthesisUtterance
    ) {
      playLocal();
      return;
    }
    if (synth.paused) synth.resume();
    const line = new SpeechSynthesisUtterance(text);
    current.current = line;
    line.lang = "id-ID";
    if (voice) line.voice = voice;
    line.rate = 0.9;
    line.pitch = 0.86;
    line.onstart = () => {
      if (current.current === line) {
        clearTimeout(timer.current);
        show(true);
      }
    };
    line.onend = () => {
      if (current.current === line) {
        current.current = null;
        show(false);
      }
    };
    const fallback = () => {
      if (current.current === line) playLocal();
    };
    line.onerror = fallback;
    timer.current = window.setTimeout(fallback, 3000);
    try {
      synth.speak(line);
    } catch {
      fallback();
    }
  }
  function useLocal() {
    setLocal(true);
    playLocal();
  }
  // Cancel synchronously before the microphone effect enables the student track.
  useLayoutEffect(() => {
    warn("");
    return stop;
  }, [page, question, enabled, choice]);
  useEffect(() => {
    if (page === "tanya" && enabled) speak("Saudara, " + question);
  }, [page, question, enabled]);
  return {
    voices,
    voice,
    local,
    useLocal,
    select: (id: string) => {
      setLocal(id === "local");
      select(id);
    },
    speaking,
    error,
    speak,
    stop,
  };
}
