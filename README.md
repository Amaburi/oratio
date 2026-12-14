# Oratio · Latihan sidang
Frontend berbasis React, TypeScript dan Vite. Gunakan Node.js 24 dan npm.
Jalankan dari direktori yang berisi package.json.

```sh
npm ci
npm run dev
```

Buka alamat lokal yang muncul. Pilih **Coba sebagai tamu**, atur sesi, pilih PDF opsional, aktifkan mikrofon atau lanjut tanpa mikrofon, presentasi, lalu pilih **Tanya jawab**. Buka rincian laporan untuk menulis catatan. Data demo hilang saat memuat ulang atau berpindah mode akun.

## Verifikasi
Jalankan `npm test` untuk aturan laporan, `npm run build` untuk TypeScript dan bundel produksi, lalu `npm run preview` untuk mencobanya.
Uji jalur izin ditolak, jeda, lanjut, lewati pertanyaan, akhiri lebih awal dan buka ulang catatan dari riwayat.

## Media lokal v0.3
- src/ui mengelola tampilan dan alur sesi. src/session/report.ts memuat kontrak sesi, bank pertanyaan, durasi dan status. src/assets berisi gambar WebP lokal.
- PDF.js merender halaman di perangkat. Gunakan PDF tanpa kata sandi. Mikrofon memerlukan HTTPS atau localhost dan izin pengguna. Indikator mengukur level sinyal termasuk derau. Suara penguji menggunakan sintesis suara peramban jika tersedia. Tanpa konfigurasi Supabase, akun dan riwayat memakai mode demo. Belum ada unggah audio atau penilaian SER. Petunjuk manual.
- Tahap berikutnya integrasikan SER terpisah dengan input mono 16 kHz, jendela 2,5 detik dan hop 1,25 detik. Pisahkan giliran penguji dari audio mahasiswa.

## Supabase opsional

1. Siapkan proyek pengembangan dan aktifkan autentikasi email dengan kata sandi. Atur Site URL ke alamat lokal Vite yang dipakai untuk konfirmasi email.
2. Jalankan isi [migrasi sesi](supabase/migrations/202612140001_sessions.sql) satu kali di SQL Editor proyek baru.
3. Salin konfigurasi dengan `cp .env.example .env.local`. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY menggunakan URL proyek dan publishable key. Jangan masukkan secret atau service role key ke frontend.
4. Mulai ulang dev server. Daftar, konfirmasi email bila diperlukan, lalu masuk. Tekan **Simpan laporan dan catatan** setelah latihan dan setelah menyunting catatan. Tanpa tindakan ini, perubahan hanya ada di memori. Tidak ada sinkronisasi antar-tab.
5. Uji dengan dua akun fiktif sebelum memakai data peserta. Ikuti [rencana verifikasi](IMPLEMENTATION.md).
