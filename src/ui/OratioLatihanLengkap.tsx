import { callLocal, describe, type Trace } from "../session/ollama";
import { useSlides } from "./useSlides";
import { decide, type Card } from "../session/exam";
import type { Turn } from "../session/slides";
import type { Prompt } from "../session/manuscript";
import { useDialogue } from "./useDialogue";
import { standard, useManuscript, Evidence } from "./Manuscript";
import { ExaminerRoom } from "./ExaminerRoom";
import { useExaminerVoice } from "./useExaminerVoice";
import { useSer, SerReport } from "../session/ser";
import { Sheet } from "./Deck";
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
    [deck] = useState(true),
    [hint] = useState(true),
    [slide, L] = useState(0),
    [wide, W] = useState(false),
    [sesi, B] = useState<Session[]>(initial),
    [idx, J] = useState(0),
    [prior, F] = useState(""),
    [resume, R] = useState(""),
    [start, K] = useState(0),
    [nudges, N] = useState<number[]>([]);
  const [finalAnswers, complete] = useState<number[] | null>(null);
  const [closingSeconds, measure] = useState<number | undefined>();
  const pdf = useSlides();
  const [turns, remember] = useState<Turn[]>([]);
  const [endReason, why] = useState("");
  const [pendingAnswer, hold] = useState<number | null>(null);
  const adaptive = pdf.bank.length > 0;
  const thesis = useManuscript(pdf.bank.length > 0);
  const [plan, freeze] = useState(standard);
  const audio = useInput(p, live);
  const ser = useSer(audio.input, p, q, hint);
  const prepared = React.useRef<Card[]>([]);
  const [cloud, setCloud] = useState(false);
  const [check, setCheck] = useState("");
  const trace = React.useRef<Trace[]>([]);
  useEffect(() => {
    if (p === "siap") setCloud(false);
    if (p !== "mic") return;
    setCheck("Memeriksa Ollama…");
    const log: Trace[] = [];
    trace.current = log;
    let live = true;
    const c = new AbortController();
    const timer = setTimeout(
      () => c.abort(new DOMException("timeout", "TimeoutError")),
      3500,
    );
    callLocal("ollama", 0, log, { signal: c.signal }, cloud).then(
      ({ event }) => {
        clearTimeout(timer);
        if (live)
          setCheck(
            event.result === "ready"
              ? cloud
                ? "Ollama terhubung · Kimi Cloud terdaftar"
                : "Ollama terhubung · qwen2.5:3b terpasang"
              : describe(event.result) + ". Latihan tetap bisa dilanjutkan.",
          );
      },
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [p, cloud]);
  const dialogue = useDialogue(
    p,
    audio.input,
    q,
    title,
    plan[q] ?? standard[0],
    finishSpeech,
    () => go("tanya"),
    trace.current,
    adaptive
      ? (text, ms) => advanceSlide(dialogue.duration ?? 0, text, ms)
      : undefined,
  );
  const question = dialogue.follow?.question ?? plan[q]?.question ?? "";
  function enterQuestions() {
    go(adaptive ? "pilih" : "tanya");
  }
  function advanceSlide(seconds: number, text: string, ms?: number) {
    const item = plan[q];
    if (!item?.slide) return;
    dialogue.finish(seconds);
    remember((h) => [
      ...h,
      {
        source: item.slide!.id,
        question: item.question,
        answer: text.slice(0, 600),
      },
    ]);
    hold(seconds);
    if (seconds >= 0)
      freeze((old) =>
        old.map((x, i) =>
          i === q
            ? { ...x, slide: { ...item.slide!, stt: ms, transcribed: !!text } }
            : x,
        ),
      );
    go("pilih");
  }
  // Start the opening turn during the presentation and reuse it on entry.
  const preparing = adaptive && (p === "slide" || p === "pilih");
  const request = React.useRef<ReturnType<typeof decide> | null>(null);
  useEffect(() => {
    if (!preparing) return;
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => controller.abort(new DOMException("timeout", "TimeoutError")),
      turns.length ? 6000 : 46000,
    );
    request.current = decide(
      pdf.bank,
      thesis.poolAll,
      title,
      turns,
      plan.at(-1),
      controller.signal,
      trace.current,
      prepared.current,
      cloud,
    ).finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      controller.abort();
      request.current = null;
    };
  }, [preparing, turns]);
  useEffect(() => {
    if (p !== "pilih") return;
    let live = true;
    request.current?.then((result) => {
      if (!live) return;
      const prompt = result.prompt;
      if (!prompt) {
        why(result.reason ?? "Pembahasan selesai");
        complete(pendingAnswer == null ? answers : [...answers, pendingAnswer]);
        go("undang");
      } else {
        freeze([...plan, prompt]);
        if (pendingAnswer !== null)
          dispatch({
            type: "advance",
            duration: pendingAnswer,
            count: plan.length + 1,
          });
        hold(null);
        go("tanya");
      }
    });
    return () => {
      live = false;
    };
  }, [p]);

  useEffect(() => {
    if (!live && !["siap", "mic"].includes(p)) {
      pdf.select(null);
      thesis.clear();
      freeze(standard);
      remember([]);
      hold(null);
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
  function startAnswer() {
    if (p !== "tanya") return;
    Begun((a) => (a.includes(q) ? a : [...a, q]));
    K(time);
    go("jawab");
  }
  function openConclusion() {
    K(time);
    go("simpulan");
  }
  function finishSpeech() {
    if (p === "simpulan") {
      measure(time - start);
      go("tutup");
      return;
    }
    if (p !== "jawab") return;
    if (!dialogue.follow && audio.input) {
      dialogue.review(time - start);
      go("review");
    } else next(time - start);
  }
  const examiner = useExaminerVoice(
    p,
    question,
    q,
    adaptive && plan[q]?.slide
      ? plan[q]?.slide?.depth
        ? 10
        : 18
      : dialogue.follow?.clip,
    () => {
      if (p === "undang") openConclusion();
      else if (p === "tutup") save(finalAnswers ?? answers);
      else if (audio.input) startAnswer();
    },
  );
  useEffect(() => {
    if (!["slide", "jawab", "simpulan"].includes(p)) return;
    let id = setInterval(() => dispatch({ type: "tick" }), 1000);
    return () => clearInterval(id);
  }, [p]);
  useEffect(() => {
    if (p === "slide" && time >= mins * 60) enterQuestions();
  }, [time, p]);
  const begin = () => {
    complete(null);
    measure(undefined);
    dialogue.reset();
    remember([]);
    hold(null);
    why("");
    freeze(adaptive ? [] : thesis.plan);
    prepared.current = [];
    ser.reset();
    if (ser.stats.current) ser.stats.current.ollama = trace.current;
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
        endReason,
        followups,
        conclusion: closingSeconds,
        ser: ser.stats.current ?? undefined,
        title,
        time,
        a,
        n: nudges,
        seen,
        begun,
        talk: seen.length ? talk : time,
        notes: plan.map(() => ""),
      },
      ...sesi,
    ]);
    J(0);
    go("selesai");
  };
  const next = (v: number) => {
    if (adaptive) {
      advanceSlide(dialogue.duration ?? v, "");
      return;
    }
    const total =
      dialogue.duration === null ? v : dialogue.duration + Math.max(0, v);
    dialogue.finish(v);
    let a = [...answers, total];

    if (q + 1 >= plan.length) {
      complete(a);
      go("undang");
    } else {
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
        (["undang", "simpulan", "tutup"].includes(p) ||
        p === "awal" ||
        p === "pilih" ||
        p === "review" ||
        p === "tanya" ||
        p === "jawab"
          ? "hall "
          : "") +
        p
      }
    >
      <header>
        <button
          className="logo"
          disabled={p === "selesai" || p === "tutup"}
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
            {["selesai", "tutup"].includes(p) ? null : [
                "jeda",
                "akhiri",
              ].includes(p) ? (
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
              <p>{mins} menit presentasi · Tanya jawab</p>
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
            PDF presentasi atau PowerPoint (.pptx)
            <input
              type="file"
              accept=".pdf,application/pdf,.pptx"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  pdf.select(file);
                  e.target.value = "";
                }
              }}
            />
          </label>
          <p>
            PPTX ditampilkan sebagai teks. Gunakan PDF untuk mempertahankan
            desain. Kutipan slide, naskah terkait dan jawaban diproses di
            komputer ini.
          </p>
          {pdf.file ? (
            <>
              <strong>{pdf.file.name}</strong>
              {pdf.pages.length > 0 && (
                <p role="status">
                  {pdf.bank.length
                    ? "Materi terbaca di " +
                      new Set(pdf.bank.map((s) => s.slide)).size +
                      " dari " +
                      pdf.pages.length +
                      " slide. Jumlah pertanyaan mengikuti isi dan jawabanmu."
                    : "Teks slide kurang terbaca. Latihan memakai naskah atau tiga pertanyaan umum."}
                </p>
              )}
              {pdf.native && pdf.pages.length ? (
                <p>{pdf.pages[0].slice(0, 160)}</p>
              ) : pdf.doc ? (
                <Sheet doc={pdf.doc} index={0} />
              ) : (
                <p role="status">{pdf.error || "Membuka PDF…"}</p>
              )}
              <button onClick={() => pdf.select(null)}>Lepas PDF</button>
            </>
          ) : null}
          {thesis.ui}
          <p>
            {adaptive
              ? "Pak Arif akan mengarahkanmu ke pertanyaan di layar."
              : "Pak Arif akan membacakan pertanyaan."}{" "}
            Saat kamu berhenti bicara sekitar dua detik, ia akan menanggapi.
          </p>
          <button
            onClick={examiner.speaking ? examiner.stop : examiner.preview}
          >
            <Volume2 />
            {examiner.speaking ? "Hentikan contoh" : "Dengarkan Pak Arif"}
          </button>
          {examiner.error && <p role="status">{examiner.error}</p>}
          {thesis.busy || pdf.busy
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
          {adaptive && (
            <label>
              <input
                type="checkbox"
                checked={cloud}
                onChange={(e) => setCloud(e.target.checked)}
              />{" "}
              Gunakan Kimi Cloud untuk sesi ini
            </label>
          )}
          {adaptive && (
            <p>
              Jika diaktifkan, Ollama mengirim judul, cuplikan slide dan naskah,
              pertanyaan serta teks jawaban ke Kimi Cloud. Kuota akun berlaku.
              Audio tetap di perangkat.
            </p>
          )}
          <p role="status">{check}</p>
          <p>
            Saat mikrofon aktif, jawaban utama hingga dua menit diproses oleh
            Whisper di komputer ini. Ollama lokal menerima transkrip, judul,
            pertanyaan dan kutipan terkait. Mikrofon dibisukan saat Pak Arif
            berbicara. HuBERT lokal otomatis menganalisis suara saat giliranmu.
            Kamu bisa mematikannya kapan saja.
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
            {pdf.native ? (
              <section
                style={{
                  maxHeight: "62vh",
                  overflow: "auto",
                  overflowWrap: "anywhere",
                }}
              >
                <small>
                  Slide {slide + 1} / {pdf.pages.length}
                </small>
                <p style={{ whiteSpace: "pre-line" }}>
                  {pdf.pages[slide] ||
                    "Slide ini tidak memiliki teks. Gunakan PDF untuk menampilkan gambar."}
                </p>
              </section>
            ) : pdf.doc ? (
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
                  disabled={slide >= (pdf.pages.length || 4) - 1}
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
            {btn("Tanya jawab", enterQuestions)}
          </nav>
        </main>
      ) : p === "pilih" || p === "tanya" || p === "jawab" || p === "review" ? (
        <>
          <main className="portrait">
            <ExaminerRoom
              speaking={examiner.speaking}
              listening={p === "jawab"}
            />
            <div>
              <small>
                {dialogue.follow || plan[q]?.slide?.depth
                  ? "Pendalaman"
                  : "Pertanyaan"}{" "}
                {q + 1} {adaptive ? "" : "/ " + plan.length} · Pak Arif
                {examiner.speaking ? " sedang berbicara" : ""}
              </small>
              <h1>{question || "Mari kita bahas presentasi Saudara."}</h1>
              {dialogue.follow?.anchor && (
                <p>Merujuk jawabanmu “{dialogue.follow.anchor}”</p>
              )}
              <Evidence item={plan[q]} key={q} />
              {examiner.error && <p role="status">{examiner.error}</p>}
              {p === "review" || p === "pilih" ? (
                <p role="status" className="thinking">
                  {question
                    ? "Pak Arif menimbang jawabanmu"
                    : "Pak Arif membaca materi"}
                </p>
              ) : p === "tanya" ? (
                <nav>
                  {btn("Mulai menjawab", startAnswer)}
                  <button
                    onClick={
                      examiner.speaking ? examiner.stop : examiner.repeat
                    }
                  >
                    <Volume2 />
                    {examiner.speaking ? "Hentikan suara" : "Ulangi"}
                  </button>
                </nav>
              ) : (
                <>
                  {control}
                  <p role="status">
                    {audio.input
                      ? "Pak Arif mendengarkan"
                      : "Latihan tanpa mikrofon"}{" "}
                    · {clock(time - start)}
                  </p>
                  {btn("Selesai menjawab", finishSpeech)}
                </>
              )}
            </div>
          </main>
          <footer hidden={p === "pilih"}>
            {hint && p !== "review" && (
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
            <button onClick={() => next(p === "review" ? 0 : -1)}>
              Lewati <ArrowRight size={16} />
            </button>
          </footer>
        </>
      ) : ["undang", "simpulan", "tutup"].includes(p) ? (
        <main className="portrait">
          <ExaminerRoom
            speaking={examiner.speaking}
            listening={p === "simpulan"}
          />
          <div>
            <small>
              Penutup · {p === "simpulan" ? "Giliranmu" : "Pak Arif"}
            </small>
            {p === "simpulan" ? (
              <>
                <h1>Silakan tutup presentasimu.</h1>
                {control}
                <p role="status">
                  {audio.input
                    ? "Pak Arif mendengarkan"
                    : "Latihan tanpa mikrofon"}{" "}
                  · {clock(time - start)}
                </p>
                {btn("Selesai menyimpulkan", finishSpeech)}
              </>
            ) : (
              <>
                <h1>
                  {p === "undang"
                    ? "Silakan sampaikan kesimpulan utama penelitian Saudara."
                    : "Sesi tanya jawab kita cukupkan sampai di sini."}
                </h1>
                <p>
                  {p === "undang"
                    ? "Setelah itu, silakan tutup presentasi Saudara."
                    : "Terima kasih, Saudara."}
                </p>
                {examiner.error && <p role="status">{examiner.error}</p>}
                <nav>
                  <button onClick={examiner.repeat}>
                    <Volume2 /> Ulangi
                  </button>
                  {p === "undang" ? (
                    btn("Mulai menyimpulkan", openConclusion)
                  ) : (
                    <button onClick={() => save(finalAnswers ?? answers)}>
                      Lewati audio
                    </button>
                  )}
                </nav>
              </>
            )}
          </div>
        </main>
      ) : p === "selesai" ? (
        <main className="short">
          <small>Oratio · Sesi {sesi.length}</small>
          <h1 role="status">Sidang telah berakhir</h1>
          <p>{rep.title}</p>
          <p className="dur">
            {clock(rep.time)} waktu aktif · {rep.a.filter((n) => n >= 0).length}{" "}
            dari {rep.plan?.length ?? 3} pertanyaan dijawab
          </p>
          {btn("Lihat laporan", () => go("laporan"))}
        </main>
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
              {btn("Ya, akhiri latihan", () =>
                save(
                  finalAnswers ??
                    (pendingAnswer != null
                      ? [...answers, pendingAnswer]
                      : undefined) ??
                    (dialogue.duration === null
                      ? answers
                      : [...answers, dialogue.duration]),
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
            {rep.a.filter((n: number) => n >= 0).length} dari{" "}
            {rep.plan?.length ?? 3} dijawab · {rep.n.length} pertanyaan dengan
            petunjuk
          </p>
          <div className="dur">
            Presentasi <b>{clock(rep.talk)}</b> · Waktu menjawab{" "}
            <b>{clock(rep.time - rep.talk - (rep.conclusion ?? 0))}</b>
            {rep.conclusion != null && (
              <>
                {" "}
                · Penutup <b>{clock(rep.conclusion)}</b>
              </>
            )}
          </div>
          <h2>Tinjau jawaban</h2>
          {rep.endReason && <p>{rep.endReason}</p>}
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
              {item.slide && (
                <p>
                  {item.slide.mode}{" "}
                  {item.slide.ms != null && "· " + item.slide.ms + " ms"}{" "}
                  {item.slide.reason && "· " + item.slide.reason}{" "}
                  {item.slide.stt != null &&
                    "· Whisper " + item.slide.stt + " ms"}{" "}
                  {item.slide.transcribed === false && "· Tanpa transkrip"}
                </p>
              )}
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
                    ·{" "}
                    {rep.followups[i].llm_ms == null
                      ? "Pertanyaan cadangan"
                      : "Ollama " + rep.followups[i].llm_ms + " ms"}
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
              {rep.plan?.some((x) => x.slide) && (
                <p>
                  Pertanyaan yang tersimpan bisa memuat frasa dari slide.
                  Kutipan sumber dan transkrip tidak disimpan ke riwayat akun.
                </p>
              )}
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
            {(rep.plan ?? standard)[
              Math.max(
                0,
                (rep.plan ?? standard).findIndex((_, i) => !(rep.a[i] >= 0)),
              )
            ]?.tip ?? "Coba mulai sesi tanya jawab berikutnya."}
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
