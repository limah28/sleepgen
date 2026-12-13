// Konfigurasi Supabase - ISI setelah buat project gratis di supabase.com
// Cara isi: copy file ini nilainya dari Project Settings > API
// Jika dikosongkan, website tetap jalan dalam MODE LOKAL (localStorage) untuk demo.
window.SUPABASE_URL = "https://wtdtspqggwvuyomfkvuj.supabase.co";
window.SUPABASE_ANON_KEY = "sb_publishable_iGIjp8Ur-slJfJQauOoRqg_4OAaAA8H";

// Load Supabase JS via CDN dinamis bila config ada
(function(){
  function showBanner(msg){
    document.addEventListener('DOMContentLoaded', ()=>{
      const slot = document.getElementById('db-status');
      if(slot) slot.innerHTML = '<div class="config-banner">'+msg+'</div>';
    });
  }
  if(!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY){
    window.supabaseClient = null;
    showBanner('MODE LOKAL: Supabase belum dikonfigurasi. Data tersimpan di browser (localStorage). Lihat <code>supabase/schema.sql</code> + <code>README_DEPLOY.md</code> untuk aktifkan database gratis.');
    return;
  }
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  s.onload = ()=>{
    try{
      window.supabaseClient = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
      document.dispatchEvent(new Event('supabase-ready'));
      // Mode online tidak perlu banner; cukup indikator kecil di footer bila ada.
      document.querySelectorAll('[data-db-status]').forEach(el=>{
        el.textContent = 'Online';
        el.title = 'Terhubung ke database Supabase (tanpa login, ID anonim)';
      });
    }catch(e){ console.error(e); }
  };
  document.head.appendChild(s);
})();

// Helper simpan: coba Supabase, fallback localStorage
window.Db = {
  async insert(table, row){
    row.anon_id = window.Sleepgen.anonId;
    row.kode_siswa = window.Sleepgen.getKode() || null;
    row.created_at = new Date().toISOString();
    if(window.supabaseClient){
      const {error} = await window.supabaseClient.from(table).insert(row);
      if(error) console.warn('Supabase insert gagal, fallback lokal:', error.message);
      else return true;
    }
    // fallback lokal
    const k = 'sleepgen_'+table;
    const arr = JSON.parse(localStorage.getItem(k)||'[]');
    arr.push(row);
    localStorage.setItem(k, JSON.stringify(arr));
    return true;
  },
  async list(table, limit){
    if(window.supabaseClient){
      try{
        let q = window.supabaseClient.from(table)
          .select('*')
          .eq('anon_id', window.Sleepgen.anonId)
          .order('created_at',{ascending:false});
        if(limit) q = q.limit(limit);
        const {data, error} = await q;
        if(!error && data) return data;
        console.warn(error);
      }catch(e){ console.warn(e); }
    }
    const k = 'sleepgen_'+table;
    const arr = JSON.parse(localStorage.getItem(k)||'[]');
    return arr.slice().reverse().slice(0, limit||100);
  }
};
