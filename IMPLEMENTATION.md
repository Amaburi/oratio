# Oratio v0.3

## Alur dan batas data
- Router hash di src/session/router.ts mendukung beranda, masuk, daftar, riwayat, siap dan mic. Tahap aktif memakai #sidang. Refresh tidak memulihkan sesi aktif. Laporan dibuka melalui #riwayat.
- Reducer flow.ts mengatur detik aktif, nomor pertanyaan dan durasi jawaban sebelumnya. Komponen utama masih memegang jeda, slide dan catatan. Nilai -1 berarti dilewati. Durasi nol tetap dihitung sebagai jawaban.
- Account.tsx memanggil Supabase Auth. Saat identitas berganti, aplikasi memuat ulang state untuk pemilik yang baru. Tamu tetap lokal.
- cloud.ts mengambil laporan pengguna berdasarkan owner_id dan mengurutkannya menurut created_at. Simpan manual memakai upsert (owner_id, id). Payload report berisi judul, waktu, durasi jawaban, indeks pertanyaan, penggunaan petunjuk dan catatan. Tanpa audio, PDF atau transkrip. Isi bank pertanyaan masih statis. Versikan bank sebelum mengganti teks pertanyaan.
- SQL mengaktifkan RLS. Periksa dengan kredensial pengguna biasa, bukan peran admin. Rujukan https://supabase.com/docs/guides/database/postgres/row-level-security

## Verifikasi sebelum pilot
1. Akun A menyimpan sesi dan mengubah catatan dua kali. Setelah refresh harus ada satu baris dengan catatan terakhir.
2. Keluar dan masuk sebagai B. Pastikan daftar tidak memuat sesi A. Dengan klien B, select untuk owner A harus kosong dan insert dengan owner A harus ditolak. Pastikan data A tidak berubah. Tamu tanpa token tidak mendapat akses tabel.
3. Putuskan jaringan saat menyimpan. Pastikan UI memberi pesan gagal, catatan masih tersedia, lalu coba lagi setelah tersambung.
4. Tes lokal v0.2 memakai respons Auth dan REST tiruan. Kebijakan database, email dan akses antar-akun harus diuji di proyek pengembangan.

## Urutan implementasi berikutnya
- Usulan kontrak WebSocket /v1/ser. Kirim metadata session_id, turn_id, seq, capture_start_ms dan frame PCM16 mono 16 kHz berisi 40.000 sampel setiap 20.000 sampel. Normalisasi sesuai loader model. Balasan membawa seq, turn_id, probabilitas tiga kelas dan status kualitas. Abaikan hasil basi, duplikat, derau dan bagian tanpa ujaran.
- Uji latensi dari frame siap sampai UI menerapkan keputusan (target <1 detik) dan dari awal akuisisi sampai UI (target <4 detik). Catat median dan p95 per perangkat. Kalibrasi ambang serta cooldown sebelum mengaktifkan humor otomatis. Prediksi tidak mengukur kecemasan.

## Media lokal v0.3
- Deck.tsx memuat PDF.js saat dokumen dipilih. Worker disajikan bersama aplikasi. Navigasi mempertahankan indeks halaman saat jeda dan fokus. PDF tidak dikirim ke Supabase.
- Microphone.tsx meminta izin setelah tindakan pengguna. AnalyserNode menghitung level RMS relatif. Track dibisukan saat jeda, bantuan dan giliran penguji. Matikan mikrofon untuk melepas perangkat. Akhir sesi juga menghentikan track. Belum ada penyimpanan, transkripsi, resampling atau klasifikasi.
- Jalankan npm run build lalu npm run preview -- --port 4173. Di terminal kedua dengan Python, pasang playwright dan reportlab, jalankan python -m playwright install chromium lalu python tests/media.py. Tes memakai sinyal osilator sintetis dan izin ditolak. Untuk verifikasi fisik uji Safari dan Chrome di Mac, periksa indikator saat bicara dan hening, cabut mikrofon eksternal, lalu periksa pelepasan perangkat saat laporan muncul.
