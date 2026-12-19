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

## Media lokal v0.5
- src/ui mengelola tampilan dan alur sesi. src/session/report.ts memuat kontrak sesi, bank pertanyaan, durasi dan status. src/assets berisi gambar WebP lokal.
- PDF.js merender halaman di perangkat. Gunakan PDF tanpa kata sandi. Mikrofon memerlukan HTTPS atau localhost dan izin pengguna. Indikator mengukur level sinyal termasuk derau. Suara penguji menggunakan sintesis suara peramban jika tersedia. Tanpa konfigurasi Supabase, akun dan riwayat memakai mode demo.

## Supabase opsional

1. Siapkan proyek pengembangan dan aktifkan autentikasi email dengan kata sandi. Atur Site URL ke alamat lokal Vite yang dipakai untuk konfirmasi email.
2. Jalankan isi [migrasi sesi](supabase/migrations/202612140001_sessions.sql) satu kali di SQL Editor proyek baru.
3. Salin konfigurasi dengan `cp .env.example .env.local`. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY menggunakan URL proyek dan publishable key. Jangan masukkan secret atau service role key ke frontend.
4. Mulai ulang dev server. Daftar, konfirmasi email bila diperlukan, lalu masuk. Tekan **Simpan laporan dan catatan** setelah latihan dan setelah menyunting catatan. Tanpa tindakan ini, perubahan hanya ada di memori. Tidak ada sinkronisasi antar-tab.
5. Uji dengan dua akun fiktif sebelum memakai data peserta. Ikuti [rencana verifikasi](IMPLEMENTATION.md).

