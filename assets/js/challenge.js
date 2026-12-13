// Tantangan 7 hari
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
  if(!wrap) return;
  const KEY='sleepgen_challenges';
  function loadLocal(){
    try{ return JSON.parse(localStorage.getItem(KEY)||'{}'); }catch(e){ return {}; }
  }
  function saveLocal(o){ localStorage.setItem(KEY, JSON.stringify(o)); }
  let done = loadLocal();
  // gabungkan dengan DB bila ada
  const rows = await window.Db.list('challenges', 50);
  rows.forEach(r=>{ if(r.hari_ke && r.selesai) done[r.hari_ke]=true; });
  function render(){
    const total = TANTANGAN.length;
    const n = Object.values(done).filter(Boolean).length;
    if(bar) bar.style.width = Math.round(n/total*100)+'%';
    if(pct) pct.textContent = n+'/'+total+' selesai ('+Math.round(n/total*100)+'%)';
    wrap.innerHTML='';
    TANTANGAN.forEach(t=>{
      const div=document.createElement('div');
      div.className='check-item'+(done[t.h?'':'']?'':'');
      if(done[t.h]) div.classList.add('done');
      div.innerHTML=`<input type="checkbox" ${done[t.h]?'checked':''} style="margin-top:4px;transform:scale(1.4)">
        <div><b>Hari ${t.h}: ${t.judul}</b><div class="muted">${t.detail}</div></div>`;
      const cb=div.querySelector('input');
      cb.addEventListener('change', async ()=>{
        done[t.h]=cb.checked;
        if(!cb.checked) delete done[t.h];
        saveLocal(done);
        await window.Db.insert('challenges',{hari_ke:t.h, judul:t.judul, selesai:cb.checked});
        render();
      });
      wrap.appendChild(div);
    });
  }
  document.addEventListener('supabase-ready', async ()=>{
    const r2 = await window.Db.list('challenges',50);
    r2.forEach(r=>{ if(r.hari_ke && r.selesai) done[r.hari_ke]=true; });
    render();
  });
  render();
});
