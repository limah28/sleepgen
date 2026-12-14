// SLEEPGEN v2 Pro — Pengingat Jadwal Tidur (Kalkulator Target + Ekspor Kalender .ics harian)
(function(){
  'use strict';

  function buildICS(bedHM, wakeHM){
    const now = new Date();
    const pad = n => String(n).padStart(2,'0');
    const ymd = `${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}`;
    const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth()+1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
    const windDown = window.Sleepgen.subMinutes(bedHM, 30) || bedHM;
    const toHHMMSS = hm => hm.replace(':','') + '00';
    const uidBase = (window.Sleepgen.anonId || 'sleepgen').slice(0,12);

    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//SLEEPGEN//Sleep Reminder//ID',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:sleepgen-bed-${uidBase}@sleepgen`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${ymd}T${toHHMMSS(windDown)}`,
      'DURATION:PT30M',
      'RRULE:FREQ=DAILY',
      `SUMMARY:SLEEPGEN — Bersiap Tidur (Target ${bedHM})`,
      'DESCRIPTION:Matikan layar HP 30 menit sebelum tidur\\, redupkan lampu\\, dan mulai relaksasi.',
      'BEGIN:VALARM',
      'TRIGGER:PT0M',
      'ACTION:DISPLAY',
      `DESCRIPTION:30 menit lagi waktunya tidur (${bedHM}). Jauhkan gawai sekarang.`,
      'END:VALARM',
      'END:VEVENT',
      'BEGIN:VEVENT',
      `UID:sleepgen-wake-${uidBase}@sleepgen`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${ymd}T${toHHMMSS(wakeHM)}`,
      'DURATION:PT15M',
      'RRULE:FREQ=DAILY',
      `SUMMARY:SLEEPGEN — Bangun Pagi (${wakeHM})`,
      'DESCRIPTION:Selamat pagi! Bangun di jam konsisten lalu catat tidurmu di SLEEPGEN.',
      'BEGIN:VALARM',
      'TRIGGER:PT0M',
      'ACTION:DISPLAY',
      'DESCRIPTION:Waktunya bangun pagi di jam yang konsisten!',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');
  }

  window.SleepReminder = { buildICS };

  document.addEventListener('DOMContentLoaded', async () => {
    const form = document.getElementById('reminderForm');
    if(!form) return;

    const statusEl = document.getElementById('reminderStatus');
    const msgEl = document.getElementById('reminderMsg');
    const jt = document.getElementById('r_jam_tidur');
    const jb = document.getElementById('r_jam_bangun');
    const screenOffEl = document.getElementById('r_screen_off');
    const durInfoEl = document.getElementById('r_dur_info');
    const btnIcs = document.getElementById('btnUnduhIcs');
    const btnHapus = document.getElementById('btnHapusReminder');
    let msgTimer = null;

    function flash(text, err){
      if(!msgEl) return;
      msgEl.textContent = text;
      msgEl.className = 'form-msg show' + (err ? ' error' : '');
      clearTimeout(msgTimer);
      msgTimer = setTimeout(() => { msgEl.className = 'form-msg'; }, 7000);
    }
    function readLocal(){
      try{ const s = JSON.parse(localStorage.getItem('sleepgen_reminder') || '{}'); return (s && typeof s === 'object') ? s : {}; }
      catch(e){ return {}; }
    }
    function writeLocal(obj){
      try{
        if(!obj || !obj.jam_tidur) localStorage.removeItem('sleepgen_reminder');
        else localStorage.setItem('sleepgen_reminder', JSON.stringify(obj));
      }catch(e){}
    }

    function updatePreview(){
      const bed = jt.value, wake = jb.value;
      const off = window.Sleepgen.subMinutes(bed, 30);
      const mins = window.Sleepgen.durasiMenit(bed, wake);
      if(screenOffEl) screenOffEl.textContent = off || '—';
      if(durInfoEl){
        if(mins == null) durInfoEl.textContent = '—';
        else durInfoEl.textContent = window.Sleepgen.fmtDurasi(mins) + (mins >= 480 && mins <= 600 ? ' · Ideal' : ' · Target 8–10j');
      }
    }

    function showStatus(){
      const s = readLocal();
      if(!statusEl) return;
      if(s.jam_tidur && s.jam_bangun){
        const off = window.Sleepgen.subMinutes(s.jam_tidur, 30);
        statusEl.innerHTML = `Target tersimpan: tidur <b>${window.Sleepgen.esc(s.jam_tidur)}</b> (stop layar ${window.Sleepgen.esc(off)}) · bangun <b>${window.Sleepgen.esc(s.jam_bangun)}</b>.`;
      }else{
        statusEl.textContent = 'Belum ada target tersimpan. Pilih jam bangunmu lalu pasang alarm ke kalender HP.';
      }
    }

    const params = new URLSearchParams(location.search);
    const pT = params.get('tidur'), pB = params.get('bangun');
    const saved = readLocal();
    if(pT && window.Sleepgen.parseHM(pT) != null) jt.value = pT;
    else if(saved.jam_tidur) jt.value = saved.jam_tidur;
    if(pB && window.Sleepgen.parseHM(pB) != null) jb.value = pB;
    else if(saved.jam_bangun) jb.value = saved.jam_bangun;

    document.querySelectorAll('[data-target-hours]').forEach(btn => {
      btn.addEventListener('click', () => {
        const hrs = parseFloat(btn.dataset.targetHours);
        if(!jb.value || isNaN(hrs)) return;
        jt.value = window.Sleepgen.subMinutes(jb.value, Math.round(hrs * 60));
        updatePreview();
      });
    });

    [jt, jb].forEach(el => {
      el.addEventListener('input', updatePreview);
      el.addEventListener('change', updatePreview);
    });

    async function syncFromDb(){
      if(!window.Db) return;
      try{
        const rows = await window.Db.list('reminders', 1);
        if(rows.length && rows[0].jam_tidur_target && rows[0].jam_bangun_target){
          if(!pT) jt.value = window.Sleepgen.fmtTime(rows[0].jam_tidur_target);
          if(!pB) jb.value = window.Sleepgen.fmtTime(rows[0].jam_bangun_target);
          if(!window.Db.isDemo()) writeLocal({ jam_tidur: jt.value, jam_bangun: jb.value });
          updatePreview(); showStatus();
        }
      }catch(e){}
    }

    if(btnIcs) btnIcs.addEventListener('click', () => {
      if(!jt.value || !jb.value){ flash('Isi jam tidur dan jam bangun dulu ya.', true); return; }
      const blob = new Blob([buildICS(jt.value, jb.value)], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'SLEEPGEN-Pengingat-Tidur.ics';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      flash('File kalender (.ics) terunduh. Buka file tersebut untuk mengaktifkan pengingat harian di Google/Apple Calendar HP-mu.');
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if(!jt.value || !jb.value){ flash('Isi jam tidur dan bangun dulu ya.', true); return; }
      if(!window.Db || !window.Db.isDemo()) writeLocal({ jam_tidur: jt.value, jam_bangun: jb.value });
      if(window.Db) await window.Db.insert('reminders', { jam_tidur_target: jt.value, jam_bangun_target: jb.value });
      showStatus();
      flash(`Target jadwal (${jt.value} → ${jb.value}) tersimpan. Klik "Pasang ke Kalender HP (.ics)" agar berbunyi tiap hari.`);
    });

    if(btnHapus) btnHapus.addEventListener('click', async () => {
      writeLocal(null);
      if(window.Db) await window.Db.insert('reminders', { jam_tidur_target: '', jam_bangun_target: '' });
      showStatus();
      flash('Target pengingat dihapus.');
    });

    updatePreview(); showStatus();
    await syncFromDb();
    document.addEventListener('supabase-ready', syncFromDb);
  });
})();
