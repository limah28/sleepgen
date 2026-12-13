// Sleep Diary logic
document.addEventListener('DOMContentLoaded', async ()=>{
  const form = document.getElementById('diaryForm');
  if(!form) return;
  const listEl = document.getElementById('diaryList');
  async function refresh(){
    const rows = await window.Db.list('sleep_diaries', 14);
    if(!listEl) return;
    if(!rows.length){ listEl.innerHTML = '<p class="muted">Belum ada catatan. Isi form di atas untuk mulai memantau.</p>'; return; }
    listEl.innerHTML = '<table><tr><th>Tanggal</th><th>Tidur</th><th>Bangun</th><th>Durasi</th><th>Kebiasaan</th></tr>' +
      rows.map(r=>{
        const d = Math.round((r.durasi_menit||0)/60*10)/10;
        return `<tr><td>${r.tanggal||''}</td><td>${r.jam_tidur||''}</td><td>${r.jam_bangun||''}</td><td>${d} jam</td><td>${r.kebiasaan||''}</td></tr>`;
      }).join('') + '</table>';
  }
  // default tanggal hari ini
  const tgl = document.getElementById('d_tanggal');
  if(tgl && !tgl.value) tgl.value = window.Sleepgen.todayStr();
  form.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const fd = new FormData(form);
    const jam_tidur = fd.get('jam_tidur'), jam_bangun = fd.get('jam_bangun');
    const dur = window.Sleepgen.durasiMenit(jam_tidur, jam_bangun);
    const row = {
      tanggal: fd.get('tanggal'),
      jam_tidur, jam_bangun,
      durasi_menit: dur,
      kualitas: fd.get('kualitas'),
      kebiasaan: fd.get('kebiasaan'),
      catatan: fd.get('catatan')
    };
    await window.Db.insert('sleep_diaries', row);
    alert('Catatan tersimpan! Durasi: ' + Math.round(dur/60*10)/10 + ' jam. Target remaja: 8-10 jam.');
    form.reset();
    if(tgl) tgl.value = window.Sleepgen.todayStr();
    refresh();
  });
  // tunggu supabase ready lalu refresh ulang
  document.addEventListener('supabase-ready', refresh);
  refresh();
});
