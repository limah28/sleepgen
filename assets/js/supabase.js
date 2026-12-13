// SLEEPGEN data layer (local-first + optional Supabase RPC sync)
// - Lokal: semua data langsung tersimpan aman di perangkat (localStorage).
// - Online (opsional): hubungkan ke Supabase lewat 3 RPC aman (sg_save, sg_list, sg_delete_my_data)
//   tanpa akses langsung ke tabel (RLS terkunci).
// - Mode data contoh: data dummy terpisah di sleepgen_demo_*, tidak menyentuh data asli/database.
//
// Untuk mengaktifkan database online:
//   1. Buat project di supabase.com, jalankan seluruh isi supabase/schema.sql di SQL Editor.
//   2. Isi 2 nilai di bawah dari Project Settings > API (Project URL & anon/publishable key):
window.SUPABASE_URL = "https://wtdtspqqgwvuyomfkvuj.supabase.co";
window.SUPABASE_ANON_KEY = "sb_publishable_iGIjp8Ur-slJfJQauOoRqg_4OAaAA8H";

(function(){
  'use strict';
  const DEMO_KEY = 'sleepgen_demo';
  const TABLES = ['screenings','sleep_diaries','challenges','reminders'];
  const KEYFN = {
    screenings: r => String(r.created_at),
    sleep_diaries: r => String(r.tanggal),
    challenges: r => String(r.hari_ke),
    reminders: () => 'one'
  };
  const SORT = {
    screenings: (a,b) => String(b.created_at||'').localeCompare(String(a.created_at||'')),
    sleep_diaries: (a,b) => String(b.tanggal||'').localeCompare(String(a.tanggal||'')),
    challenges: (a,b) => (Number(a.hari_ke)||0) - (Number(b.hari_ke)||0),
    reminders: (a,b) => String(b.created_at||'').localeCompare(String(a.created_at||''))
  };

  const mem = {};
  const rd = (k, d) => {
    try{
      const raw = localStorage.getItem(k);
      if(raw == null) return d;
      const v = JSON.parse(raw);
      return v == null ? d : v;
    }catch(e){ return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : d; }
  };
  const wr = (k, v) => {
    mem[k] = v;
    try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){ console.warn('Penyimpanan lokal terbatas', e); }
  };
  const rm = (k) => {
    delete mem[k];
    try{ localStorage.removeItem(k); }catch(e){}
  };
  const storeKey = t => 'sleepgen_db_' + t;
  const demoKey = t => 'sleepgen_demo_' + t;

  // Migrasi data lokal versi lama (kecuali 'challenges' yang dulu bentrok dengan peta centang)
  ['screenings','sleep_diaries','reminders'].forEach(t=>{
    const old = rd('sleepgen_' + t, null);
    let hasNew = false;
    try{ hasNew = localStorage.getItem(storeKey(t)) != null; }catch(e){}
    if(Array.isArray(old) && !hasNew){
      wr(storeKey(t), old);
      rm('sleepgen_' + t);
    }
  });

  function upsertLocal(key, t, row){
    const arr = Array.isArray(rd(key, [])) ? rd(key, []) : [];
    const k = KEYFN[t](row);
    const i = arr.findIndex(x => KEYFN[t](x) === k);
    if(i >= 0) arr[i] = row; else arr.push(row);
    wr(key, arr);
  }
  function payloadOf(row){
    const p = Object.assign({}, row);
    ['anon_id','kode_siswa','_synced','_rejected','id'].forEach(k => delete p[k]);
    return p;
  }

  const hasCloudConfig = () => Boolean(
    window.SUPABASE_URL && window.SUPABASE_ANON_KEY &&
    /^https:\/\/.+\.supabase\.co/i.test(String(window.SUPABASE_URL).trim())
  );

  const Db = {
    status: 'checking',   // checking | cloud | offline | local
    lastError: '',
    isCloudConfigured: hasCloudConfig,
    isDemo(){
      try{ return localStorage.getItem(DEMO_KEY) === '1'; }catch(e){ return !!mem[DEMO_KEY]; }
    },
    pendingCount(){
      return TABLES.reduce((n,t)=>{
        const arr = rd(storeKey(t), []);
        return n + (Array.isArray(arr) ? arr.filter(r => r._synced !== true && !r._rejected).length : 0);
      }, 0);
    },

    async _push(t, row){
      // Hasil: 'ok' | 'rejected' (ditolak validasi server) | 'network' (offline / belum dikonfigurasi)
      const c = window.supabaseClient;
      if(!c) return 'network';
      try{
        const { error } = await c.rpc('sg_save', {
          p_table: t,
          p_anon_id: row.anon_id,
          p_kode: row.kode_siswa || null,
          p_row: payloadOf(row)
        });
        if(error){
          Db.lastError = error.message || String(error);
          console.warn('sg_save gagal:', Db.lastError, error.code || '');
          const code = String(error.code || '');
          return (code === 'P0001' || /^2[23]/.test(code)) ? 'rejected' : 'network';
        }
        Db.lastError = '';
        return 'ok';
      }catch(e){
        Db.lastError = e.message || String(e);
        console.warn('sg_save error:', Db.lastError);
        return 'network';
      }
    },

    // Mengembalikan {ok, where:'cloud'|'local'|'demo', rejected, error}
    async insert(table, row){
      if(!TABLES.includes(table)) throw new Error('Tabel tidak dikenal: ' + table);
      row = Object.assign({}, row);
      row.created_at = row.created_at || new Date().toISOString();
      if(Db.isDemo()){
        row.anon_id = 'demo'; row._synced = true;
        if(table === 'reminders' && !row.jam_tidur_target && !row.jam_bangun_target){
          wr(demoKey(table), []);
        }else{
          upsertLocal(demoKey(table), table, row);
        }
        return { ok: true, where: 'demo', rejected: false, error: '' };
      }
      row.anon_id = window.Sleepgen.anonId;
      row.kode_siswa = window.Sleepgen.getKode() || null;
      row._synced = false;
      row._rejected = false;

      // Simpan lokal terlebih dahulu agar data tidak pernah hilang
      if(table === 'reminders' && !row.jam_tidur_target && !row.jam_bangun_target){
        wr(storeKey(table), [row]);
      }else{
        upsertLocal(storeKey(table), table, row);
      }

      if(!hasCloudConfig()){
        Db._setStatus('local');
        return { ok: true, where: 'local', rejected: false, error: '' };
      }

      const res = await Db._push(table, row);
      if(res === 'ok'){
        if(table === 'reminders' && !row.jam_tidur_target && !row.jam_bangun_target){
          wr(storeKey(table), []);
        }else{
          row._synced = true;
          upsertLocal(storeKey(table), table, row);
        }
        Db._setStatus('cloud');
      }else{
        if(res === 'rejected'){
          row._rejected = true;
          upsertLocal(storeKey(table), table, row);
        }else{
          Db._setStatus('offline');
        }
      }
      return { ok: true, where: res === 'ok' ? 'cloud' : 'local', rejected: res === 'rejected', error: Db.lastError };
    },

    async list(table, limit){
      if(!TABLES.includes(table)) return [];
      limit = limit || 100;
      if(Db.isDemo()){
        const arr = rd(demoKey(table), []);
        return (Array.isArray(arr) ? arr : [])
          .filter(r => !(table === 'reminders' && !r.jam_tidur_target))
          .slice().sort(SORT[table]).slice(0, limit);
      }
      let cloud = null;
      const c = window.supabaseClient;
      if(c){
        try{
          const { data, error } = await c.rpc('sg_list', {
            p_table: table,
            p_anon_id: window.Sleepgen.anonId,
            p_limit: 500
          });
          if(!error && Array.isArray(data)) cloud = data;
          else if(error){ Db.lastError = error.message || String(error); console.warn('sg_list gagal:', Db.lastError); }
        }catch(e){ Db.lastError = e.message || String(e); console.warn('sg_list error:', Db.lastError); }
      }
      const rawLocal = rd(storeKey(table), []);
      const local = Array.isArray(rawLocal) ? rawLocal : [];
      let rows;
      if(cloud){
        Db._setStatus('cloud');
        const map = new Map(cloud.map(r => [KEYFN[table](r), Object.assign({}, r, { _synced: true })]));
        local.filter(r => r._synced !== true).forEach(r => map.set(KEYFN[table](r), r));
        rows = [...map.values()];
        // Perbarui cache lokal agar data cloud tetap tersedia bila kelak offline
        wr(storeKey(table), rows);
      }else{
        Db._setStatus(hasCloudConfig() ? 'offline' : 'local');
        rows = local;
      }
      return rows
        .filter(r => !(table === 'reminders' && !r.jam_tidur_target))
        .slice().sort(SORT[table]).slice(0, limit);
    },

    // Kirim data tertunda saat koneksi pulih
    async flush(){
      if(Db.isDemo() || !window.supabaseClient) return 0;
      let sent = 0;
      for(const t of TABLES){
        const raw = rd(storeKey(t), []);
        const arr = Array.isArray(raw) ? raw : [];
        let changed = false;
        const keep = [];
        for(const r of arr){
          if(r._synced === true || r._rejected){ keep.push(r); continue; }
          r.anon_id = r.anon_id || window.Sleepgen.anonId;
          const res = await Db._push(t, r);
          if(res === 'ok'){
            changed = true; sent++;
            if(!(t === 'reminders' && !r.jam_tidur_target && !r.jam_bangun_target)){
              r._synced = true;
              keep.push(r);
            }
          }else if(res === 'rejected'){
            r._rejected = true; changed = true; keep.push(r);
          }else{
            keep.push(r);
            // Sertakan sisa antrean yang belum dicoba
            const idx = arr.indexOf(r);
            for(let j = idx + 1; j < arr.length; j++) keep.push(arr[j]);
            if(changed) wr(storeKey(t), keep);
            Db._setStatus('offline');
            return sent;
          }
        }
        if(changed) wr(storeKey(t), keep);
      }
      if(sent) Db._setStatus('cloud');
      return sent;
    },

    async check(){
      if(Db.isDemo()) return Db._setStatus(Db.status);
      if(!hasCloudConfig() || !window.supabaseClient) return Db._setStatus('local');
      try{
        const { error } = await window.supabaseClient.rpc('sg_list', {
          p_table: 'reminders', p_anon_id: window.Sleepgen.anonId, p_limit: 1
        });
        if(error){ Db.lastError = error.message || String(error); Db._setStatus('offline'); }
        else { Db.lastError = ''; Db._setStatus('cloud'); }
      }catch(e){ Db.lastError = e.message || String(e); Db._setStatus('offline'); }
      return Db.status;
    },

    // Ekspor seluruh data pengguna di perangkat (portabilitas data)
    async exportMyData(){
      const out = {
        exported_at: new Date().toISOString(),
        mode: Db.isDemo() ? 'demo' : Db.status,
        anon_id: window.Sleepgen.anonId,
        kode_siswa: window.Sleepgen.getKode() || null,
        data: {}
      };
      for(const t of TABLES){
        out.data[t] = await Db.list(t, 500);
      }
      return out;
    },

    // Hapus seluruh data milik pengguna di perangkat + server (jika online)
    async deleteMyData(resetIdentity){
      let cloudDeleted = false;
      if(!Db.isDemo() && window.supabaseClient){
        try{
          const { error } = await window.supabaseClient.rpc('sg_delete_my_data', {
            p_anon_id: window.Sleepgen.anonId
          });
          if(!error) cloudDeleted = true;
          else console.warn('sg_delete_my_data gagal:', error.message);
        }catch(e){ console.warn(e); }
      }
      TABLES.forEach(t => { rm(storeKey(t)); rm(demoKey(t)); });
      rm(DEMO_KEY);
      rm('sleepgen_challenges');
      rm('sleepgen_reminder');
      rm('sleepgen_consent');
      window.Sleepgen.setKode('');
      if(resetIdentity && window.Sleepgen.resetAnonId){
        window.Sleepgen.resetAnonId();
      }
      Db._render();
      return { ok: true, cloudDeleted };
    },

    // ----- Data contoh (dummy, terpisah total dari data asli) -----
    loadDemo(){
      const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return window.Sleepgen.todayStr(d); };
      const D = [
        [13,'00:15','06:00','Cukup buruk','Main HP, Tugas','Begadang kerjakan tugas'],
        [12,'23:50','06:00','Cukup buruk','Main HP',''],
        [11,'23:30','06:00','Cukup buruk','Main HP, Nonton',''],
        [10,'01:00','06:30','Sangat buruk','Main HP, Nonton','Susah tidur, kopi sore'],
        [9, '23:10','06:00','Cukup baik','Belajar',''],
        [8, '22:50','06:00','Cukup baik','Membaca',''],
        [7, '22:30','06:00','Cukup baik','Membaca','Mulai tantangan 7 hari'],
        [6, '22:15','06:00','Baik','Membaca, Olahraga',''],
        [5, '22:00','06:00','Baik','Olahraga',''],
        [4, '21:45','06:00','Baik','Membaca',''],
        [3, '21:30','06:00','Sangat baik','Membaca',''],
        [2, '21:45','06:15','Baik','Membaca',''],
        [1, '21:30','06:00','Sangat baik','Membaca, Olahraga',''],
        [0, '21:40','06:00','Baik','Membaca','']
      ];
      const diaries = D.map(([n,t,b,q,k,c])=>({
        anon_id:'demo', tanggal: day(n), jam_tidur:t, jam_bangun:b,
        durasi_menit: window.Sleepgen.durasiMenit(t,b), kualitas:q, kebiasaan:k, catatan:c,
        created_at: day(n)+'T07:00:00.000Z', _synced:true
      }));
      const mk = (n,total,kat,c) => ({
        anon_id:'demo', total_skor:total, kategori:kat,
        c1:c[0],c2:c[1],c3:c[2],c4:c[3],c5:c[4],c6:c[5],c7:c[6],
        created_at: day(n)+'T08:00:00.000Z', _synced:true
      });
      const skr = [
        mk(28,13,'Buruk',[2,2,2,3,2,0,2]),
        mk(14,9,'Buruk',[2,2,1,2,1,0,1]),
        mk(0,4,'Baik',[1,1,0,0,1,0,1])
      ];
      const ch = [1,2,3,4,5].map(h=>({
        anon_id:'demo', hari_ke:h, selesai:true, created_at: day(8-h)+'T20:00:00.000Z', _synced:true
      }));
      const rem = [{
        anon_id:'demo', jam_tidur_target:'21:30', jam_bangun_target:'05:30',
        created_at: day(7)+'T07:00:00.000Z', _synced:true
      }];
      wr(demoKey('sleep_diaries'), diaries);
      wr(demoKey('screenings'), skr);
      wr(demoKey('challenges'), ch);
      wr(demoKey('reminders'), rem);
      mem[DEMO_KEY] = '1';
      try{ localStorage.setItem(DEMO_KEY, '1'); }catch(e){}
    },
    clearDemo(){
      TABLES.forEach(t => rm(demoKey(t)));
      rm(DEMO_KEY);
    },

    _setStatus(s){
      Db.status = s;
      Db._render();
      return s;
    },
    _render(){
      const render = () => {
        const slot = document.getElementById('db-status');
        if(slot){
          let html = '';
          if(Db.isDemo()){
            html = '<div class="config-banner demo" role="status"><span><b>Mode data contoh aktif.</b> Data ini hanya simulasi di perangkatmu dan tidak mengubah data asli.</span> <button type="button" class="btn small" id="btnKeluarDemo">Keluar dari mode contoh</button></div>';
          }else if(Db.status === 'offline' && hasCloudConfig()){
            const n = Db.pendingCount();
            html = '<div class="config-banner" role="status"><span><b>Sedang offline.</b> Data tetap tersimpan aman di perangkat ini' + (n ? ' (' + n + ' menunggu dikirim)' : '') + ' dan akan tersinkron otomatis saat terhubung kembali.</span></div>';
          }
          // Pada mode lokal (belum ada config Supabase), tidak perlu menampilkan banner peringatan di setiap halaman
          slot.innerHTML = html;
          const b = document.getElementById('btnKeluarDemo');
          if(b) b.addEventListener('click', () => { Db.clearDemo(); location.reload(); });
        }
        const label = Db.isDemo() ? 'Mode contoh' : ({
          cloud: 'Tersinkron ke cloud',
          offline: 'Offline (tersimpan di perangkat)',
          local: 'Tersimpan di perangkat (lokal)',
          checking: 'Memeriksa…'
        }[Db.status] || '');
        document.querySelectorAll('[data-db-status]').forEach(el=>{
          el.textContent = label;
          el.dataset.state = Db.isDemo() ? 'demo' : Db.status;
        });
      };
      if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render, { once:true });
      else render();
    }
  };
  window.Db = Db;

  // ---- Muat klien Supabase hanya jika URL & key valid ----
  if(!hasCloudConfig()){
    window.supabaseClient = null;
    Db._setStatus('local');
    return;
  }
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  s.onload = async () => {
    try{
      window.supabaseClient = window.supabase.createClient(
        window.SUPABASE_URL, window.SUPABASE_ANON_KEY,
        { auth:{ persistSession:false, autoRefreshToken:false } }
      );
    }catch(e){ console.error(e); window.supabaseClient = null; }
    await Db.check();
    if(Db.status === 'cloud') await Db.flush();
    document.dispatchEvent(new Event('supabase-ready'));
  };
  s.onerror = () => {
    window.supabaseClient = null;
    Db._setStatus('offline');
    document.dispatchEvent(new Event('supabase-ready'));
  };
  document.head.appendChild(s);
  window.addEventListener('online', async () => {
    if(!hasCloudConfig()) return;
    await Db.check();
    if(Db.status === 'cloud'){
      await Db.flush();
      document.dispatchEvent(new Event('supabase-ready'));
    }
  });
})();
