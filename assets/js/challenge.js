// Tantangan 7 hari — kartu misi interaktif + petunjuk otomatis dari Sleep Diary + reset siklus
const TANTANGAN = [
  {h:1, judul:'No gawai 30 menit sebelum tidur', detail:'Matikan HP/game 30 menit sebelum tidur. Ganti dengan baca buku, peregangan ringan, atau siapkan seragam besok.'},
  {h:2, judul:'Tidur & bangun di jam yang sama', detail:'Jaga selisih waktu tidur/bangun maksimal 30 menit dari kemarin. Catat waktunya di Sleep Diary.'},
  {h:3, judul:'Rutinitas 3 langkah sebelum tidur', detail:'Mandi air hangat atau cuci muka → redupkan lampu kamar → tarik napas dalam perlahan 5 menit.'},
  {h:4, judul:'Tanpa kafein setelah pukul 15.00', detail:'Hindari kopi, teh pekat, cokelat berlebih, dan minuman berenergi di sore hingga malam hari.'},
  {h:5, judul:'Kamar tidur nyaman & bebas gangguan', detail:'Buat kamar gelap, sejuk, dan tenang. Letakkan HP jauh dari kasur dengan mode senyap / bedtime mode.'},
  {h:6, judul:'Aktivitas fisik di siang atau sore hari', detail:'Minimal 30 menit jalan kaki, bersepeda, atau olahraga ringan sebelum pukul 19.00.'},
  {h:7, judul:'Evaluasi progres & cek ulang kualitas tidur', detail:'Buka halaman Progres untuk melihat perubahan 7 hari terakhirmu, lalu pertimbangkan mengulang skrining PSQI.'}
];

