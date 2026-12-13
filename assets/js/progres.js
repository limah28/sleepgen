// Dashboard progres: grafik durasi + riwayat skrining
document.addEventListener('DOMContentLoaded', async ()=>{
  const cv = document.getElementById('chartTidur');
  if(!cv) return;

  async function load(){
    const diary = await window.Db.list('sleep_diaries', 30);
    const skr = await window.Db.list('screenings', 10);
    const hasDiary = diary.length > 0;
    const emptyChart = document.getElementById('chartEmptyProgres');
    if(emptyChart) emptyChart.style.display = hasDiary ? 'none' : 'block';
    if(cv) cv.style.display = hasDiary ? '' : 'none';

    // ringkasan
    const box = document.getElementById('ringkasan');
    if(box){
      if(!diary.length){
        box.innerHTML = '<div class="card"><div class="card-head"><div class="icon-tile teal">🌱</div><div><h3>Belum ada data</h3><p>Isi Sleep Diary minimal 3 hari untuk melihat tren.</p></div></div><a class="btn teal small" href="diary.html">Isi Sleep Diary →</a></div>';
      }else{
        const ds = diary.filter(d=>d.durasi_menit).map(d=>d.durasi_menit/60);
        const avg = ds.length ? (ds.reduce((a,b)=>a+b,0)/ds.length) : 0;
        const cukup = ds.filter(x=> x>=8 && x<=10).length;
        const last = skr[0];
        box.innerHTML = `<div class="kpi">
          <div class="card"><div class="stat">${avg.toFixed(1)}j</div><div class="muted">Rata-rata durasi (${ds.length} catatan)</div></div>
          <div class="card"><div class="stat">${cukup}/${ds.length}</div><div class="muted">Hari dalam target 8–10 jam</div></div>
          <div class="card"><div class="stat">${last ? last.total_skor+' ('+last.kategori+')' : '-'}</div><div class="muted">Skrining PSQI terakhir</div></div>
        </div>`;
      }
    }

    // tabel skrining
    const ts = document.getElementById('riwayatSkrining');
    if(ts){
      ts.innerHTML = skr.length
        ? '<div class="table-wrap"><table><tr><th>Tanggal</th><th>Skor</th><th>Kategori</th></tr>'+skr.map(r=>`<tr><td>${(r.created_at||'').slice(0,10)}</td><td><b>${r.total_skor}</b></td><td>${r.kategori}</td></tr>`).join('')+'</table></div>'
        : '<p class="muted">Belum ada skrining. <a href="skrining.html">Mulai skrining →</a></p>';
    }

    // chart
    const labels = diary.slice().reverse().slice(-14).map(d=> (d.tanggal||'').slice(5));
    const data = diary.slice().reverse().slice(-14).map(d=> Math.round((d.durasi_menit||0)/60*10)/10);
    if(window.Chart && cv && hasDiary){
      if(window._ch) window._ch.destroy();
      window._ch = new Chart(cv, {
        type:'line',
        data:{labels, datasets:[
          {
            label:'Durasi tidur (jam)',
            data,
            borderColor:'#2ba6b5',
            backgroundColor:'rgba(43,166,181,.13)',
            fill:true,
            tension:.35,
            borderWidth:2.6,
            pointRadius:4,
            pointHoverRadius:6,
            pointBackgroundColor:'#ffffff',
            pointBorderColor:'#2ba6b5',
            pointBorderWidth:2
          },
          {
            label:'Target min 8 jam',
            data: labels.map(()=>8),
            borderColor:'#7fc9a4',
            borderDash:[6,5],
            borderWidth:1.6,
            pointRadius:0,
            fill:false
          },
          {
            label:'Batas 10 jam',
            data: labels.map(()=>10),
            borderColor:'#f0c451',
            borderDash:[6,5],
            borderWidth:1.6,
            pointRadius:0,
            fill:false
          }
        ]},
        options:{
          responsive:true,
          maintainAspectRatio:false,
          interaction:{mode:'index', intersect:false},
          plugins:{
            legend:{
              labels:{color:'#46517a', font:{family:'Poppins', size:11}, usePointStyle:true, boxWidth:8}
            },
            tooltip:{
              backgroundColor:'#202a56',
              padding:10,
              cornerRadius:8,
              titleFont:{family:'Poppins', size:11},
              bodyFont:{family:'Poppins', size:11}
            }
          },
          scales:{
            x:{
              grid:{display:false},
              border:{display:false},
              ticks:{color:'#7480a0', font:{family:'Poppins', size:10}}
            },
            y:{
              suggestedMin:4,
              suggestedMax:12,
              border:{display:false},
              grid:{color:'#edf0f6'},
              ticks:{stepSize:2, color:'#7480a0', font:{family:'Poppins', size:10}, callback:v=>v+'j'}
            }
          }
        }
      });
    }else if(!hasDiary && window._ch){
      window._ch.destroy();
      window._ch = null;
    }
  }

  document.addEventListener('supabase-ready', load);
  if(!window.Chart){
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
    s.onload = load;
    document.head.appendChild(s);
  }
  load();
});
