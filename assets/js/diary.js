// Sleep Diary: live duration, star quality, weekly chart, history
document.addEventListener('DOMContentLoaded', async ()=>{
  const form = document.getElementById('diaryForm');
  if(!form) return;

  const listEl = document.getElementById('diaryList');
  const msgEl = document.getElementById('diaryMsg');
  const durText = document.getElementById('durasiHitung');
  const durStatus = document.getElementById('durasiStatus');
  const tgl = document.getElementById('d_tanggal');
  const jamTidur = form.querySelector('[name="jam_tidur"]');
  const jamBangun = form.querySelector('[name="jam_bangun"]');
  const DAYS = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
  const QSCORE = {'Sangat buruk':1,'Cukup buruk':2,'Cukup baik':3,'Baik':4,'Sangat baik':5};
  let chart = null;
  let msgTimer = null;
  let lastRows = [];
  let chartLoading = false;
  let chartFailed = false;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function parseDate(str){
    if(!str) return null;
    const p = String(str).split('-').map(Number);
    if(p.length !== 3 || p.some(isNaN)) return null;
    return new Date(p[0], p[1]-1, p[2]);
  }
  function fmtTanggal(str){
    const d = parseDate(str);
    if(!d) return str || '—';
    const months = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  }
  function fmtDur(mins){
    if(mins == null) return '—';
    const h = Math.floor(mins/60), m = Math.round(mins%60);
    return `${h} Jam ${m} Menit`;
  }

  function updateDur(){
    if(!durText || !durStatus) return;
    const d = window.Sleepgen.durasiMenit(jamTidur?.value, jamBangun?.value);
    if(d == null){
      durText.textContent = '—';
      durStatus.textContent = 'Menunggu';
      durStatus.className = 'status-pill neutral';
      return;
    }
    durText.textContent = fmtDur(d);
    if(d < 8*60){
      durStatus.textContent = 'Kurang';
      durStatus.className = 'status-pill low';
    }else if(d <= 10*60){
      durStatus.textContent = 'Check: Cukup';
      durStatus.className = 'status-pill';
    }else{
      durStatus.textContent = 'Lebih';
      durStatus.className = 'status-pill neutral';
    }
  }
  jamTidur?.addEventListener('input', updateDur);
  jamBangun?.addEventListener('input', updateDur);
  jamTidur?.addEventListener('change', updateDur);
  jamBangun?.addEventListener('change', updateDur);

  function showMsg(text, error){
    if(!msgEl) return;
    msgEl.textContent = text;
    msgEl.className = 'form-msg show' + (error ? ' error' : '');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(()=>{ msgEl.className = 'form-msg'; }, 5000);
  }

  function renderHistory(rows){
    if(!listEl) return;
    if(!rows.length){
      listEl.innerHTML = '<div class="empty-state"><span class="em">🌙</span>Belum ada catatan.<br>Isi form di atas untuk mulai memantau.</div>';
      return;
    }
    const sorted = rows.slice().sort((a,b)=> String(b.tanggal||'').localeCompare(String(a.tanggal||'')));
    listEl.innerHTML = sorted.map(r=>{
      const mins = r.durasi_menit || 0;
      const jam = Math.round(mins/60*10)/10;
      const status = mins && mins >= 8*60 && mins <= 10*60
        ? '<span class="status-pill">Cukup</span>'
        : '<span class="status-pill low">Kurang</span>';
      return `<div class="hist-row">
        <div class="hist-date"><b>${esc(fmtTanggal(r.tanggal))}</b><span>${esc(r.jam_tidur||'')} → ${esc(r.jam_bangun||'')} · ${esc(r.kualitas||'—')}</span></div>
        <div class="hist-dur">${jam} jam</div>${status}
      </div>`;
    }).join('');
  }

  function renderSummary(rows){
    lastRows = rows;
    const ascending = rows.slice().sort((a,b)=> String(a.tanggal||'').localeCompare(String(b.tanggal||'')));
    const recent = ascending.slice(-7);
    const valid = recent.filter(r=> r.durasi_menit);
    const avgEl = document.getElementById('weeklyAvg');
    const goodEl = document.getElementById('weeklyGood');
    const qualEl = document.getElementById('weeklyQuality');
    if(avgEl){
      const avg = valid.length ? valid.reduce((s,r)=>s+r.durasi_menit,0)/valid.length/60 : null;
      avgEl.textContent = avg == null ? '—' : avg.toFixed(1) + 'j';
    }
    if(goodEl){
      const good = valid.filter(r=> r.durasi_menit >= 8*60 && r.durasi_menit <= 10*60).length;
      goodEl.textContent = valid.length ? `${good}/${valid.length}` : '—';
    }
    if(qualEl){
      const last = rows.slice().sort((a,b)=> String(b.tanggal||'').localeCompare(String(a.tanggal||'')))[0];
      const stars = QSCORE[last?.kualitas] || 0;
      qualEl.textContent = stars ? `★ ${stars}/5` : '—';
      qualEl.title = last?.kualitas || '';
    }
    renderChart(recent.filter(r=> r.durasi_menit));
  }

  function ensureChart(){
    if(window.Chart || chartLoading || chartFailed) return;
    chartLoading = true;
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
    s.onload = ()=>{
      chartLoading = false;
      if(lastRows.length) renderSummary(lastRows);
    };
    s.onerror = ()=>{
      chartLoading = false;
      chartFailed = true;
      if(lastRows.length) renderSummary(lastRows);
    };
    document.head.appendChild(s);
  }

  function renderChart(valid){
    const canvas = document.getElementById('diaryChart');
    if(!canvas) return;
    const wrap = canvas.closest('.chart-wrap');
    if(wrap) wrap.style.display = valid.length ? '' : 'none';
    const legend = canvas.closest('.card')?.querySelector('.chart-legend');
    if(legend) legend.style.display = valid.length ? '' : 'none';
    const emptyEl = document.getElementById('chartEmpty');
    if(emptyEl){
      emptyEl.innerHTML = chartFailed
        ? 'Grafik membutuhkan koneksi internet.<br>Ringkasan tetap tersedia di atas.'
        : 'Belum ada data mingguan.<br>Simpan catatan pertamamu untuk melihat grafik.';
      emptyEl.style.display = (valid.length && !chartFailed) ? 'none' : 'block';
    }

    if(!window.Chart){
      ensureChart();
      return;
    }
    if(chart){ chart.destroy(); chart = null; }
    if(!valid.length) return;

    const labels = valid.map(r=>{
      const d = parseDate(r.tanggal);
      return d ? DAYS[d.getDay()] : (r.tanggal||'').slice(5);
    });
    const data = valid.map(r=> Math.round((r.durasi_menit||0)/60*10)/10);
    const top = valid.map(()=>10);
    const bottom = valid.map(()=>8);

    chart = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Batas atas',
            data: top,
            borderColor: 'transparent',
            pointRadius: 0,
            fill: false
          },
          {
            label: 'Zona ideal 8–10 jam',
            data: bottom,
            borderColor: 'rgba(127,201,164,.9)',
            borderWidth: 1.4,
            borderDash: [5,5],
            pointRadius: 0,
            backgroundColor: 'rgba(205,235,213,.45)',
            fill: '-1'
          },
          {
            label: 'Durasi tidur',
            data,
            borderColor: '#2ba6b5',
            backgroundColor: 'rgba(43,166,181,.12)',
            borderWidth: 2.6,
            tension: .35,
            fill: false,
            spanGaps: true,
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: '#ffffff',
            pointBorderColor: '#2ba6b5',
            pointBorderWidth: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#202a56',
            padding: 10,
            cornerRadius: 8,
            titleFont: { family: 'Poppins', size: 11 },
            bodyFont: { family: 'Poppins', size: 11 },
            filter: item => item.datasetIndex === 2,
            callbacks: { label: ctx => ` ${ctx.parsed.y} jam tidur` }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: { color: '#7480a0', font: { family: 'Poppins', size: 10 } }
          },
          y: {
            suggestedMin: 4,
            suggestedMax: 12,
            border: { display: false },
            grid: { color: '#edf0f6' },
            ticks: {
              stepSize: 2,
              color: '#7480a0',
              font: { family: 'Poppins', size: 10 },
              callback: v => v + 'j'
            }
          }
        }
      }
    });
  }

  async function refresh(){
    try{
      const rows = await window.Db.list('sleep_diaries', 14);
      renderHistory(rows);
      renderSummary(rows);
    }catch(e){
      console.warn(e);
      if(listEl) listEl.innerHTML = '<div class="empty-state">Gagal memuat catatan. Coba muat ulang halaman.</div>';
    }
  }

  if(tgl && !tgl.value) tgl.value = window.Sleepgen.todayStr();

  form.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const fd = new FormData(form);
    const jam_tidur = fd.get('jam_tidur');
    const jam_bangun = fd.get('jam_bangun');
    const dur = window.Sleepgen.durasiMenit(jam_tidur, jam_bangun);
    const habits = fd.getAll('kebiasaan').map(String);
    const lain = String(fd.get('kebiasaan_lain') || '').trim();
    if(lain) habits.push(lain);
    const row = {
      tanggal: fd.get('tanggal'),
      jam_tidur,
      jam_bangun,
      durasi_menit: dur,
      kualitas: fd.get('kualitas'),
      kebiasaan: habits.join(', '),
      catatan: fd.get('catatan')
    };
    try{
      await window.Db.insert('sleep_diaries', row);
      showMsg(`Catatan tersimpan! Durasi tidur ${fmtDur(dur)}. Target remaja 8–10 jam.`);
      form.reset();
      if(tgl) tgl.value = window.Sleepgen.todayStr();
      updateDur();
      await refresh();
    }catch(err){
      console.warn(err);
      showMsg('Catatan gagal disimpan. Coba lagi.', true);
    }
  });

  document.addEventListener('supabase-ready', refresh);
  updateDur();
  refresh();
});
