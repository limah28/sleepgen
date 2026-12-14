// SLEEPGEN Portal Guru/BK (Viewer) & Admin Pengelola
// - Kode akses HANYA disimpan di memori tab (tidak pernah ditulis ke localStorage/sessionStorage).
// - Verifikasi hash + rate-limit + audit log berjalan sepenuhnya di server Supabase (RPC v2.3).
// - Hanya menampilkan agregat per kode_siswa (tanpa nama & tanpa anon_id mentah).
(function(){
  'use strict';

  function csvCell(val){
    let s = String(val ?? '').replace(/\r?\n/g, ' ');
    // Cegah CSV formula injection saat dibuka di Excel
    if(/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if(/[",]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function buildCSV(rows){
    const headers = [
      'Kode Siswa',
      'PSQI Terakhir',
      'Kategori PSQI',
      'PSQI Sebelumnya',
      'Jumlah Skrining',
      'Rata-rata 7 Hari (jam)',
      'Catatan 7 Hari',
      'Rata-rata 14 Hari (jam)',
      'Catatan 14 Hari',
      'Tantangan Selesai (dari 7)',
      'Perlu Perhatian',
      'Alasan Perhatian',
      'Aktivitas Terakhir'
    ];
    const lines = [headers.map(csvCell).join(',')];
    (rows || []).forEach(r => {
      const reasons = Array.isArray(r.alasan_perhatian) ? r.alasan_perhatian.join('; ') : '';
      lines.push([
        r.kode_siswa || '',
        r.psqi_terakhir != null ? r.psqi_terakhir : '',
        r.psqi_kategori || '',
        r.psqi_sebelumnya != null ? r.psqi_sebelumnya : '',
        r.psqi_jumlah || 0,
        r.rata_jam_7h != null ? r.rata_jam_7h : '',
        r.n_diary_7h || 0,
        r.rata_jam_14h != null ? r.rata_jam_14h : '',
        r.n_diary_14h || 0,
        r.tantangan_selesai || 0,
        r.perlu_perhatian ? 'Ya' : 'Tidak',
        reasons,
        r.aktivitas_terakhir ? String(r.aktivitas_terakhir).slice(0, 10) : ''
      ].map(csvCell).join(','));
    });
    return '\uFEFF' + lines.join('\r\n');
  }

  function filterAndSort(rows, opts){
    opts = opts || {};
    const q = String(opts.query || '').trim().toUpperCase();
    const filter = opts.filter || 'all';
    const sort = opts.sort || 'priority';

    let out = (rows || []).filter(r => {
      if(q && !String(r.kode_siswa || '').toUpperCase().includes(q)) return false;
      if(filter === 'flag' && !r.perlu_perhatian) return false;
      if(filter === 'psqi' && r.psqi_kategori !== 'Buruk') return false;
      const dur = r.rata_jam_14h != null ? Number(r.rata_jam_14h) : (r.rata_jam_7h != null ? Number(r.rata_jam_7h) : null);
      if(filter === 'short' && !(dur != null && dur < 7)) return false;
      return true;
    });

    out.sort((a, b) => {
      if(sort === 'kode') return String(a.kode_siswa || '').localeCompare(String(b.kode_siswa || ''));
      if(sort === 'psqi_desc') return (b.psqi_terakhir ?? -1) - (a.psqi_terakhir ?? -1);
      if(sort === 'dur_asc'){
        const da = a.rata_jam_14h ?? a.rata_jam_7h ?? 99;
        const db = b.rata_jam_14h ?? b.rata_jam_7h ?? 99;
        return da - db;
      }
      if(sort === 'recent') return String(b.aktivitas_terakhir || '').localeCompare(String(a.aktivitas_terakhir || ''));
      // default: priority (perlu perhatian dulu, lalu PSQI tertinggi, lalu kode A-Z)
      const pf = (b.perlu_perhatian ? 1 : 0) - (a.perlu_perhatian ? 1 : 0);
      if(pf !== 0) return pf;
      const ps = (b.psqi_terakhir ?? -1) - (a.psqi_terakhir ?? -1);
      if(ps !== 0) return ps;
      return String(a.kode_siswa || '').localeCompare(String(b.kode_siswa || ''));
    });
    return out;
  }

  function genAccessCode(prefix){
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const buf = new Uint8Array(6);
    if(typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(buf);
    else for(let i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 256);
    const part1 = Array.from(buf.slice(0, 4), b => chars[b % chars.length]).join('');
    const part2 = Array.from(buf.slice(4, 6), b => chars[b % chars.length]).join('');
    return `${prefix || 'BK'}-${part1}-${part2}`;
  }

  window.GuruPortal = { csvCell, buildCSV, filterAndSort, genAccessCode };

  document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('guruLoginForm');
    if(!loginForm) return;

    const esc = window.Sleepgen.esc;
    const pinInput = document.getElementById('guruPin');
    const btnTogglePin = document.getElementById('btnTogglePin');
    const btnMasuk = document.getElementById('btnMasukGuru');
    const loginMsg = document.getElementById('guruLoginMsg');
    const lockCard = document.getElementById('guruLockCard');
    const workspace = document.getElementById('guruWorkspace');
    const guideCard = document.getElementById('guruGuide');

    const roleBadge = document.getElementById('guruRoleBadge');
    const sessionMeta = document.getElementById('guruSessionMeta');
    const kpiBox = document.getElementById('guruKpi');
    const searchInput = document.getElementById('guruSearch');
    const sortSelect = document.getElementById('guruSort');
    const filterBtns = document.querySelectorAll('[data-gfilter]');
    const tableWrap = document.getElementById('guruTableWrap');
    const countLabel = document.getElementById('guruRowCount');
    const detailPanel = document.getElementById('guruDetailPanel');
    const detailBody = document.getElementById('guruDetailBody');
    const detailTitle = document.getElementById('guruDetailTitle');
    const btnCloseDetail = document.getElementById('btnCloseDetail');

    const adminPanel = document.getElementById('adminPanel');
    const adminNoKodeInfo = document.getElementById('adminNoKodeInfo');
    const delKodeInput = document.getElementById('adminDelKode');
    const delKodeList = document.getElementById('adminKodeDatalist');
    const btnAdminDelStart = document.getElementById('btnAdminDelStart');
    const adminDelConfirm = document.getElementById('adminDelConfirm');
    const adminDelConfirmText = document.getElementById('adminDelConfirmText');
    const btnAdminDelYa = document.getElementById('btnAdminDelYa');
    const btnAdminDelBatal = document.getElementById('btnAdminDelBatal');
    const adminDelMsg = document.getElementById('adminDelMsg');

    const accessTableWrap = document.getElementById('adminAccessWrap');
    const auditTableWrap = document.getElementById('adminAuditWrap');
    const newViewerForm = document.getElementById('formNewViewer');
    const newViewerLabel = document.getElementById('newViewerLabel');
    const newViewerPin = document.getElementById('newViewerPin');
    const btnGenCode = document.getElementById('btnGenCode');
    const adminAccessMsg = document.getElementById('adminAccessMsg');
    const createdPinBox = document.getElementById('createdPinBox');

    // State sensitif hanya di memori closure (TIDAK ke localStorage)
    let activePin = '';
    let activeRole = '';
    let activeLabel = '';
    let allSiswa = [];
    let currentFilter = 'all';
    let lockTimer = null;

    function showLoginMsg(text, isError){
      if(!loginMsg) return;
      loginMsg.textContent = text;
      loginMsg.className = 'form-msg show' + (isError ? ' error' : '');
    }

    function showBoxMsg(el, text, isError){
      if(!el) return;
      el.textContent = text;
      el.className = 'form-msg show' + (isError ? ' error' : '');
    }

    function startLockCountdown(secs){
      clearInterval(lockTimer);
      if(!secs || secs <= 0) return;
      let rem = Math.ceil(secs);
      const tick = () => {
        if(rem <= 0){
          clearInterval(lockTimer);
          if(btnMasuk) btnMasuk.disabled = false;
          showLoginMsg('Masa tunggu selesai. Kamu bisa mencoba memasukkan kode akses kembali.', false);
          return;
        }
        const m = Math.floor(rem / 60);
        const s = String(rem % 60).padStart(2, '0');
        if(btnMasuk) btnMasuk.disabled = true;
        showLoginMsg(`Terlalu banyak percobaan salah. Coba lagi dalam ${m}:${s}.`, true);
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

    function friendlyRpcError(err){
      const msg = String((err && err.message) || err || '');
      if(/could not find the function|does not exist|404/i.test(msg)){
        return 'Fungsi backend Guru (v2.3) belum terpasang di Supabase. Jalankan seluruh isi supabase/schema.sql v2.3 di SQL Editor Supabase terlebih dahulu.';
      }
      if(/failed to fetch|network/i.test(msg)){
        return 'Tidak dapat menghubungi database online. Periksa koneksi internet lalu coba lagi.';
      }
      return msg || 'Terjadi kesalahan saat menghubungi server.';
    }

    function fmtNum(v){
      if(v == null || v === '') return '—';
      return String(v).replace('.', ',');
    }

    function renderKpis(summary){
      if(!kpiBox) return;
      const s = summary || {};
      kpiBox.innerHTML = `<div class="kpi kpi-4">
        <div class="card"><div class="stat">${esc(s.total_siswa ?? 0)}</div><div class="muted">Siswa berkode tercatat</div></div>
        <div class="card"><div class="stat">${esc(s.perlu_perhatian ?? 0)}</div><div class="muted">Perlu perhatian khusus</div></div>
        <div class="card"><div class="stat">${esc(s.psqi_buruk_terakhir ?? 0)}</div><div class="muted">PSQI terakhir &gt;5 (Buruk)</div></div>
        <div class="card"><div class="stat">${s.rata_jam_sekolah != null ? esc(fmtNum(s.rata_jam_sekolah)) + 'j' : '—'}</div><div class="muted">Rata-rata tidur sekolah</div></div>
      </div>`;
    }

    function renderTable(){
      if(!tableWrap) return;
      const rows = filterAndSort(allSiswa, {
        query: searchInput ? searchInput.value : '',
        filter: currentFilter,
        sort: sortSelect ? sortSelect.value : 'priority'
      });

      if(countLabel){
        countLabel.textContent = `Menampilkan ${rows.length} dari ${allSiswa.length} kode siswa`;
      }

      if(!allSiswa.length){
        tableWrap.innerHTML = `<div class="empty-state">
          Belum ada data siswa yang mengisi <b>Kode Siswa</b>.<br>
          Bagikan format Kode Siswa (misal <code>XI-IPA-1-05</code>) kepada siswa untuk diisi di halaman Skrining atau Sleep Diary.
        </div>`;
        return;
      }

      if(!rows.length){
        tableWrap.innerHTML = `<div class="empty-state">Tidak ada kode siswa yang cocok dengan filter atau pencarian saat ini.</div>`;
        return;
      }

      tableWrap.innerHTML = `<div class="table-wrap"><table class="guru-table">
        <thead>
          <tr>
            <th>Kode Siswa</th>
            <th>PSQI Terakhir</th>
            <th>Rata-rata Tidur</th>
            <th>Tantangan</th>
            <th>Status Perhatian</th>
            <th>Aktivitas</th>
            <th class="no-print">Aksi</th>
          </tr>
        </thead>
        <tbody>${rows.map(r => {
          let psqiCell = '<span class="muted">Belum skrining</span>';
          if(r.psqi_terakhir != null){
            const pillCls = r.psqi_kategori === 'Baik' ? 'status-pill' : 'status-pill low';
            let trend = '';
            if(r.psqi_sebelumnya != null){
              const diff = Number(r.psqi_terakhir) - Number(r.psqi_sebelumnya);
              const arrow = diff < 0 ? '↓ membaik' : (diff > 0 ? '↑ naik' : '→ tetap');
              trend = `<div class="muted" style="font-size:11.5px">Sblm: ${esc(r.psqi_sebelumnya)} (${arrow})</div>`;
            }
            psqiCell = `<div class="flex" style="gap:6px"><b>${esc(r.psqi_terakhir)}/21</b> <span class="${pillCls}">${esc(r.psqi_kategori)}</span></div>${trend}`;
          }

          let durCell = '<span class="muted">Belum diary</span>';
          if(r.rata_jam_14h != null || r.rata_jam_7h != null){
            const d7 = r.rata_jam_7h != null ? `${fmtNum(r.rata_jam_7h)}j (${r.n_diary_7h}h)` : '—';
            const d14 = r.rata_jam_14h != null ? `${fmtNum(r.rata_jam_14h)}j (${r.n_diary_14h}h)` : '—';
            durCell = `<div><b>14h:</b> ${esc(d14)}</div><div class="muted" style="font-size:11.5px">7h: ${esc(d7)}</div>`;
          }

          const chCell = `<b>${esc(r.tantangan_selesai ?? 0)}/7</b>`;

          const reasons = Array.isArray(r.alasan_perhatian) ? r.alasan_perhatian : [];
          const flagCell = r.perlu_perhatian
            ? `<span class="status-pill low">Perlu perhatian</span><div class="muted" style="font-size:11.5px;margin-top:3px">${esc(reasons.join(' · '))}</div>`
            : '<span class="status-pill">Terpantau normal</span>';

          const actCell = r.aktivitas_terakhir
            ? esc(window.Sleepgen.fmtTanggalPendek(r.aktivitas_terakhir))
            : '—';

          return `<tr class="${r.perlu_perhatian ? 'row-flagged' : ''}">
            <td><code>${esc(r.kode_siswa)}</code></td>
            <td>${psqiCell}</td>
            <td>${durCell}</td>
            <td>${chCell}</td>
            <td>${flagCell}</td>
            <td>${actCell}</td>
            <td class="no-print"><button type="button" class="hist-edit btn-detail" data-kode="${esc(r.kode_siswa)}">Detail</button></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>`;

      tableWrap.querySelectorAll('.btn-detail').forEach(btn => {
        btn.addEventListener('click', () => openDetail(btn.dataset.kode));
      });

      // Isi datalist kode untuk form hapus Admin
      if(delKodeList){
        delKodeList.innerHTML = allSiswa.map(r => `<option value="${esc(r.kode_siswa)}"></option>`).join('');
      }
    }

    async function openDetail(kode){
      if(!detailPanel || !detailBody || !activePin) return;
      detailPanel.style.display = 'block';
      if(detailTitle) detailTitle.textContent = `Detail Riwayat Tidur — Kode ${kode}`;
      detailBody.innerHTML = '<p class="muted">Memuat riwayat kode ' + esc(kode) + '…</p>';
      detailPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

      try{
        const { data, error } = await window.supabaseClient.rpc('sg_guru_detail', {
          p_pin: activePin,
          p_kode: kode
        });
        if(error){ detailBody.innerHTML = `<div class="notice bad">${esc(friendlyRpcError(error))}</div>`; return; }
        if(!data || !data.ok){
          detailBody.innerHTML = `<div class="notice bad">${esc((data && data.error) || 'Gagal memuat detail.')}</div>`;
          return;
        }
        const skrs = data.screenings || [];
        const diaries = data.diaries || [];
        const ch = data.challenges || [];

        const latestComp = (skrs.length && window.PSQI && window.PSQI.renderKomponenHTML)
          ? `<div class="comp-panel"><div class="comp-panel-head"><span>7 Komponen PSQI Terakhir (${esc(window.Sleepgen.fmtTanggalID(skrs[0].created_at))})</span><b>Skor ${esc(skrs[0].total_skor)}/21</b></div>${window.PSQI.renderKomponenHTML(skrs[0])}</div>`
          : '';

        const skrHtml = skrs.length
          ? `<div class="table-wrap mt-8"><table><thead><tr><th>Tanggal</th><th>Skor</th><th>Kategori</th></tr></thead><tbody>` +
            skrs.map(s => `<tr><td>${esc(window.Sleepgen.fmtTanggalID(s.created_at))}</td><td><b>${esc(s.total_skor)}/21</b></td><td><span class="status-pill ${s.kategori==='Baik'?'':'low'}">${esc(s.kategori)}</span></td></tr>`).join('') +
            `</tbody></table></div>`
          : '<p class="muted">Belum ada riwayat skrining PSQI.</p>';

        const diaryHtml = diaries.length
          ? `<div class="table-wrap mt-8"><table><thead><tr><th>Tanggal</th><th>Jam</th><th>Durasi</th><th>Kualitas</th><th>Kebiasaan</th></tr></thead><tbody>` +
            diaries.map(d => {
              const j = d.durasi_menit ? fmtNum(Math.round(d.durasi_menit / 60 * 10) / 10) + ' jam' : '—';
              return `<tr><td>${esc(window.Sleepgen.fmtTanggalPendek(d.tanggal))}</td><td>${esc(window.Sleepgen.fmtTime(d.jam_tidur))}→${esc(window.Sleepgen.fmtTime(d.jam_bangun))}</td><td><b>${esc(j)}</b></td><td>${esc(d.kualitas || '—')}</td><td>${esc(d.kebiasaan || '—')}</td></tr>`;
            }).join('') +
            `</tbody></table></div>`
          : '<p class="muted">Belum ada catatan Sleep Diary.</p>';

        detailBody.innerHTML = `
          <p class="muted">Tantangan 7 Hari selesai: <b>${esc(ch.length)}/7</b>${ch.length ? ' (Hari ' + esc(ch.join(', ')) + ')' : ''} · Tanpa nama asli siswa.</p>
          <div class="split-2 mt-12">
            <div><h4>Riwayat Skrining PSQI (maks. 10 terakhir)</h4>${skrHtml}${latestComp}</div>
            <div><h4>Catatan Sleep Diary (maks. 14 terakhir)</h4>${diaryHtml}</div>
          </div>`;
      }catch(e){
        detailBody.innerHTML = `<div class="notice bad">${esc(friendlyRpcError(e))}</div>`;
      }
    }

    function renderAdminAccess(data){
      if(!accessTableWrap || !auditTableWrap) return;
      const list = data.access_list || [];
      const logs = data.audit_log || [];

      accessTableWrap.innerHTML = list.length
        ? `<div class="table-wrap"><table><thead><tr><th>Label</th><th>Peran</th><th>Status</th><th>Dibuat</th><th class="no-print">Aksi</th></tr></thead><tbody>` +
          list.map(a => {
            const rolePill = a.role === 'admin'
              ? '<span class="badge gold">Admin</span>'
              : '<span class="badge teal">Viewer</span>';
            const stPill = a.aktif
              ? '<span class="status-pill">Aktif</span>'
              : '<span class="status-pill low">Nonaktif</span>';
            const actionBtn = a.role === 'viewer'
              ? `<button type="button" class="hist-edit btn-toggle-access" data-id="${esc(a.id)}">${a.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>`
              : '<span class="muted" style="font-size:12px">Kelola via SQL</span>';
            return `<tr><td><b>${esc(a.label)}</b></td><td>${rolePill}</td><td>${stPill}</td><td>${esc(window.Sleepgen.fmtTanggalPendek(a.created_at))}</td><td class="no-print">${actionBtn}</td></tr>`;
          }).join('') + `</tbody></table></div>`
        : '<p class="muted">Belum ada data kode akses.</p>';

      accessTableWrap.querySelectorAll('.btn-toggle-access').forEach(btn => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try{
            const { data: res, error } = await window.supabaseClient.rpc('sg_admin_manage_access', {
              p_pin: activePin,
              p_action: 'toggle_viewer',
              p_target_id: Number(btn.dataset.id)
            });
            if(error || !res || !res.ok){
              showBoxMsg(adminAccessMsg, (res && res.error) || friendlyRpcError(error), true);
            }else{
              renderAdminAccess(res);
              showBoxMsg(adminAccessMsg, '✓ Status kode akses guru berhasil diperbarui.', false);
            }
          }catch(e){
            showBoxMsg(adminAccessMsg, friendlyRpcError(e), true);
          }
        });
      });

      const ACTION_LABELS = {
        lihat_rekap: 'Buka rekap sekolah',
        lihat_detail: 'Lihat detail kode',
        hapus_kode: 'Hapus data kode',
        buat_kode_viewer: 'Buat kode guru baru',
        aktifkan_viewer: 'Aktifkan kode guru',
        nonaktifkan_viewer: 'Nonaktifkan kode guru',
        login_gagal: 'Percobaan kode salah',
        terkunci_5x_salah: 'Terkunci 15 mnt (5x salah)',
        akses_admin_ditolak: 'Akses admin ditolak'
      };

      auditTableWrap.innerHTML = logs.length
        ? `<div class="table-wrap"><table><thead><tr><th>Waktu</th><th>Label</th><th>Peran</th><th>Aktivitas</th><th>Target</th></tr></thead><tbody>` +
          logs.map(l => {
            const d = window.Sleepgen.parseLocalDate(l.created_at);
            const tStr = d ? `${window.Sleepgen.fmtTanggalPendek(l.created_at)} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}` : '—';
            return `<tr><td>${esc(tStr)}</td><td>${esc(l.access_label)}</td><td>${esc(l.role)}</td><td>${esc(ACTION_LABELS[l.action] || l.action)}</td><td>${esc(l.target || '—')}</td></tr>`;
          }).join('') + `</tbody></table></div>`
        : '<p class="muted">Belum ada catatan aktivitas.</p>';
    }

    async function loadAdminExtras(){
      if(activeRole !== 'admin' || !window.supabaseClient) return;
      try{
        const { data, error } = await window.supabaseClient.rpc('sg_admin_manage_access', {
          p_pin: activePin,
          p_action: 'list'
        });
        if(!error && data && data.ok) renderAdminAccess(data);
      }catch(e){ console.warn(e); }
    }

    async function fetchRekap(pin){
      const client = await waitClient();
      if(!client){
        if(!window.Db || !window.Db.isCloudConfigured()){
          showLoginMsg('Database online (Supabase) belum dikonfigurasi. Isi SUPABASE_URL & key di assets/js/supabase.js untuk memakai Portal Guru.', true);
        }else{
          showLoginMsg('Database online sedang tidak terjangkau. Periksa koneksi internet lalu coba lagi.', true);
        }
        return false;
      }

      if(btnMasuk){ btnMasuk.disabled = true; btnMasuk.textContent = 'Memeriksa…'; }
      try{
        const { data, error } = await client.rpc('sg_guru_rekap', { p_pin: pin });
        if(error){
          showLoginMsg(friendlyRpcError(error), true);
          return false;
        }
        if(!data || !data.ok){
          if(data && data.locked_seconds > 0){
            startLockCountdown(data.locked_seconds);
          }else{
            showLoginMsg((data && data.error) || 'Kode akses tidak diterima.', true);
          }
          return false;
        }

        // Sukses login!
        clearInterval(lockTimer);
        activePin = pin;
        activeRole = data.role || 'viewer';
        activeLabel = data.label || '';
        allSiswa = Array.isArray(data.siswa) ? data.siswa : [];

        if(pinInput) pinInput.value = '';
        if(loginMsg) loginMsg.className = 'form-msg';
        if(lockCard) lockCard.style.display = 'none';
        if(guideCard) guideCard.style.display = 'none';
        if(workspace) workspace.style.display = 'block';
        if(detailPanel) detailPanel.style.display = 'none';

        if(roleBadge){
          roleBadge.className = activeRole === 'admin' ? 'badge gold' : 'badge teal';
          roleBadge.textContent = activeRole === 'admin' ? 'Mode Admin Pengelola' : 'Mode Guru BK / UKS (Viewer)';
        }
        if(sessionMeta){
          const d = window.Sleepgen.parseLocalDate(data.generated_at);
          const jam = d ? `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}` : '';
          sessionMeta.textContent = `Akses: ${activeLabel} · Diperbarui ${window.Sleepgen.fmtTanggalID(data.generated_at)} ${jam}`;
        }

        renderKpis(data.summary);
        renderTable();

        if(adminPanel){
          if(activeRole === 'admin'){
            adminPanel.style.display = 'block';
            if(adminNoKodeInfo && data.summary && data.summary.tanpa_kode_rows != null){
              adminNoKodeInfo.innerHTML = `Terdapat <b>${esc(data.summary.tanpa_kode_rows)}</b> baris data anonim tanpa Kode Siswa (pemakaian pribadi — tidak ditampilkan di tabel rekap sekolah).`;
            }
            await loadAdminExtras();
          }else{
            adminPanel.style.display = 'none';
          }
        }
        return true;
      }catch(e){
        showLoginMsg(friendlyRpcError(e), true);
        return false;
      }finally{
        if(btnMasuk && !lockTimer){ btnMasuk.disabled = false; btnMasuk.textContent = 'Buka Rekap'; }
      }
    }

    function lockPortal(){
      activePin = '';
      activeRole = '';
      activeLabel = '';
      allSiswa = [];
      if(workspace) workspace.style.display = 'none';
      if(adminPanel) adminPanel.style.display = 'none';
      if(detailPanel) detailPanel.style.display = 'none';
      if(createdPinBox) createdPinBox.style.display = 'none';
      if(lockCard) lockCard.style.display = 'block';
      if(guideCard) guideCard.style.display = 'block';
      if(pinInput){ pinInput.value = ''; pinInput.focus(); }
      showLoginMsg('Sesi dikunci. Masukkan kode akses lagi untuk membuka rekap.', false);
    }

    // Event listeners
    if(btnTogglePin && pinInput){
      btnTogglePin.addEventListener('click', () => {
        const show = pinInput.type === 'password';
        pinInput.type = show ? 'text' : 'password';
        btnTogglePin.textContent = show ? 'Sembunyikan' : 'Tampilkan';
      });
    }

    loginForm.addEventListener('submit', async e => {
      e.preventDefault();
      const pin = (pinInput ? pinInput.value : '').trim();
      if(!pin){
        showLoginMsg('Masukkan kode akses terlebih dahulu.', true);
        return;
      }
      await fetchRekap(pin);
    });

    const btnRefresh = document.getElementById('btnGuruRefresh');
    if(btnRefresh) btnRefresh.addEventListener('click', () => { if(activePin) fetchRekap(activePin); });

    const btnLock = document.getElementById('btnGuruLock');
    if(btnLock) btnLock.addEventListener('click', lockPortal);

    const btnCsv = document.getElementById('btnGuruCsv');
    if(btnCsv) btnCsv.addEventListener('click', () => {
      const rows = filterAndSort(allSiswa, {
        query: searchInput ? searchInput.value : '',
        filter: currentFilter,
        sort: sortSelect ? sortSelect.value : 'priority'
      });
      const csv = buildCSV(rows);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SLEEPGEN-rekap-guru-${window.Sleepgen.todayStr()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    if(btnCloseDetail && detailPanel){
      btnCloseDetail.addEventListener('click', () => { detailPanel.style.display = 'none'; });
    }

    if(searchInput) searchInput.addEventListener('input', renderTable);
    if(sortSelect) sortSelect.addEventListener('change', renderTable);
    filterBtns.forEach(b => {
      b.addEventListener('click', () => {
        currentFilter = b.dataset.gfilter || 'all';
        filterBtns.forEach(x => {
          const on = x === b;
          x.classList.toggle('on', on);
          x.setAttribute('aria-pressed', String(on));
        });
        renderTable();
      });
    });

    // Admin: Hapus data 1 kode siswa (konfirmasi inline 2 langkah)
    if(btnAdminDelStart && adminDelConfirm){
      btnAdminDelStart.addEventListener('click', () => {
        const k = (delKodeInput ? delKodeInput.value : '').trim().toUpperCase();
        if(k.length < 2){
          showBoxMsg(adminDelMsg, 'Masukkan Kode Siswa minimal 2 karakter yang akan dihapus.', true);
          return;
        }
        if(adminDelConfirmText){
          adminDelConfirmText.innerHTML = `Yakin hapus permanen seluruh data skrining, Sleep Diary, tantangan, dan pengingat milik kode <b>${esc(k)}</b>?`;
        }
        adminDelConfirm.style.display = 'flex';
      });
    }
    if(btnAdminDelBatal && adminDelConfirm){
      btnAdminDelBatal.addEventListener('click', () => { adminDelConfirm.style.display = 'none'; });
    }
    if(btnAdminDelYa){
      btnAdminDelYa.addEventListener('click', async () => {
        const k = (delKodeInput ? delKodeInput.value : '').trim().toUpperCase();
        if(!k || !activePin) return;
        btnAdminDelYa.disabled = true;
        try{
          const { data, error } = await window.supabaseClient.rpc('sg_admin_delete_kode', {
            p_pin: activePin,
            p_kode: k
          });
          adminDelConfirm.style.display = 'none';
          if(error || !data || !data.ok){
            showBoxMsg(adminDelMsg, (data && data.error) || friendlyRpcError(error), true);
          }else{
            const d = data.deleted || {};
            const total = (d.screenings || 0) + (d.sleep_diaries || 0) + (d.challenges || 0) + (d.reminders || 0);
            if(delKodeInput) delKodeInput.value = '';
            showBoxMsg(adminDelMsg, `✓ Data kode ${data.kode_siswa} berhasil dihapus (${total} baris: ${d.screenings||0} skrining, ${d.sleep_diaries||0} diary, ${d.challenges||0} tantangan).`, false);
            await fetchRekap(activePin);
          }
        }catch(e){
          showBoxMsg(adminDelMsg, friendlyRpcError(e), true);
        }finally{
          btnAdminDelYa.disabled = false;
        }
      });
    }

    // Admin: Generator & form buat kode Viewer baru
    if(btnGenCode && newViewerPin){
      btnGenCode.addEventListener('click', () => { newViewerPin.value = genAccessCode('BK'); });
    }
    if(newViewerForm){
      newViewerForm.addEventListener('submit', async e => {
        e.preventDefault();
        if(!activePin) return;
        const label = (newViewerLabel ? newViewerLabel.value : '').trim();
        const code = (newViewerPin ? newViewerPin.value : '').trim();
        if(label.length < 2){ showBoxMsg(adminAccessMsg, 'Isi nama/label kode guru (misal: Guru BK Semester 2).', true); return; }
        if(code.length < 8){ showBoxMsg(adminAccessMsg, 'Kode akses guru minimal 8 karakter (gunakan tombol Buat Kode Acak).', true); return; }

        try{
          const { data, error } = await window.supabaseClient.rpc('sg_admin_manage_access', {
            p_pin: activePin,
            p_action: 'create_viewer',
            p_label: label,
            p_new_pin: code
          });
          if(error || !data || !data.ok){
            showBoxMsg(adminAccessMsg, (data && data.error) || friendlyRpcError(error), true);
          }else{
            renderAdminAccess(data);
            if(createdPinBox){
              createdPinBox.innerHTML = `<b>Kode Guru Baru Siap Dibagikan (hanya ditampilkan sekali):</b><br>Label: <b>${esc(label)}</b> · Kode: <code style="font-size:15px">${esc(code)}</code><br><small>Catat dan serahkan hanya kepada Guru BK / Pembina UKS. Sistem hanya menyimpan hash-nya.</small>`;
              createdPinBox.style.display = 'block';
            }
            newViewerForm.reset();
            showBoxMsg(adminAccessMsg, '✓ Kode akses Viewer baru berhasil dibuat.', false);
          }
        }catch(err){
          showBoxMsg(adminAccessMsg, friendlyRpcError(err), true);
        }
      });
    }
  });
})();