document.addEventListener('DOMContentLoaded', async ()=>{
  const wrap = document.getElementById('challengeList');
  const bar = document.getElementById('challengeBar');
  const pct = document.getElementById('challengePct');
  const count = document.getElementById('challengeCount');
  const cheer = document.getElementById('challengeCheer');
  const btnReset = document.getElementById('btnResetTantangan');
  const resetConfirm = document.getElementById('resetConfirmBox');
  if(!wrap) return;

  const KEY = 'sleepgen_challenges';
  function loadLocal(){
    try{
      const parsed = JSON.parse(localStorage.getItem(KEY) || '{}');
      if(!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      return parsed;
    }catch(e){ return {}; }
  }
  function saveLocal(o){
    try{ localStorage.setItem(KEY, JSON.stringify(o)); }catch(e){}
  }

  let done = window.Db.isDemo() ? {} : loadLocal();
  let diaryHints = {};

  function computeDiaryHints(diaries, screenings){
    const hints = {};
    if(Array.isArray(diaries) && diaries.length){
      const latest = diaries[0];
      const noPhone = diaries.some(d => !String(d.kebiasaan || '').toLowerCase().includes('main hp') && (d.kebiasaan || '').trim().length > 0);
      if(noPhone) hints[1] = 'Cocok dengan catatan Sleep Diary-mu (bebas HP)!';

      if(diaries.length >= 2){
        const a = window.Sleepgen.parseHM(window.Sleepgen.fmtTime(diaries[0].jam_tidur));
        const b = window.Sleepgen.parseHM(window.Sleepgen.fmtTime(diaries[1].jam_tidur));
        if(a != null && b != null){
          let diff = Math.abs(a - b);
          if(diff > 720) diff = 1440 - diff;
          if(diff <= 30) hints[2] = 'Terdeteksi jadwal tidur konsisten (selisih ≤30 mnt) di Sleep Diary!';
        }
      }
      const hasSport = diaries.some(d => String(d.kebiasaan || '').toLowerCase().includes('olahraga'));
      if(hasSport) hints[6] = 'Terdeteksi kebiasaan olahraga di Sleep Diary-mu!';
      const idealDays = diaries.filter(d => d.durasi_menit >= 8*60 && d.durasi_menit <= 10*60).length;
      if(idealDays >= 1 && latest) hints[5] = `${idealDays} malam sudah mencapai target 8–10 jam di Sleep Diary.`;
    }
    if(Array.isArray(screenings) && screenings.length >= 2){
      hints[7] = 'Kamu sudah memiliki riwayat skrining ulang untuk dievaluasi!';
    }
    return hints;
  }

  async function mergeDb(){
    try{
      const [rows, diaries, skr] = await Promise.all([
        window.Db.list('challenges', 50),
        window.Db.list('sleep_diaries', 14),
        window.Db.list('screenings', 5)
      ]);
      if(window.Db.isDemo()) done = {};
      rows.forEach(r=>{
        const h = Number(r.hari_ke);
        if(h >= 1 && h <= 7){
          if(r.selesai) done[h] = true;
          else delete done[h];
        }
      });
      if(!window.Db.isDemo()) saveLocal(done);
      diaryHints = computeDiaryHints(diaries, skr);
    }catch(e){ console.warn(e); }
  }

  function updateProgressUI(){
    const total = TANTANGAN.length;
    const n = TANTANGAN.filter(t => done[t.h]).length;
    const percent = Math.round(n / total * 100);
    if(bar){
      bar.style.width = percent + '%';
      bar.parentElement?.setAttribute('aria-valuenow', String(n));
    }
    if(pct) pct.textContent = percent + '% selesai';
    if(count) count.textContent = n + '/' + total;
    if(cheer){
      cheer.style.display = n === total ? 'block' : 'none';
    }
    if(btnReset){
      btnReset.style.display = n > 0 ? '' : 'none';
    }
    TANTANGAN.forEach(t=>{
      const cb = wrap.querySelector(`.day-check[data-hari="${t.h}"]`);
      if(cb) cb.checked = !!done[t.h];
      const hintEl = wrap.querySelector(`[data-hint-hari="${t.h}"]`);
      if(hintEl){
        if(diaryHints[t.h]){
          hintEl.textContent = diaryHints[t.h];
          hintEl.style.display = 'inline-flex';
        }else{
          hintEl.style.display = 'none';
        }
      }
    });
  }

  function buildCards(){
    const esc = window.Sleepgen.esc;
    wrap.innerHTML = TANTANGAN.map(t=>{
      const checked = !!done[t.h];
      return `<label class="day-card">
        <span class="day-num">H${t.h}</span>
        <span class="day-body">
          <b>${esc(t.judul)}</b>
          <span>${esc(t.detail)}</span>
          <span class="day-hint" data-hint-hari="${t.h}" style="display:none"></span>
        </span>
        <input class="day-check" type="checkbox" data-hari="${t.h}" ${checked ? 'checked' : ''} aria-label="Tandai Hari ${t.h}: ${esc(t.judul)}">
        <span class="day-box" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 10 17l9-10"/></svg>
        </span>
      </label>`;
    }).join('');

    wrap.querySelectorAll('.day-check').forEach(cb=>{
      cb.addEventListener('change', async ()=>{
        const h = Number(cb.dataset.hari);
        if(cb.checked) done[h] = true;
        else delete done[h];
        if(!window.Db.isDemo()) saveLocal(done);
        updateProgressUI(); // Perbarui in-place tanpa menghancurkan fokus keyboard!
        try{
          await window.Db.insert('challenges', {
            hari_ke: h,
            judul: TANTANGAN.find(t=>t.h === h)?.judul || '',
            selesai: cb.checked
          });
        }catch(e){ console.warn(e); }
      });
    });
  }

  // Reset siklus 7 hari (konfirmasi inline tanpa dialog browser)
  if(btnReset && resetConfirm){
    btnReset.addEventListener('click', ()=>{
      resetConfirm.style.display = resetConfirm.style.display === 'flex' ? 'none' : 'flex';
    });
    const bCancel = document.getElementById('btnResetBatal');
    const bOk = document.getElementById('btnResetYa');
    if(bCancel) bCancel.addEventListener('click', ()=>{ resetConfirm.style.display = 'none'; });
    if(bOk) bOk.addEventListener('click', async ()=>{
      done = {};
      if(!window.Db.isDemo()) saveLocal(done);
      resetConfirm.style.display = 'none';
      updateProgressUI();
      for(const t of TANTANGAN){
        try{
          await window.Db.insert('challenges', { hari_ke: t.h, judul: t.judul, selesai: false });
        }catch(e){ console.warn(e); }
      }
    });
  }

  buildCards();
  await mergeDb();
  updateProgressUI();

  document.addEventListener('supabase-ready', async ()=>{
    await mergeDb();
    updateProgressUI();
  });
});
