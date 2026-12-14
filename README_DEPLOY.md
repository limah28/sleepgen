# SLEEPGEN — Panduan Deploy & Setup Portal Guru/Admin (v2.3)

Prototipe BKP Proyek Independen Kelompok 4: *Sleep Education for Healthy Generation* untuk remaja SMA/SMK.

## 1. Struktur Folder
```text
index.html        Beranda + Kalkulator Jam Tidur Remaja
edukasi.html      Materi tidur sehat + Mitos vs Fakta
skrining.html     Skrining kualitas tidur (PSQI) + 7 komponen + persetujuan
diary.html        Sleep Diary + Grafik 7 hari + Pengingat (.ics)
tantangan.html    Tantangan Tidur Sehat 7 Hari
progres.html      Dashboard KPI + Grafik 14 hari + Cetak PDF BK/UKS
mitra.html        Panduan UKS, Guru BK, Puskesmas & Alur Rujukan
privasi.html      Kebijakan Privasi + Ekspor & Hapus Data Mandiri
guru.html         Portal Guru BK/UKS (Viewer) & Admin Pengelola ber-kode-akses
assets/
  css/style.css   Desain sistem (Mode Terang & Mode Malam, navigasi tampil semua)
  img/*.svg       Logo & ilustrasi ringan
  js/app.js       ID anonim, kode_siswa, tema malam, navigasi, utilitas waktu
  js/supabase.js  Lapisan data (local-first + sinkronisasi RPC Supabase)
  js/psqi.js      Skoring PSQI (C1–C7) & interpretasi
  js/diary.js     Sleep Diary & grafik mingguan
  js/reminder.js  Kalkulator target tidur & generator kalender .ics
  js/challenge.js Tantangan 7 hari + deteksi pola dari diary
  js/progres.js   Dashboard progres & laporan cetak
  js/guru.js      Portal rekap Guru (Viewer) & manajemen Admin
supabase/
  schema.sql      Schema Supabase v2.3 (semua tabel terkunci RLS + 7 RPC aman)
docs/             Proposal PDF & mockup referensi (diabaikan saat deploy Vercel)
vercel.json       Konfigurasi cleanUrls & header keamanan
```

## 2. Setup / Upgrade Database Supabase ke v2.3
1. Buka **Supabase Dashboard → SQL Editor → New query**.
2. Salin seluruh isi `supabase/schema.sql` (v2.3, aman dijalankan ulang / idempoten) → klik **Run**.
3. Pastikan hasil query verifikasi di akhir menampilkan **7 fungsi RPC aktif**:
   `sg_admin_delete_kode`, `sg_admin_manage_access`, `sg_delete_my_data`, `sg_guru_detail`, `sg_guru_rekap`, `sg_list`, `sg_save`.
4. **Buat Kode Akses Admin & Guru Pertama** (jalankan 1× di SQL Editor, ganti teks kode dengan sandi pilihan Anda minimal 8 karakter):
```sql
-- 1) Kode Admin Utama (pegang sendiri / koordinator — bisa kelola kode guru & hapus per kode)
insert into guru_access(label, role, pin_hash)
values ('Admin Utama SLEEPGEN', 'admin', extensions.crypt('GANTI-ADMIN-2026', extensions.gen_salt('bf', 10)));

-- 2) Kode Guru BK / UKS (Viewer read-only — bisa juga dibuat/dirotasi langsung dari web oleh Admin)
insert into guru_access(label, role, pin_hash)
values ('Guru BK Semester 1', 'viewer', extensions.crypt('BK-SEKOLAH-2026', extensions.gen_salt('bf', 10)));
```
5. Pastikan `window.SUPABASE_URL` dan `window.SUPABASE_ANON_KEY` (publishable key) di `assets/js/supabase.js` sesuai dengan Project Settings → API.
   - **JANGAN PERNAH** menaruh `service_role` / secret key di kode JS, commit ke Git, atau deploy ke Vercel. File lokal `apikey` sudah masuk `.gitignore` dan `.vercelignore`.

## 3. Cara Rotasi Kode & Reset Kunci Brute-Force
- **Rotasi kode Guru (`viewer`) per semester**: cukup masuk ke `guru.html` memakai kode `admin` → buka bagian **Buat Kode Akses Guru Baru** → klik **Buat Kode Acak** → simpan, lalu klik **Nonaktifkan** pada kode semester lama.
- **Jika terkunci 15 menit saat uji coba (5× salah)**: tunggu 15 menit, atau reset instan dari SQL Editor:
```sql
update guru_auth_guard set failed_attempts = 0, locked_until = null where id = 1;
```

## 4. Deploy ke Vercel
- Otomatis via Git push ke branch `main`, atau manual dari folder repo:
  `npx -y vercel deploy --prod --yes --scope yosimida`
- `.vercelignore` mengecualikan `apikey`, `docs/`, `supabase/`, `guru-backend.md`, `HANDOVER.md`, dan `README*.md`.

## 5. Daftar Uji Pasca-Deploy
1. **Keamanan tabel**: akses langsung `GET /rest/v1/screenings` atau `GET /rest/v1/guru_access` memakai publishable key → harus ditolak/kosong.
2. **Alur siswa**: isi 1 skrining di `skrining.html` dengan `Kode Siswa` tes (mis. `TES-BK-01`) → status harus *"✓ Hasil tersimpan di cloud & perangkat"*.
3. **Portal Guru (`guru.html`)**:
   - Masukkan kode salah → harus ditolak dengan informasi sisa percobaan.
   - Masukkan kode **Viewer** → rekap tampil, tombol **Detail**, **Unduh CSV**, **Cetak PDF** aktif, panel **Admin** tersembunyi.
   - Masukkan kode **Admin** → panel kelola tampil; uji hapus kode `TES-BK-01` dan cek tercatat di **Log Audit Akses**.
4. **Menu tampil semua**: cek di Desktop & Mobile (390px) seluruh 9 menu langsung terlihat tanpa tombol hamburger.

## 6. Etika & Batasan
- **PSQI**: Mengacu pada Buysse et al. (1989) & adaptasi remaja Indonesia (Setyowati & Chung, 2021). Hasil merupakan **skrining awal**, bukan diagnosis medis.
- **Privasi Guru/BK**: Portal `guru.html` hanya menyajikan agregat per `kode_siswa` tanpa nama asli dan tanpa `anon_id` mentah. Hasil skrining dilarang digunakan untuk melabeli atau mendiskriminasi siswa.
