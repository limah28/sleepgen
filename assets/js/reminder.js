// Sleep Reminder: Kalkulator Target Tidur + Ekspor Kalender (.ics harian) + Notifikasi opsional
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

    const lines = [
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
      'DESCRIPTION:Matikan layar HP/gadget 30 menit sebelum tidur\\, redupkan lampu\\, dan mulai rutinitas relaksasi. Target tidur remaja: 8-10 jam.',
      'BEGIN:VALARM',
      'TRIGGER:PT0M',
      'ACTION:DISPLAY',
      `DESCRIPTION:30 menit lagi waktunya tidur (${bedHM}). Jauhkan gawai sekarang!`,
      'END:VALARM',
      'END:VEVENT',
      'BEGIN:VEVENT',
      `UID:sleepgen-wake-${uidBase}@sleepgen`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${ymd}T${toHHMMSS(wakeHM)}`,
      'DURATION:PT15M',
      'RRULE:FREQ=DAILY',
      `SUMMARY:SLEEPGEN — Bangun Pagi (${wakeHM})`,
      'DESCRIPTION:Selamat pagi! Bangun di jam yang konsisten lalu catat tidurmu di Sleep Diary SLEEPGEN.',
      'BEGIN:VALARM',
      'TRIGGER:PT0M',
      'ACTION:DISPLAY',
      'DESCRIPTION:Waktunya bangun pagi di jam yang konsisten!',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ];
    return lines.join('\r\n');
  }

  window.SleepReminder = { buildICS };

  document.addEventListener('DOMContentLoaded', async ()=>{
    const form = document.getElementById('reminderForm');
    if(!form) return;

    const statusEl = document.getElementById('reminderStatus');
    const msgEl = document.getElementById('reminderMsg');
    const jt = document.getElementById('r_jam_tidur');
    const jb = document.getElementById('r_jam_bangun');
    const screenOffEl = document.getElementById('r_screen_off');
    const durInfoEl = document.getElementById('r_dur_info');
    const btnIcs = document.getElementById('btnUnduhIcs');
    const btnIzin = document.getElementById('btnIzin');
    const btnHapus = document.getElementById('btnHapusReminder');
    const notifSupported = typeof window !== 'undefined' && 'Notification' in window;

    let msgTimer = null;
    function flash(text, isError){
      if(!msgEl) return;
      msgEl.textContent = text;
      msgEl.className = 'form-msg show' + (isError ? ' error' : '');
      clearTimeout(msgTimer);
      msgTimer = setTimeout(()=>{ msgEl.className = 'form-msg'; }, 7000);
    }

    function readLocal(){
      try{
        const s = JSON.parse(localStorage.getItem('sleepgen_reminder') || '{}');
        return (s && typeof s === 'object') ? s : {};
      }catch(e){ return {}; }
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
        else {
          const ok = mins >= 8*60 && mins <= 10*60;
          durInfoEl.textContent = window.Sleepgen.fmtDurasi(mins) + (ok ? ' (sesuai target 8–10 jam)' : ' (target remaja: 8–10 jam)');
        }
      }
    }

    function showStatus(){
      const s = readLocal();
      if(!statusEl) return;
      if(s.jam_tidur && s.jam_bangun){
        const off = window.Sleepgen.subMinutes(s.jam_tidur, 30);
        const notifNote = notifSupported && Notification.permission === 'granted'
          ? ' · Notifikasi browser aktif saat tab terbuka.'
          : ' · Tips: klik "Simpan ke Kalender HP (.ics)" agar bunyi walau browser ditutup.';
        statusEl.innerHTML = `Target aktif: <b>tidur ${window.Sleepgen.esc(s.jam_tidur)}</b> (matikan layar ${window.Sleepgen.esc(off)}) · <b>bangun ${window.Sleepgen.esc(s.jam_bangun)}</b>.${notifNote}`;
      }else{
        statusEl.textContent = 'Belum ada target jadwal tersimpan. Pilih jam bangunmu di atas lalu simpan target.';
      }
    }

    // Cek parameter URL (mis. dari Kalkulator Jam Tidur di Beranda: diary.html?tidur=21:30&bangun=05:30#reminder)
    const params = new URLSearchParams(location.search);
    const pTidur = params.get('tidur');
    const pBangun = params.get('bangun');
    const saved = readLocal();
    if(pTidur && window.Sleepgen.parseHM(pTidur) != null) jt.value = pTidur;
    else if(saved.jam_tidur) jt.value = saved.jam_tidur;
    if(pBangun && window.Sleepgen.parseHM(pBangun) != null) jb.value = pBangun;
    else if(saved.jam_bangun) jb.value = saved.jam_bangun;

    // Tombol cepat hitung mundur dari jam bangun (8 / 8.5 / 9 jam)
    document.querySelectorAll('[data-target-hours]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const hrs = parseFloat(btn.dataset.targetHours);
        if(!jb.value || isNaN(hrs)) return;
        jt.value = window.Sleepgen.subMinutes(jb.value, Math.round(hrs * 60));
        updatePreview();
      });
    });

    jt.addEventListener('input', updatePreview);
    jb.addEventListener('input', updatePreview);
    jt.addEventListener('change', updatePreview);
    jb.addEventListener('change', updatePreview);

    // Muat dari Db (cloud / demo) bila belum ada di local
    async function syncFromDb(){
      if(!window.Db) return;
      try{
        const rows = await window.Db.list('reminders', 1);
        if(rows.length && rows[0].jam_tidur_target && rows[0].jam_bangun_target){
          const r = rows[0];
          if(!pTidur) jt.value = window.Sleepgen.fmtTime(r.jam_tidur_target);
          if(!pBangun) jb.value = window.Sleepgen.fmtTime(r.jam_bangun_target);
          if(!window.Db.isDemo()){
            writeLocal({ jam_tidur: jt.value, jam_bangun: jb.value });
          }
          updatePreview();
          showStatus();
        }
      }catch(e){ console.warn(e); }
    }

    if(btnIcs){
      btnIcs.addEventListener('click', ()=>{
        if(!jt.value || !jb.value){
          flash('Pilih target jam tidur dan jam bangun dulu ya.', true);
          return;
        }
        const ics = buildICS(jt.value, jb.value);
        const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'SLEEPGEN-Pengingat-Tidur.ics';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(()=> URL.revokeObjectURL(url), 1000);
        flash('✓ File kalender (.ics) terunduh! Buka file tersebut untuk memasang alarm harian di Google/Apple Calendar HP-mu.');
      });
    }

    if(btnIzin){
      if(!notifSupported){
        btnIzin.style.display = 'none';
      }else{
        btnIzin.addEventListener('click', async ()=>{
          try{
            const p = await Notification.requestPermission();
            if(p === 'granted') flash('✓ Notifikasi browser diizinkan (aktif saat halaman SLEEPGEN dibuka).');
            else if(p === 'denied') flash('Notifikasi diblokir browser. Gunakan tombol "Simpan ke Kalender HP (.ics)" agar tetap mendapat alarm.', true);
            else flash('Izin notifikasi belum dipilih.');
            showStatus();
          }catch(e){
            flash('Browser ini tidak mendukung notifikasi web. Gunakan tombol Kalender HP (.ics).', true);
          }
        });
      }
    }

    form.addEventListener('submit', async (e)=>{
      e.preventDefault();
      if(!jt.value || !jb.value){
        flash('Isi target jam tidur dan jam bangun dulu ya.', true);
        return;
      }
      const row = { jam_tidur: jt.value, jam_bangun: jb.value };
      if(!window.Db || !window.Db.isDemo()) writeLocal(row);
      try{
        if(window.Db){
          await window.Db.insert('reminders', { jam_tidur_target: jt.value, jam_bangun_target: jb.value });
        }
        showStatus();
        flash(`✓ Target jadwal disimpan (${jt.value} → ${jb.value}). Klik "Simpan ke Kalender HP (.ics)" agar alarm bunyi tiap hari!`);
      }catch(err){
        console.warn(err);
        flash('Target tersimpan di perangkat ini.', false);
      }
    });

    if(btnHapus){
      btnHapus.addEventListener('click', async ()=>{
        writeLocal(null);
        try{
          if(window.Db){
            await window.Db.insert('reminders', { jam_tidur_target: '', jam_bangun_target: '' });
          }
        }catch(e){ console.warn(e); }
        showStatus();
        flash('Target pengingat telah dihapus.');
      });
    }

    updatePreview();
    showStatus();
    await syncFromDb();
    document.addEventListener('supabase-ready', syncFromDb);

    // Pengecekan notifikasi browser opsional (hanya jika didukung & diizinkan — tanpa alert mengganggu)
    if(notifSupported){
      setInterval(()=>{
        if(Notification.permission !== 'granted') return;
        const s = readLocal();
        if(!s.jam_tidur) return;
        const now = new Date();
        const hm = String(now.getHours()).padStart(2,'0') + ':' + String(now.getMinutes()).padStart(2,'0');
        const windDown = window.Sleepgen.subMinutes(s.jam_tidur, 30);
        const key = 'sleepgen_notif_' + window.Sleepgen.todayStr(now) + '_' + hm;
        if(hm === windDown || hm === s.jam_tidur || hm === s.jam_bangun){
          try{
            if(localStorage.getItem(key)) return;
            localStorage.setItem(key, '1');
          }catch(e){}
          const msg = hm === s.jam_bangun
            ? 'Selamat pagi! Saatnya bangun di jam yang konsisten dan isi Sleep Diary.'
            : (hm === windDown
              ? `30 menit lagi jam tidur (${s.jam_tidur}). Mulai jauhkan gawai dan redupkan lampu.`
              : 'Waktunya tidur sekarang agar kamu mendapat 8–10 jam tidur berkualitas.');
          try{ new Notification('SLEEPGEN Pengingat Tidur', { body: msg }); }catch(e){}
        }
      }, 30000);
    }
  });
})();
