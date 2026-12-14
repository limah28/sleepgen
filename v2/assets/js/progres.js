// SLEEPGEN v2 Pro — Dashboard Progres Pribadi & Laporan Cetak BK/UKS
document.addEventListener('DOMContentLoaded', () => {
  const cv = document.getElementById('chartTidur');
  if(!cv) return;

  const esc = window.Sleepgen.esc;
  let chartTidur = null, chartPsqi = null, chartLoading = false, chartFailed = false, cached = null, seq = 0;

  function ensureChart(){
    if(window.Chart || chartLoading || chartFailed) return;
    chartLoading = true;
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
    s.onload = () => { chartLoading = false; if(cached) renderAll(cached); };
    s.onerror = () => { chartLoading = false; chartFailed = true; if(cached) renderAll(cached); };
    document.head.appendChild(s);
  }

  function renderDurationChart(diary){
    const valid = diary.filter(d => d.durasi_menit > 0).slice().reverse().slice(-14);
    const show = valid.length > 0 && !chartFailed;
    const emptyEl = document.getElementById('chartEmptyProgres');
    const wrap = cv.closest('.chart-wrap-lg');
    if(wrap) wrap.style.display = show ? '' : 'none';
    if(emptyEl){
      emptyEl.innerHTML = chartFailed
        ? 'Grafik membutuhkan koneksi internet. Ringkasan angka tetap tersedia.'
        : 'Belum ada data durasi tidur. <a href="diary.html">Mulai catat Sleep Diary →</a>';
      emptyEl.style.display = show ? 'none' : 'block';
    }
    if(chartTidur){ chartTidur.destroy(); chartTidur = null; }
    if(!show || !window.Chart) return;

    const dark = document.documentElement.dataset.theme === 'dark';
    const labels = valid.map(d => window.Sleepgen.fmtTanggalPendek(d.tanggal));
    const data = valid.map(d => Math.round((d.durasi_menit||0) / 60 * 10) / 10);

    chartTidur = new Chart(cv.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label:'Durasi tidur (jam)', data,
            borderColor: dark ? '#2dd4bf' : '#0d9488',
            backgroundColor: dark ? 'rgba(45,212,191,.14)' : 'rgba(13,148,136,.10)',
            fill: true, tension: .32, borderWidth: 2.5,
            pointRadius: 4.5, pointHoverRadius: 6.5,
            pointBackgroundColor: dark ? '#111a2e' : '#ffffff',
            pointBorderColor: dark ? '#2dd4bf' : '#0d9488', pointBorderWidth: 2.2
          },
          { label:'Target min 8j', data: labels.map(()=>8), borderColor:'#10b981', borderDash:[6,5], borderWidth:1.5, pointRadius:0, fill:false },
          { label:'Batas 10j', data: labels.map(()=>10), borderColor:'#f59e0b', borderDash:[6,5], borderWidth:1.5, pointRadius:0, fill:false }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        interaction: { mode:'index', intersect:false },
        plugins: {
          legend: { labels:{ color: window.Sleepgen.chartText(), font:{ family:'Plus Jakarta Sans', size:12 }, usePointStyle:true, boxWidth:8 } },
          tooltip: {
            backgroundColor: window.Sleepgen.chartTooltipBg(), padding: 10, cornerRadius: 8,
            callbacks: { label: ctx => ctx.datasetIndex === 0 ? ` ${String(ctx.parsed.y).replace('.',',')} jam` : ` ${ctx.dataset.label}` }
          }
        },
        scales: {
          x: { grid:{ display:false }, border:{ display:false }, ticks:{ color: window.Sleepgen.chartText(), font:{ family:'Plus Jakarta Sans', size:12 } } },
          y: { suggestedMin:4, suggestedMax:12, border:{ display:false }, grid:{ color: window.Sleepgen.chartGrid() }, ticks:{ stepSize:2, color: window.Sleepgen.chartText(), font:{ family:'Plus Jakarta Sans', size:12 }, callback: v => v + 'j' } }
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
    const showLine = skr.length >= 2 && !chartFailed;
    wrap.style.display = showLine ? '' : 'none';

    if(skr.length === 0){
      emptyEl.innerHTML = 'Belum ada hasil skrining. <a href="skrining.html">Cek kualitas tidurmu sekarang →</a>';
      emptyEl.style.display = 'block';
      if(compBox) compBox.innerHTML = '';
      return;
    }
    if(skr.length === 1){
      emptyEl.innerHTML = 'Grafik tren muncul otomatis setelah kamu mengisi skrining kedua. Berikut rincian komponen skrining terakhirmu:';
      emptyEl.style.display = 'block';
    }else if(chartFailed){
      emptyEl.innerHTML = 'Grafik membutuhkan koneksi internet. Rincian komponen tetap tersedia di bawah.';
      emptyEl.style.display = 'block';
    }else{
      emptyEl.style.display = 'none';
    }

    if(compBox && window.PSQI?.renderKomponenHTML){
      const latest = skr[0];
      compBox.innerHTML = `<div class="comp-panel">
        <div class="comp-panel-head">
          <span>Rincian 7 komponen (${esc(window.Sleepgen.fmtTanggalID(latest.created_at))})</span>
          <b>Skor ${esc(latest.total_skor)} / 21</b>
        </div>
        ${window.PSQI.renderKomponenHTML(latest)}
      </div>`;
    }

    if(!showLine || !window.Chart) return;
    const dark = document.documentElement.dataset.theme === 'dark';
    const asc = skr.slice().sort((a,b) => String(a.created_at||'').localeCompare(String(b.created_at||'')));
    const labels = asc.map(r => window.Sleepgen.fmtTanggalPendek(r.created_at));

    chartPsqi = new Chart(cp.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label:'Skor PSQI (makin rendah makin baik)', data: asc.map(r => r.total_skor),
            borderColor: dark ? '#818cf8' : '#4f46e5',
            backgroundColor: dark ? 'rgba(129,140,248,.16)' : 'rgba(79,70,229,.10)',
            fill: true, tension: .3, borderWidth: 2.5, pointRadius: 5,
            pointBackgroundColor: dark ? '#111a2e' : '#ffffff',
            pointBorderColor: dark ? '#818cf8' : '#4f46e5', pointBorderWidth: 2.2
          },
          { label:'Batas baik (≤5)', data: labels.map(()=>5), borderColor:'#10b981', borderDash:[6,5], borderWidth:1.5, pointRadius:0, fill:false }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        interaction: { mode:'index', intersect:false },
        plugins: {
          legend: { labels:{ color: window.Sleepgen.chartText(), font:{ family:'Plus Jakarta Sans', size:12 }, usePointStyle:true, boxWidth:8 } },
          tooltip: { backgroundColor: window.Sleepgen.chartTooltipBg(), padding: 10, cornerRadius: 8 }
        },
        scales: {
          x: { grid:{ display:false }, border:{ display:false }, ticks:{ color: window.Sleepgen.chartText(), font:{ family:'Plus Jakarta Sans', size:12 } } },
          y: { min:0, max:21, border:{ display:false }, grid:{ color: window.Sleepgen.chartGrid() }, ticks:{ stepSize:3, color: window.Sleepgen.chartText(), font:{ family:'Plus Jakarta Sans', size:12 } } }
        }
      }
    });
  }

  function renderAll(state){
    const { diary, skr, ch } = state;
    const doneCh = ch.filter(c => c.selesai).length;
    const anyData = diary.length > 0 || skr.length > 0 || doneCh > 0;

    const pm = document.getElementById('printMeta');
    if(pm){
      const kode = window.Sleepgen.getKode();
      pm.textContent = `Dicetak ${window.Sleepgen.fmtTanggalID(window.Sleepgen.todayStr())}` +
        (kode ? ` · Kode Siswa: ${kode}` : ` · ID Perangkat: ${window.Sleepgen.anonId.slice(0,8)}`);
    }

    const box = document.getElementById('ringkasan');
    if(box){
      if(!anyData){
        box.innerHTML = `<div class="card empty-hero">
          <h3>Progres tidurmu akan tampil di sini</h3>
          <p class="muted mt-8">Mulai dari skrining kualitas tidur 3 menit atau catat jam tidurmu pagi ini agar grafik perkembangan otomatis terbentuk.</p>
          <div class="flex mt-16" style="justify-content:center">
            <a class="btn primary" href="skrining.html">Cek Kualitas Tidur</a>
            <a class="btn" href="diary.html">Catat Sleep Diary</a>
          </div>
          <p class="muted mt-16" style="font-size:12.5px">Ingin melihat contoh tampilannya dulu? <button type="button" class="link-btn" id="btnPreviewDemo">Buka pratinjau contoh</button></p>
        </div>`;
        document.getElementById('btnPreviewDemo')?.addEventListener('click', () => { window.Db.loadDemo(); location.reload(); });
      }else{
        const ds = diary.filter(d => d.durasi_menit > 0).map(d => d.durasi_menit / 60);
        const avg = ds.length ? (ds.reduce((a,b)=>a+b,0) / ds.length) : null;
        const cukup = ds.filter(x => x >= 8 && x <= 10).length;
        const last = skr[0];
        box.innerHTML = `<div class="kpi-grid">
          <div class="kpi-card"><span class="kpi-label">Rata-rata Tidur</span><strong class="kpi-val">${avg != null ? avg.toFixed(1).replace('.',',') + ' jam' : '—'}</strong><span class="kpi-sub">${ds.length ? ds.length + ' catatan tercatat' : 'Belum ada diary'}</span></div>
          <div class="kpi-card"><span class="kpi-label">Malam Ideal (8–10j)</span><strong class="kpi-val">${ds.length ? `${cukup}/${ds.length}` : '—'}</strong><span class="kpi-sub">Target sehat remaja</span></div>
          <div class="kpi-card"><span class="kpi-label">Skrining Terakhir</span><strong class="kpi-val">${last ? esc(last.total_skor) + '/21' : '—'}</strong><span class="kpi-sub">${last ? (last.total_skor <= 5 ? 'Kualitas baik' : 'Perlu perhatian') : 'Belum skrining'}</span></div>
          <div class="kpi-card"><span class="kpi-label">Tantangan 7 Hari</span><strong class="kpi-val">${doneCh}/7</strong><span class="kpi-sub">Misi kebiasaan selesai</span></div>
        </div>`;
      }
    }

    const ts = document.getElementById('riwayatSkrining');
    if(ts){
      ts.innerHTML = skr.length
        ? '<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Skor</th><th>Status</th></tr></thead><tbody>' +
          skr.map(r => `<tr><td>${esc(window.Sleepgen.fmtTanggalID(r.created_at))}</td><td><b>${esc(r.total_skor)}/21</b></td><td><span class="pill ${Number(r.total_skor)<=5?'good':'bad'}">${Number(r.total_skor)<=5?'Baik':'Perlu perhatian'}</span></td></tr>`).join('') +
          '</tbody></table></div>'
        : '<p class="muted">Belum ada riwayat skrining. <a href="skrining.html">Mulai skrining →</a></p>';
    }

    if((diary.length > 0 || skr.length >= 2) && !window.Chart) ensureChart();
    renderDurationChart(diary);
    renderPsqiSection(skr);
  }

  async function load(){
    const mySeq = ++seq;
    try{
      const [diary, skr, ch] = await Promise.all([
        window.Db.list('sleep_diaries', 30),
        window.Db.list('screenings', 12),
        window.Db.list('challenges', 10)
      ]);
      if(mySeq !== seq) return;
      cached = { diary, skr, ch };
      renderAll(cached);
    }catch(e){}
  }

  document.addEventListener('supabase-ready', load);
  document.addEventListener('theme-changed', () => { if(cached) renderAll(cached); });
  load();
});
