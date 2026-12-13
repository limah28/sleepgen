# SLEEPGEN — Sleep Education for Healthy Generation

Prototipe BKP Proyek Independen (Kelompok 4, Institut Kesehatan Payung Negeri Pekanbaru).

Media edukasi + skrining awal (PSQI) + pemantauan tidur untuk remaja SMA/SMK. Tanpa login, pakai Supabase + ID anonim.

Live demo (setelah deploy Vercel): lihat `README_DEPLOY.md`

## Jalankan lokal
```powershell
python -m http.server 8000
# buka http://localhost:8000
```

## Setup database + hosting
Lihat lengkap di `README_DEPLOY.md`:
1. Supabase → Run `supabase/schema.sql` → isi `assets/js/supabase.js`
2. Push ke GitHub → Import di Vercel → Deploy (dapat `*.vercel.app` gratis)
