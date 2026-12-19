import { useEffect, useState } from "react";
import { route, livePages } from "./flow";
export function usePage() {
  const [page, set] = useState(() => route(location.hash));
  const live = livePages.includes(page);
  useEffect(() => {
    const move = () => {
      if (live) {
        history.replaceState(null, "", "#sidang");
        return;
      }
      window.speechSynthesis?.cancel();
      set(route(location.hash));
    };
    window.addEventListener("hashchange", move);
    return () => window.removeEventListener("hashchange", move);
  }, [live]);
  function go(to: string) {
    window.speechSynthesis?.cancel();
    const next = livePages.includes(to)
      ? "sidang"
      : to === "laporan"
        ? "riwayat"
        : to;
    if (location.hash !== "#" + next)
      history[live ? "replaceState" : "pushState"](null, "", "#" + next);
    set(to);
    const room = ["jawab", "review", "pilih"];
    if (![...room, "tanya"].includes(page) || !room.includes(to))
      window.scrollTo(0, 0);
  }
  return { p: page, go, live };
}