## Uji SER lokal v0.9.1
Jalankan [backend](https://github.com/Amaburi/oratio-backend) di komputer yang sama. Buka http://localhost:5173 dengan npm run dev. Pada cek mikrofon aktifkan mikrofon dan tunggu HuBERT siap. Analisis suara lokal aktif otomatis dan dapat dimatikan. Coba berbicara selama 10 detik, jeda, lanjutkan, lalu jawab satu pertanyaan. Periksa Prediksi suara pada laporan dan unduh log sebelum memuat ulang.

- WebSocket lokal ws://127.0.0.1:8000/v1/ser hanya selama presentasi, jawaban dan simpulan. PCM16 mono 16 kHz, jendela 2,5 detik, langkah 1,25 detik. Filter WebRTC VAD minimal 20 dari 125 frame 20 ms. Derau masih bisa lolos. Tidak ada penyimpanan audio oleh fitur ini.
- EMA α 0,35 direset tiap giliran atau nomor urut terputus. Label baru memerlukan dua skor EMA teratas berturut-turut ≥ 0,60 untuk kelas yang sama. Tanpa label aktif, skor ≥ 0,90 langsung diterima. Label yang turun di bawah 0,50 atau kehilangan posisi teratas ditahan satu jendela sebelum dilepas. Status belum pasti bukan kelas netral.
- Humor eksperimental memerlukan empat jendela beruntun dengan kelas negatif stabil yang sama, skor mentah kelas itu ≥ 0,60 dan total EMA negatif ≥ 0,85. Maksimal sekali per presentasi atau nomor pertanyaan dan dua kali per sesi, jeda 60 detik. Tidak aktif saat simpulan atau label ditahan. Aturan belum dikalibrasi untuk mahasiswa.
- JSON lokal memuat settings, requests (timeout, disconnected, turn_ended, late, applied atau alasan penolakan), rows (label dan probabilities mentah, ema, stable, held, confidence dan streak). Jalankan `node scripts/replay-ser.mjs oratio-ser.json` pada log v0.9.0 atau lebih baru untuk simulasi pada hasil yang diterapkan dengan bantuan aktif. Gunakan Node 24.
- Log lokal mencatat milidetik pada jam peramban, ready merupakan estimasi waktu jendela lengkap, applied waktu permintaan pembaruan UI sebelum render. Hasil terlambat minimal 1 detik dibuang. P95 terbatas pada hasil yang dipakai sehingga tidak membuktikan target latensi sistem. Log tidak disinkronkan ke Supabase oleh modul SER.

## Ruang sidang v0.6
Pada presentasi dan tanya jawab, Three.js memuat geometri ruang dan Pak Arif dengan tekstur proyeksi dari sidang.webp. Kamera tetap. Kepala bergerak mengikuti status pembaca suara dan giliran mahasiswa. Gerakan ini tidak menilai jawaban dan belum mencakup sinkronisasi bibir. Pilih Gambar statis untuk menonaktifkan WebGL selama tab terbuka. Tanpa WebGL, gambar tetap tersedia. Preferensi pengurangan gerakan sistem menghentikan animasi.

Uji dengan npm run preview di localhost port 4173 dan python tests/room.py (Playwright Chromium). Gunakan python tests/media.py untuk alur mikrofon dan suara.

## Naskah v0.7
Pada Atur sidangmu, pilih PDF presentasi untuk ditayangkan dan PDF naskah untuk bahan tiga pertanyaan. Keduanya opsional dan dibaca terpisah oleh PDF.js. Batas naskah 32 MB, 300 halaman, 1,5 juta karakter. Gunakan PDF dengan lapisan teks. Nomor sumber mengikuti urutan halaman PDF termasuk sampul.

Pencarian kalimat dan templat pertanyaan berbasis aturan lokal. Cek relevansi sebelum mulai, terutama pada tata letak multikolom. Ganti kutipan bila ada alternatif. Topik tanpa bukti menggunakan pertanyaan umum. Tidak ada OCR. Pertanyaan naskah yang menyebut istilah khusus dapat disertai versi lisan yang lebih umum.

Saat pengguna menyimpan laporan, Supabase menerima pertanyaan, petunjuk, topik dan nomor halaman bersama ringkasan sesi. PDF, kutipan dan log SER tetap lokal. Muat ulang menghapus kutipan. Jalankan python tests/manuscript.py dengan Vite preview, Playwright Chromium dan ReportLab.

## Tanya jawab langsung v0.8.1
Dengan mikrofon aktif, dialog lokal berjalan otomatis. Ikuti petunjuk Whisper dan Ollama pada repo backend v0.8. Gunakan localhost port 5173. Sebelum mulai, Dengarkan Pak Arif memutar sampel Budi. Saat sesi tanya jawab, suara penguji selesai sebelum mikrofon dibuka. Bila browser memblokir suara, tekan Ulangi.

WebRTC VAD mendeteksi sedikitnya 0,5 detik aktivitas suara dan sekitar dua detik hening. Jeda berpikir yang panjang bisa mengakhiri giliran. Dalam ruangan bising gunakan Selesai menjawab. Batas dua menit per giliran. Setelah jawaban utama, audio PCM diproses Whisper lalu transkrip, judul, pertanyaan dan kutipan terkait diproses otomatis di backend lokal. Tidak ada halaman koreksi. Matikan mikrofon untuk latihan manual. Analisis emosi tetap opsional dan independen.

Suara Budi menggunakan MP3 HeyGen yang sudah dibuat dan dikemas di frontend. Tidak ada panggilan HeyGen saat latihan. Untuk pertanyaan unik Ollama, Pak Arif mengucapkan pengantar dan pertanyaan lengkap tampil di layar. Respons cadangan tetap tersedia jika model tidak siap atau respons melewati 18 detik. Setiap pertanyaan utama memiliki maksimal satu pendalaman. Pertanyaan pendalaman, potongan jawaban dan log SER dikecualikan dari sinkronisasi Supabase.

Jalankan python tests/dialogue.py pada Vite preview untuk menguji pergantian otomatis memakai audio sintetis dan respons layanan simulasi.

## Penutupan v0.8.2
Setelah tiga pertanyaan utama dan pendalaman, Pak Arif mempersilakan mahasiswa menyimpulkan. Sampaikan kesimpulan hingga jeda bicara terdeteksi atau pilih Selesai menyimpulkan. Durasi penutup dicatat terpisah. SER tetap mengikuti pilihan pengguna. Kesimpulan tidak dikirim ke Whisper atau Ollama. Mikrofon berhenti saat dosen menutup sidang. Setelah audio selesai, pemberitahuan Sidang telah berakhir menunggu pengguna memilih Lihat laporan. Jika audio diblokir, kontrol manual tetap tersedia.

## Pertanyaan dari presentasi v0.8.3
Perbarui kedua repo. Jalankan Ollama dengan qwen2.5:3b tersedia dan backend Oratio di 127.0.0.1 port 8000. Jalankan npm ci lalu npm run dev dan buka http://localhost:5173. Masukkan PPTX atau ekspor PDF teks maksimal 300 slide dan 48 MB. PPTX menampilkan teks saja dalam urutan presentasi. Gambar, diagram dan catatan pembicara tidak dianalisis. Untuk mempertahankan desain pakai PDF. Tidak ada OCR.

Saat ada teks slide yang sesuai, sistem mengabaikan sebagian materi administratif dan duplikat. Teks tiap slide dibatasi 3.000 karakter untuk indeks lokal. Topik dan jumlah pertanyaan mengikuti isi, tanpa target tiga. Pemeringkatan berbasis kata memilih hingga delapan potongan yang belum ditanya dan dua bagian naskah terkait. Ringkasan singkat topik lain, pertanyaan dan jawaban terakhir (maksimal lima giliran, 600 karakter per jawaban) ikut dikirim ke backend lokal. Ollama memutuskan apakah perlu menguji klaim lain, mendalami jawaban (maksimal dua kali per potongan) atau menutup pembahasan. Sumber ditampilkan dengan nomor slide. Budi mengarahkan mahasiswa ke teks pertanyaan di layar.

Saat Ollama tidak siap atau keluaran gagal diverifikasi, pertanyaan cadangan mengikuti potongan materi tersisa. Buka tiap soal di laporan untuk mengecek asal pertanyaan dan kegagalannya. Jika teks tidak cukup, alur naskah atau tiga pertanyaan umum tetap tersedia. Saat laporan disimpan ke Supabase, pertanyaan bisa memuat frasa dari slide. Transkrip penuh dan kutipan sumber tidak ikut disimpan. Tes Playwright tests/slides.py memakai respons simulasi.

### Hotfix 0.9.1.1
Pada cek mikrofon aplikasi memeriksa ketersediaan qwen2.5:3b tanpa mengirim materi.
Ini hanya pemeriksaan inventaris. Keberhasilan membuat pertanyaan diperiksa tiap giliran.
Unduh JSON di laporan dan periksa array `ollama`. Elemen pertama biasanya pemeriksaan
awal. Lihat endpoint, turn, result, elapsed_ms (waktu browser), llm_ms (waktu backend)
dan attempts. Log ini tidak menyimpan isi jawaban atau pertanyaan. Jika model hilang,
jalankan `ollama pull qwen2.5:3b`. Jika offline, buka Ollama di Mac.
Untuk meninjau hasil filter pada jawaban 4–8 saja, jalankan
`node scripts/replay-ser.mjs "oratio-ser (1).json" 4 8`. Ringkasan terakhir memisahkan
skor di bawah ambang dari skor yang masih perlu konfirmasi.

### 0.9.1.2 · Pertanyaan berbasis materi
Perbarui backend dan frontend bersama untuk mengaktifkan protokol ini. Unggah PPTX
atau PDF presentasi berisi teks. Saat presentasi, aplikasi memilih hingga delapan
potongan sumber dari slide berbeda bila memungkinkan. Model merancang pertanyaan
untuk isu penting. Bank sementara berada di memori halaman selama sesi.
Setelah jawaban, model memilih pendalaman, topik berikutnya atau penutupan.
Jika gagal, pertanyaan tersimpan digunakan lebih dulu, lalu aturan lokal.

Di cek mikrofon, Qwen lokal adalah bawaan. Pilihan Kimi Cloud berlaku satu sesi
dengan materi yang terbaca. Jika diaktifkan, Ollama meneruskan judul, cuplikan
slide, konteks naskah, pertanyaan dan teks jawaban ke cloud. Periksa izin materi,
akses akun dan kuota sebelum memilihnya. Audio mikrofon tetap lokal.
Daftar model tidak menjamin layanan cloud dapat diakses. Mode contoh tanpa
materi yang terbaca tetap memakai alur lokal sebelumnya.

Di JSON lokal lihat ollama[].stage (plan atau route), model, input_chars, bank_size,
rejections, elapsed_ms dan used. Nilai bank_fallback berarti model sudah menyiapkan
pertanyaan saat presentasi tetapi keputusan langsung gagal. rule_fallback berarti
pertanyaan berasal dari aturan lokal. elapsed_ms tidak mencakup transkripsi dan audio.
