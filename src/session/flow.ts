export const fresh = { answers: [] as number[], q: 0, time: 0 };
export type Action =
  | { type: "reset" | "tick" }
  | { type: "advance"; duration: number; count?: number };
export function reduceSession(s: typeof fresh, a: Action) {
  switch (a.type) {
    case "reset":
      return fresh;
    case "tick":
      return { ...s, time: s.time + 1 };
    case "advance":
      return s.q >= (a.count ?? 3) - 1
        ? s
        : { ...s, q: s.q + 1, answers: [...s.answers, a.duration] };
  }
}
export const livePages = [
  "undang",
  "simpulan",
  "tutup",
  "selesai",
  "slide",
  "pilih",
  "review",
  "tanya",
  "jawab",
  "jeda",
  "akhiri",
  "bantu",
];
export function route(hash: string) {
  const name = hash.slice(1);
  return ["masuk", "daftar", "riwayat", "beranda", "siap", "mic"].includes(name)
    ? name
    : "awal";
}
