// SLEEPGEN v2 Pro — Skoring PSQI (Buysse et al. 1989; adaptasi remaja Indonesia Setyowati & Chung 2021)
(function(){
  'use strict';

  const KOMPONEN = [
    { key:'C1', field:'c1', nama:'Kualitas tidur dirasakan', tip:'Buat rutinitas tenang 30 menit sebelum tidur (redupkan lampu, jauhkan HP) agar tidur terasa lebih pulas.' },
    { key:'C2', field:'c2', nama:'Waktu sampai terlelap', tip:'Matikan layar minimal 30 menit sebelum tidur dan coba relaksasi napas dalam (teknik 4-7-8) di halaman Edukasi. Jika 20 menit belum mengantuk, bangun sebentar lalu kembali saat mata terasa berat.' },
    { key:'C3', field:'c3', nama:'Total jam tidur nyenyak', tip:'Remaja idealnya tidur 8–10 jam per malam. Majukan jam tidur secara bertahap 15–30 menit lebih awal.' },
    { key:'C4', field:'c4', nama:'Efisiensi waktu di kasur', tip:'Gunakan kasur khusus untuk tidur — hindari rebahan berlama-lama sambil main HP atau mengerjakan tugas di tempat tidur.' },
    { key:'C5', field:'c5', nama:'Gangguan di tengah malam', tip:'Jaga kamar tetap gelap, sejuk, dan tenang. Hindari minuman berkafein setelah pukul 15.00.' },
    { key:'C6', field:'c6', nama:'Penggunaan obat tidur', tip:'Jangan mengonsumsi obat bantu tidur tanpa resep dokter. Diskusikan keluhanmu bersama orang tua, Guru BK/UKS, atau dokter Puskesmas.' },
    { key:'C7', field:'c7', nama:'Energi & fokus di siang hari', tip:'Jam tidur–bangun yang konsisten (termasuk akhir pekan) dan gerak fisik siang/sore membantu fokus tetap tajam di kelas.' }
  ];

  function clampInt(x, min, max){
    const v = parseInt(x, 10);
    return isNaN(v) ? min : Math.min(max, Math.max(min, v));
  }

  function hitung(v){
    v = v || {};
    const C1 = clampInt(v.q6, 0, 3);

    const q2 = parseFloat(v.q2);
    let q2skor = 0;
    if(!isNaN(q2)){
      if(q2 <= 15) q2skor = 0;
      else if(q2 <= 30) q2skor = 1;
      else if(q2 <= 60) q2skor = 2;
      else q2skor = 3;
    }
    const sum2 = q2skor + clampInt(v.q5a, 0, 3);
    const C2 = sum2 === 0 ? 0 : (sum2 <= 2 ? 1 : (sum2 <= 4 ? 2 : 3));

    const q4raw = parseFloat(v.q4);
    const q4 = isNaN(q4raw) ? 0 : Math.max(0, Math.min(24, q4raw));
    const C3 = q4 > 7 ? 0 : (q4 >= 6 ? 1 : (q4 >= 5 ? 2 : 3));

    const bedMins = (window.Sleepgen && window.Sleepgen.durasiMenit)
      ? window.Sleepgen.durasiMenit(v.q1, v.q3) : null;
    let efisiensi = 0, C4 = 0, q4MelebihiKasur = false;
    if(bedMins && bedMins > 0){
      const rawEff = (q4 * 60 / bedMins) * 100;
      if(rawEff > 100.5) q4MelebihiKasur = true;
      efisiensi = Math.min(100, Math.round(rawEff));
      if(rawEff >= 85) C4 = 0;
      else if(rawEff >= 75) C4 = 1;
      else if(rawEff >= 65) C4 = 2;
      else C4 = 3;
    }

    const q5jVal = (v.q5j !== undefined && v.q5j !== '') ? clampInt(v.q5j, 0, 3) : 0;
    const sum5 = ['q5b','q5c','q5d','q5e','q5f','q5g','q5h','q5i']
      .reduce((acc, k) => acc + clampInt(v[k], 0, 3), 0) + q5jVal;
    const C5 = sum5 === 0 ? 0 : (sum5 <= 9 ? 1 : (sum5 <= 18 ? 2 : 3));

    const C6 = clampInt(v.q7, 0, 3);
    const sum7 = clampInt(v.q8, 0, 3) + clampInt(v.q9, 0, 3);
    const C7 = sum7 === 0 ? 0 : (sum7 <= 2 ? 1 : (sum7 <= 4 ? 2 : 3));

    const total = C1 + C2 + C3 + C4 + C5 + C6 + C7;
    return {
      C1, C2, C3, C4, C5, C6, C7,
      total,
      kategori: total <= 5 ? 'Baik' : 'Buruk',
      efisiensi,
      diTempatTidurMenit: bedMins,
      q4MelebihiKasur
    };
  }

  function interpretasi(total, hasil){
    const tipsKhusus = [];
    if(hasil){
      KOMPONEN.forEach(k => {
        const val = hasil[k.key];
        if(typeof val === 'number' && val >= 2) tipsKhusus.push({ nama: k.nama, skor: val, tip: k.tip });
      });
      tipsKhusus.sort((a,b) => b.skor - a.skor);
    }
    if(total <= 5){
      return {
        tone: 'good',
        label: 'Kualitas Tidur Baik',
        judul: 'Pola tidurmu saat ini terjaga dengan baik',
        saran: 'Pertahankan jam tidur teratur 8–10 jam tiap malam dan kurangi layar sebelum tidur. Kamu bisa mencatat Sleep Diary atau mengecek ulang bulan depan.',
        tipsKhusus
      };
    }
    if(total <= 10){
      return {
        tone: 'mid',
        label: 'Perlu Perhatian',
        judul: 'Tidurmu mulai butuh perhatian lebih',
        saran: 'Ini cukup umum dialami pelajar karena jadwal padat atau gawai malam hari. Coba perbaiki kebiasaan tidur selama 1–2 minggu lewat Tantangan 7 Hari dan Sleep Diary. Jika tidak membaik, ceritakan ke Guru BK atau UKS.',
        tipsKhusus
      };
    }
    return {
      tone: 'bad',
      label: 'Perlu Tindak Lanjut',
      judul: 'Keluhan tidurmu cukup sering muncul sebulan terakhir',
      saran: 'Sebaiknya diskusikan hasil ini bersama orang tua/wali, Guru BK, UKS, atau tenaga kesehatan di Puskesmas. Bawa ringkasan dari halaman Progres agar evaluasi lebih mudah.',
      tipsKhusus
    };
  }

  function renderScoreRing(total, tone){
    const pct = Math.min(1, Math.max(0, total / 21));
    const r = 44, circ = 2 * Math.PI * r;
    const dash = Math.round(circ * pct);
    return `<div class="score-ring ${tone}" aria-hidden="true">
      <svg viewBox="0 0 104 104">
        <circle class="ring-bg" cx="52" cy="52" r="${r}" />
        <circle class="ring-fg" cx="52" cy="52" r="${r}" stroke-dasharray="${dash} ${Math.round(circ)}" />
      </svg>
      <div class="ring-num"><b>${total}</b><span>/ 21</span></div>
    </div>`;
  }

  function renderKomponenHTML(row){
    const esc = window.Sleepgen ? window.Sleepgen.esc : (s => String(s));
    const lvl = v => ['Baik','Ringan','Cukup','Tinggi'][v] || String(v);
    return '<div class="comp-bars">' + KOMPONEN.map(k => {
      const raw = row[k.key] != null ? row[k.key] : row[k.field];
      const val = clampInt(raw, 0, 3);
      const w = Math.max(Math.round((val / 3) * 100), 7);
      return `<div class="comp-row">
        <div class="comp-head">
          <span>${esc(k.nama)}</span>
          <span class="comp-val lv${val}">${lvl(val)} (${val}/3)</span>
        </div>
        <div class="comp-track" aria-hidden="true"><div class="comp-fill lv${val}" style="width:${w}%"></div></div>
      </div>`;
    }).join('') + '</div>';
  }

  window.PSQI = { KOMPONEN, hitung, interpretasi, renderScoreRing, renderKomponenHTML };
})();
