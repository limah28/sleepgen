// Dashboard progres: grafik durasi + riwayat skrining
document.addEventListener('DOMContentLoaded', async ()=>{
  const cv = document.getElementById('chartTidur');
  if(!cv) return;
  async function load(){
    const diary = await window.Db.list('sleep_diaries', 30);
    const skr = await window.Db.list('screenings', 10);
    // ringkasan
    const box = document.getElementById('ringkasan');
    if(box){
      if(!diary.length) box.innerHTML = '<p class="muted">Belum ada data. Isi Sleep Diary minimal 3 hari untuk melihat tren.</p>';
      else{
        const ds = diary.filter(d=>d.durasi_menit).map(d=>d.durasi_menit/60);
        const avg = ds.length? (ds.reduce((a,b)=>a+b,0)/ds.length):0;
        const cukup = ds.filter(x=>x>=8&&x<=10).length;
        const last = skr[0];
        box.innerHTML = `<div class="kpi">
          <div class="card"><div class="stat">${avg.toFixed(1)}j</div><div class="muted">Rata-rata durasi (${ds.length} catatan)</div></div>
          <div class="card"><div class="stat">${cukup}/${ds.length}</div><div class="muted">Hari dalam target 8–10 jam</div></div>
          <div class="card"><div class="stat">${last?last.total_skor+' ('+last.kategori+')':'-'}</div><div class="muted">Skrining PSQI terakhir</div></div>
        </div>
        <div class="notice info">Target remaja (AASM): 8–10 jam/malam secara teratur. Hasil skrining bukan diagnosis. Jika skor Buruk menetap + mengganggu sekolah, konsultasi ke BK/UKS/Puskesmas.</div>`;
      }
    }
    // tabel skrining
    const ts = document.getElementById('riwayatSkrining');
    if(ts){
      ts.innerHTML = skr.length? '<table><tr><th>Tanggal</th><th>Skor</th><th>Kategori</th></tr>'+skr.map(r=>`<tr><td>${(r.created_at||'').slice(0,10)}</td><td>${r.total_skor}</td><td>${r.kategori}</td></tr>`).join('')+'</table>' : '<p class="muted">Belum ada skrining.</p>';
    }
    // chart
    const labels = diary.slice().reverse().slice(-14).map(d=> (d.tanggal||'').slice(5));
    const data = diary.slice().reverse().slice(-14).map(d=> Math.round((d.durasi_menit||0)/60*10)/10);
    if(window.Chart && cv){
      if(window._ch) window._ch.destroy();
      window._ch = new Chart(cv, {
        type:'line',
        data:{labels, datasets:[
          {label:'Durasi tidur (jam)', data, borderColor:'#5eead4', backgroundColor:'rgba(94,234,212,.2)', fill:true, tension:.3},
          {label:'Target min 8j', data: labels.map(()=>8), borderColor:'#34d399', borderDash:[6,4], pointRadius:0},
          {label:'Batas 10j', data: labels.map(()=>10), borderColor:'#818cf8', borderDash:[6,4], pointRadius:0}
        ]},
        options:{scales:{y:{min:0,max:12,title:{display:true,text:'jam'}}}}
      });
    }
  }
  document.addEventListener('supabase-ready', load);
  // Chart.js CDN
  if(!window.Chart){
    const s=document.createElement('script');
    s.src='https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
    s.onload=load;
    document.head.appendChild(s);
  } else load();
  load();
});
