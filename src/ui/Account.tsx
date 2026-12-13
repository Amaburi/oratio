import { useState } from "react";
import { db } from "../session/cloud";
export function Account({
  register,
  demo,
}: {
  register: boolean;
  demo: () => void;
}) {
  const [msg, set] = useState(""),
    [busy, wait] = useState(false);
  if (!db)
    return (
      <>
        <p>Mode demo. Riwayat hanya tersedia sementara.</p>
        <button className="primary" onClick={demo}>
          Lanjut ke akun demo
        </button>
      </>
    );
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!db || busy) return;
        const data = new FormData(e.currentTarget);
        const input = {
          email: String(data.get("email")).trim(),
          password: String(data.get("password")),
        };
        wait(true);
        set("");
        try {
          const result = register
            ? await db.auth.signUp(input)
            : await db.auth.signInWithPassword(input);
          if (result.error) throw result.error;
          if (!result.data.session)
            set("Periksa email untuk mengonfirmasi akunmu.");
        } catch {
          set(
            "Belum berhasil. Periksa email, kata sandi, dan koneksi lalu coba lagi.",
          );
        } finally {
          wait(false);
        }
      }}
    >
      <label>
        Email
        <input name="email" autoComplete="email" type="email" required />
      </label>
      <label>
        Kata sandi
        <input
          name="password"
          autoComplete={register ? "new-password" : "current-password"}
          type="password"
          required
          minLength={register ? 8 : 1}
        />
      </label>
      <button className="primary" disabled={busy}>
        {busy ? "Memproses…" : register ? "Daftar" : "Masuk"}
      </button>
      <p role="status">{msg}</p>
    </form>
  );
}
