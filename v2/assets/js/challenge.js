// SLEEPGEN v2 Pro — Tantangan 7 Hari
const TANTANGAN = [
  {h:1, judul:'Bebas gawai 30 menit sebelum tidur', detail:'Ganti scrolling malam dengan baca buku, peregangan ringan, atau siapkan perlengkapan sekolah besok.'},
  {h:2, judul:'Tidur dan bangun di jam yang sama', detail:'Jaga selisih waktu maksimal 30 menit dari kemarin lalu catat di Sleep Diary.'},
  {h:3, judul:'Rutinitas tenang 3 langkah', detail:'Cuci muka atau mandi hangat → redupkan lampu kamar → tarik napas dalam perlahan 5 menit.'},
  {h:4, judul:'Tanpa kafein setelah pukul 15.00', detail:'Hindari kopi, teh pekat, cokelat berlebih, dan minuman berenergi di sore hingga malam.'},
  {h:5, judul:'Kamar gelap, sejuk, dan tenang', detail:'Letakkan HP agak jauh dari kasur dengan mode senyap agar tidak tergoda mengecek notifikasi.'},
  {h:6, judul:'Aktif bergerak siang atau sore', detail:'Minimal 30 menit jalan kaki atau olahraga ringan sebelum pukul 19.00.'},
  {h:7, judul:'Evaluasi progres mingguan', detail:'Buka halaman Progres untuk melihat perubahan pola tidurmu dan pertimbangkan skrining ulang.'}
];

document.addEventListener('DOMContentLoaded', async () => {
  const wrap = document.getElementById('challengeList');
  const bar = document.getElementById('challengeBar');
  const pct = document.getElementById('challengePct');
  const count = document.getElementById('challengeCount');
  const cheer = document.getElementById('challengeCheer');
  const btnReset = document.getElementById('btnResetTantangan');
  const resetConfirm = document.getElementById('resetConfirmBox');
  if(!wrap) return;

  const KEY = 'sleepgen_challenges';
  const loadLocal = () => {
    try{
      const p = JSON.parse(localStorage.getItem(KEY) || '{}');
      return (p && typeof p === 'object' && !Array.isArray(p)) ? p : {};
    }catch(e){ return {}; }
  };
  const saveLocal = o => { try{ localStorage.setItem(KEY, JSON.stringify(o)); }catch(e){} };

  let done = window.Db.isDemo() ? {} : loadLocal();
  let hints = {};

  function calcHints(diaries, skr){
    const h = {};
    if(Array.isArray(diaries) && diaries.length){
      if(diaries.some(d => !String(d.kebiasaan||'').toLowerCase().includes('main hp') && (d.kebiasaan||'').trim()))
        h[1] = 'Cocok dengan catatan Sleep Diary (bebas HP)';
      if(diaries.length >= 2){
        const a = window.Sleepgen.parseHM(window.Sleepgen.fmtTime(diaries[0].jam_tidur));
        const b = window.Sleepgen.parseHM(window.Sleepgen.fmtTime(diaries[1].jam_tidur));
        if(a != null && b != null){
          let diff = Math.abs(a - b); if(diff > 720) diff = 1440 - diff;
          if(diff <= 30) h[2] = 'Jadwal tidur konsisten (≤30 mnt) di Sleep Diary';
        }
      }
      const ideal = diaries.filter(d => d.durasi_menit >= 480 && d.durasi_menit <= 600).length;
      if(ideal) h[5] = `${ideal} malam capai target 8–10 jam di Sleep Diary`;
      if(diaries.some(d => String(d.kebiasaan||'').toLowerCase().includes('olahraga')))
        h[6] = 'Kebiasaan olahraga tercatat di Sleep Diary';
    }
    if(Array.isArray(skr) && skr.length >= 2) h[7] = 'Sudah ada skrining ulang untuk dievaluasi';
    return h;
  }

  async function mergeDb(){
    try{
      const [rows, diaries, skr] = await Promise.all([
        window.Db.list('challenges', 50),
        window.Db.list('sleep_diaries', 14),
        window.Db.list('screenings', 5)
      ]);
      if(window.Db.isDemo()) done = {};
      rows.forEach(r => {
        const d = Number(r.hari_ke);
        if(d >= 1 && d <= 7){ if(r.selesai) done[d] = true; else delete done[d]; }
      });
      if(!window.Db.isDemo()) saveLocal(done);
      hints = calcHints(diaries, skr);
    }catch(e){}
  }

  function updateUI(){
    const n = TANTANGAN.filter(t => done[t.h]).length;
    const p = Math.round(n / TANTANGAN.length * 100);
    if(bar){ bar.style.width = p + '%'; bar.parentElement?.setAttribute('aria-valuenow', String(n)); }
    if(pct) pct.textContent = p + '% selesai';
    if(count) count.textContent = `${n}/7`;
    if(cheer) cheer.style.display = n === 7 ? 'block' : 'none';
    if(btnReset) btnReset.style.display = n > 0 ? '' : 'none';
    TANTANGAN.forEach(t => {
      const cb = wrap.querySelector(`.day-check[data-hari="${t.h}"]`);
      if(cb) cb.checked = !!done[t.h];
      const el = wrap.querySelector(`[data-hint-hari="${t.h}"]`);
      if(el){ el.textContent = hints[t.h] || ''; }
    });
  }

  const esc = window.Sleepgen.esc;
  wrap.innerHTML = TANTANGAN.map(t => `<label class="day-card">
    <span class="day-num">H${t.h}</span>
    <span class="day-body">
      <b>${esc(t.judul)}</b>
      <span>${esc(t.detail)}</span>
      <span class="day-hint" data-hint-hari="${t.h}"></span>
    </span>
    <input class="day-check" type="checkbox" data-hari="${t.h}" ${done[t.h] ? 'checked' : ''} aria-label="Hari ${t.h}: ${esc(t.judul)}">
    <span class="day-box" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 10 17l9-10"/></svg></span>
  </label>`).join('');

  wrap.querySelectorAll('.day-check').forEach(cb => {
    cb.addEventListener('change', async () => {
      const h = Number(cb.dataset.hari);
      if(cb.checked) done[h] = true; else delete done[h];
      if(!window.Db.isDemo()) saveLocal(done);
      updateUI();
      try{ await window.Db.insert('challenges', { hari_ke: h, judul: TANTANGAN.find(t=>t.h===h)?.judul || '', selesai: cb.checked }); }
      catch(e){}
    });
  });

  if(btnReset && resetConfirm){
    btnReset.addEventListener('click', () => {
      resetConfirm.style.display = resetConfirm.style.display === 'flex' ? 'none' : 'flex';
    });
    document.getElementById('btnResetBatal')?.addEventListener('click', () => { resetConfirm.style.display = 'none'; });
    document.getElementById('btnResetYa')?.addEventListener('click', async () => {
      done = {};
      if(!window.Db.isDemo()) saveLocal(done);
      resetConfirm.style.display = 'none';
      updateUI();
      for(const t of TANTANGAN){
        try{ await window.Db.insert('challenges', { hari_ke: t.h, judul: t.judul, selesai: false }); }catch(e){}
      }
    });
  }

  await mergeDb();
  updateUI();
  document.addEventListener('supabase-ready', async () => { await mergeDb(); updateUI(); });
});
