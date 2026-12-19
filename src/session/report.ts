export interface Session {
  endReason?: string;
  conclusion?: number;
  followups?: Record<number, import("../ui/useDialogue").Follow>;
  plan?: import("./manuscript").Prompt[];
  ser?: ReturnType<typeof import("./ser").newStats>;
  id: string;
  title: string;
  time: number;
  talk: number;
  a: number[];
  seen: number[];
  begun: number[];
  notes: string[];
  n: number[];
}
export function statusOf(
  rep: Pick<Session, "a" | "seen" | "begun">,
  i: number,
) {
  const duration = rep.a[i];
  if (duration != null) return duration < 0 ? "Dilewati" : clock(duration);
  if (rep.begun.includes(i)) return "Belum tuntas";
  return rep.seen.includes(i) ? "Belum dijawab" : "Belum ditanyakan";
}
export const qs = [
  "Mengapa Anda memilih metode ini?",
  "Apa batasan utama penelitian Anda?",
  "Bagaimana Anda menguji hasilnya?",
];
export const tips = [
  "Sebutkan satu masalah, lalu jelaskan kenapa metode ini cocok untuk mengatasinya.",
  "Pilih satu batasan data dan jelaskan pengaruhnya pada kesimpulan.",
  "Sebutkan pembanding, metrik, dan satu contoh hasil yang ingin diuji.",
];
export const clock = (n: number) =>
  [Math.floor(n / 60), n % 60].map((i) => String(i).padStart(2, "0")).join(":");
