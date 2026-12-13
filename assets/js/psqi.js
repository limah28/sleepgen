// PSQI scoring sesuai Buysse et al. 1989 (disederhanakan untuk prototipe)
// Referensi: Buysse 1989; Setyowati & Chung 2021 (versi Indonesia); Paruthi 2016 untuk kebutuhan tidur.
// Disclaimer: hasil = skrining awal, BUKAN diagnosis.
window.PSQI = {
  hitung(v){
    // v: {q1 jam tidur malam HH:MM, q2 menit sulit tidur, q3 jam bangun HH:MM, q4 jam tidur efektif,
    // q5a..q5j 0-3, q6 0-3, q7 0-3, q8 0-3, q9 0-3}
    const n = x => Math.max(0, parseInt(x||0,10));
    // C1 kualitas subjektif = Q6
    const C1 = Math.min(3, n(v.q6));
    // C2 latensi: Q2 (<=15=0,16-30=1,31-60=2,>60=3) + Q5a, lalu 0=0,1-2=1,3-4=2,5-6=3
    let q2skor = 0;
    const q2 = parseFloat(v.q2||0);
    if(q2<=15) q2skor=0; else if(q2<=30) q2skor=1; else if(q2<=60) q2skor=2; else q2skor=3;
    const sum2 = q2skor + n(v.q5a);
    const C2 = sum2===0?0:sum2<=2?1:sum2<=4?2:3;
    // C3 durasi: Q4 >7=0, 6-7=1, 5-6=2, <5=3
    const q4 = parseFloat(v.q4||0);
    const C3 = q4>7?0:q4>=6?1:q4>=5?2:3;
    // C4 efisiensi: (Q4 / lama di tempat tidur)*100 ; Q1 jam tidur, Q3 jam bangun
    let C4 = 0;
    try{
      const mins = window.Sleepgen.durasiMenit(v.q1, v.q3);
      const eff = mins ? (q4*60/mins*100) : 0;
      if(eff>=85) C4=0; else if(eff>=75) C4=1; else if(eff>=65) C4=2; else C4=3;
    }catch(e){ C4=0; }
    // C5 gangguan: sum Q5b..Q5j -> 0=0,1-9=1,10-18=2,19-27=3
    const sum5 = ['q5b','q5c','q5d','q5e','q5f','q5g','q5h','q5i','q5j'].reduce((a,k)=>a+n(v[k]),0);
    const C5 = sum5===0?0:sum5<=9?1:sum5<=18?2:3;
    // C6 obat = Q7
    const C6 = Math.min(3,n(v.q7));
    // C7 disfungsi siang: Q8+Q9 -> 0=0,1-2=1,3-4=2,5-6=3
    const sum7 = n(v.q8)+n(v.q9);
    const C7 = sum7===0?0:sum7<=2?1:sum7<=4?2:3;
    const total = C1+C2+C3+C4+C5+C6+C7;
    return {C1,C2,C3,C4,C5,C6,C7,total, kategori: total<=5?'Baik':'Buruk'};
  },
  interpretasi(total){
    if(total<=5) return {
      judul:'Kualitas tidur BAIK (skrining)',
      saran:'Pertahankan jadwal tidur teratur 8–10 jam (remaja), kurangi gawai 30–60 menit sebelum tidur, buat rutinitas relaksasi. Ulangi skrining 1 bulan lagi atau jika ada keluhan.'
    };
    if(total<=10) return {
      judul:'Kualitas tidur BURUK RINGAN–SEDANG (skrining)',
      saran:'Perbaiki sleep hygiene 2 minggu: jam tidur/bangun konsisten, batasi kafein sore-malam, catat Sleep Diary tiap hari. Jika tidak membaik / mengganggu sekolah, konsultasi ke Guru BK / UKS / Puskesmas.'
    };
    return {
      judul:'Kualitas tidur BURUK (skrining)',
      saran:'Disarankan konsultasi ke Guru BK / UKS / Puskesmas untuk penilaian lanjutan. Bawa hasil skrining + Sleep Diary 7–14 hari. Hasil ini BUKAN diagnosis medis.'
    };
  }
};
