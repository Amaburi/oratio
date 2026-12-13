# Oratio · Latihan sidang
Frontend berbasis React, TypeScript dan Vite. Gunakan Node.js 24 dan npm.
Jalankan dari direktori yang berisi package.json.

```sh
npm ci
npm run dev
```

Buka alamat lokal yang muncul. Pilih **Coba sebagai tamu**, atur sesi, uji mikrofon simulasi, presentasi, lalu pilih **Tanya jawab**. Buka rincian laporan untuk menulis catatan. Data hilang saat memuat ulang atau berpindah mode akun.

## Verifikasi
Jalankan `npm test` untuk aturan laporan, `npm run build` untuk TypeScript dan bundel produksi, lalu `npm run preview` untuk mencobanya.
Uji jalur izin ditolak, jeda, lanjut, lewati pertanyaan, akhiri lebih awal dan buka ulang catatan dari riwayat.

## Batas versi 0.1
- src/ui mengelola tampilan dan alur sesi. src/session/report.ts memuat kontrak sesi, bank pertanyaan, durasi dan status. src/assets berisi gambar WebP lokal.
- Akun, slide dan mikrofon masih demo. Suara penguji menggunakan sintesis suara peramban jika tersedia. Tidak ada unggah audio, autentikasi, penyimpanan server atau penilaian SER. Petunjuk manual.
- Tahap berikutnya pisahkan state sesi ke reducer, pasang adaptor Supabase dengan isolasi riwayat tiap akun, lalu PDF dan mikrofon. Integrasikan SER terpisah dengan input mono 16 kHz, jendela 2,5 detik dan hop 1,25 detik. Pisahkan giliran penguji dari audio mahasiswa.
