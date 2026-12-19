import { useLayoutEffect, useRef, useState } from "react";
import { qs } from "../session/report";
function mainClip(question: string, index: number) {
  const normal = qs.indexOf(question);
  if (normal >= 0) return normal + 1;
  if (question.includes("latensi")) return 7;
  if (question.includes("akurasi")) return 8;
  if (question.includes("kecemasan")) return 9;
  return index + 4;
}
export function useExaminerVoice(
  page: string,
  question: string,
  index: number,
  follow: number | undefined,
  onDone: () => void,
) {
  const [speaking, show] = useState(false);
  const [error, warn] = useState("");
  const player = useRef<HTMLAudioElement | null>(null);
  const timer = useRef<number>(0);
  const done = useRef(onDone);
  const generation = useRef(0);
  useLayoutEffect(() => {
    done.current = onDone;
  });
  function stop() {
    generation.current++;
    clearTimeout(timer.current);
    const audio = player.current;
    if (audio) {
      audio.onended = null;
      audio.onplaying = null;
      audio.pause();
    }
    show(false);
  }
  function play(id: number, advance = false) {
    stop();
    warn("");
    const token = generation.current;
    const audio = player.current ?? (player.current = new Audio());
    audio.src = "/budi/" + id + ".mp3";
    audio.onplaying = () => {
      if (generation.current === token) show(true);
    };
    audio.onended = () => {
      if (generation.current !== token) return;
      show(false);
      if (advance)
        timer.current = window.setTimeout(() => {
          if (generation.current === token) done.current();
        }, 300);
    };
    void audio.play().catch(() => {
      if (generation.current === token) {
        show(false);
        warn("Suara belum diputar. Tekan Ulangi atau lanjutkan dengan teks.");
      }
    });
  }
  const clip =
    page === "undang"
      ? 17
      : page === "tutup"
        ? 14
        : (follow ?? mainClip(question, index));
  useLayoutEffect(() => {
    warn("");
    if (["tanya", "undang", "tutup"].includes(page)) play(clip, true);
    if (page === "review")
      timer.current = window.setTimeout(() => play(16), 250);
    return stop;
  }, [page, clip, question]);
  return {
    speaking,
    error,
    stop,
    repeat: () => play(clip, true),
    preview: () => play(15),
  };
}
