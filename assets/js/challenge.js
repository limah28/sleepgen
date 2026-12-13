// Tantangan 7 hari — kartu misi harian
const TANTANGAN = [
  {h:1, judul:'No gawai 30 menit sebelum tidur', detail:'Ganti dengan baca buku / relaksasi / persiapan besok.'},
  {h:2, judul:'Tidur & bangun di jam yang sama', detail:'Selisih maksimal 30 menit dari kemarin. Catat di Sleep Diary.'},
  {h:3, judul:'Rutinitas 3 langkah sebelum tidur', detail:'Contoh: mandi air hangat → redupkan lampu → napas dalam 5 menit.'},
  {h:4, judul:'Tanpa kafein setelah jam 15.00', detail:'Termasuk kopi, teh pekat, cokelat, energy drink.'},
  {h:5, judul:'Kamar tidur nyaman', detail:'Gelap, sejuk, sepi. Jauhkan HP dari kasur (silent + jauh).'},
  {h:6, judul:'Aktivitas fisik siang hari', detail:'Minimal 30 menit jalan/olahraga, jangan lewat jam 19.00.'},
  {h:7, judul:'Evaluasi + ulangi skrining', detail:'Lihat progres 7 hari, isi PSQI ulang / lihat dashboard.'},
];

document.addEventListener('DOMContentLoaded', async ()=>{
  const wrap = document.getElementById('challengeList');
  const bar = document.getElementById('challengeBar');
  const pct = document.getElementById('challengePct');
  const count = document.getElementById('challengeCount');
  if(!wrap) return;

  const KEY = 'sleepgen_challenges';
  function loadLocal(){
    try{ return JSON.parse(localStorage.getItem(KEY) || '{}'); }catch(e){ return {}; }
  }
  function saveLocal(o){ localStorage.setItem(KEY, JSON.stringify(o)); }
  let done = loadLocal();

  async function mergeDb(){
    try{
      const rows = await window.Db.list('challenges', 50);
      rows.forEach(r=>{ if(r.hari_ke && r.selesai) done[r.hari_ke] = true; });
    }catch(e){ console.warn(e); }
  }

  function render(){
    const total = TANTANGAN.length;
    const n = TANTANGAN.filter(t=> done[t.h]).length;
    const percent = Math.round(n/total*100);
    if(bar) bar.style.width = percent + '%';
    if(pct) pct.textContent = percent + '% selesai';
    if(count) count.textContent = n + '/' + total;

    wrap.innerHTML = TANTANGAN.map(t=>{
      const checked = !!done[t.h];
      return `<label class="day-card">
        <span class="day-num">${String(t.h).padStart(2,'0')}</span>
        <span class="day-body"><b>${t.judul}</b><span>${t.detail}</span></span>
        <input class="day-check" type="checkbox" data-hari="${t.h}" ${checked ? 'checked' : ''} aria-label="Tandai hari ${t.h} selesai">
        <span class="day-box" aria-hidden="true">✓</span>
      </label>`;
    }).join('');

    wrap.querySelectorAll('.day-check').forEach(cb=>{
      cb.addEventListener('change', async ()=>{
        const h = Number(cb.dataset.hari);
        if(cb.checked) done[h] = true;
        else delete done[h];
        saveLocal(done);
        render();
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

  await mergeDb();
  render();

  document.addEventListener('supabase-ready', async ()=>{
    await mergeDb();
    render();
  });
});
