# SLEEPGEN — Sleep Education for Healthy Generation

Media edukasi, skrining awal kualitas tidur (PSQI), Sleep Diary, pengingat jadwal tidur (ekspor `.ics`), tantangan 7 hari, dan pemantauan progres untuk remaja SMA/SMK.

Program BKP Proyek Independen — Kelompok 4, Institut Kesehatan Payung Negeri Pekanbaru.

## Fitur Utama
- **Edukasi Tidur (`edukasi.html`)** — kebutuhan tidur remaja 8–10 jam (AASM), manfaat vs dampak begadang, 6 kebiasaan sleep hygiene, checklist 8 langkah, mitos vs fakta interaktif.
- **Skrining Kualitas Tidur (`skrining.html`)** — mengacu pada PSQI (Buysse et al. 1989; adaptasi remaja Indonesia Setyowati & Chung 2021) dengan skoring 7 komponen (C1–C7), persetujuan pengguna, dan saran berbasis komponen tertinggi.
- **Sleep Diary & Pengingat (`diary.html`)** — pencatatan cepat 1 ketuk, hitung durasi otomatis, grafik 7 hari, edit riwayat, kalkulator target tidur, dan ekspor pengingat harian ke kalender HP (`.ics`).
- **Tantangan 7 Hari (`tantangan.html`)** — 7 misi tidur sehat yang terhubung dengan petunjuk dari Sleep Diary + reset siklus.
- **Pemantauan Progres (`progres.html`)** — 4 KPI terpadu, grafik tren 14 hari, rincian/tren PSQI, mode data contoh, dan cetak PDF untuk diskusi dengan Guru BK/UKS.
- **Sekolah & Privasi (`mitra.html`, `privasi.html`)** — panduan UKS/BK/Puskesmas, alur rujukan, serta ekspor & hapus data mandiri.
- **Portal Guru BK & Admin (`guru.html`)** — rekap agregat per Kode Siswa (tanpa nama asli), bendera *Perlu Perhatian*, detail konseling per kode, ekspor CSV/PDF, serta panel Admin untuk kelola data per kode, rotasi kode akses guru, dan audit log.

## Menjalankan Secara Lokal

Website ini 100% statis (HTML/CSS/JS murni, tanpa build) dan langsung jalan dalam **Mode Lokal** (`localStorage`).

Menggunakan Node.js (Windows PowerShell):
```powershell
node -e "const h=require('http'),f=require('fs'),p=require('path');const m={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml'};h.createServer((q,s)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';const fp=p.join(process.cwd(),u);f.readFile(fp,(e,d)=>{if(e){s.writeHead(404);return s.end('Not found')}s.writeHead(200,{'Content-Type':m[p.extname(fp)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d)})}).listen(8765,()=>console.log('http://localhost:8765'))"
```
Lalu buka `http://localhost:8765`.

## Setup Database Online & Hosting
Lihat panduan lengkap di [README_DEPLOY.md](README_DEPLOY.md):
1. Supabase → Jalankan `supabase/schema.sql` (v2.3, RLS terkunci via 7 RPC aman) → buat kode akses Admin & Viewer pertama di SQL Editor.
2. Deploy ke Vercel (`vercel.json` sudah mendukung `cleanUrls`; `.vercelignore` mengecualikan `apikey`, `docs/`, `supabase/`, dan file internal).
