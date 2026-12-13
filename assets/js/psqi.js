// PSQI scoring mengacu pada Buysse et al. (1989) & adaptasi remaja Indonesia (Setyowati & Chung, 2021)
// Catatan: hasil merupakan skrining awal kualitas tidur, BUKAN diagnosis medis.
(function(){
  'use strict';

  const KOMPONEN = [
    {
      key: 'C1', field: 'c1', nama: 'Kualitas Tidur Subjektif',
      ringkas: 'Penilaianmu sendiri tentang seberapa nyenyak tidurmu',
      tip: 'Coba buat rutinitas tenang 30 menit sebelum tidur (redupkan lampu, jauhkan HP) agar tidur terasa lebih pulas.'
    },
    {
      key: 'C2', field: 'c2', nama: 'Waktu Menuju Tidur (Latensi)',
      ringkas: 'Berapa lama kamu butuh waktu sampai benar-benar terlelap',
      tip: 'Matikan layar HP/game minimal 30–60 menit sebelum tidur. Jika 20 menit belum mengantuk, bangun sebentar lalu kembali saat mengantuk.'
    },
    {
      key: 'C3', field: 'c3', nama: 'Durasi Tidur Nyenyak',
      ringkas: 'Total jam kamu benar-benar tertidur setiap malam',
      tip: 'Remaja SMA/SMK idealnya tidur 8–10 jam/malam (AASM). Coba majukan jam tidur secara bertahap 15–30 menit lebih awal.'
    },
    {
      key: 'C4', field: 'c4', nama: 'Efisiensi Tidur',
      ringkas: 'Perbandingan jam tidur nyata dengan lama berada di tempat tidur',
      tip: 'Gunakan kasur khusus untuk tidur — hindari rebahan sambil main HP, nonton, atau mengerjakan tugas di atas kasur.'
    },
    {
      key: 'C5', field: 'c5', nama: 'Gangguan Saat Tidur',
      ringkas: 'Frekuensi terbangun malam, mimpi buruk, suhu kamar, atau keluhan fisik',
      tip: 'Atur kamar agar gelap, sejuk, dan tenang. Batasi minum terlalu banyak tepat sebelum tidur dan hindari kafein setelah pukul 15.00.'
    },
    {
      key: 'C6', field: 'c6', nama: 'Penggunaan Obat Tidur',
      ringkas: 'Frekuensi pemakaian obat bantu tidur dalam sebulan terakhir',
      tip: 'Jangan mengonsumsi obat tidur tanpa anjuran dokter. Diskusikan keluhan tidurmu dengan orang tua, Guru BK/UKS, atau dokter Puskesmas.'
    },
    {
      key: 'C7', field: 'c7', nama: 'Dampak di Siang Hari',
      ringkas: 'Rasa kantuk saat belajar/aktivitas dan menurunnya semangat',
      tip: 'Jadwal tidur–bangun yang stabil (termasuk akhir pekan) + olahraga ringan siang/sore membantu fokus tetap tajam di kelas.'
    }
  ];

  function clampInt(x, min, max){
    const v = parseInt(x, 10);
    if(isNaN(v)) return min;
    return Math.min(max, Math.max(min, v));
  }

  function hitung(v){
    v = v || {};
    // C1: Kualitas subjektif (Q6: 0..3)
    const C1 = clampInt(v.q6, 0, 3);

    // C2: Latensi tidur — Q2 (<=15:0, 16-30:1, 31-60:2, >60:3) + Q5a (0..3)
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

    // C3: Durasi tidur — Q4 (>7:0, 6-7:1, 5-<6:2, <5:3) sesuai Buysse 1989
    const q4raw = parseFloat(v.q4);
    const q4 = isNaN(q4raw) ? 0 : Math.max(0, Math.min(24, q4raw));
    const C3 = q4 > 7 ? 0 : (q4 >= 6 ? 1 : (q4 >= 5 ? 2 : 3));

    // C4: Efisiensi tidur kebiasaan = (Q4 / lama di tempat tidur) * 100%
    const bedMins = (window.Sleepgen && window.Sleepgen.durasiMenit)
      ? window.Sleepgen.durasiMenit(v.q1, v.q3)
      : null;
    let efisiensi = 0;
    let C4 = 0;
    let q4MelebihiKasur = false;
    if(bedMins && bedMins > 0){
      const rawEff = (q4 * 60 / bedMins) * 100;
      if(rawEff > 100.5) q4MelebihiKasur = true;
      efisiensi = Math.min(100, Math.round(rawEff));
      if(rawEff >= 85) C4 = 0;
      else if(rawEff >= 75) C4 = 1;
      else if(rawEff >= 65) C4 = 2;
      else C4 = 3;
    }

    // C5: Gangguan tidur — jumlah Q5b..Q5j (0:0, 1-9:1, 10-18:2, 19-27:3)
    // Sesuai Buysse 1989: bila Q5j tidak diisi keterangannya dan frekuensinya kosong, bernilai 0
    const q5jVal = (v.q5j !== undefined && v.q5j !== '') ? clampInt(v.q5j, 0, 3) : 0;
    const sum5 = ['q5b','q5c','q5d','q5e','q5f','q5g','q5h','q5i']
      .reduce((acc, k) => acc + clampInt(v[k], 0, 3), 0) + q5jVal;
    const C5 = sum5 === 0 ? 0 : (sum5 <= 9 ? 1 : (sum5 <= 18 ? 2 : 3));

    // C6: Penggunaan obat tidur (Q7: 0..3)
    const C6 = clampInt(v.q7, 0, 3);

    // C7: Disfungsi siang hari (Q8 + Q9 -> 0:0, 1-2:1, 3-4:2, 5-6:3)
    const sum7 = clampInt(v.q8, 0, 3) + clampInt(v.q9, 0, 3);
    const C7 = sum7 === 0 ? 0 : (sum7 <= 2 ? 1 : (sum7 <= 4 ? 2 : 3));

    const total = C1 + C2 + C3 + C4 + C5 + C6 + C7;
    const kategori = total <= 5 ? 'Baik' : 'Buruk';
    return {
      C1, C2, C3, C4, C5, C6, C7,
      total, kategori,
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
        label: 'Kualitas tidur baik',
        judul: 'Kualitas tidurmu tergolong BAIK (skor ≤5)',
        saran: 'Keren! Pertahankan jadwal tidur teratur 8–10 jam setiap malam, kurangi layar 30–60 menit sebelum tidur, dan tetap pantau lewat Sleep Diary. Kamu bisa mengulang skrining 1 bulan lagi atau kapan pun pola tidurmu berubah.',
        tipsKhusus
      };
    }
    if(total <= 10){
      return {
        tone: 'mid',
        label: 'Perlu perhatian (skor >5)',
        judul: 'Kualitas tidurmu PERLU PERHATIAN (kategori PSQI: Buruk, skor >5)',
        saran: 'Jangan panik — banyak pelajar mengalami ini karena begadang atau layar sebelum tidur. Coba perbaiki kebiasaan tidur selama 1–2 minggu lewat Tantangan 7 Hari dan catat Sleep Diary tiap pagi. Jika tidak membaik atau mengganggu fokus di kelas, diskusikan hasilnya dengan Guru BK atau UKS.',
        tipsKhusus
      };
    }
    return {
      tone: 'bad',
      label: 'Perlu tindak lanjut (skor >5)',
      judul: 'Kualitas tidurmu PERLU TINDAK LANJUT (kategori PSQI: Buruk, skor >5)',
      saran: 'Skor ini menunjukkan beberapa keluhan tidur yang cukup sering muncul dalam sebulan terakhir. Sangat disarankan untuk membawa hasil skrining ini (dan catatan Sleep Diary 7–14 hari) untuk berkonsultasi dengan Guru BK, UKS, atau tenaga kesehatan di Puskesmas bersama orang tua/wali.',
      tipsKhusus
    };
  }

  // Helper merender batang 7 komponen (dipakai bersama di skrining.html dan progres.html)
  function renderKomponenHTML(row){
    const esc = window.Sleepgen ? window.Sleepgen.esc : (s => String(s));
    const levelLabel = v => ['Baik (0)','Ringan (1)','Cukup (2)','Tinggi (3)'][v] || String(v);
    const levelCls = v => v === 0 ? 'lv0' : (v === 1 ? 'lv1' : (v === 2 ? 'lv2' : 'lv3'));
    return '<div class="comp-bars">' + KOMPONEN.map(k => {
      const raw = row[k.key] != null ? row[k.key] : row[k.field];
      const val = clampInt(raw, 0, 3);
      const pct = Math.round((val / 3) * 100);
      return `<div class="comp-row">
        <div class="comp-head">
          <span><b>${k.key}</b> · ${esc(k.nama)}</span>
          <span class="comp-val ${levelCls(val)}">${levelLabel(val)}</span>
        </div>
        <div class="comp-track" aria-hidden="true"><div class="comp-fill ${levelCls(val)}" style="width:${Math.max(val ? pct : 6, 6)}%"></div></div>
      </div>`;
    }).join('') + '</div>';
  }

  window.PSQI = { KOMPONEN, hitung, interpretasi, renderKomponenHTML };
})();
