// SLEEPGEN v2 Pro — Portal Guru BK (Viewer) & Admin Pengelola
// - Mendukung token sesi 30 menit (v2.4 di sessionStorage — PIN tidak pernah disimpan) + fallback mulus ke v2.3.
// - Tab dashboard bersih: Rekap Siswa · Rekap per Kelas · Kelola Kode (Admin) · Kelola Data (Admin) · Audit Log (Admin).
// - Slide-over Detail Drawer dengan tombol cetak profil 1 siswa berkode untuk konseling BK.
(function(){
  'use strict';

  const SESS_KEY = 'sleepgen_guru_sess_token';

  function extractClass(kode){
    const s = String(kode || '').trim().toUpperCase();
    const m = s.match(/^(.+)-(\d{1,3}|[A-Z]?\d{1,3})$/);
    if(m && m[1].length >= 2) return m[1];
    const parts = s.split('-');
    if(parts.length >= 2) return parts.slice(0, -1).join('-');
    return 'Lainnya';
  }

  function buildClassSummary(rows){
    const map = new Map();
    (rows || []).forEach(r => {
      const k = extractClass(r.kode_siswa);
      if(!map.has(k)) map.set(k, { kelas:k, total:0, perlu_perhatian:0, psqi_buruk:0, psqi_count:0, durSum:0, durCount:0 });
      const g = map.get(k);
      g.total++;
      if(r.perlu_perhatian) g.perlu_perhatian++;
      if(r.psqi_terakhir != null){
        g.psqi_count++;
        if(r.psqi_kategori === 'Buruk') g.psqi_buruk++;
      }
      const d = r.rata_jam_14h != null ? Number(r.rata_jam_14h) : (r.rata_jam_7h != null ? Number(r.rata_jam_7h) : null);
      if(d != null && !isNaN(d)){ g.durSum += d; g.durCount++; }
    });
    return [...map.values()].map(g => ({
      kelas: g.kelas,
      total: g.total,
      perlu_perhatian: g.perlu_perhatian,
      psqi_buruk: g.psqi_buruk,
      psqi_count: g.psqi_count,
      pct_buruk: g.psqi_count ? Math.round((g.psqi_buruk / g.psqi_count) * 100) : null,
      rata_jam: g.durCount ? Math.round((g.durSum / g.durCount) * 10) / 10 : null
    })).sort((a,b) => (b.perlu_perhatian - a.perlu_perhatian) || ((b.pct_buruk ?? -1) - (a.pct_buruk ?? -1)) || a.kelas.localeCompare(b.kelas));
  }

  function csvCell(val){
    let s = String(val ?? '').replace(/\r?\n/g, ' ');
    if(/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if(/[",]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function buildCSV(rows){
    const headers = [
      'Kode Siswa','Kelas','PSQI Terakhir','Kategori PSQI','PSQI Sebelumnya','Jumlah Skrining',
      'Rata-rata 7 Hari (jam)','Catatan 7 Hari','Rata-rata 14 Hari (jam)','Catatan 14 Hari',
      'Tantangan Selesai (dari 7)','Perlu Perhatian','Alasan Perhatian','Aktivitas Terakhir'
    ];
    const lines = [headers.map(csvCell).join(',')];
    (rows || []).forEach(r => {
      const reasons = Array.isArray(r.alasan_perhatian) ? r.alasan_perhatian.join('; ') : '';
      lines.push([
        r.kode_siswa || '', extractClass(r.kode_siswa),
        r.psqi_terakhir != null ? r.psqi_terakhir : '', r.psqi_kategori || '',
        r.psqi_sebelumnya != null ? r.psqi_sebelumnya : '', r.psqi_jumlah || 0,
        r.rata_jam_7h != null ? r.rata_jam_7h : '', r.n_diary_7h || 0,
        r.rata_jam_14h != null ? r.rata_jam_14h : '', r.n_diary_14h || 0,
        r.tantangan_selesai || 0, r.perlu_perhatian ? 'Ya' : 'Tidak', reasons,
        r.aktivitas_terakhir ? String(r.aktivitas_terakhir).slice(0, 10) : ''
      ].map(csvCell).join(','));
    });
    return '\uFEFF' + lines.join('\r\n');
  }

  function filterAndSort(rows, opts){
    opts = opts || {};
    const q = String(opts.query || '').trim().toUpperCase();
    const kelas = opts.kelas || '';
    const filter = opts.filter || 'all';
    const sort = opts.sort || 'priority';

    let out = (rows || []).filter(r => {
      if(q && !String(r.kode_siswa || '').toUpperCase().includes(q)) return false;
      if(kelas && extractClass(r.kode_siswa) !== kelas) return false;
      if(filter === 'flag' && !r.perlu_perhatian) return false;
      if(filter === 'psqi' && r.psqi_kategori !== 'Buruk') return false;
      const dur = r.rata_jam_14h != null ? Number(r.rata_jam_14h) : (r.rata_jam_7h != null ? Number(r.rata_jam_7h) : null);
      if(filter === 'short' && !(dur != null && dur < 7)) return false;
      return true;
    });

    out.sort((a,b) => {
      if(sort === 'kode') return String(a.kode_siswa||'').localeCompare(String(b.kode_siswa||''));
      if(sort === 'psqi_desc') return (b.psqi_terakhir ?? -1) - (a.psqi_terakhir ?? -1);
      if(sort === 'dur_asc') return (a.rata_jam_14h ?? a.rata_jam_7h ?? 99) - (b.rata_jam_14h ?? b.rata_jam_7h ?? 99);
      if(sort === 'recent') return String(b.aktivitas_terakhir||'').localeCompare(String(a.aktivitas_terakhir||''));
      const pf = (b.perlu_perhatian ? 1 : 0) - (a.perlu_perhatian ? 1 : 0);
      if(pf !== 0) return pf;
      const ps = (b.psqi_terakhir ?? -1) - (a.psqi_terakhir ?? -1);
      if(ps !== 0) return ps;
      return String(a.kode_siswa||'').localeCompare(String(b.kode_siswa||''));
    });
    return out;
  }

  function genAccessCode(prefix){
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const buf = new Uint8Array(6);
    if(typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(buf);
    else for(let i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 256);
    return `${prefix || 'BK'}-${Array.from(buf.slice(0,4), b => chars[b % chars.length]).join('')}-${Array.from(buf.slice(4,6), b => chars[b % chars.length]).join('')}`;
  }

  window.GuruPortal = { extractClass, buildClassSummary, csvCell, buildCSV, filterAndSort, genAccessCode };

  document.addEventListener('DOMContentLoaded', async () => {
    const loginForm = document.getElementById('guruLoginForm');
    if(!loginForm) return;

    const esc = window.Sleepgen.esc;
    const pinInput = document.getElementById('guruPin');
    const btnTogglePin = document.getElementById('btnTogglePin');
    const btnMasuk = document.getElementById('btnMasukGuru');
    const loginMsg = document.getElementById('guruLoginMsg');
    const lockGate = document.getElementById('guruLockGate');
    const workspace = document.getElementById('guruWorkspace');

    const roleBadge = document.getElementById('guruRoleBadge');
    const sessionMeta = document.getElementById('guruSessionMeta');
    const kpiBox = document.getElementById('guruKpi');
    const distBar = document.getElementById('guruDistBar');
    const searchInput = document.getElementById('guruSearch');
    const classSelect = document.getElementById('guruClassFilter');
    const sortSelect = document.getElementById('guruSort');
    const filterBtns = document.querySelectorAll('[data-gfilter]');
    const tableWrap = document.getElementById('guruTableWrap');
    const mobileWrap = document.getElementById('guruMobileCards');
    const countLabel = document.getElementById('guruRowCount');
    const classWrap = document.getElementById('guruClassWrap');

    // Drawer detail
    const drawer = document.getElementById('detailDrawer');
    const drawerTitle = document.getElementById('drawerTitle');
    const drawerSub = document.getElementById('drawerSub');
    const drawerBody = document.getElementById('drawerBody');
    const btnCloseDrawer = document.getElementById('btnCloseDrawer');
    const btnPrintStudent = document.getElementById('btnPrintStudent');

    // Admin elements
    const adminTabs = document.querySelectorAll('[data-admin-only]');
    const adminNoKodeInfo = document.getElementById('adminNoKodeInfo');
    const delKodeInput = document.getElementById('adminDelKode');
    const delKodeList = document.getElementById('adminKodeDatalist');
    const btnAdminDelStart = document.getElementById('btnAdminDelStart');
    const adminDelConfirm = document.getElementById('adminDelConfirm');
    const adminDelConfirmText = document.getElementById('adminDelConfirmText');
    const btnAdminDelYa = document.getElementById('btnAdminDelYa');
    const btnAdminDelBatal = document.getElementById('btnAdminDelBatal');
    const adminDelMsg = document.getElementById('adminDelMsg');

    const accessWrap = document.getElementById('adminAccessWrap');
    const auditWrap = document.getElementById('adminAuditWrap');
    const auditFilter = document.getElementById('auditFilter');
    const newViewerForm = document.getElementById('formNewViewer');
    const newViewerLabel = document.getElementById('newViewerLabel');
    const newViewerPin = document.getElementById('newViewerPin');
    const btnGenCode = document.getElementById('btnGenCode');
    const adminAccessMsg = document.getElementById('adminAccessMsg');
    const createdPinBox = document.getElementById('createdPinBox');

    let activeCred = '';       // token sesi (v2.4) atau PIN in-memory (fallback v2.3)
    let isSessionToken = false;
    let activeRole = '';
    let activeLabel = '';
    let allSiswa = [];
    let allAudit = [];
    let currentFilter = 'all';
    let activeTab = 'rekap';
    let lockTimer = null;

    function ssGet(k){ try{ return sessionStorage.getItem(k); }catch(e){ return null; } }
    function ssSet(k, v){ try{ sessionStorage.setItem(k, v); }catch(e){} }
    function ssDel(k){ try{ sessionStorage.removeItem(k); }catch(e){} }

    function showMsg(el, text, err){
      if(!el) return;
      el.textContent = text;
      el.className = 'form-msg show' + (err ? ' error' : '');
    }

    function startLockCountdown(secs){
      clearInterval(lockTimer);
      if(!secs || secs <= 0) return;
      let rem = Math.ceil(secs);
      const tick = () => {
        if(rem <= 0){
          clearInterval(lockTimer);
          lockTimer = null;
          if(btnMasuk) btnMasuk.disabled = false;
          showMsg(loginMsg, 'Masa tunggu selesai. Silakan coba lagi.', false);
          return;
        }
        const m = Math.floor(rem / 60), s = String(rem % 60).padStart(2,'0');
        if(btnMasuk) btnMasuk.disabled = true;
        showMsg(loginMsg, `Terlalu banyak percobaan salah. Coba lagi dalam ${m}:${s}.`, true);
        rem--;
      };
      tick();
      lockTimer = setInterval(tick, 1000);
    }

    function waitClient(){
      return new Promise(resolve => {
        if(window.supabaseClient) return resolve(window.supabaseClient);
        if(!window.Db || !window.Db.isCloudConfigured()) return resolve(null);
        let done = false;
        const fin = () => { if(!done){ done = true; resolve(window.supabaseClient || null); } };
        document.addEventListener('supabase-ready', fin, { once: true });
        setTimeout(fin, 4500);
      });
    }

    function friendlyErr(err){
      const m = String((err && err.message) || err || '');
      if(/could not find the function|does not exist|404/i.test(m)){
        return 'Backend Guru (schema.sql v2.3+) belum dijalankan di Supabase SQL Editor.';
      }
      if(/failed to fetch|network/i.test(m)){
        return 'Tidak dapat menghubungi database. Periksa koneksi internetmu.';
      }
      return m || 'Terjadi kendala saat memuat data.';
    }

    const fmtNum = v => (v == null || v === '') ? '—' : String(v).replace('.',',');

    // Tab switcher
    function switchTab(name){
      activeTab = name;
      document.querySelectorAll('.dash-tab').forEach(btn => {
        const on = btn.dataset.tab === name;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-selected', String(on));
      });
      document.querySelectorAll('.tab-pane').forEach(pane => {
        pane.style.display = pane.id === 'pane-' + name ? 'block' : 'none';
      });
    }
    document.querySelectorAll('.dash-tab').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    function renderDistribution(rows){
      if(!distBar) return;
      const total = rows.length;
      if(!total){ distBar.innerHTML = ''; return; }
      const flag = rows.filter(r => r.perlu_perhatian).length;
      const baik = rows.filter(r => !r.perlu_perhatian && r.psqi_terakhir != null).length;
      const belum = Math.max(0, total - flag - baik);
      const pBaik = Math.round(baik / total * 100);
      const pFlag = Math.round(flag / total * 100);
      const pBelum = Math.max(0, 100 - pBaik - pFlag);
      distBar.innerHTML = `
        <div class="dist-head">
          <span>Distribusi Kondisi Siswa Berkode</span>
          <span class="dist-legend">
            <span><i class="d-good"></i> Terpantau baik (${baik})</span>
            <span><i class="d-bad"></i> Perlu perhatian (${flag})</span>
            ${belum ? `<span><i class="d-mut"></i> Belum skrining (${belum})</span>` : ''}
          </span>
        </div>
        <div class="dist-track" role="img" aria-label="Baik ${pBaik}%, Perlu perhatian ${pFlag}%">
          ${pBaik ? `<div class="d-good" style="width:${pBaik}%"></div>` : ''}
          ${pFlag ? `<div class="d-bad" style="width:${pFlag}%"></div>` : ''}
          ${pBelum ? `<div class="d-mut" style="width:${pBelum}%"></div>` : ''}
        </div>`;
    }

    function renderKpis(summary){
      if(!kpiBox) return;
      const s = summary || {};
      kpiBox.innerHTML = `<div class="kpi-grid">
        <div class="kpi-card"><span class="kpi-label">Siswa Berkode</span><strong class="kpi-val">${esc(s.total_siswa ?? 0)}</strong><span class="kpi-sub">Tercatat anonim</span></div>
        <div class="kpi-card ${s.perlu_perhatian ? 'kpi-alert' : ''}"><span class="kpi-label">Perlu Perhatian</span><strong class="kpi-val">${esc(s.perlu_perhatian ?? 0)}</strong><span class="kpi-sub">Buruk 2× / tidur &lt;7j</span></div>
        <div class="kpi-card"><span class="kpi-label">PSQI Terakhir &gt;5</span><strong class="kpi-val">${esc(s.psqi_buruk_terakhir ?? 0)}</strong><span class="kpi-sub">Perlu tindak lanjut</span></div>
        <div class="kpi-card"><span class="kpi-label">Rata-rata Tidur</span><strong class="kpi-val">${s.rata_jam_sekolah != null ? esc(fmtNum(s.rata_jam_sekolah)) + 'j' : '—'}</strong><span class="kpi-sub">Target remaja 8–10j</span></div>
      </div>`;
    }

    function populateClassDropdown(){
      if(!classSelect) return;
      const cur = classSelect.value;
      const classes = buildClassSummary(allSiswa).map(c => c.kelas);
      classSelect.innerHTML = '<option value="">Semua Kelas</option>' +
        classes.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
      if(classes.includes(cur)) classSelect.value = cur;
    }

    function renderClassTab(){
      if(!classWrap) return;
      const groups = buildClassSummary(allSiswa);
      if(!groups.length){
        classWrap.innerHTML = '<div class="empty-state">Belum ada data berkode untuk dikelompokkan per kelas.</div>';
        return;
      }
      classWrap.innerHTML = `<div class="grid c3">` + groups.map(g => `
        <div class="card class-card">
          <div class="flex" style="justify-content:space-between;align-items:center">
            <h3>${esc(g.kelas)}</h3>
            <span class="pill ${g.perlu_perhatian ? 'bad' : 'good'}">${g.perlu_perhatian ? g.perlu_perhatian + ' perlu perhatian' : 'Stabil'}</span>
          </div>
          <div class="class-metrics">
            <div><b>${esc(g.total)}</b><span>Siswa</span></div>
            <div><b>${g.rata_jam != null ? esc(fmtNum(g.rata_jam)) + 'j' : '—'}</b><span>Rata-rata</span></div>
            <div><b>${g.pct_buruk != null ? esc(g.pct_buruk) + '%' : '—'}</b><span>PSQI &gt;5</span></div>
          </div>
          <button type="button" class="btn small block mt-12 btn-filter-class" data-kelas="${esc(g.kelas)}">Lihat Siswa Kelas Ini →</button>
        </div>`).join('') + `</div>`;

      classWrap.querySelectorAll('.btn-filter-class').forEach(btn => {
        btn.addEventListener('click', () => {
          if(classSelect) classSelect.value = btn.dataset.kelas;
          renderTable();
          switchTab('rekap');
        });
      });
    }

    function renderTable(){
      const rows = filterAndSort(allSiswa, {
        query: searchInput ? searchInput.value : '',
        kelas: classSelect ? classSelect.value : '',
        filter: currentFilter,
        sort: sortSelect ? sortSelect.value : 'priority'
      });

      if(countLabel) countLabel.textContent = `Menampilkan ${rows.length} dari ${allSiswa.length} kode siswa`;
      if(delKodeList) delKodeList.innerHTML = allSiswa.map(r => `<option value="${esc(r.kode_siswa)}"></option>`).join('');

      if(!allSiswa.length){
        const empty = `<div class="empty-state">Belum ada siswa yang mengisi Kode Siswa. Bagikan format kode (misal <code>XI-IPA-1-05</code>) agar hasil siswa masuk rekap kelas.</div>`;
        if(tableWrap) tableWrap.innerHTML = empty;
        if(mobileWrap) mobileWrap.innerHTML = empty;
        return;
      }
      if(!rows.length){
        const nf = `<div class="empty-state">Tidak ada kode siswa yang cocok dengan filter saat ini.</div>`;
        if(tableWrap) tableWrap.innerHTML = nf;
        if(mobileWrap) mobileWrap.innerHTML = nf;
        return;
      }

      // Desktop table
      if(tableWrap){
        tableWrap.innerHTML = `<div class="table-wrap"><table class="guru-table">
          <thead><tr>
            <th>Kode Siswa</th><th>PSQI Terakhir</th><th>Durasi 7h / 14h</th>
            <th>Tantangan</th><th>Status</th><th>Aktivitas</th><th class="no-print">Detail</th>
          </tr></thead>
          <tbody>${rows.map(r => {
            let psqi = '<span class="muted">Belum</span>';
            if(r.psqi_terakhir != null){
              const cls = r.psqi_kategori === 'Baik' ? 'good' : 'bad';
              let tr = '';
              if(r.psqi_sebelumnya != null){
                const d = Number(r.psqi_terakhir) - Number(r.psqi_sebelumnya);
                tr = `<div class="cell-sub">Sblm ${esc(r.psqi_sebelumnya)} (${d<0?'↓ membaik':(d>0?'↑ naik':'→ tetap')})</div>`;
              }
              psqi = `<div class="flex" style="gap:6px"><b>${esc(r.psqi_terakhir)}/21</b> <span class="pill ${cls}">${esc(r.psqi_kategori)}</span></div>${tr}`;
            }
            const dur = (r.rata_jam_14h != null || r.rata_jam_7h != null)
              ? `<b>${r.rata_jam_14h != null ? fmtNum(r.rata_jam_14h)+'j' : '—'}</b> <span class="muted">(${r.n_diary_14h||0}h)</span><div class="cell-sub">7h: ${r.rata_jam_7h != null ? fmtNum(r.rata_jam_7h)+'j' : '—'}</div>`
              : '<span class="muted">Belum</span>';
            const reasons = Array.isArray(r.alasan_perhatian) ? r.alasan_perhatian : [];
            const flag = r.perlu_perhatian
              ? `<span class="pill bad">Perlu perhatian</span><div class="cell-sub">${esc(reasons.join(' · '))}</div>`
              : '<span class="pill good">Normal</span>';
            return `<tr class="${r.perlu_perhatian ? 'row-flagged' : ''}">
              <td><code>${esc(r.kode_siswa)}</code></td>
              <td>${psqi}</td><td>${dur}</td>
              <td><b>${esc(r.tantangan_selesai ?? 0)}/7</b></td>
              <td>${flag}</td>
              <td>${r.aktivitas_terakhir ? esc(window.Sleepgen.fmtTanggalPendek(r.aktivitas_terakhir)) : '—'}</td>
              <td class="no-print"><button type="button" class="btn-mini btn-detail" data-kode="${esc(r.kode_siswa)}">Lihat</button></td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>`;
      }

      // Mobile responsive cards (tanpa scroll horizontal paksa di HP guru)
      if(mobileWrap){
        mobileWrap.innerHTML = rows.map(r => {
          const reasons = Array.isArray(r.alasan_perhatian) ? r.alasan_perhatian : [];
          return `<div class="student-mcard ${r.perlu_perhatian ? 'flagged' : ''}">
            <div class="sm-top">
              <code>${esc(r.kode_siswa)}</code>
              <span class="pill ${r.perlu_perhatian ? 'bad' : 'good'}">${r.perlu_perhatian ? 'Perlu perhatian' : 'Normal'}</span>
            </div>
            ${reasons.length ? `<div class="sm-reason">${esc(reasons.join(' · '))}</div>` : ''}
            <div class="sm-stats">
              <div><span>PSQI</span><b>${r.psqi_terakhir != null ? esc(r.psqi_terakhir)+'/21' : '—'}</b></div>
              <div><span>Rata 14h</span><b>${r.rata_jam_14h != null ? fmtNum(r.rata_jam_14h)+'j' : '—'}</b></div>
              <div><span>Misi</span><b>${esc(r.tantangan_selesai ?? 0)}/7</b></div>
            </div>
            <button type="button" class="btn small block mt-8 btn-detail" data-kode="${esc(r.kode_siswa)}">Lihat Detail Konseling →</button>
          </div>`;
        }).join('');
      }

      document.querySelectorAll('.btn-detail').forEach(btn => {
        btn.addEventListener('click', () => openDrawer(btn.dataset.kode));
      });
    }

    // Slide-over Detail Drawer
    function closeDrawer(){
      if(!drawer) return;
      drawer.classList.remove('open');
      drawer.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }

    async function openDrawer(kode){
      if(!drawer || !drawerBody || !activeCred) return;
      drawer.classList.add('open');
      drawer.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      if(drawerTitle) drawerTitle.textContent = `Kode Siswa: ${kode}`;
      if(drawerSub) drawerSub.textContent = `Kelas ${extractClass(kode)} · Ringkasan anonim tanpa nama asli`;
      drawerBody.innerHTML = '<p class="muted">Memuat detail riwayat tidur…</p>';

      try{
        const { data, error } = await window.supabaseClient.rpc('sg_guru_detail', {
          p_pin: activeCred, p_kode: kode
        });
        if(error || !data || !data.ok){
          drawerBody.innerHTML = `<div class="notice bad">${esc((data && data.error) || friendlyErr(error))}</div>`;
          return;
        }
        const skrs = data.screenings || [], diaries = data.diaries || [], ch = data.challenges || [];
        const compHtml = (skrs.length && window.PSQI?.renderKomponenHTML)
          ? `<div class="drawer-sec"><h4>Rincian 7 Komponen PSQI Terakhir (${esc(window.Sleepgen.fmtTanggalID(skrs[0].created_at))})</h4>${window.PSQI.renderKomponenHTML(skrs[0])}</div>`
          : '';
        const skrHtml = skrs.length
          ? `<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Skor</th><th>Status</th></tr></thead><tbody>` +
            skrs.map(s => `<tr><td>${esc(window.Sleepgen.fmtTanggalID(s.created_at))}</td><td><b>${esc(s.total_skor)}/21</b></td><td><span class="pill ${s.kategori==='Baik'?'good':'bad'}">${esc(s.kategori)}</span></td></tr>`).join('') +
            `</tbody></table></div>`
          : '<p class="muted">Belum ada riwayat skrining.</p>';
        const diaryHtml = diaries.length
          ? `<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Jam</th><th>Durasi</th><th>Kualitas</th></tr></thead><tbody>` +
            diaries.map(d => `<tr><td>${esc(window.Sleepgen.fmtTanggalPendek(d.tanggal))}</td><td>${esc(window.Sleepgen.fmtTime(d.jam_tidur))}→${esc(window.Sleepgen.fmtTime(d.jam_bangun))}</td><td><b>${d.durasi_menit ? fmtNum(Math.round(d.durasi_menit/60*10)/10)+'j' : '—'}</b></td><td>${esc(d.kualitas||'—')}</td></tr>`).join('') +
            `</tbody></table></div>`
          : '<p class="muted">Belum ada catatan Sleep Diary.</p>';

        drawerBody.innerHTML = `
          <div class="drawer-sec">
            <div class="kpi-grid kpi-2">
              <div class="kpi-card"><span class="kpi-label">Skrining Terakhir</span><strong class="kpi-val">${skrs.length ? esc(skrs[0].total_skor)+'/21' : '—'}</strong><span class="kpi-sub">${skrs.length ? esc(skrs[0].kategori) : 'Belum ada'}</span></div>
              <div class="kpi-card"><span class="kpi-label">Tantangan 7 Hari</span><strong class="kpi-val">${esc(ch.length)}/7</strong><span class="kpi-sub">${ch.length ? 'Hari '+esc(ch.join(', ')) : 'Belum mulai'}</span></div>
            </div>
          </div>
          ${compHtml}
          <div class="drawer-sec"><h4>Riwayat Skrining PSQI</h4>${skrHtml}</div>
          <div class="drawer-sec"><h4>Catatan Tidur (14 Terakhir)</h4>${diaryHtml}</div>
          <div class="notice info" style="font-size:12.5px">Ringkasan ini adalah bahan diskusi konseling BK/UKS, bukan diagnosis medis dan dilarang untuk melabeli siswa.</div>`;
      }catch(e){
        drawerBody.innerHTML = `<div class="notice bad">${esc(friendlyErr(e))}</div>`;
      }
    }

    if(btnCloseDrawer) btnCloseDrawer.addEventListener('click', closeDrawer);
    if(drawer) drawer.addEventListener('click', e => { if(e.target === drawer) closeDrawer(); });
    document.addEventListener('keydown', e => { if(e.key === 'Escape' && drawer?.classList.contains('open')) closeDrawer(); });
    if(btnPrintStudent) btnPrintStudent.addEventListener('click', () => {
      document.body.classList.add('print-single-student');
      window.print();
      setTimeout(() => document.body.classList.remove('print-single-student'), 500);
    });
    window.addEventListener('afterprint', () => document.body.classList.remove('print-single-student'));

    // Admin rendering
    const ACTION_MAP = {
      login_sukses: ['Login berhasil', 'auth'],
      login_gagal: ['Percobaan kode salah', 'auth'],
      terkunci_sementara: ['Terkunci sementara', 'auth'],
      terkunci_5x_salah: ['Terkunci 15 mnt (5× salah)', 'auth'],
      akses_admin_ditolak: ['Akses admin ditolak', 'auth'],
      lihat_rekap: ['Buka rekap sekolah', 'view'],
      lihat_detail: ['Lihat detail siswa', 'view'],
      hapus_kode: ['Hapus data kode', 'delete'],
      buat_kode_viewer: ['Buat kode guru baru', 'code'],
      aktifkan_viewer: ['Aktifkan kode guru', 'code'],
      nonaktifkan_viewer: ['Nonaktifkan kode guru', 'code']
    };

    function renderAuditTable(){
      if(!auditWrap) return;
      const cat = auditFilter ? auditFilter.value : 'all';
      const rows = allAudit.filter(l => {
        if(cat === 'all') return true;
        const meta = ACTION_MAP[l.action] || [l.action, 'other'];
        return meta[1] === cat;
      });
      auditWrap.innerHTML = rows.length
        ? `<div class="table-wrap"><table><thead><tr><th>Waktu</th><th>Akses</th><th>Peran</th><th>Aktivitas</th><th>Target</th></tr></thead><tbody>` +
          rows.map(l => {
            const d = window.Sleepgen.parseLocalDate(l.created_at);
            const ts = d ? `${window.Sleepgen.fmtTanggalPendek(l.created_at)} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}` : '—';
            const lbl = (ACTION_MAP[l.action] && ACTION_MAP[l.action][0]) || l.action;
            return `<tr><td>${esc(ts)}</td><td><b>${esc(l.access_label)}</b></td><td>${esc(l.role)}</td><td>${esc(lbl)}</td><td>${esc(l.target||'—')}</td></tr>`;
          }).join('') + `</tbody></table></div>`
        : '<div class="empty-state">Tidak ada log aktivitas untuk filter ini.</div>';
    }
    if(auditFilter) auditFilter.addEventListener('change', renderAuditTable);

    function renderAdminAccess(data){
      if(!accessWrap) return;
      const list = data.access_list || [];
      allAudit = data.audit_log || [];
      renderAuditTable();

      accessWrap.innerHTML = list.length
        ? `<div class="table-wrap"><table><thead><tr><th>Label</th><th>Peran</th><th>Status</th><th>Dibuat</th><th>Aksi</th></tr></thead><tbody>` +
          list.map(a => `<tr>
            <td><b>${esc(a.label)}</b></td>
            <td><span class="pill ${a.role==='admin'?'warn':'info'}">${a.role==='admin'?'Admin':'Viewer'}</span></td>
            <td><span class="pill ${a.aktif?'good':'bad'}">${a.aktif?'Aktif':'Nonaktif'}</span></td>
            <td>${esc(window.Sleepgen.fmtTanggalPendek(a.created_at))}</td>
            <td>${a.role==='viewer' ? `<button type="button" class="btn-mini btn-toggle-access" data-id="${esc(a.id)}">${a.aktif?'Nonaktifkan':'Aktifkan'}</button>` : '<span class="muted">Via SQL</span>'}</td>
          </tr>`).join('') + `</tbody></table></div>`
        : '<p class="muted">Belum ada kode akses.</p>';

      accessWrap.querySelectorAll('.btn-toggle-access').forEach(btn => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try{
            const { data: res, error } = await window.supabaseClient.rpc('sg_admin_manage_access', {
              p_pin: activeCred, p_action: 'toggle_viewer', p_target_id: Number(btn.dataset.id)
            });
            if(error || !res || !res.ok) showMsg(adminAccessMsg, (res && res.error) || friendlyErr(error), true);
            else { renderAdminAccess(res); showMsg(adminAccessMsg, 'Status kode akses guru berhasil diperbarui.', false); }
          }catch(e){ showMsg(adminAccessMsg, friendlyErr(e), true); }
        });
      });
    }

    async function loadAdminExtras(){
      if(activeRole !== 'admin' || !window.supabaseClient) return;
      try{
        const { data, error } = await window.supabaseClient.rpc('sg_admin_manage_access', { p_pin: activeCred, p_action: 'list' });
        if(!error && data && data.ok) renderAdminAccess(data);
      }catch(e){}
    }

    async function loadRekap(cred, silentOnFail){
      const client = await waitClient();
      if(!client){
        if(!silentOnFail) showMsg(loginMsg, 'Database online belum terjangkau. Periksa koneksi internet lalu coba lagi.', true);
        return false;
      }
      const { data, error } = await client.rpc('sg_guru_rekap', { p_pin: cred });
      if(error){
        if(!silentOnFail) showMsg(loginMsg, friendlyErr(error), true);
        return false;
      }
      if(!data || !data.ok){
        if(isSessionToken){ ssDel(SESS_KEY); isSessionToken = false; activeCred = ''; }
        if(!silentOnFail){
          if(data && data.locked_seconds > 0) startLockCountdown(data.locked_seconds);
          else showMsg(loginMsg, (data && data.error) || 'Kode akses tidak valid.', true);
        }
        return false;
      }

      clearInterval(lockTimer);
      activeCred = cred;
      activeRole = data.role || 'viewer';
      activeLabel = data.label || '';
      allSiswa = Array.isArray(data.siswa) ? data.siswa : [];

      if(pinInput) pinInput.value = '';
      if(loginMsg) loginMsg.className = 'form-msg';
      if(lockGate) lockGate.style.display = 'none';
      if(workspace) workspace.style.display = 'block';

      if(roleBadge){
        roleBadge.className = 'pill ' + (activeRole === 'admin' ? 'warn' : 'info');
        roleBadge.textContent = activeRole === 'admin' ? 'Admin Pengelola' : 'Guru BK / UKS (Viewer)';
      }
      if(sessionMeta){
        const d = window.Sleepgen.parseLocalDate(data.generated_at);
        const hm = d ? `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}` : '';
        sessionMeta.textContent = `${activeLabel} · Diperbarui ${window.Sleepgen.fmtTanggalPendek(data.generated_at)} ${hm}`;
      }

      adminTabs.forEach(el => { el.style.display = activeRole === 'admin' ? '' : 'none'; });
      if(activeRole !== 'admin' && !['rekap','kelas'].includes(activeTab)) switchTab('rekap');
      else switchTab(activeTab);

      renderKpis(data.summary);
      renderDistribution(allSiswa);
      populateClassDropdown();
      renderClassTab();
      renderTable();

      if(activeRole === 'admin'){
        if(adminNoKodeInfo && data.summary && data.summary.tanpa_kode_rows != null){
          adminNoKodeInfo.innerHTML = `Saat ini terdapat <b>${esc(data.summary.tanpa_kode_rows)}</b> baris data pemakaian pribadi tanpa Kode Siswa (tetap privat dan tidak tampil di rekap sekolah).`;
        }
        await loadAdminExtras();
      }
      return true;
    }

    async function attemptLogin(pin){
      const client = await waitClient();
      if(!client){ showMsg(loginMsg, 'Database online belum terjangkau.', true); return; }
      if(btnMasuk){ btnMasuk.disabled = true; btnMasuk.textContent = 'Memverifikasi…'; }
      try{
        // Coba jalur v2.4 (token sesi 30 menit di sessionStorage)
        const { data: ldata, error: lerr } = await client.rpc('sg_guru_login', { p_pin: pin });
        if(!lerr && ldata){
          if(!ldata.ok){
            if(ldata.locked_seconds > 0) startLockCountdown(ldata.locked_seconds);
            else showMsg(loginMsg, ldata.error || 'Kode akses salah.', true);
            return;
          }
          if(ldata.token){
            isSessionToken = true;
            ssSet(SESS_KEY, ldata.token);
            await loadRekap(ldata.token, false);
            return;
          }
        }
        // Fallback otomatis ke v2.3 bila sg_guru_login belum dipasang di SQL Editor
        isSessionToken = false;
        await loadRekap(pin, false);
      }catch(e){
        showMsg(loginMsg, friendlyErr(e), true);
      }finally{
        if(btnMasuk && !lockTimer){ btnMasuk.disabled = false; btnMasuk.textContent = 'Masuk Portal'; }
      }
    }

    async function logoutPortal(){
      const oldTok = isSessionToken ? activeCred : '';
      activeCred = ''; activeRole = ''; activeLabel = ''; allSiswa = []; allAudit = [];
      isSessionToken = false;
      ssDel(SESS_KEY);
      closeDrawer();
      if(workspace) workspace.style.display = 'none';
      if(createdPinBox) createdPinBox.style.display = 'none';
      if(lockGate) lockGate.style.display = 'block';
      if(pinInput){ pinInput.value = ''; pinInput.focus(); }
      showMsg(loginMsg, 'Sesi berhasil dikunci.', false);
      if(oldTok && window.supabaseClient){
        try{ await window.supabaseClient.rpc('sg_guru_logout', { p_token: oldTok }); }catch(e){}
      }
    }

    // Bind UI events
    if(btnTogglePin && pinInput) btnTogglePin.addEventListener('click', () => {
      const show = pinInput.type === 'password';
      pinInput.type = show ? 'text' : 'password';
      btnTogglePin.textContent = show ? 'Sembunyi' : 'Lihat';
    });

    loginForm.addEventListener('submit', async e => {
      e.preventDefault();
      const pin = (pinInput ? pinInput.value : '').trim();
      if(!pin){ showMsg(loginMsg, 'Masukkan kode akses terlebih dahulu.', true); return; }
      await attemptLogin(pin);
    });

    document.getElementById('btnGuruRefresh')?.addEventListener('click', () => { if(activeCred) loadRekap(activeCred, false); });
    document.getElementById('btnGuruLock')?.addEventListener('click', logoutPortal);
    document.getElementById('btnGuruCsv')?.addEventListener('click', () => {
      const rows = filterAndSort(allSiswa, {
        query: searchInput?.value || '', kelas: classSelect?.value || '',
        filter: currentFilter, sort: sortSelect?.value || 'priority'
      });
      const blob = new Blob([buildCSV(rows)], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `SLEEPGEN-rekap-${window.Sleepgen.todayStr()}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    searchInput?.addEventListener('input', renderTable);
    classSelect?.addEventListener('change', renderTable);
    sortSelect?.addEventListener('change', renderTable);
    filterBtns.forEach(b => b.addEventListener('click', () => {
      currentFilter = b.dataset.gfilter || 'all';
      filterBtns.forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
      renderTable();
    }));

    // Admin delete kode
    btnAdminDelStart?.addEventListener('click', () => {
      const k = (delKodeInput?.value || '').trim().toUpperCase();
      if(k.length < 2){ showMsg(adminDelMsg, 'Masukkan Kode Siswa minimal 2 karakter.', true); return; }
      if(adminDelConfirmText) adminDelConfirmText.innerHTML = `Hapus permanen seluruh data milik kode <b>${esc(k)}</b>?`;
      if(adminDelConfirm) adminDelConfirm.style.display = 'flex';
    });
    btnAdminDelBatal?.addEventListener('click', () => { if(adminDelConfirm) adminDelConfirm.style.display = 'none'; });
    btnAdminDelYa?.addEventListener('click', async () => {
      const k = (delKodeInput?.value || '').trim().toUpperCase();
      if(!k || !activeCred) return;
      btnAdminDelYa.disabled = true;
      try{
        const { data, error } = await window.supabaseClient.rpc('sg_admin_delete_kode', { p_pin: activeCred, p_kode: k });
        if(adminDelConfirm) adminDelConfirm.style.display = 'none';
        if(error || !data || !data.ok) showMsg(adminDelMsg, (data && data.error) || friendlyErr(error), true);
        else {
          const d = data.deleted || {};
          const tot = (d.screenings||0) + (d.sleep_diaries||0) + (d.challenges||0) + (d.reminders||0);
          if(delKodeInput) delKodeInput.value = '';
          showMsg(adminDelMsg, `Data kode ${data.kode_siswa} berhasil dihapus (${tot} baris).`, false);
          await loadRekap(activeCred, false);
        }
      }catch(e){ showMsg(adminDelMsg, friendlyErr(e), true); }
      finally{ btnAdminDelYa.disabled = false; }
    });

    // Admin create viewer + 1-click Copy
    btnGenCode?.addEventListener('click', () => { if(newViewerPin) newViewerPin.value = genAccessCode('BK'); });
    newViewerForm?.addEventListener('submit', async e => {
      e.preventDefault();
      if(!activeCred) return;
      const label = (newViewerLabel?.value || '').trim();
      const code = (newViewerPin?.value || '').trim();
      if(label.length < 2){ showMsg(adminAccessMsg, 'Isi nama/label kode guru.', true); return; }
      if(code.length < 8){ showMsg(adminAccessMsg, 'Kode akses minimal 8 karakter.', true); return; }
      try{
        const { data, error } = await window.supabaseClient.rpc('sg_admin_manage_access', {
          p_pin: activeCred, p_action: 'create_viewer', p_label: label, p_new_pin: code
        });
        if(error || !data || !data.ok) showMsg(adminAccessMsg, (data && data.error) || friendlyErr(error), true);
        else {
          renderAdminAccess(data);
          if(createdPinBox){
            createdPinBox.innerHTML = `<div class="copy-code-bar">
              <div><b>Kode Guru Baru (tampil sekali):</b><br><span>${esc(label)} · <code id="newCodeVal">${esc(code)}</code></span></div>
              <button type="button" class="btn small teal" id="btnCopyNewCode">Salin Kode</button>
            </div>`;
            createdPinBox.style.display = 'block';
            document.getElementById('btnCopyNewCode')?.addEventListener('click', async function(){
              try{ await navigator.clipboard.writeText(code); this.textContent = 'Tersalin ✓'; }
              catch(err){ this.textContent = code; }
            });
          }
          newViewerForm.reset();
          showMsg(adminAccessMsg, 'Kode akses Viewer baru berhasil dibuat.', false);
        }
      }catch(err){ showMsg(adminAccessMsg, friendlyErr(err), true); }
    });

    // Pulihkan sesi otomatis jika masih ada token sesi aktif (v2.4)
    const savedTok = ssGet(SESS_KEY);
    if(savedTok && savedTok.startsWith('sg_sess_')){
      isSessionToken = true;
      await loadRekap(savedTok, true);
    }
  });
})();
