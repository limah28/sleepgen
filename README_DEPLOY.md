# SLEEPGEN — Panduan Deploy (Vercel + Supabase Opsional, Gratis)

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
assets/
  css/style.css   Desain sistem (Mode Terang & Mode Malam)
  img/*.svg       Logo & ilustrasi ringan
  js/app.js       ID anonim, tema malam, navigasi, utilitas waktu
  js/supabase.js  Lapisan data (local-first + sinkronisasi RPC Supabase)
  js/psqi.js      Skoring PSQI (C1–C7) & interpretasi
  js/diary.js     Sleep Diary & grafik mingguan
  js/reminder.js  Kalkulator target tidur & generator kalender .ics
  js/challenge.js Tantangan 7 hari + deteksi pola dari diary
  js/progres.js   Dashboard progres & laporan cetak
supabase/
  schema.sql      Schema Supabase v2.1 (tabel terkunci RLS + 3 RPC aman)
docs/             Proposal PDF & mockup referensi (diabaikan saat deploy Vercel)
vercel.json       Konfigurasi cleanUrls & header keamanan
```

Tanpa konfigurasi Supabase pun website **langsung berjalan mulus dalam Mode Lokal** (`localStorage`). Cocok untuk demo offline, sidang, maupun penggunaan pribadi.

## 2. Mengaktifkan Database Online Gratis di Supabase (Opsional, ±5 menit)
1. Buka [supabase.com](https://supabase.com) → **New Project** (pilih region *Singapore*, paket Free).
2. Buka **SQL Editor** → **New query** → salin seluruh isi `supabase/schema.sql` → klik **Run**.
   - Membuat 4 tabel: `screenings`, `sleep_diaries`, `challenges`, `reminders`.
   - Mengunci seluruh tabel dengan **Row Level Security (RLS)** tanpa policy terbuka dan mencabut akses langsung dari `anon`/`authenticated`.
   - Membuat 3 fungsi aman (`SECURITY DEFINER`): `sg_save`, `sg_list`, dan `sg_delete_my_data` yang memvalidasi data dan membatasi akses hanya pada `anon_id` milik perangkat pemanggil.
3. Buka **Project Settings → API**, salin **Project URL** dan **anon / publishable key**.
   - **Jangan pernah** menaruh `service_role` key di kode frontend!
4. Buka `assets/js/supabase.js` baris 10–11, lalu isi:
```js
window.SUPABASE_URL = "https://project-kamu.supabase.co";
window.SUPABASE_ANON_KEY = "sb_publishable_atau_eyJ...";
```
5. Muat ulang website → indikator status di footer berubah menjadi **Tersinkron ke cloud**.

### Daftar Uji Setelah Menghubungkan Supabase
- Isi 1 skrining di `skrining.html` → harus muncul pesan *"✓ Hasil tersimpan di cloud & perangkat"*.
- Periksa baris baru muncul di **Table Editor → screenings**.
- Uji keamanan: coba akses langsung `GET /rest/v1/screenings` dengan anon key → harus ditolak/kosong.
- Uji isolasi: panggil `sg_list('screenings', 'anon-id-orang-lain', 10)` → harus mengembalikan `[]`.
- Uji hapus mandiri: klik **Hapus Semua Dataku** di `privasi.html` → data perangkat tersebut terhapus di browser dan di Supabase.
- Untuk rekap sekolah (Guru BK/peneliti): jalankan query rekap di bagian bawah `supabase/schema.sql` lewat **SQL Editor** (role `postgres`).

## 3. Hosting Gratis di Vercel
1. Push repository ini ke GitHub.
2. Buka [vercel.com](https://vercel.com) → **Add New Project** → impor repository → klik **Deploy**.
3. `vercel.json` otomatis mengaktifkan `cleanUrls` (`/edukasi`, `/skrining`, dll.) dan header keamanan dasar; `.vercelignore` otomatis mengecualikan folder `docs/` dan `supabase/`.

## 4. Alur Demo Sidang (±3 menit)
1. **Beranda**: Coba *Kalkulator Jam Tidur Remaja* (pilih jam bangun `05:30` → lihat jam tidur ideal & jam stop HP) dan tunjukkan tombol *Mode Malam* di kanan atas.
2. **Edukasi**: Tunjukkan rekomendasi 8–10 jam (AASM), perbandingan interaktif *Tidur Cukup vs Begadang*, dan kartu *Mitos vs Fakta*.
3. **Skrining PSQI**: Isi 1 skrining (gunakan tombol cepat *"Isi semua Tidak pernah"*) + centang persetujuan → tunjukkan skor, rincian visual 7 komponen (C1–C7), dan saran terarah.
4. **Sleep Diary & Pengingat**: Catat 1 malam → durasi otomatis & grafik 7 hari; uji unduh alarm kalender `.ics`.
5. **Tantangan & Progres**: Klik **Muat data contoh** di `progres.html` untuk melihat grafik tren 14 hari + tren PSQI 3 titik + tombol **Cetak / Simpan PDF** untuk Guru BK/UKS.
6. **Privasi**: Tunjukkan kontrol mandiri (*Unduh Salinan JSON* & *Hapus Semua Dataku*).

## 5. Batasan & Etika
- **PSQI**: Mengacu pada Buysse et al. (1989) & adaptasi remaja Indonesia (Setyowati & Chung, 2021). Hasil merupakan **skrining awal**, bukan diagnosis medis dan tidak untuk melabeli siswa.
- **Persetujuan**: Pelajar berusia &lt;17 tahun disarankan mengisi dengan sepengetahuan orang tua/wali atau pendampingan Guru BK/UKS.
- **Pengingat**: Notifikasi web browser hanya aktif ketika tab terbuka; fitur ekspor **Kalender HP (`.ics`)** disediakan agar alarm harian tetap berbunyi di Android/iOS walau browser ditutup.
