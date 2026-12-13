# HANDOVER — SLEEPGEN (tesWebTiti)

Untuk agent berikutnya. Baca seluruh file ini dulu, lalu kerjakan bagian **"Tugas berikutnya"**.
Pemilik proyek meminta **perombakan cukup besar**: buang/ubah apa pun yang tidak valid, tidak relevan, atau UI yang sia-sia.

## 1. Gambaran proyek
- Website statis (HTML/CSS/JS murni, tanpa build) untuk **edukasi, skrining PSQI, sleep diary, tantangan 7 hari, dan pemantauan tidur remaja SMA/SMK**. Tugas kuliah BKP Kelompok 4 (IKes Payung Negeri Pekanbaru). Bahasa: Indonesia. Target pengguna: **pelajar** (input harus minim usaha).
- Hosting rencana: Vercel (`vercel.json`, `.vercelignore`). Backend rencana: Supabase, tanpa login, memakai `anon_id` (UUID di localStorage).
- Halaman: `index, edukasi, skrining, diary, tantangan, progres, mitra, privasi .html`.
- JS: `assets/js/app.js` (anon id, nav, hamburger, tema gelap, chip jam cepat), `supabase.js` (lapisan data), `psqi.js` (skoring), `diary.js`, `challenge.js`, `progres.js`, `reminder.js`.
- CSS tunggal: `assets/css/style.css` (token warna di `:root`, mode gelap `[data-theme="dark"]` di akhir file).
- Menjalankan lokal: Python tidak terpasang di mesin ini, PowerShell memblokir `npx.ps1`. Pakai server Node 1 baris:
  `node -e "const h=require('http'),f=require('fs'),p=require('path');const r='d:/PyProject/tesWebTiti';const m={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml'};h.createServer((q,s)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u=='/')u='/index.html';const fp=p.join(r,u);f.readFile(fp,(e,d)=>{if(e){s.writeHead(404);return s.end('nf')}s.writeHead(200,{'Content-Type':m[p.extname(fp)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d)})}).listen(8765)"`
  (port 8000 sudah dipakai proses lain). Server yang saya jalankan sudah dihentikan/ perlu dijalankan ulang.
- File berakhir baris campuran (LF/CRLF); `edit_file` bekerja, tapi hati-hati saat regex.
- `git` menolak repo ("dubious ownership"); tidak ada riwayat yang bisa diandalkan dari sini.

## 2. Yang sudah dikerjakan (sesi ini)
**UI/UX umum**
- Font minimum 12px, isi 16px; kontras `--muted` & `--teal-dark` dinaikkan.
- Navigasi: huruf biasa 14px; ≤1060px jadi tombol **Menu** (dropdown, Esc/klik luar menutup); tombol tema gelap/terang; skip-link; `aria-current`; fokus keyboard; target sentuh 44px; `prefers-reduced-motion`.
- Mode gelap penuh (token + override). Warna Chart.js mengikuti tema (halaman reload saat tema diganti di halaman bergrafik).
- Beranda: ikon emoji → SVG; teks internal ("BAB II", "BKP Kelompok 4") dihapus dari hero/fitur.
- Hasil skrining dilunakkan (label "Kualitas tidur baik" / "Perlu perhatian", nada kuning untuk skor 6–10).

**Input dipermudah**
- PSQI (`skrining.html`): Q1/Q3 = chip jam + kolom "Jam lain"; Q2/Q4 = pilihan teks (nilai dipetakan: Q2 → 10/25/45/75 menit; Q4 → 8/6.5/5.5/4 jam agar skor PSQI tetap benar); Q5a–j & Q6–Q9 = tombol 0–3 tanpa nilai awal; tombol "Isi semua Tidak pernah"; progress bar sticky 18 pertanyaan; baris belum dijawab ditandai.
- Diary: 4 langkah bernomor, chip jam, tanggal+catatan disembunyikan di `<details>`, tombol "Samakan dengan catatan terakhir", label bintang "Dipilih: …".

