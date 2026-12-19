import { useDialogue } from "./useDialogue";
import { standard, useManuscript, Evidence } from "./Manuscript";
import { ExaminerRoom } from "./ExaminerRoom";
import { useExaminerVoice } from "./useExaminerVoice";
import { useSer, SerReport } from "../session/ser";
import { useDeck, Sheet } from "./Deck";
import { useInput, Meter } from "./Microphone";
import "./arif.css";
import "./rani.css";
import React, { useState, useEffect } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Pause,
  Volume2,
  Maximize2,
  Minimize2,
  History,
  MoveUpRight,
  BookOpen,
  MessageCircle,
  Printer,
} from "lucide-react";
import "./room.css";
import { clock, statusOf, type Session } from "../session/report";
import { Account } from "./Account";
import { db, persist } from "../session/cloud";
import { reduceSession, fresh } from "../session/flow";
import { usePage } from "../session/router";
import { useReducer } from "react";
import { face } from "./Examiner";
export const OratioLatihanLengkap = ({
  owner,
  initial,
}: {
  owner: string | null;
  initial: Session[];
}) => {
  const { p, live, go } = usePage();
  const [{ q, answers, time }, dispatch] = useReducer(reduceSession, fresh);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [seen, Seen] = useState<number[]>([]),
    [begun, Begun] = useState<number[]>([]),
    [talk, Talk] = useState(0);
  const [guest, G] = useState(!owner),
    [title, T] = useState("Pengenalan emosi dari sinyal suara"),
    [mins, M] = useState(10),
    [deck, D] = useState(true),
    [hint, H] = useState(true),
    [sound, S] = useState(false),
    [slide, L] = useState(0),
    [wide, W] = useState(false),
    [sesi, B] = useState<Session[]>(initial),
    [idx, J] = useState(0),
    [prior, F] = useState(""),
    [resume, R] = useState(""),
    [start, K] = useState(0),
    [nudges, N] = useState<number[]>([]);
  const pdf = useDeck();
  const thesis = useManuscript();
  const [plan, freeze] = useState(standard);
  const audio = useInput(p, live);
  const dialogue = useDialogue(p, audio.input, q);
  const question = dialogue.follow?.question ?? plan[q].question;
  const ser = useSer(audio.input, p, q, hint);
  useEffect(() => {
    if (!live && !["siap", "mic"].includes(p)) {
      pdf.select(null);
      thesis.clear();
      freeze(standard);
    }
  }, [p]);
  const control = (
    <div className="controls">
      {audio.error && <span role="alert">{audio.error}</span>}
      {audio.input ? (
        <>
          <Meter node={audio.input.node} />
          {ser.control}
          <button onClick={audio.stop}>Matikan mikrofon</button>
        </>
      ) : audio.waiting ? (
        <button onClick={audio.stop}>Batalkan permintaan izin</button>
      ) : (
        <button onClick={audio.start}>
          {audio.error ? "Coba lagi" : "Aktifkan mikrofon"}
        </button>
      )}
    </div>
  );
  const dark = live || p === "awal";
  useEffect(() => setNotice(""), [p, idx]);
  const examiner = useExaminerVoice(p, question, sound);
  useEffect(() => {
    if (!["slide", "jawab"].includes(p)) return;
    let id = setInterval(() => dispatch({ type: "tick" }), 1000);
    return () => clearInterval(id);
  }, [p]);
  useEffect(() => {
    if (p === "slide" && time >= mins * 60) go("tanya");
  }, [time, p]);
  const begin = () => {
    dialogue.reset();
    freeze(thesis.plan);
    ser.reset();
    Seen([]);
    Begun([]);
    Talk(0);
    dispatch({ type: "reset" });
    N([]);
    L(0);
    W(false);
    go("slide");
  };
  useEffect(() => {
    if (p === "tanya") {
      if (!seen.length) Talk(time);
      Seen((a) => (a.includes(q) ? a : [...a, q]));
    }
  }, [p, q]);
  const save = (a: number[], followups = dialogue.history) => {
    B([
      {
        id: crypto.randomUUID(),
        plan,
        followups,
        ser: ser.stats.current ?? undefined,
        title,
        time,
        a,
        n: nudges,
        seen,
        begun,
        talk: seen.length ? talk : time,
        notes: ["", "", ""],
      },
      ...sesi,
    ]);
    J(0);
    go("laporan");
  };
  const next = (v: number) => {
    const total =
      dialogue.duration === null ? v : dialogue.duration + Math.max(0, v);
    const followups = dialogue.finish(v);
    let a = [...answers, total];

    if (q === 2) save(a, followups);
    else {
      dispatch({ type: "advance", duration: total });
      go("tanya");
    }
  };
  const btn = (label: string, fn: () => void) => (
    <button className="primary" onClick={fn}>
      {label}
      <ArrowRight size={18} />
    </button>
  );
  const back = (to: string) => (
    <button onClick={() => go(to)}>
      <ArrowLeft size={16} />
      Kembali
    </button>
  );
  const history = (
    <>
      {sesi.length === 0 ? (
        <p>Belum ada sesi. Setelah latihan, ringkasanmu akan muncul di sini.</p>
      ) : (
        sesi.map((s, i) => (
          <button
            className="item"
            key={i}
            onClick={() => {
              J(i);
              go("laporan");
            }}
          >
            <small>SESI {sesi.length - i}</small>
            <b>{s.title}</b>
            {clock(s.time)}
            <MoveUpRight size={17} />
          </button>
        ))
      )}
    </>
  );
  const rep = sesi[idx],
    slides = [
      title,
      "Masalah penelitian",
      "Metode dan data",
      "Hasil dan batasan",
    ],
    pause = () => {
      R(p);
      go("jeda");
    };
  return (
    <div
      className={
        "ot " +
        (dark ? "dark " : "") +
        (p === "awal" || p === "tanya" || p === "jawab" ? "hall " : "") +
        p
      }
    >
      <header>
        <button
          className="logo"
          onClick={() =>
            live
              ? p === "jeda" || p === "akhiri"
                ? go(resume)
                : pause()
              : go("awal")
          }
        >
          <MessageCircle />
          Oratio
        </button>
        {live ? (
          <>
            <span>
              {p === "slide" ? "Presentasi" : "Ruang sidang"} · {clock(time)}
            </span>
            {["jeda", "akhiri"].includes(p) ? (
              <button onClick={() => go(resume)}>Lanjutkan</button>
            ) : (
              <button onClick={pause}>
                <Pause size={16} />
                Jeda
              </button>
            )}
          </>
        ) : p === "awal" ? (
          <>
            <button onClick={() => go("masuk")}>Masuk</button>
            <button className="outline" onClick={() => go("daftar")}>
              Daftar
            </button>
          </>
        ) : (
          <>
            <button onClick={() => go("beranda")}>Beranda</button>
            <button onClick={() => go("riwayat")}>
              <History size={17} />
              Riwayat
            </button>
          </>
        )}
      </header>
      {p === "awal" ? (
        <>
          <main>
            <small>Simulasi sidang skripsi</small>
            <h1>
              Latihan
              <br />
              <em>sidang.</em>
            </h1>
            <p>
              Latih presentasimu, hadapi pertanyaan penguji, lalu tinjau kembali
              jawabanmu.
            </p>
            {owner
              ? btn("Ke beranda", () => go("beranda"))
              : btn("Coba sebagai tamu", () => {
                  if (!guest) B([]);
                  G(true);
                  go("beranda");
                })}
          </main>
          <footer>
            <BookOpen /> Presentasi <i /> Tanya jawab <i /> Laporan
          </footer>
        </>
      ) : p === "masuk" || p === "daftar" ? (
        <main className="short">
          {back("awal")}
          <h1>{p === "masuk" ? "Selamat datang" : "Buat akun"}</h1>
          {owner ? (
            btn("Ke beranda", () => go("beranda"))
          ) : (
            <Account
              register={p === "daftar"}
              demo={() => {
                if (guest) B([]);
                G(false);
                go("beranda");
              }}
            />
          )}
          <button onClick={() => go(p === "masuk" ? "daftar" : "masuk")}>
            {p === "masuk" ? "Daftar akun" : "Sudah punya akun? Masuk"}
          </button>
        </main>
      ) : p === "beranda" ? (
        <main>
          <small>
            {owner
              ? "Akun pribadi"
              : guest
                ? "Ruang tamu"
                : "Akun demo · Arsyad"}
          </small>
          <h1>{sesi.length ? "Lanjut latihan?" : "Siap untuk sidang?"}</h1>
          <div className="split">
            <section>
              <h2>{title}</h2>
              <p>{mins} menit presentasi · 3 pertanyaan</p>
              {btn("Siapkan latihan", () => go("siap"))}
            </section>
            <aside>
              {face(false, 0)}
              <div>
                <small>Catatan Pak Arif</small>
                <h3>“Apa alasan terkuat di balik pilihan metodemu?”</h3>
              </div>
            </aside>
          </div>
          <h2>Latihan terakhir</h2>
          {history}
        </main>
      ) : p === "riwayat" ? (
        <main>
          {back("beranda")}
          <h1>Riwayat latihan</h1>
          <p>
            Selama pratinjau ini · {sesi.length} sesi ·{" "}
            {clock(sesi.reduce((a, s) => a + s.time, 0))}
          </p>
          {history}
        </main>
      ) : p === "siap" ? (
        <main className="short">
          {back("beranda")}
          <small>Persiapan · 01 / 02</small>
          <h1>Atur sidangmu</h1>
          <label>
            Judul skripsi
            <input value={title} onChange={(e) => T(e.target.value)} />
          </label>
          <label>
            Durasi presentasi
            <select value={mins} onChange={(e) => M(+e.target.value)}>
              {[3, 10, 15].map((n) => (
                <option key={n} value={n}>
                  {n} menit
                </option>
              ))}
            </select>
          </label>
          <label>
            PDF presentasi (opsional)
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  pdf.select(file);
                  e.target.value = "";
                }
              }}
            />
          </label>
          <p>PDF hanya dibaca di perangkat ini.</p>
          {pdf.file ? (
            <>
              <strong>{pdf.file.name}</strong>
              {pdf.doc ? (
                <Sheet doc={pdf.doc} index={0} />
              ) : (
                <p role="status">{pdf.error || "Membuka PDF…"}</p>
              )}
              <button onClick={() => pdf.select(null)}>Lepas PDF</button>
            </>
          ) : (
            <label>
              <input type="checkbox" checked={deck} onChange={() => D(!deck)} />{" "}
              Gunakan empat slide contoh
            </label>
          )}
          {thesis.ui}
          <label>
            <input
              type="checkbox"
              checked={dialogue.enabled}
              onChange={(e) => dialogue.enable(e.target.checked)}
            />{" "}
            Tanya jawab dinamis · lokal
          </label>
          {dialogue.enabled && (
            <p>
              Setelah setiap jawaban utama, maksimal dua menit audio dikirim ke
              Whisper di komputer ini. Periksa atau ketik transkrip sebelum
              mengirimnya bersama judul, pertanyaan dan kutipan ke Ollama lokal.
              Satu pertanyaan lanjutan per jawaban. Transkrip tidak masuk
              laporan. Pertanyaan lanjutan hanya tersedia di sesi lokal.
            </p>
          )}
          <label>
            <input type="checkbox" checked={hint} onChange={() => H(!hint)} />{" "}
            Aktifkan bantuan humor
          </label>
          <label>
            <input type="checkbox" checked={sound} onChange={() => S(!sound)} />{" "}
            Bacakan pertanyaan Pak Arif
          </label>
          {sound && (
            <div>
              {examiner.voices.length ? (
                <label>
                  Suara bahasa Indonesia
                  <select
                    value={examiner.local ? "local" : examiner.voice?.voiceURI}
                    onChange={(e) => examiner.select(e.target.value)}
                  >
                    <option value="local">Audio lokal Oratio</option>
                    {examiner.voices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name}
                        {v.localService ? " · perangkat" : " · daring"}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p>Contoh dan pertanyaan menggunakan audio lokal Oratio.</p>
              )}
              <button
                onClick={() =>
                  examiner.speaking
                    ? examiner.stop()
                    : examiner.speak(
                        "Baik, Saudara. Silakan mulai presentasi Anda. Jelaskan kontribusi utama penelitian ini.",
                      )
                }
              >
                {examiner.speaking ? "Hentikan contoh" : "Dengarkan contoh"}
              </button>
              <button onClick={examiner.useLocal}>Putar audio lokal</button>
              <p role="status">{examiner.error}</p>
            </div>
          )}
          {thesis.busy || (pdf.file && !pdf.doc)
            ? null
            : title.trim()
              ? btn("Periksa mikrofon", () => {
                  go("mic");
                })
              : "Isi judul dulu."}
        </main>
      ) : p === "mic" ? (
        <main className="short">
          {back("siap")}
          <small>Persiapan · 02 / 02</small>
          <h1>Cek mikrofon</h1>
          <p>
            Ucapkan judul skripsimu untuk mengecek level suara. Audio diproses
            lokal saat pengecekan. Jika analisis diaktifkan, potongan suara
            dikirim ke server di komputer ini selama presentasi dan jawaban.
            Mikrofon dibisukan saat jeda dan giliran penguji.
          </p>
          {control}
          {audio.input
            ? btn("Mulai presentasi", begin)
            : btn("Lanjut tanpa mikrofon", () => {
                audio.stop();
                begin();
              })}
        </main>
      ) : p === "slide" ? (
        <main>
          <div className={"stage " + (wide ? "wide" : "")}>
            {pdf.doc ? (
              <Sheet key={slide} doc={pdf.doc} index={slide} />
            ) : (
              <section>
                <small>
                  {deck ? "Slide 0" + (slide + 1) + " / 04" : "Tanpa slide"}
                </small>
                <h1>{deck ? slides[slide] : title}</h1>
                <p>
                  {deck
                    ? [
                        "Paparkan tujuan utama penelitianmu.",
                        "Apa kesenjangan yang ingin kamu jawab?",
                        "Jelaskan pemilihan metode dan sumber data.",
                        "Apa temuan yang paling penting?",
                      ][slide]
                    : "Sampaikan presentasimu secara lisan."}
                </p>
              </section>
            )}
            {!wide && <ExaminerRoom listening />}
          </div>
          {control}
          <nav>
            {(deck || pdf.doc) && (
              <>
                <button
                  aria-label="Sebelumnya"
                  disabled={!slide}
                  onClick={() => L(slide - 1)}
                >
                  <ArrowLeft />
                </button>
                <button
                  aria-label="Berikutnya"
                  disabled={slide >= (pdf.doc?.numPages ?? 4) - 1}
                  onClick={() => L(slide + 1)}
                >
                  <ArrowRight />
                </button>
                <button aria-label="Fokus" onClick={() => W(!wide)}>
                  {wide ? <Minimize2 /> : <Maximize2 />}
                </button>
              </>
            )}
            Sisa {clock(Math.max(0, mins * 60 - time))}
            {btn("Tanya jawab", () => go("tanya"))}
          </nav>
        </main>
      ) : p === "review" ? (
        <main className="short">
          <small>Jawaban {q + 1} dari 3 · Mikrofon dibisukan</small>
          <h1>Periksa jawaban</h1>
          <p>{plan[q].question}</p>
          <label>
            Transkrip jawaban
            <textarea
              rows={6}
              disabled={dialogue.busy}
              maxLength={3000}
              value={dialogue.text}
              onChange={(e) => dialogue.edit(e.target.value)}
              placeholder="Ketik atau koreksi jawaban di sini"
            />
          </label>
          <p role="status">
            {dialogue.status ||
              "Minimal 12 karakter. Hapus informasi pribadi sebelum melanjutkan."}
          </p>
          <nav>
            <button
              className="primary"
              disabled={dialogue.busy || dialogue.text.trim().length < 12}
              onClick={() => dialogue.ask(title, plan[q], () => go("tanya"))}
            >
              Ajukan pertanyaan lanjutan
            </button>
            <button onClick={() => next(0)}>
              Lanjut tanpa pertanyaan lanjutan
            </button>
          </nav>
        </main>
      ) : p === "tanya" || p === "jawab" ? (
        <>
          <main className="portrait">
            <ExaminerRoom
              speaking={examiner.speaking}
              listening={p === "jawab"}
            />
            <div>
              <small>
                {dialogue.follow ? "Pendalaman" : "Pertanyaan"} 0{q + 1} / 03 ·
                Pak Arif
                {examiner.speaking ? " sedang berbicara" : ""}
              </small>
              <h1>{question}</h1>
              {dialogue.follow && (
                <p>Merujuk jawabanmu “{dialogue.follow.anchor}”</p>
              )}
              <Evidence item={plan[q]} key={q} />
              {examiner.error && <p role="status">{examiner.error}</p>}
              {p === "tanya" ? (
                <nav>
                  {btn("Mulai menjawab", () => {
                    Begun((a) => [...a, q]);
                    K(time);
                    go("jawab");
                  })}
                  <button
                    onClick={() =>
                      examiner.speaking
                        ? examiner.stop()
                        : examiner.speak(question)
                    }
                  >
                    <Volume2 />
                    {examiner.speaking ? "Hentikan suara" : "Ulangi"}
                  </button>
                  {!dialogue.follow && !plan[q].page && (
                    <button onClick={examiner.useLocal}>
                      Putar audio lokal
                    </button>
                  )}
                </nav>
              ) : (
                <>
                  {control}
                  <p>
                    Latihan lisan · {clock(time - start)} ·{" "}
                    {dialogue.enabled && !dialogue.follow
                      ? "Transkripsi lokal"
                      : "Tanpa rekaman"}
                  </p>
                  {dialogue.status && <p role="status">{dialogue.status}</p>}
                  {btn("Selesai menjawab", () => {
                    if (dialogue.enabled && !dialogue.follow) {
                      dialogue.review(time - start);
                      go("review");
                    } else next(time - start);
                  })}
                </>
              )}
            </div>
          </main>
          <footer>
            {hint && (
              <button
                onClick={() => {
                  F(p);
                  N([...new Set([...nudges, q])]);
                  go("bantu");
                }}
              >
                Butuh petunjuk?
              </button>
            )}
            <button onClick={() => next(-1)}>
              Lewati <ArrowRight size={16} />
            </button>
          </footer>
        </>
      ) : p === "bantu" ? (
        <main className="split">
          {face(false, 4)}
          <div>
            <small>Pak Arif · Jeda sejenak</small>
            <h2>“Tarik napas dulu. Yang perlu diringkas itu abstraknya.”</h2>
            <p>{plan[q].tip}</p>
            {btn("Lanjutkan", () => go(prior))}
          </div>
        </main>
      ) : p === "jeda" || p === "akhiri" ? (
        <main className="short">
          <small>Waktu berhenti · {clock(time)}</small>
          <h1>{p === "jeda" ? "Ambil jeda" : "Akhiri latihan?"}</h1>
          {p === "jeda" ? (
            <>
              {btn("Kembali ke sesi", () => go(resume))}
              <button onClick={() => go("akhiri")}>Akhiri latihan</button>
            </>
          ) : (
            <>
              <p>Jawaban yang belum selesai akan ditandai belum tuntas.</p>
              {btn("Ya, lihat laporan", () =>
                save(
                  dialogue.duration === null
                    ? answers
                    : [...answers, dialogue.duration],
                ),
              )}
              <button onClick={() => go("jeda")}>Batal</button>
            </>
          )}
        </main>
      ) : (
        <main>
          {back("riwayat")}
          <small>Setelah sidang · Sesi {sesi.length - idx}</small>
          <h1>Laporan latihan</h1>
          <h3>{rep.title}</h3>
          <p>
            {clock(rep.time)} waktu aktif ·{" "}
            {rep.a.filter((n: number) => n >= 0).length} dari 3 dijawab ·{" "}
            {rep.n.length} pertanyaan dengan petunjuk
          </p>
          <div className="dur">
            Presentasi <b>{clock(rep.talk)}</b> · Waktu menjawab{" "}
            <b>{clock(rep.time - rep.talk)}</b>
          </div>
          <h2>Tinjau jawaban</h2>
          {(rep.plan ?? standard).map((item, i) => (
            <details key={i}>
              <summary>
                {item.question} · {statusOf(rep, i)}
              </summary>
              <p>
                {item.tip}{" "}
                {rep.n.includes(i) && "Petunjuk dibuka saat latihan."}
              </p>
              <Evidence item={item} />
              {rep.followups?.[i] && (
                <section>
                  <h3>Pendalaman</h3>
                  <p>{rep.followups[i].question}</p>
                  <p>
                    {rep.followups[i].duration == null
                      ? "Belum selesai"
                      : rep.followups[i].duration === -1
                        ? "Dilewati"
                        : clock(rep.followups[i].duration!)}{" "}
                    · Whisper{" "}
                    {rep.followups[i].stt_ms == null
                      ? "manual"
                      : rep.followups[i].stt_ms + " ms"}{" "}
                    · Ollama {rep.followups[i].llm_ms} ms
                  </p>
                </section>
              )}
              <label>
                Catatan pribadi
                <textarea
                  placeholder="Apa yang mau kamu perjelas di latihan berikutnya?"
                  disabled={pending}
                  value={rep.notes[i]}
                  onChange={(e) => {
                    setNotice("");
                    B(
                      sesi.map((v, j) =>
                        j === idx
                          ? {
                              ...v,
                              notes: v.notes.map((n: string, k: number) =>
                                i === k ? e.target.value : n,
                              ),
                            }
                          : v,
                      ),
                    );
                  }}
                />
              </label>
            </details>
          ))}
          {owner && (
            <>
              <button
                className="primary"
                disabled={pending}
                onClick={async () => {
                  setPending(true);
                  setNotice("");
                  try {
                    await persist(owner, rep);
                    setNotice("Laporan dan catatan tersimpan.");
                  } catch {
                    setNotice("Gagal menyimpan. Coba lagi sebelum keluar.");
                  } finally {
                    setPending(false);
                  }
                }}
              >
                {pending ? "Menyimpan…" : "Simpan laporan dan catatan"}
              </button>
              <p role="status">{notice}</p>
            </>
          )}
          <h2>Prediksi suara</h2>
          <SerReport data={rep.ser} />
          <h3>Fokus berikutnya</h3>
          <p>
            {
              (rep.plan ?? standard)[
                Math.max(
                  0,
                  standard.findIndex((_, i) => !(rep.a[i] >= 0)),
                )
              ].tip
            }
          </p>
          <nav>
            {btn("Latihan lagi", () => go("siap"))}
            <button
              onClick={() => {
                const ds = Array.from(
                  document.querySelectorAll<HTMLDetailsElement>(
                    ".ot details:not([open])",
                  ),
                );
                ds.forEach((d) => (d.open = true));
                window.print();
                ds.forEach((d) => (d.open = false));
              }}
            >
              <Printer />
              Cetak
            </button>
          </nav>
        </main>
      )}
      {!dark && (
        <footer>
          {owner ? (
            <>
              <span>Simpan perubahan di laporan sebelum keluar.</span>
              <button onClick={() => db?.auth.signOut({ scope: "local" })}>
                Keluar
              </button>
            </>
          ) : (
            "Oratio · Data demo hilang saat berganti mode akun atau memuat ulang halaman."
          )}
        </footer>
      )}
    </div>
  );
};
