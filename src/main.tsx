import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef } from "react";
import { OratioLatihanLengkap } from "./ui/OratioLatihanLengkap";
import { db, reports } from "./session/cloud";
import type { Session } from "./session/report";
function App() {
  const current = useRef<string | null | undefined>(undefined);
  const [owner, user] = useState<string | null | undefined>(
    db ? undefined : null,
  );
  const [initial, load] = useState<Session[] | null>(null);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const sub = db?.auth.onAuthStateChange((event, session) => {
      const id = session?.user.id ?? null;
      const old = current.current;
      current.current = id;
      if (old !== id) {
        load(null);
        fail(false);
        if (id || event === "SIGNED_OUT")
          history.replaceState(
            null,
            "",
            location.pathname + (id ? "#beranda" : "#awal"),
          );
      }
      user(id);
    });
    return () => sub?.data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!owner) return;
    let active = true;
    reports(owner)
      .then((list) => {
        if (active) load(list);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [owner]);
  if (failed)
    return (
      <main className="ot">
        <p>Riwayat belum bisa dimuat.</p>
        <button onClick={() => location.reload()}>Coba lagi</button>
        <button onClick={() => db?.auth.signOut({ scope: "local" })}>
          Keluar
        </button>
      </main>
    );
  if (owner === undefined || (owner && !initial))
    return <main className="ot">Memuat ruang latihan…</main>;
  return (
    <OratioLatihanLengkap
      key={owner || "guest"}
      owner={owner}
      initial={initial || []}
    />
  );
}
createRoot(document.getElementById("root")!).render(<App />);
