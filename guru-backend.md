# Handover: Backend + Halaman Guru SLEEPGEN (PIN sekolah, tanpa akun)

> Ditulis untuk dikerjakan agent lain besok. Status saat ditulis: disepakati di Plan mode,
> BELUM diimplementasikan. Jangan bagikan login Supabase ke siapa pun.

## 1. Konteks singkat

- **SLEEPGEN** — web edukasi + skrining PSQI + sleep diary + tantangan 7 hari + progres untuk
  remaja SMA/SMK. Prototipe BKP Kelompok 4 (Institut Kesehatan Payung Negeri Pekanbaru).
- **Repo:** https://github.com/limah28/sleepgen (branch `main`, publik)
- **Deploy:** Vercel project `yosimida/sleepgen`, production https://sleepgen.vercel.app
  (deploy manual: `npx -y vercel deploy --prod --yes --scope yosimida` dari folder repo)
- **Database:** Supabase (project URL + publishable key sudah tertanam di
  `assets/js/supabase.js`; file lokal `apikey` berisi SECRET key — sudah di-`.gitignore`,
  JANGAN PERNAH commit/deploy/letakkan di JS).
- **Schema saat ini:** `supabase/schema.sql` **v2.2** (sudah di-Run di Supabase, terverifikasi:
  3 fungsi RPC aktif: `sg_save`, `sg_list`, `sg_delete_my_data`).

## 2. Model data & keamanan yang sudah jalan (jangan dirusak)

- Tanpa login. Identitas = `anon_id` (UUID acak per browser, `localStorage sleepgen_anon_id`)
  + `kode_siswa` opsional dari Guru BK (`localStorage sleepgen_kode_siswa`, isi 1x per HP).
- Aplikasi **local-first**: simpan ke `localStorage` dulu, lalu sinkron via RPC; status sinkron
  tampil di footer (`[data-db-status]`).
- Tabel TERKUNCI: RLS aktif, **tanpa policy**, hak tabel di-`revoke` dari `anon`/`authenticated`.
  Browser hanya boleh memanggil 3 RPC `SECURITY DEFINER` milik `anon_id` sendiri.
- Rekap guru/BK memakai query di bagian bawah `schema.sql` (role `postgres`, agregat per
  `coalesce(kode_siswa, anon_id)`, tanpa nama).

## 3. Masalah yang harus diselesaikan

Guru/BK/UKS saat ini TIDAK punya antarmuka: satu-satunya cara melihat data adalah login
dashboard Supabase pemilik — **tidak boleh dibagi** (kontrol penuh: hapus project, secret key,
billing; tidak ada peran "lihat data saja"; sulit dicabut per orang).

## 4. Solusi yang disepakati: Halaman Guru ber-PIN (tetap tanpa akun)

Satu halaman baru `guru.html` + 1 fungsi RPC baru. Prinsip:

1. **PIN tidak boleh di JS.** Guru memasukkan PIN → PIN dikirim ke RPC → fungsi mencocokkan
   HASH di server → cocok baru data agregat dikembalikan. PIN dipegang sekolah, bisa diganti.
2. **Hanya agregat per Kode Siswa, tanpa nama**, sesuai etik proposal:
   - skor PSQI terakhir + kategori per kode
   - rata-rata durasi tidur 7/14 hari + jumlah catatan
   - progres Tantangan (x/7 misi)
   - bendera "perlu perhatian": skor Buruk 2x berturut-turut dan/atau rata-rata < 7 jam
3. Hasil skrining dilarang untuk melabeli/mendiskriminasi siswa (tulis di halaman + panduan guru).

## 5. Lingkup kerja (checklist untuk agent pelaksana)

### A. Database (`supabase/schema.sql`, naikkan ke v2.3)
- [ ] Tabel `guru_pin` (misal: `id`, `label`, `pin_hash`, `aktif`, `created_at`) dengan RLS
      terkunci seperti tabel lain (tanpa policy, revoke dari anon/authenticated).
- [ ] Hash pakai `pgcrypto` (`crypt(pin, gen_salt('bf'))`); sediakan komentar SQL cara
      buat/rotasi PIN (contoh siap salin-tempel untuk pemilik project).
- [ ] Fungsi `public.sg_guru_rekap(p_pin text)` — `SECURITY DEFINER`, verifikasi PIN terhadap
      hash, `raise exception` jika salah; jika benar kembalikan JSON agregat per `kode_siswa`
      (abaikan baris tanpa kode; jangan sertakan `anon_id` mentah bila bisa dihindari —
      agregat per kode cukup).