**Data layer & backend** (`supabase.js`, `supabase/schema.sql`)
- Ditemukan: **project Supabase di `supabase.js` tidak ada** (DNS `wtdtspqggwvuyomfkvuj.supabase.co` NXDOMAIN di 8.8.8.8 & 1.1.1.1). Itu sebab "Failed to fetch" dan data "tidak tersimpan" di server.
- Kode lama menelan error diam-diam, RLS `using(true)` (siapa pun bisa baca/ubah/hapus semua data), diary tanggal sama gagal (unique), tantangan un-check bangkit lagi, key localStorage `sleepgen_challenges` bentrok. **Semua sudah diperbaiki di kode.**
- `Db` kini: simpan lokal dulu (`sleepgen_db_<tabel>`, flag `_synced`/`_rejected`) → coba kirim via RPC `sg_save`; baca via RPC `sg_list`; antrean sinkron otomatis (`Db.flush`), banner status di `#db-status`, hasil `insert` = `{where:'cloud'|'local'|'demo', rejected, error}`. Mode **data contoh** (`Db.loadDemo/clearDemo`, tombol di `progres.html`) menyimpan dummy di `sleepgen_demo_*`, tidak menyentuh DB.
- `schema.sql` v2: tabel terkunci (RLS tanpa policy + `revoke`), hanya `sg_save`/`sg_list` (SECURITY DEFINER, validasi, batas jumlah, upsert diary/tantangan/reminder). Query rekap guru di akhir file.
- Tes otomatis Node untuk lapisan data lulus (`%TEMP%\sgtest\t.js`, 17 asersi; bisa dibuat ulang). UI diuji di browser (desktop & 390px, terang & gelap).

## 3. BELUM dikerjakan / belum terverifikasi
1. **Supabase belum disiapkan.** Pemilik harus: cek/buat project, isi `SUPABASE_URL` + key di `assets/js/supabase.js`, jalankan seluruh `supabase/schema.sql` di SQL Editor. Setelah itu uji: isi 1 skrining → harus muncul "✓ Hasil tersimpan di database"; cek baris di Table Editor; coba baca langsung tabel dengan anon key (harus ditolak) dan RPC `sg_list` dengan anon_id orang lain (harus kosong).
2. **`schema.sql` belum pernah dijalankan** (tidak ada Postgres di sini) — kemungkinan ada typo. Jalankan & perbaiki. Pastikan idempoten di DB yang sudah berisi data v1.
3. Halaman `edukasi.html`, `tantangan.html`, `mitra.html`, `privasi.html`, `README_DEPLOY.md` **tidak saya baca/audit isinya** (hanya penyesuaian font-size). Perlu audit konten.
4. Dark mode: belum diperiksa menyeluruh di `edukasi`, `mitra`, `privasi`, `tantangan`.
5. Reminder (`reminder.js`) belum diaudit ulang; lihat 4.

## 4. Audit: kandidat dibuang / dirombak (keputusan pemilik: "rombak cukup banyak")
**Validitas konten / klaim**
- `index.html`: statistik **"68,7% siswa SMK Perbankan Riau 2024"** — sumber tidak jelas ("bahan awal proposal"). Verifikasi dengan PDF proposal (`PROPOSAL BKP KLP 4 (1).pdf`) atau hapus/beri sitasi.
- PSQI **disederhanakan** (`psqi.js`): tidak persis instrumen asli (mis. C4 efisiensi, Q5j teks bebas+skala dobel, Q2/Q4 kini kategori). Teks halaman mengklaim "versi Indonesia valid (Setyowati & Chung 2021)" dan "mengikuti ketentuan instrumen" → **klaim bisa menyesatkan**. Pilih: pakai item & skoring resmi (cek izin/lisensi PSQI) atau ubah klaim menjadi "terinspirasi PSQI, bukan alat diagnostik".
- Ambang "skor >5 = Buruk" berasal dari PSQI dewasa; validitas untuk remaja perlu dicantumkan sebagai keterbatasan. Rentang 6–10 ("ringan–sedang") **bukan** kategori resmi PSQI — hapus atau beri label "saran aplikasi".
- Rekomendasi tidur 8–10 jam (AASM, Paruthi 2016) sudah benar untuk usia 13–18; cek bahwa tiap halaman konsisten.
- `mitra.html` memuat **nama tim + NIM mahasiswa** dan pembimbing di halaman publik → pertimbangkan hapus/pindah (privasi, tidak relevan bagi siswa).
- `privasi.html`: **pastikan sesuai kenyataan** (data dikirim ke Supabase? disimpan di perangkat? kode siswa?). Perlu persetujuan orang tua/sekolah untuk data siswa di bawah umur & data kesehatan — kini tidak ada alur persetujuan (consent) di UI. Dengan RLS v2 guru tidak punya dashboard sendiri (rekap via Supabase dashboard saja).

