// SLEEPGEN core: anon_id tanpa login + nav aktif + config
(function(){
  const KEY = 'sleepgen_anon_id';
  const CODE_KEY = 'sleepgen_kode_siswa';
  function uuid(){
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,function(c){
      const r = Math.random()*16|0, v = c=='x'?r:(r&0x3|0x8);
      return v.toString(16);
    });
  }
  function getAnonId(){
    let id = localStorage.getItem(KEY);
    if(!id){ id = uuid(); localStorage.setItem(KEY, id); }
    return id;
  }
  function getKode(){ return localStorage.getItem(CODE_KEY) || ''; }
  function setKode(v){
    if(!v) localStorage.removeItem(CODE_KEY);
    else localStorage.setItem(CODE_KEY, v.trim());
  }
  window.Sleepgen = {
    anonId: getAnonId(),
    getKode, setKode,
    todayStr(d){
      const x = d ? new Date(d) : new Date();
      return x.toISOString().slice(0,10);
    },
    fmtTime(t){ return (t||'').slice(0,5); },
    durasiMenit(tidur, bangun){
      // format HH:MM, handle lewat tengah malam
      if(!tidur || !bangun) return null;
      const [h1,m1]=tidur.split(':').map(Number);
      const [h2,m2]=bangun.split(':').map(Number);
      let a=h1*60+m1, b=h2*60+m2;
      let d=b-a; if(d<=0) d+=24*60;
      return d;
    }
  };
  // nav aktif
  document.addEventListener('DOMContentLoaded', ()=>{
    const path = location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('nav.menu a').forEach(a=>{
      const href = a.getAttribute('href');
      if(href===path || (path===''&&href==='index.html')) a.classList.add('active');
    });
    // tampilkan anon id singkat di footer
    document.querySelectorAll('[data-anon]').forEach(el=>{
      el.textContent = window.Sleepgen.anonId.slice(0,8);
    });
    const kodeInput = document.getElementById('kodeSiswaGlobal');
    if(kodeInput){
      kodeInput.value = getKode();
      kodeInput.addEventListener('change', ()=> setKode(kodeInput.value));
    }
  });
})();
