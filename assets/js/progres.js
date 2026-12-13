// Dashboard progres: KPI terpadu, tren durasi 14 hari, tren/rincian PSQI, cetak laporan BK
document.addEventListener('DOMContentLoaded', ()=>{
  const cv = document.getElementById('chartTidur');
  if(!cv) return;

  const esc = window.Sleepgen.esc;
  let chartTidur = null;
  let chartPsqi = null;
  let chartLoading = false;
  let chartFailed = false;
  let cachedState = null;
  let loadSeq = 0;

  function ensureChart(){
    if(window.Chart || chartLoading || chartFailed) return;
    chartLoading = true;
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
    s.onload = ()=>{
      chartLoading = false;
      if(cachedState) renderAll(cachedState);
    };
    s.onerror = ()=>{
      chartLoading = false;
      chartFailed = true;
      if(cachedState) renderAll(cachedState);
    };
    document.head.appendChild(s);
  }

  function renderDurationChart(diary){
    const valid = diary.filter(d => d.durasi_menit > 0).slice().reverse().slice(-14);
    const hasDiary = valid.length > 0 && !chartFailed;
    const emptyEl = document.getElementById('chartEmptyProgres');
    const wrap = cv.closest('.chart-wrap-lg');
    if(wrap) wrap.style.display = hasDiary ? '' : 'none';
    if(emptyEl){
      emptyEl.innerHTML = chartFailed
        ? 'Grafik membutuhkan koneksi internet.<br>Ringkasan angka dan tabel riwayat tetap tersedia.'
        : 'Belum ada catatan durasi tidur.<br>Isi <a href="diary.html">Sleep Diary</a> untuk mulai melihat grafik tren 14 hari.';
      emptyEl.style.display = hasDiary ? 'none' : 'block';
    }
    if(chartTidur){ chartTidur.destroy(); chartTidur = null; }
    if(!hasDiary || !window.Chart) return;

    const dark = document.documentElement.dataset.theme === 'dark';
    const labels = valid.map(d => window.Sleepgen.fmtTanggalPendek(d.tanggal));
    const data = valid.map(d => Math.round((d.durasi_menit || 0) / 60 * 10) / 10);

    chartTidur = new Chart(cv.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Durasi tidur (jam)',
            data,
            borderColor: dark ? '#4fd1de' : '#2ba6b5',
            backgroundColor: dark ? 'rgba(79,209,222,.16)' : 'rgba(43,166,181,.13)',
            fill: true,
            tension: .32,
            borderWidth: 2.6,
            pointRadius: 4.5,
            pointHoverRadius: 6.5,
            pointBackgroundColor: dark ? '#182041' : '#ffffff',
            pointBorderColor: dark ? '#4fd1de' : '#2ba6b5',
            pointBorderWidth: 2.2
          },
          {
            label: 'Target min 8 jam',
            data: labels.map(()=>8),
            borderColor: '#52c297',
            borderDash: [6,5],
            borderWidth: 1.6,
            pointRadius: 0,
            fill: false
          },
          {
            label: 'Batas 10 jam',
            data: labels.map(()=>10),
            borderColor: '#f5c449',
            borderDash: [6,5],
            borderWidth: 1.6,
            pointRadius: 0,
            fill: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            labels: { color: window.Sleepgen.chartText(), font: { family: 'Poppins', size: 12 }, usePointStyle: true, boxWidth: 8 }
          },
          tooltip: {
            backgroundColor: window.Sleepgen.chartTooltipBg(),
            padding: 10,
            cornerRadius: 8,
            titleFont: { family: 'Poppins', size: 12 },
            bodyFont: { family: 'Poppins', size: 12 },
            callbacks: {
              label: ctx => ctx.datasetIndex === 0 ? ` ${String(ctx.parsed.y).replace('.',',')} jam` : ` ${ctx.dataset.label}`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: { color: window.Sleepgen.chartText(), font: { family: 'Poppins', size: 12 } }
          },
          y: {
            suggestedMin: 4,
            suggestedMax: 12,
            border: { display: false },
            grid: { color: window.Sleepgen.chartGrid() },
            ticks: { stepSize: 2, color: window.Sleepgen.chartText(), font: { family: 'Poppins', size: 12 }, callback: v => v + 'j' }
          }
        }
      }
    });
  }

  function renderPsqiSection(skr){
    const cp = document.getElementById('chartPsqi');
    const wrap = document.getElementById('psqiWrap');
    const emptyEl = document.getElementById('chartEmptyPsqi');
    const compBox = document.getElementById('psqiBreakdown');
    if(!cp || !wrap || !emptyEl) return;

    if(chartPsqi){ chartPsqi.destroy(); chartPsqi = null; }

    // Tampilkan grafik tren hanya jika >= 2 skrining (sesuai standar visualisasi tren)
    const showLine = skr.length >= 2 && !chartFailed;
    wrap.style.display = showLine ? '' : 'none';

    if(skr.length === 0){
      emptyEl.innerHTML = 'Belum ada hasil skrining.<br><a href="skrining.html">Isi skrining PSQI (±5 menit)</a> untuk melihat gambaran kualitas tidurmu.';
      emptyEl.style.display = 'block';
      if(compBox) compBox.innerHTML = '';
      return;
    }

    if(skr.length === 1){
      emptyEl.innerHTML = 'Baru ada <b>1 hasil skrining</b>. Grafik tren muncul otomatis setelah kamu mengisi skrining kedua (misalnya 2–4 minggu lagi). Berikut rincian 7 komponen terakhirmu:';
      emptyEl.style.display = 'block';
    }else if(chartFailed){
      emptyEl.innerHTML = 'Grafik tren membutuhkan koneksi internet. Rincian skrining terbaru tetap ditampilkan di bawah.';
      emptyEl.style.display = 'block';
    }else{
      emptyEl.style.display = 'none';
    }

    if(compBox && window.PSQI && window.PSQI.renderKomponenHTML){
      const latest = skr[0];
      compBox.innerHTML = `<div class="comp-panel">
        <div class="comp-panel-head">
          <span>Rincian 7 komponen skrining terakhir (${esc(window.Sleepgen.fmtTanggalID(latest.created_at))})</span>
          <b>Skor ${esc(latest.total_skor)}/21</b>
        </div>
        ${window.PSQI.renderKomponenHTML(latest)}
      </div>`;
    }

    if(!showLine || !window.Chart) return;

    const dark = document.documentElement.dataset.theme === 'dark';
    const asc = skr.slice().sort((a,b)=> String(a.created_at||'').localeCompare(String(b.created_at||'')));
    const labels = asc.map(r => window.Sleepgen.fmtTanggalPendek(r.created_at));

    chartPsqi = new Chart(cp.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Skor PSQI (makin rendah makin baik)',
            data: asc.map(r => r.total_skor),
            borderColor: dark ? '#9aa6f0' : '#5564b6',
            backgroundColor: dark ? 'rgba(154,166,240,.16)' : 'rgba(85,100,182,.12)',
            fill: true,
            tension: .3,
            borderWidth: 2.6,
            pointRadius: 5,
            pointBackgroundColor: dark ? '#182041' : '#ffffff',
            pointBorderColor: dark ? '#9aa6f0' : '#5564b6',
            pointBorderWidth: 2.2
          },
          {
            label: 'Batas baik (≤5)',
            data: labels.map(()=>5),
            borderColor: '#52c297',
            borderDash: [6,5],
            borderWidth: 1.6,
            pointRadius: 0,
            fill: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            labels: { color: window.Sleepgen.chartText(), font: { family: 'Poppins', size: 12 }, usePointStyle: true, boxWidth: 8 }
          },
          tooltip: {
            backgroundColor: window.Sleepgen.chartTooltipBg(),
            padding: 10,
            cornerRadius: 8,
            titleFont: { family: 'Poppins', size: 12 },
            bodyFont: { family: 'Poppins', size: 12 }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: { color: window.Sleepgen.chartText(), font: { family: 'Poppins', size: 12 } }
          },
          y: {
            min: 0,
            max: 21,
            border: { display: false },
            grid: { color: window.Sleepgen.chartGrid() },
            ticks: { stepSize: 3, color: window.Sleepgen.chartText(), font: { family: 'Poppins', size: 12 } }
          }
        }
      }
    });
  }

  function renderAll(state){
    const { diary, skr, ch } = state;
    const doneCh = ch.filter(c => c.selesai).length;
    const anyData = diary.length > 0 || skr.length > 0 || doneCh > 0;

    // Header cetak (khusus tampilan print / PDF ke Guru BK)
    const printMeta = document.getElementById('printMeta');
    if(printMeta){
      const kode = window.Sleepgen.getKode();
      printMeta.textContent = `Dicetak ${window.Sleepgen.fmtTanggalID(window.Sleepgen.todayStr())} · ID Anonim: ${window.Sleepgen.anonId.slice(0,8)}` + (kode ? ` · Kode Siswa: ${kode}` : '');
    }

    // Ringkasan KPI terpadu
    const box = document.getElementById('ringkasan');
    if(box){
      if(!anyData){
        box.innerHTML = `<div class="card">
          <div class="card-head">
            <div class="icon-tile teal"><svg viewBox="0 0 24 24"><path d="M12 20V10M12 10C12 6 8 4 4 5c0 4 3 7 8 5zM12 13c0-4 4-6 8-5 0 4-3 7-8 5z"/></svg></div>
            <div>
              <h3>Belum ada catatan progres</h3>
              <p>Mulai dari skrining 5 menit atau catat tidur pertamamu di Sleep Diary, atau klik "Muat data contoh" di bawah untuk melihat pratinjau grafik.</p>
            </div>
          </div>
          <div class="flex">
            <a class="btn primary small" href="skrining.html">Mulai Skrining</a>
            <a class="btn teal small" href="diary.html">Isi Sleep Diary</a>
          </div>
        </div>`;
      }else{
        const ds = diary.filter(d => d.durasi_menit > 0).map(d => d.durasi_menit / 60);
        const avg = ds.length ? (ds.reduce((a,b)=>a+b,0) / ds.length) : null;
        const cukup = ds.filter(x => x >= 8 && x <= 10).length;
        const last = skr[0];
        const lastLbl = last ? (last.total_skor <= 5 ? 'Baik' : 'Perlu perhatian') : '';
        box.innerHTML = `<div class="kpi kpi-4">
          <div class="card"><div class="stat">${avg != null ? avg.toFixed(1).replace('.',',') + 'j' : '—'}</div><div class="muted">Rata-rata tidur${ds.length ? ` (${ds.length} hari)` : ''}</div></div>
          <div class="card"><div class="stat">${ds.length ? `${cukup}/${ds.length}` : '—'}</div><div class="muted">Hari dalam target 8–10 jam</div></div>
          <div class="card"><div class="stat">${last ? esc(last.total_skor) + '/21' : '—'}</div><div class="muted">${last ? 'PSQI terakhir: ' + esc(lastLbl) : 'Belum ada skrining PSQI'}</div></div>
          <div class="card"><div class="stat">${doneCh}/7</div><div class="muted">Misi Tantangan 7 Hari</div></div>
        </div>`;
      }
    }

    // Tabel riwayat skrining (tanggal lokal Indonesia + escaped)
    const ts = document.getElementById('riwayatSkrining');
    if(ts){
      if(skr.length){
        ts.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Skor</th><th>Status</th></tr></thead><tbody>' +
          skr.map(r => {
            const isGood = Number(r.total_skor) <= 5;
            const badge = isGood
              ? '<span class="status-pill">Baik (≤5)</span>'
              : '<span class="status-pill low">Perlu perhatian (&gt;5)</span>';
            return `<tr><td>${esc(window.Sleepgen.fmtTanggalID(r.created_at))}</td><td><b>${esc(r.total_skor)}/21</b></td><td>${badge}</td></tr>`;
          }).join('') + '</tbody></table></div>';
      }else{
        ts.innerHTML = '<p class="muted">Belum ada skrining tersimpan. <a href="skrining.html">Mulai skrining sekarang →</a></p>';
      }
    }

    if((diary.length > 0 || skr.length >= 2) && !window.Chart) ensureChart();
    renderDurationChart(diary);
    renderPsqiSection(skr);
  }

  async function load(){
    const mySeq = ++loadSeq;
    try{
      const [diary, skr, ch] = await Promise.all([
        window.Db.list('sleep_diaries', 30),
        window.Db.list('screenings', 12),
        window.Db.list('challenges', 10)
      ]);
      if(mySeq !== loadSeq) return; // Abaikan hasil lama bila ada pemanggilan lebih baru
      cachedState = { diary, skr, ch };
      renderAll(cachedState);
    }catch(e){
      console.warn(e);
    }
  }

  // ---- Mode Data Contoh ----
  const bd = document.getElementById('btnDemo');
  const bc = document.getElementById('btnDemoClear');
  if(window.Db.isDemo()){
    if(bd) bd.style.display = 'none';
    if(bc) bc.style.display = '';
  }
  if(bd) bd.addEventListener('click', ()=>{ window.Db.loadDemo(); location.reload(); });
  if(bc) bc.addEventListener('click', ()=>{ window.Db.clearDemo(); location.reload(); });

  document.addEventListener('supabase-ready', load);
  document.addEventListener('theme-changed', ()=>{ if(cachedState) renderAll(cachedState); });

  load();
});
