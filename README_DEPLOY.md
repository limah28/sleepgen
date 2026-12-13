# SLEEPGEN — Deploy Opsi B (Vercel + Supabase, tanpa login, gratis)

Prototipe BKP: Sleep Education for Healthy Generation untuk remaja SMA/SMK.

## 1. Struktur
```
index.html      Beranda
edukasi.html    Materi tidur sehat
skrining.html   PSQI + scoring otomatis
diary.html      Sleep Diary + Reminder
tantangan.html  Tantangan 7 hari
progres.html    Grafik + riwayat (Chart.js)
mitra.html      UKS / BK / Puskesmas + Tim
privasi.html    Persetujuan & kerahasiaan
assets/css/style.css
assets/js/app.js        anon_id tanpa login
assets/js/supabase.js   config + fallback lokal  <-- ISI URL & KEY DI SINI
assets/js/psqi.js | diary.js | challenge.js | progres.js | reminder.js
supabase/schema.sql
vercel.json
```

Tanpa config Supabase pun website **tetap jalan MODE LOKAL** (localStorage). Cocok untuk demo offline/sidang.

## 2. Database gratis (5 menit, tanpa kartu kredit)
1. Buka supabase.com → Sign up → New Project (region Singapore, free).
2. SQL Editor → New Query → paste isi `supabase/schema.sql` → Run.
   Membuat tabel: `screenings, sleep_diaries, challenges, reminders` + RLS prototipe.
3. Project Settings → API → copy `Project URL` + `anon public key`.
4. Buka `assets/js/supabase.js`, isi:
```js
window.SUPABASE_URL = "https://xyz.supabase.co";
window.SUPABASE_ANON_KEY = "eyJ...";
```
5. Refresh website → banner berubah jadi "Terhubung ke database".

Catatan free tier: project pause bila 7 hari tidak aktif → tinggal Unpause di dashboard. Jangan simpan data sensitif di policy prototipe ini.

## 3. Hosting gratis di Vercel (dapat subdomain *.vercel.app)
Opsi termudah — tanpa install:
1. Push folder ini ke GitHub (repo misal `sleepgen`).
2. Buka vercel.com → Sign up with GitHub → Add New Project → Import `sleepgen` → Deploy.
3. Jadi: `https://sleepgen-xxx.vercel.app` — bisa diganti di Settings → Domains (tetap gratis `*.vercel.app`).
4. Setiap push ke GitHub = auto-deploy + preview URL.

Alternatif 100% gratis lain (juga subdomain gratis):
- Netlify: drag folder → dapat `*.netlify.app`
- Cloudflare Pages: `*.pages.dev`
- GitHub Pages: `username.github.io/sleepgen` (statis saja, DB tetap Supabase)

Custom domain `.com` gratis yang legit tidak ada. Freenom sudah mati. Kalau mau murah: `.my.id` ± Rp 10-20rb/thn di registrar resmi, lalu sambungkan ke Vercel.

## 4. Coba lokal (Windows)
```powershell
# opsi 1: python
python -m http.server 8000
# buka http://localhost:8000

# opsi 2: node
npx serve .
```

## 5. Alur demo untuk sidang (3 menit)
1. Beranda → tunjukkan ID anonim + statistik.
2. Edukasi → 8-10 jam + sleep hygiene.
3. Skrining → isi 1 contoh → skor Buruk/Baik + saran + tersimpan.
4. Diary → isi 1 malam → durasi otomatis.
5. Progres → grafik + riwayat → Print PDF untuk BK.

## 6. Batasan prototipe & next step
- PSQI: pakai versi Indonesia valid (Setyowati & Chung 2021), patuhi ketentuan instrumen. Hasil = skrining, bukan diagnosis.
- RLS saat ini terbuka untuk demo. Produksi: tambah auth guru (Supabase Auth) + policy per kode_siswa + audit.
- Reminder saat ini browser notification (harus buka halaman). Produksi: push via service worker / WA gateway sekolah.
