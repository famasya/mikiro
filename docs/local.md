# Mikiro di komputer lokal

Gunakan Node 24 dan pnpm. Jalankan `pnpm install --frozen-lockfile`, lalu `pnpm dev`. Buka [Mikiro](http://localhost:5173). Alamat itu juga menjadi origin Better Auth. Gunakan dua profil browser terpisah untuk bermain sebagai dua orang. Tab biasa dalam satu profil berbagi akun.

## Akun dan akses

- Mikiro membuat sesi tamu Better Auth saat beranda dibuka. Buka Profil untuk mengganti nama, mengatur tingkat komputer, mendaftar, masuk, keluar, atau melihat 20 hasil terakhir. Tingkat komputer berlaku selama halaman terbuka.
- Pendaftaran menggunakan email dan kata sandi minimal 10 karakter. Pendaftaran mengaitkan ID pemain tamu dengan akun baru. Masuk ke akun yang sudah ada menggabungkan riwayat dan laporan tamu. Selesaikan pertandingan dan tunggu konfirmasi penyimpanan sebelum mengganti akun.
- Pada kunjungan pertama, `scripts/init-local.mjs` membuat `.dev.vars` jika berkas belum ada. Simpan nilai BETTER_AUTH_SECRET dan ADMIN_TOKEN secara privat. BETTER_AUTH_URL harus sama dengan origin aplikasi. Jangan pakai ulang nilai lokal di staging atau produksi.
- Buka [Dasbor](http://localhost:5173/admin) dan masuk dengan akun yang emailnya tercantum di ADMIN_EMAILS (dipisah koma). Dasbor dibuka di `/admin/factory` (Question Factory), dengan halaman `/admin/stats` (statistik), `/admin/questions` (daftar dan akurasi soal), `/admin/import` (impor dan terjemahan) dan `/admin/reports` (laporan). Akses admin memakai sesi login yang sama; ADMIN_TOKEN tetap berlaku untuk skrip melalui header Bearer. Dasbor mencakup hasil, aktivitas, waktu tunggu, retensi WIB, laporan dan akurasi. Data lokal mencakup sesi pengujian. Nilai retensi yang belum matang ditampilkan sebagai tanda pisah.
- Menu Bank soal OpenTDB menyalin soal pilihan ganda dari opentdb.com ke tabel `bank` di D1. Soal tersimpan dalam bahasa Inggris dan otomatis ikut terpilih pada mode latihan dan duel (bukan kuis harian). Karantina juga berlaku untuk soal OpenTDB.
- Impor soal bisa menerjemahkan soal baru ke bahasa Indonesia lewat OpenRouter melalui AI SDK. Centang "Terjemahkan ke bahasa Indonesia" saat impor. Isi `OPENROUTER_API_KEY` di `.dev.vars` lokal dan sebagai secret Cloudflare. Model default `openai/gpt-4o-mini` bisa diganti di kartu Terjemahan soal. Kartu itu juga menerjemahkan soal lama yang masih bahasa Inggris. Soal yang gagal diterjemahkan tetap masuk dalam bahasa Inggris. Terapkan `db/drizzle/0002_translate.sql` ke D1 sebelum deploy.
- Keputusan karantina disimpan di D1 dan dicatat di R2. Tiga pelapor berbeda memicu karantina sementara. Karantina memengaruhi pertandingan berikutnya. Laporan tidak mengubah skor historis.

### Google OAuth

Buat OAuth Client ID bertipe Web application di Google Cloud Console. Tambahkan authorized redirect URI `http://localhost:5173/api/auth/callback/google`. Untuk produksi, tambahkan URI dengan domain produksi yang sesuai dengan BETTER_AUTH_URL.

Isi `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET` di .dev.vars lokal, lalu restart server. Simpan kedua binding sebagai secret pada lingkungan Cloudflare. Tombol Lanjutkan dengan Google tersedia di Profil. Akun baru dibuat otomatis saat login pertama.

## Permainan

Cari lawan membuka antrean publik. Kedua pemain punya tiga detik untuk menerima tawaran. Setelah delapan detik pemain bisa memilih komputer atau menunggu. Ajak teman menghasilkan tautan ruang privat yang berlaku sepuluh menit. Kuis harian memakai tanggal WIB sebagai seed. Latihan memakai lawan komputer. Setiap duel berjalan selama sepuluh ronde, masing-masing delapan detik menjawab dan dua detik melihat hasil.

GameRoomDO menyimpan soal, urutan opsi, rencana komputer, jawaban dan tenggat dalam penyimpanan SQLite. Koneksi WebSocket memerlukan sesi, keanggotaan dan tiket sekali pakai. Saat koneksi kembali, halaman meminta keadaan terbaru dari server. Konsumen Queue menulis hasil dan riwayat dalam satu batch D1. Ruang menunggu bukti hasil yang sama di D1 sebelum menandai hasil tersimpan.

Soal berasal dari `packages/catalog.ts` dan `packages/trivia.ts` ditambah bank OpenTDB di tabel `bank`. Ada 2.000 variasi hitungan dari sepuluh pola serta tujuh kelompok trivia; soal OpenTDB menggantikan sebagian slot secara acak. Pengujian memeriksa variasi teks, jumlah pilihan, indeks jawaban, tingkat kesulitan dan karantina. Belum ada audit fakta, lisensi atau kesetaraan bahasa untuk publikasi.

## Data dan pengujian

- Skema Drizzle ada di `db/schema.ts`. Jalankan `pnpm db:generate` setelah perubahan skema. Periksa SQL di `db/drizzle` dan jalankan `pnpm exec drizzle-kit check`. Runtime dev menyiapkan tabel migrasi awal secara idempoten di D1 lokal. Terapkan migrasi lanjutan sesuai urutan dan siapkan database sebelum menjalankan build produksi.
- Jalankan `pnpm build` untuk menghasilkan bundel Worker dan tipe Cloudflare, lalu `pnpm check` dan `pnpm test`.
- Saat server lokal aktif, jalankan `pnpm test:e2e` dengan Chrome terpasang. Pengujian membuat akun email sintetis, ruang, hasil, dan laporan di D1 lokal. Hindari mengubah kode saat duel sedang diuji. Jalankan `node tests/access.mjs` untuk menguji batas akses lokal. Untuk pengujian realtime, jalankan `MATCHES=2 pnpm test:realtime` sebagai smoke test, atau `pnpm test:realtime` untuk 100 duel human vs human dan 200 pemain sintetis. Jalankan pada database lokal khusus pengujian karena skrip membuat akun dan riwayat pertandingan. Skrip memeriksa race pembatalan/ready, jawaban duplikat, reconnect, konsistensi skor, dan riwayat D1. Metrik round-trip mencakup jaringan lokal dan pemrosesan server.
- Binding Cloudflare ada di `cloudflare.config.ts`. Proyek menggunakan CLI cf. Pisahkan database, antrean, DLQ, penyimpanan dan rahasia tiap lingkungan. Tidak ada langkah deploy otomatis.

## Batas sebelum beta

Gunakan build ini untuk uji lokal. Belum ada pengiriman email verifikasi dan pemulihan akun, penghapusan akun mandiri, peninjauan konten bersumber, Workflow AI, rating kompetitif, rekaman lawan, acara komunitas, atau notifikasi. Tautan undangan membuka ruang live. Berbagi skor menyalin tantangan dengan urutan soal yang sama untuk tujuh hari. Karantina soal menonaktifkan tautan terkait. Dasbor belum mencakup seluruh atribusi kampanye, biaya, dan gerbang ekspansi. Pembatasan permintaan lokal per proses perlu dilengkapi proteksi di edge. Uji beban, simulasi kegagalan lintas layanan, pemulihan cadangan, retensi data, peninjauan privasi, serta pengujian perangkat nyata masih perlu dilakukan sebelum beta.

### Question Factory

- Buka `/admin/factory` dengan akun admin. Pilih topik, tingkat, 1–200 soal, bahasa, model generate dan model validasi. OpenRouter menggunakan secret `OPENROUTER_API_KEY` yang sudah ada.
- Batch dan status tiap soal disimpan di D1. Queue `question-factory` dan dead-letter queue `question-factory-dlq` melayani generate serta validasi secara terpisah dari hasil pertandingan.
- Validasi semua draf atau satu soal. Solver independen menjawab tanpa kunci; validator menilai fakta, kejelasan, kesetaraan bahasa dan duplikasi. Admin dapat mengedit (harus divalidasi ulang), generate ulang, menolak dengan alasan, atau mengulangi job gagal.
- Sebelum terbit, admin harus memeriksa sumber, bukti fakta, versi bahasa, dan hak penggunaan. URL sumber, ringkasan bukti, dan identitas reviewer disimpan bersama keputusan. Penilaian AI tidak menggantikan verifikasi sumber.
- Publikasi menyimpan satu ID soal ke bank beserta semua varian bahasa. Game saat ini menggunakan varian Indonesia atau Inggris. Variasi bahasa lain tersimpan untuk penggunaan ketika dukungan locale pemain tersedia.
- Saat deployment, terapkan migrasi `0003_silent_magma.sql` dan `0004_groovy_otto_octavius.sql` serta binding dan trigger queue baru. Jalankan kembali job yang tertunda melalui tombol Lanjutkan antrean.
