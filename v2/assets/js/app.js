// SLEEPGEN v2 Pro Core: smart-sticky header, tema terang/malam, utilitas tanggal/waktu, chip cepat
(function(){
  'use strict';
  const KEY = 'sleepgen_anon_id';
  const CODE_KEY = 'sleepgen_kode_siswa';
  const CONSENT_KEY = 'sleepgen_consent';
  const MONTHS_ID = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  const mem = {};

  function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return mem[k] ?? null; } }
  function lsSet(k, v){ mem[k] = String(v); try{ localStorage.setItem(k, String(v)); }catch(e){} }
  function lsDel(k){ delete mem[k]; try{ localStorage.removeItem(k); }catch(e){} }

  function uuid(){
    if(typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c){
      const r = Math.random()*16|0, v = c==='x'?r:(r&0x3|0x8);
      return v.toString(16);
    });
  }

  function getAnonId(){
    let id = lsGet(KEY);
    if(!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)){ id = uuid(); lsSet(KEY, id); }
    return id;
  }
  function resetAnonId(){
    const id = uuid();
    lsSet(KEY, id);
    document.querySelectorAll('[data-anon]').forEach(el => { el.textContent = id.slice(0,8); });
    document.querySelectorAll('[data-anon-full]').forEach(el => { el.textContent = id; });
    return id;
  }
  function getKode(){ return lsGet(CODE_KEY) || ''; }
  function setKode(v){
    const clean = String(v || '').trim().slice(0, 40);
    if(!clean) lsDel(CODE_KEY);
    else lsSet(CODE_KEY, clean);
    document.querySelectorAll('[data-kode-display]').forEach(el => { el.textContent = clean || 'Belum diisi'; });
  }
  function hasConsent(){ return lsGet(CONSENT_KEY) === '1'; }
  function setConsent(ok){ if(ok) lsSet(CONSENT_KEY, '1'); else lsDel(CONSENT_KEY); }

  function esc(s){
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[c]));
  }

  function todayStr(d){
    const x = d ? new Date(d) : new Date();
    const p = n => String(n).padStart(2,'0');
    return `${x.getFullYear()}-${p(x.getMonth()+1)}-${p(x.getDate())}`;
  }

  function parseLocalDate(str){
    if(!str) return null;
    const s = String(str).trim();
    if(/^\d{4}-\d{2}-\d{2}$/.test(s)){
      const [y,m,day] = s.split('-').map(Number);
      return new Date(y, m - 1, day);
    }
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }

  function fmtTanggalID(str){
    const d = parseLocalDate(str);
    if(!d) return str ? String(str) : '—';
    return `${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
  }

  function fmtTanggalPendek(str){
    const d = parseLocalDate(str);
    if(!d) return str ? String(str).slice(5,10) : '—';
    return `${d.getDate()} ${MONTHS_ID[d.getMonth()]}`;
  }

  function fmtTime(t){ return String(t || '').slice(0,5); }

  function parseHM(t){
    if(!t || typeof t !== 'string') return null;
    const m = t.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
    if(!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function formatHM(totalMins){
    const m = ((Math.round(totalMins) % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2,'0')}:${String(m % 60).padStart(2,'0')}`;
  }

  function subMinutes(hhmm, mins){
    const base = parseHM(hhmm);
    return base == null ? '' : formatHM(base - mins);
  }

  function durasiMenit(tidur, bangun){
    const a = parseHM(tidur), b = parseHM(bangun);
    if(a == null || b == null) return null;
    let d = b - a;
    if(d <= 0) d += 24 * 60;
    return d;
  }

  function fmtDurasi(mins){
    if(mins == null || isNaN(mins)) return '—';
    const h = Math.floor(mins / 60), m = Math.round(mins % 60);
    return m === 0 ? `${h} Jam` : `${h} Jam ${m} Menit`;
  }

  window.Sleepgen = {
    get anonId(){ return getAnonId(); },
    resetAnonId, getKode, setKode, hasConsent, setConsent,
    esc, todayStr, parseLocalDate, fmtTanggalID, fmtTanggalPendek,
    fmtTime, parseHM, formatHM, subMinutes, durasiMenit, fmtDurasi,
    chartText: () => document.documentElement.dataset.theme === 'dark' ? '#94a3b8' : '#475569',
    chartGrid: () => document.documentElement.dataset.theme === 'dark' ? '#1e293b' : '#e6ecf2',
    chartTooltipBg: () => document.documentElement.dataset.theme === 'dark' ? '#0f172a' : '#0f172a'
  };

  function normPage(p){
    const seg = String(p || '').split('?')[0].split('#')[0].split('/').pop() || '';
    return seg.replace(/\.html$/i, '').toLowerCase() || 'index';
  }

  document.addEventListener('DOMContentLoaded', () => {
    const header = document.querySelector('header.nav');
    const current = normPage(location.pathname);

    // Highlight menu aktif (kompatibel .html dan Vercel cleanUrls)
    let activeLink = null;
    document.querySelectorAll('header.nav a[href]').forEach(a => {
      if(a.classList.contains('brand')) return;
      if(normPage(a.getAttribute('href')) === current){
        a.classList.add('active');
        a.setAttribute('aria-current', 'page');
        activeLink = a;
      }
    });

    // Di mobile: geser horizontal rail agar tab aktif langsung terlihat
    const rail = document.querySelector('.menu-rail');
    if(rail && activeLink && rail.contains(activeLink) && rail.scrollWidth > rail.clientWidth){
      const left = activeLink.offsetLeft - (rail.clientWidth / 2) + (activeLink.offsetWidth / 2);
      rail.scrollLeft = Math.max(0, left);
    }

    // Tombol tema terang/malam
    const themeSlot = document.getElementById('themeSlot') || document.querySelector('.nav-tools');
    if(themeSlot){
      const tbtn = document.createElement('button');
      tbtn.type = 'button';
      tbtn.className = 'theme-toggle';
      const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
      const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
      const paint = () => {
        const dark = document.documentElement.dataset.theme === 'dark';
        tbtn.innerHTML = dark ? SUN : MOON;
        tbtn.setAttribute('aria-label', dark ? 'Ganti ke mode terang' : 'Ganti ke mode malam');
        tbtn.title = tbtn.getAttribute('aria-label');
      };
      tbtn.addEventListener('click', () => {
        const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        document.documentElement.dataset.theme = next;
        lsSet('sleepgen_theme', next);
        paint();
        document.dispatchEvent(new Event('theme-changed'));
      });
      paint();
      themeSlot.appendChild(tbtn);
    }

    // SMART-STICKY (Headroom): sembunyi halus saat scroll turun, muncul instan saat scroll naik
    if(header){
      let lastY = window.scrollY || 0;
      let ticking = false;
      const updateNav = () => {
        const y = Math.max(0, window.scrollY || 0);
        const delta = y - lastY;
        header.classList.toggle('nav-scrolled', y > 10);
        if(y <= 56 || header.matches(':focus-within')){
          header.classList.remove('nav-hidden');
        }else if(delta > 10 && y > 96){
          header.classList.add('nav-hidden');
        }else if(delta < -6){
          header.classList.remove('nav-hidden');
        }
        lastY = y;
        ticking = false;
      };
      window.addEventListener('scroll', () => {
        if(!ticking){
          ticking = true;
          requestAnimationFrame(updateNav);
        }
      }, { passive: true });
      header.addEventListener('focusin', () => header.classList.remove('nav-hidden'));
    }

    // Skip link untuk aksesibilitas keyboard
    const main = document.querySelector('main');
    if(main){
      main.id = main.id || 'konten';
      main.setAttribute('tabindex', '-1');
      const skip = document.createElement('a');
      skip.className = 'skip-link';
      skip.href = '#' + main.id;
      skip.textContent = 'Lewati ke konten utama';
      document.body.insertBefore(skip, document.body.firstChild);
    }

    // Pilihan cepat (ketuk 1x tanpa mengetik)
    const QUICK = {
      tidur:  ['20:30','21:00','21:30','22:00','22:30','23:00','23:30','00:00','00:30','01:00','02:00'],
      bangun: ['04:30','05:00','05:30','06:00','06:30','07:00','07:30','08:00','09:00'],
      jam:    ['4','5','5.5','6','6.5','7','7.5','8','8.5','9','9.5','10']
    };
    document.querySelectorAll('input[data-quick]').forEach(input => {
      const kind = input.dataset.quick;
      const vals = QUICK[kind];
      if(!vals) return;
      const isHours = kind === 'jam';
      const wrap = document.createElement('div');
      wrap.className = 'qchips';
      wrap.setAttribute('role', 'group');
      wrap.setAttribute('aria-label', input.getAttribute('aria-label') || 'Pilihan cepat');
      const mark = () => {
        const cur = isHours && input.value !== '' ? String(parseFloat(input.value)) : input.value;
        wrap.querySelectorAll('.qchip').forEach(b => {
          const on = b.dataset.t === cur;
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', String(on));
        });
      };
      vals.forEach(v => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'qchip';
        b.textContent = isHours ? (v.replace('.',',') + ' jam') : v;
        b.dataset.t = v;
        b.addEventListener('click', () => {
          input.value = v;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        });
        wrap.appendChild(b);
      });
      input.addEventListener('input', mark);
      input.addEventListener('change', mark);
      if(input.form) input.form.addEventListener('reset', () => setTimeout(mark, 0));
      const row = document.createElement('div');
      row.className = 'qother-row';
      const lab = document.createElement('span');
      lab.className = 'qother';
      lab.textContent = isHours ? 'Atau isi jumlah jam lain:' : 'Atau pilih jam lain:';
      input.parentNode.insertBefore(wrap, input);
      input.parentNode.insertBefore(row, input);
      row.appendChild(lab);
      row.appendChild(input);
      if(isHours){
        const u = document.createElement('span');
        u.className = 'qother';
        u.textContent = 'jam';
        row.appendChild(u);
      }
      mark();
    });

    // Sinkronkan identitas anonim (hanya di tempat yang memang membutuhkan: Privasi / Cetak) & Kode Siswa
    const id = getAnonId();
    document.querySelectorAll('[data-anon]').forEach(el => { el.textContent = id.slice(0,8); });
    document.querySelectorAll('[data-anon-full]').forEach(el => { el.textContent = id; });
    const kode = getKode();
    document.querySelectorAll('[data-kode-display]').forEach(el => { el.textContent = kode || 'Belum diisi'; });
    document.querySelectorAll('#kodeSiswaGlobal, [data-kode-input]').forEach(inp => {
      inp.value = kode;
      inp.addEventListener('change', () => setKode(inp.value));
      inp.addEventListener('blur', () => setKode(inp.value));
    });
  });
})();
