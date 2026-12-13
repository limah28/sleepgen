// Reminder tidur via browser Notification + localStorage (+ simpan ke DB)
document.addEventListener('DOMContentLoaded', ()=>{
  const f = document.getElementById('reminderForm');
  if(!f) return;
  const status = document.getElementById('reminderStatus');
  const jt = document.getElementById('r_jam_tidur');
  const jb = document.getElementById('r_jam_bangun');
  const saved = JSON.parse(localStorage.getItem('sleepgen_reminder')||'{}');
  if(saved.jam_tidur) jt.value = saved.jam_tidur;
  if(saved.jam_bangun) jb.value = saved.jam_bangun;
  function showStatus(){
    const s = JSON.parse(localStorage.getItem('sleepgen_reminder')||'{}');
    if(status) status.textContent = s.jam_tidur ? `Aktif: tidur ${s.jam_tidur}, bangun ${s.jam_bangun}. Notifikasi muncul bila halaman terbuka + izin diberikan.` : 'Belum ada pengingat aktif.';
  }
  showStatus();
  document.getElementById('btnIzin').addEventListener('click', async ()=>{
    const p = await Notification.requestPermission();
    alert('Izin notifikasi: '+p);
  });
  f.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const row = {jam_tidur: jt.value, jam_bangun: jb.value};
    localStorage.setItem('sleepgen_reminder', JSON.stringify(row));
    await window.Db.insert('reminders', {jam_tidur_target: jt.value, jam_bangun_target: jb.value});
    showStatus();
    alert('Pengingat disimpan!');
  });
  document.getElementById('btnHapusReminder').addEventListener('click', ()=>{
    localStorage.removeItem('sleepgen_reminder');
    showStatus();
  });
  // cek tiap 30 detik
  setInterval(()=>{
    const s = JSON.parse(localStorage.getItem('sleepgen_reminder')||'{}');
    if(!s.jam_tidur) return;
    const now = new Date();
    const hm = String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
    const key = 'sleepgen_notif_'+now.toISOString().slice(0,10)+'_'+hm;
    if(hm===s.jam_tidur || hm===s.jam_bangun){
      if(localStorage.getItem(key)) return;
      localStorage.setItem(key,'1');
      const isTidur = hm===s.jam_tidur;
      const msg = isTidur ? 'Waktunya bersiap tidur. Jauhkan gawai, redupkan lampu.' : 'Selamat pagi! Saatnya bangun di jam yang konsisten.';
      if(Notification.permission==='granted') new Notification('SLEEPGEN Reminder', {body: msg});
      else alert(msg);
    }
  }, 30000);
});