**UI/fitur yang kemungkinan sia-sia / berlebihan**
- Beranda punya 3 bagian saling tumpang tindih: kartu "Jelajahi" (3), "6 fitur" (6), "Cara pakai" (3). Gabungkan jadi satu alur: hero → 3 langkah → CTA. Field Kode Siswa di dalam kartu "Cara pakai" membingungkan; pindahkan ke tempat yang relevan (mis. satu kali di skrining/profil kecil).
- `page-hero` besar + ilustrasi di setiap halaman mendorong konten ke bawah; kecilkan/hapus ilustrasi yang tidak informatif (`assets/img/*.svg`). Wordmark besar bergaya "shadow" di hero berlebihan.
- Footer 3 kolom berulang di tiap halaman; navigasi 8 menu terlalu banyak → gabungkan (mis. Beranda · Edukasi · Skrining · Catatan · Progres; Tantangan masuk Catatan; Mitra+Privasi ke footer).
- **Reminder** hanya bekerja bila tab terbuka (Notification API + setInterval) — nyaris tak berguna di HP siswa. Hapus atau ganti (mis. ekspor ke kalender `.ics` / saran alarm HP).
- Tantangan 7 hari: centang manual tanpa dampak ke progres/diary; pertimbangkan hubungkan ke data diary (hari tercapai otomatis) atau sederhanakan jadi checklist di halaman Catatan.
- Halaman Progres: tombol "Cetak/Simpan PDF" + salinan skrining ke BK OK, tapi kartu "Cetak" bisa ringkas. Grafik PSQI hanya masuk akal bila ≥2 data.
- Emoji di halaman selain beranda (hero chip, `icon-tile`, `empty-state`) belum diganti SVG — pilih satu gaya ikon.
- Tema gelap: dipertahankan hanya jika dipakai; bila dibuang, hapus blok `MODE GELAP` + tombol di `app.js`.
- File non-situs di root: `IMG-20261213-WA000x.jpg` (mockup desain), `VID-…mp4` (5,7 MB), `PROPOSAL … .pdf` → pindahkan ke folder `docs/` (sudah diabaikan Vercel via `.vercelignore`). Mockup JPG menunjukkan arah desain yang lebih sederhana (nav: Beranda/Edukasi/Skrining/Catatan/Tips/Pemantauan; kartu ikon besar) → bisa jadi acuan rombak.
- `README.md`/`README_DEPLOY.md`: masih menyebut `python -m http.server`; perbarui setelah rombak + instruksi Supabase v2.

## 5. Tugas berikutnya (urutan disarankan)
1. Tanya/ikuti keputusan pemilik soal Supabase (buat project baru? tetap lokal saja?). Jika online: isi config + jalankan schema + uji RPC + uji aman (lihat 3.1).
2. Audit isi 4 halaman yang belum dibaca (3.3) terhadap proposal PDF; hapus klaim tak valid (bagian 4).
3. Rombak IA/navigasi & beranda (kurangi menu & duplikasi), hapus fitur sia-sia (reminder, dsb.), satukan Kode Siswa + consent.
4. Samakan gaya ikon, rapikan hero, periksa dark mode semua halaman, tes ulang di 390px & 1280px.
5. Perbarui README, pindahkan aset non-situs ke `docs/`.
6. Jalankan ulang tes manual: skrining penuh, diary simpan/ulang tanggal sama, tantangan centang/lepas + reload, mode contoh, banner offline.

## 6. Catatan teknis penting (jangan dilanggar)
- `Db.insert/list` kontrak: lihat `supabase.js`; jangan tulis langsung ke `localStorage` untuk tabel data. Kunci lokal `sleepgen_db_*`; `sleepgen_challenges` = peta centang UI (jangan dipakai sebagai tabel).
- Skoring PSQI membaca `q2` (menit) & `q4` (jam) numerik; jika UI diubah, jaga pemetaan nilai.
- `kode_siswa` = data pribadi semi-identitas; jangan tampilkan ke publik.
- Kunci "publishable/anon" memang publik; keamanan bergantung pada RLS/RPC v2 — jangan kembalikan policy `using (true)`.
- Jangan simpan service-role key di repo.