- [ ] `grant execute` fungsi tersebut ke `anon, authenticated` (seperti 3 fungsi lama).
- [ ] Tambahkan query verifikasi otomatis di ujung file (pola v2.2: `select proname ...`)
      mencakup fungsi baru, agar pemilik cukup Run 1x dan lihat bukti berhasil.
- [ ] Jaga idempotensi (aman dijalankan ulang): `create or replace`, `if not exists`.

### B. Frontend (`guru.html` + JS)
- [ ] Halaman `guru.html` mengikuti pola/desain halaman lain (nav, tema gelap/terang, footer
      dengan `[data-db-status]`); TIDAK menyimpan PIN di `localStorage` (atau jika disimpan
      sesi saja, tulis alasannya; default: minta tiap buka).
- [ ] Form PIN → panggil RPC via `window.supabaseClient.rpc(...)` → tampilkan tabel rekap +
      bendera "perlu perhatian" + tombol cetak.
- [ ] Penanganan error: PIN salah, offline, Supabase belum dikonfigurasi (mode lokal).
- [ ] Tambahkan link halaman guru di tempat yang wajar (misal footer / halaman Mitra),
      dengan label jelas "Untuk Guru/BK".
- [ ] Tambahkan entri nav bila perlu; pastikan `app.js` active-nav tetap cocok (cleanUrls).

### C. Dokumen & panduan
- [ ] Perbarui `README_DEPLOY.md` / `HANDOVER.md`: cara buat PIN pertama, cara rotasi PIN,
      cara membaca rekap, batasan etik.
- [ ] Panduan 1 halaman untuk guru (non-teknis): dari mana dapat PIN, apa arti tiap kolom,
      apa yang boleh/tidak boleh dilakukan dengan data.

### D. Verifikasi (wajib, pola yang sudah terbukti)
- [ ] `node --check` semua JS yang diubah.
- [ ] Uji RPC di SQL Editor sebagai `anon`-ekuivalen tidak mungkin langsung; uji lewat fungsi:
      PIN salah → error; PIN benar → JSON agregat keluar.
- [ ] Uji browser headless (lihat pola di `C:\Users\RYZEN\AppData\Local\Temp\opencode\sgtest\`
      bila masih ada — puppeteer-core + Chrome sistem): buka `/guru.html`, masukkan PIN salah
      (harus ditolak), PIN benar (rekap tampil).
- [ ] Commit + push + `vercel deploy --prod`, verifikasi status 200 halaman baru.

## 6. Keputusan yang BELUM diambil (tanyakan ke pemilik sebelum/saat eksekusi)

1. **1 PIN untuk seluruh sekolah, atau 1 PIN per guru/BK?**
   (Disarankan mulai: 1 PIN per sekolah, rotasi per semester; catat pilihan di dokumen.)
2. Kolom agregat final: setuju daftar §4 atau ada tambah/kurang?
3. Apakah kode_siswa boleh wajib diisi (saat ini opsional)? Rekomendasi: tetap opsional di web,
   tapi guru hanya bisa merekap siswa yang mengisi kode.

## 7. Batasan & larangan

- JANGAN commit file `apikey` / secret key / service_role ke repo atau ke Vercel. Hanya
  publishable key di `supabase.js` (itu memang publik by design).
- JANGAN buka akses tabel langsung (jangan tambah policy longgar "demi kepraktisan").
- JANGAN tampilkan nama/identitas asli di mana pun — sistem tidak menyimpannya, pertahankan itu.
- Perubahan schema WAJIB idempoten dan WAJIB ada query verifikasi di ujung file.
- Setiap klaim "sudah jalan" WAJIB dibuktikan eksekusi (test RPC + HTTP 200 + isi data nyata),
  bukan dari teks/ingatan.

## 8. Referensi file penting

- `supabase/schema.sql` (v2.2) — tabel + 3 RPC + query rekap + verifikasi
- `assets/js/supabase.js` — data layer local-first + RPC sync + status
- `assets/js/app.js` — anon_id, kode_siswa, nav, tema
- `assets/js/diary.js` + `diary.html` — pola form → `Db.insert` → pesan hasil (contoh untuk form PIN)
- `mitra.html` — alur UKS/BK/Puskesmas (tempat menautkan halaman guru)
- `HANDOVER.md`, `README_DEPLOY.md`, `docs/` — dokumen existing
