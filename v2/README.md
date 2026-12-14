# SLEEPGEN v2 Pro

Versi produksi bersih & profesional dari **SLEEPGEN** yang **berbagi database Supabase yang sama** dengan versi v1 (folder root) tanpa mengubah satu pun file v1.

## Peningkatan Utama v2 Pro
- **Smart-Sticky Navigation (`headroom`)**: seluruh 9 halaman dapat diakses langsung tanpa tombol hamburger show/hide; header menyelinap saat scroll turun dan muncul instan saat scroll naik.
- **UI/UX Bersih & Fokus Pelajar**:
  - Memangkas jargon teknis (`ID anonim` di footer, badge status DB permanen, duplikasi teks/kartu, tombol notifikasi web yang tidak efektif, kartu data contoh besar di dashboard siswa).
  - **Beranda adaptif**: menampilkan ringkasan personal otomatis jika siswa sudah memiliki catatan + Kalkulator Jam Tidur langsung di hero.
  - **Skrining PSQI 3-Langkah (Wizard)** terfokus 1 kolom dengan visual *Score Ring* SVG & 7 batang komponen.
  - **Mode pratinjau** tetap tersedia secara tenang melalui tautan kecil saat data kosong atau URL `?demo=1`.
- **Portal Guru BK & Admin Kelas SaaS (`guru.html`)**:
  - Login terfokus + dukungan **token sesi 30 menit** di `sessionStorage` (refresh tidak memutus kerja guru; PIN tidak pernah tersimpan; fallback otomatis bila Supabase masih di v2.3).
  - 5 Tab terpisah: **Rekap Siswa**, **Rekap per Kelas**, **Kelola Kode Guru** (dengan tombol *Salin Kode* 1-klik), **Kelola Data**, dan **Log Audit** terfilter.
  - **Slide-over Detail Drawer** dengan tombol **Cetak Siswa Ini** (mencetak lembar konseling 1 siswa saja) serta tampilan **kartu responsif di HP** (tanpa scroll tabel kanan-kiri).

## Menjalankan Lokal (folder `v2/`)
```powershell
cd v2
node -e "const h=require('http'),f=require('fs'),p=require('path');const m={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript;charset=utf-8','.svg':'image/svg+xml'};h.createServer((q,s)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';let fp=p.join(process.cwd(),u);if(!f.existsSync(fp)&&!p.extname(fp)&&f.existsSync(fp+'.html'))fp+='.html';f.readFile(fp,(e,d)=>{if(e){s.writeHead(404);return s.end('nf')}s.writeHead(200,{'Content-Type':m[p.extname(fp)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d)})}).listen(8766,()=>console.log('http://localhost:8766'))"
```

## Upgrade Aditif Database Opsional (v2.4)
`v2/` langsung berjalan dengan database v2.3 yang sudah ada. Untuk mengaktifkan **token sesi 30 menit** dan **proteksi brute-force progresif anti-DoS** (100% kompatibel dengan v1), jalankan `v2/supabase/upgrade_v24_session.sql` di Supabase SQL Editor.

## Deploy Terpisah di Vercel
Buat project Vercel baru dari repo yang sama dengan mengatur **Root Directory = `v2`** (atau deploy langsung dari folder `v2/` via `vercel deploy --prod`).
