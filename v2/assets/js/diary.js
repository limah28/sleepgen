// SLEEPGEN v2 Pro — Sleep Diary (cepat, visual jernih, edit riwayat, sinkron tema tanpa reload)
document.addEventListener('DOMContentLoaded', async () => {
  const form = document.getElementById('diaryForm');
  if(!form) return;

  const esc = window.Sleepgen.esc;
  const listEl = document.getElementById('diaryList');
  const msgEl = document.getElementById('diaryMsg');
  const durText = document.getElementById('durasiHitung');
  const durStatus = document.getElementById('durasiStatus');
  const ratingText = document.getElementById('ratingText');
  const dateNote = document.getElementById('dateEditNote');
  const tgl = document.getElementById('d_tanggal');
  const jamTidur = form.querySelector('[name="jam_tidur"]');
  const jamBangun = form.querySelector('[name="jam_bangun"]');
  const DAYS = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
  const QSCORE = {'Sangat buruk':1,'Cukup buruk':2,'Cukup baik':3,'Baik':4,'Sangat baik':5};
  const KNOWN_HABITS = ['Main HP','Belajar','Olahraga','Membaca','Nonton','Tugas'];

  let chart = null, msgTimer = null, lastRows = [], chartLoading = false, chartFailed = false;

  function statusForMins(mins){
    if(mins == null) return { text:'Pilih jam', cls:'pill neutral' };
    if(mins < 8 * 60) return { text:'Kurang', cls:'pill bad' };
    if(mins <= 10 * 60) return { text:'Ideal (8–10j)', cls:'pill good' };
    return { text:'Lebih (>10j)', cls:'pill warn' };
  }

  function updateDur(){
    if(!durText || !durStatus) return;
    const d = window.Sleepgen.durasiMenit(jamTidur?.value, jamBangun?.value);
    if(d == null){
      durText.textContent = '—';
      durStatus.textContent = 'Pilih jam tidur & bangun';
      durStatus.className = 'pill neutral';
      return;
    }
    durText.textContent = window.Sleepgen.fmtDurasi(d);
    const st = statusForMins(d);
    durStatus.textContent = st.text;
    durStatus.className = st.cls;
  }

  function updateRatingUI(){
    const checked = form.querySelector('input[name="kualitas"]:checked');
    const score = checked ? (QSCORE[checked.value] || 0) : 0;
    if(ratingText) ratingText.textContent = checked ? `${checked.value} (${score}/5)` : 'Pilih kualitas tidur';
    form.querySelectorAll('.mood-stars label').forEach((lab, idx) => {
      lab.classList.toggle('lit', (idx + 1) <= score);
    });
  }

  function updateDateNotice(){
    if(!dateNote || !tgl) return;
    const exists = lastRows.find(r => r.tanggal === tgl.value);
    if(exists){
      dateNote.textContent = `Catatan ${window.Sleepgen.fmtTanggalID(tgl.value)} sudah ada — menyimpan akan memperbaruinya.`;
      dateNote.style.display = 'block';
    }else{
      dateNote.style.display = 'none';
    }
  }

  jamTidur?.addEventListener('input', updateDur);
  jamBangun?.addEventListener('input', updateDur);
  jamTidur?.addEventListener('change', updateDur);
  jamBangun?.addEventListener('change', updateDur);
  tgl?.addEventListener('change', updateDateNotice);
  form.addEventListener('change', e => { if(e.target?.name === 'kualitas') updateRatingUI(); });
  form.addEventListener('reset', () => setTimeout(() => { updateRatingUI(); updateDur(); updateDateNotice(); }, 0));

  function showMsg(text, error){
    if(!msgEl) return;
    msgEl.textContent = text;
    msgEl.className = 'form-msg show' + (error ? ' error' : '');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { msgEl.className = 'form-msg'; }, 8000);
  }

  function fillFormFromRow(r){
    if(!r) return;
    const det = form.querySelector('details.more');
    if(tgl && r.tanggal){
      tgl.value = r.tanggal;
      if(r.tanggal !== window.Sleepgen.todayStr() && det) det.open = true;
    }
    [[jamTidur, r.jam_tidur], [jamBangun, r.jam_bangun]].forEach(([el, v]) => {
      if(el && v){ el.value = window.Sleepgen.fmtTime(v); el.dispatchEvent(new Event('input', { bubbles: true })); }
    });
    if(r.kualitas){
      const rad = form.querySelector(`input[name="kualitas"][value="${r.kualitas.replace(/"/g,'')}"]`);
      if(rad) rad.checked = true;
    }
    const parts = String(r.kebiasaan || '').split(',').map(s => s.trim()).filter(Boolean);
    const extras = [];
    form.querySelectorAll('input[name="kebiasaan"]').forEach(cb => { cb.checked = parts.includes(cb.value); });
    parts.forEach(p => { if(!KNOWN_HABITS.includes(p)) extras.push(p); });
    const lainEl = form.querySelector('[name="kebiasaan_lain"]');
    const catEl = form.querySelector('[name="catatan"]');
    if(lainEl) lainEl.value = extras.join(', ');
    if(catEl) catEl.value = r.catatan || '';
    if((extras.length || r.catatan) && det) det.open = true;
    updateRatingUI(); updateDur(); updateDateNotice();
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showMsg(`Memuat catatan ${window.Sleepgen.fmtTanggalID(r.tanggal)} untuk diedit.`);
  }

  function renderHistory(rows){
    if(!listEl) return;
    if(!rows.length){
      listEl.innerHTML = `<div class="empty-state">Belum ada catatan tidur. Isi catatan pertamamu untuk mulai melacak pola tidur.</div>`;
      return;
    }
    const sorted = rows.slice().sort((a,b) => String(b.tanggal||'').localeCompare(String(a.tanggal||'')));
    listEl.innerHTML = sorted.map((r, idx) => {
      const mins = r.durasi_menit || 0;
      const jam = (Math.round(mins / 60 * 10) / 10).toString().replace('.',',');
      const st = statusForMins(mins || null);
      const shortLbl = mins >= 8*60 && mins <= 10*60 ? 'Ideal' : (mins > 10*60 ? 'Lebih' : 'Kurang');
      const habit = r.kebiasaan ? `<span class="hist-meta">${esc(r.kebiasaan)}</span>` : '';
      return `<div class="hist-row">
        <div class="hist-date">
          <b>${esc(window.Sleepgen.fmtTanggalID(r.tanggal))}</b>
          <span>${esc(window.Sleepgen.fmtTime(r.jam_tidur))} → ${esc(window.Sleepgen.fmtTime(r.jam_bangun))} · ${esc(r.kualitas || '—')}</span>
          ${habit}
        </div>
        <div class="hist-right">
          <span class="hist-dur">${jam} jam</span>
          <span class="${st.cls}">${shortLbl}</span>
          <button type="button" class="btn-mini hist-edit" data-idx="${idx}">Edit</button>
        </div>
      </div>`;
    }).join('');
    listEl.querySelectorAll('.hist-edit').forEach(btn => {
      btn.addEventListener('click', () => fillFormFromRow(sorted[Number(btn.dataset.idx)]));
    });
  }

  function ensureChart(){
    if(window.Chart || chartLoading || chartFailed) return;
    chartLoading = true;
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
    s.onload = () => { chartLoading = false; if(lastRows.length) renderSummary(lastRows); };
    s.onerror = () => { chartLoading = false; chartFailed = true; if(lastRows.length) renderSummary(lastRows); };
    document.head.appendChild(s);
  }

  function renderChart(valid){
    const canvas = document.getElementById('diaryChart');
    if(!canvas) return;
    const wrap = canvas.closest('.chart-wrap');
    const hasData = valid.length > 0 && !chartFailed;
    if(wrap) wrap.style.display = hasData ? '' : 'none';
    const legend = canvas.closest('.card')?.querySelector('.chart-legend');
    if(legend) legend.style.display = hasData ? '' : 'none';
    const emptyEl = document.getElementById('chartEmpty');
    if(emptyEl){
      emptyEl.innerHTML = chartFailed
        ? 'Grafik membutuhkan koneksi internet. Ringkasan angka tetap tersedia.'
        : 'Simpan catatan pertamamu untuk melihat tren 7 hari.';
      emptyEl.style.display = hasData ? 'none' : 'block';
    }
    if(!window.Chart){ if(valid.length) ensureChart(); return; }
    if(chart){ chart.destroy(); chart = null; }
    if(!valid.length) return;

    const dark = document.documentElement.dataset.theme === 'dark';
    const labels = valid.map(r => {
      const d = window.Sleepgen.parseLocalDate(r.tanggal);
      return d ? `${DAYS[d.getDay()]} ${d.getDate()}` : (r.tanggal||'').slice(5);
    });
    const data = valid.map(r => Math.round((r.durasi_menit||0) / 60 * 10) / 10);

    chart = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label:'Batas atas', data: valid.map(()=>10), borderColor:'transparent', pointRadius:0, fill:false },
          {
            label:'Zona ideal 8–10 jam', data: valid.map(()=>8),
            borderColor: dark ? 'rgba(45,212,191,.6)' : 'rgba(16,185,129,.7)',
            borderWidth: 1.4, borderDash: [5,5], pointRadius: 0,
            backgroundColor: dark ? 'rgba(16,185,129,.16)' : 'rgba(16,185,129,.12)', fill: '-1'
          },
          {
            label:'Durasi tidur', data,
            borderColor: dark ? '#2dd4bf' : '#0d9488',
            borderWidth: 2.5, tension: .32, fill: false,
            pointRadius: 4.5, pointHoverRadius: 6.5,
            pointBackgroundColor: dark ? '#111a2e' : '#ffffff',
            pointBorderColor: dark ? '#2dd4bf' : '#0d9488', pointBorderWidth: 2.2
          }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        interaction: { mode:'index', intersect:false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: window.Sleepgen.chartTooltipBg(), padding: 10, cornerRadius: 8,
            filter: item => item.datasetIndex === 2,
            callbacks: { label: ctx => ` ${String(ctx.parsed.y).replace('.',',')} jam` }
          }
        },
        scales: {
          x: { grid:{ display:false }, border:{ display:false }, ticks:{ color: window.Sleepgen.chartText(), font:{ family:'Plus Jakarta Sans', size:12 } } },
          y: { suggestedMin:4, suggestedMax:12, border:{ display:false }, grid:{ color: window.Sleepgen.chartGrid() }, ticks:{ stepSize:2, color: window.Sleepgen.chartText(), font:{ family:'Plus Jakarta Sans', size:12 }, callback: v => v + 'j' } }
        }
      }
    });
  }

  function renderSummary(rows){
    lastRows = rows;
    const recent = rows.slice().sort((a,b) => String(a.tanggal||'').localeCompare(String(b.tanggal||''))).slice(-7);
    const valid = recent.filter(r => r.durasi_menit > 0);
    const avgEl = document.getElementById('weeklyAvg');
    const goodEl = document.getElementById('weeklyGood');
    const qualEl = document.getElementById('weeklyQuality');
    if(avgEl){
      const avg = valid.length ? valid.reduce((s,r) => s + r.durasi_menit, 0) / valid.length / 60 : null;
      avgEl.textContent = avg == null ? '—' : avg.toFixed(1).replace('.',',') + 'j';
    }
    if(goodEl){
      const good = valid.filter(r => r.durasi_menit >= 8*60 && r.durasi_menit <= 10*60).length;
      goodEl.textContent = valid.length ? `${good}/${valid.length}` : '—';
    }
    if(qualEl){
      const last = rows.slice().sort((a,b) => String(b.tanggal||'').localeCompare(String(a.tanggal||'')))[0];
      const stars = QSCORE[last?.kualitas] || 0;
      qualEl.textContent = stars ? `${stars}/5` : '—';
    }
    renderChart(valid);
    updateDateNotice();
  }

  function setupSameLast(rows){
    const btn = document.getElementById('btnSamaTerakhir');
    if(!btn) return;
    const last = rows.slice().sort((a,b) => String(b.tanggal||'').localeCompare(String(a.tanggal||'')))[0];
    if(!last || !last.jam_tidur || !last.jam_bangun){ btn.style.display = 'none'; return; }
    btn.style.display = '';
    const jt = window.Sleepgen.fmtTime(last.jam_tidur), jb = window.Sleepgen.fmtTime(last.jam_bangun);
    btn.textContent = `Pakai jam terakhir (${jt} → ${jb})`;
    btn.onclick = () => {
      [[jamTidur, jt], [jamBangun, jb]].forEach(([el, v]) => {
        if(!el) return; el.value = v; el.dispatchEvent(new Event('input', { bubbles: true }));
      });
      updateDur();
    };
  }

  async function refresh(){
    try{
      const rows = await window.Db.list('sleep_diaries', 14);
      renderHistory(rows); renderSummary(rows); setupSameLast(rows);
    }catch(e){
      if(listEl) listEl.innerHTML = '<div class="empty-state">Gagal memuat catatan. Muat ulang halaman.</div>';
    }
  }

  if(tgl && !tgl.value) tgl.value = window.Sleepgen.todayStr();
  if(tgl){ const tmr = new Date(); tmr.setDate(tmr.getDate() + 1); tgl.max = window.Sleepgen.todayStr(tmr); }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const kodeEl = document.getElementById('kodeSiswaGlobal');
    if(kodeEl) window.Sleepgen.setKode(kodeEl.value);
    const fd = new FormData(form);
    const jam_tidur = String(fd.get('jam_tidur') || '').slice(0,5);
    const jam_bangun = String(fd.get('jam_bangun') || '').slice(0,5);
    const dur = window.Sleepgen.durasiMenit(jam_tidur, jam_bangun);
    if(dur == null){ showMsg('Pilih jam tidur dan jam bangun dulu ya.', true); return; }
    const habits = fd.getAll('kebiasaan').map(String);
    const lain = String(fd.get('kebiasaan_lain') || '').trim();
    if(lain) habits.push(lain);

    try{
      await window.Db.insert('sleep_diaries', {
        tanggal: String(fd.get('tanggal') || window.Sleepgen.todayStr()),
        jam_tidur, jam_bangun, durasi_menit: dur,
        kualitas: String(fd.get('kualitas') || 'Cukup baik'),
        kebiasaan: habits.join(', '),
        catatan: String(fd.get('catatan') || '').trim()
      });
      const durLbl = window.Sleepgen.fmtDurasi(dur);
      const note = dur < 8*60 ? ' Masih di bawah target 8–10 jam — coba tidur sedikit lebih awal malam ini.'
        : (dur <= 10*60 ? ' Pas di target ideal remaja 8–10 jam!' : ' Cukup panjang — jaga jam bangun tetap stabil ya.');
      showMsg(`Catatan tersimpan (${durLbl}).${note}`);
      form.reset();
      if(tgl) tgl.value = window.Sleepgen.todayStr();
      if(kodeEl) kodeEl.value = window.Sleepgen.getKode();
      updateRatingUI(); updateDur();
      await refresh();
    }catch(err){
      showMsg('Gagal menyimpan catatan. Coba lagi.', true);
    }
  });

  document.addEventListener('supabase-ready', refresh);
  document.addEventListener('theme-changed', () => { if(lastRows.length) renderSummary(lastRows); });
  updateRatingUI(); updateDur(); refresh();
});
