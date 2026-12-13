-- =====================================================================
-- SLEEPGEN Supabase schema v2.1 (aman dijalankan ulang / migrasi dari v1/v2)
-- Cara pakai: Supabase Dashboard > SQL Editor > New query > paste semua > Run
--
-- Model keamanan (tanpa login):
--   * Tabel TERKUNCI total untuk role anon/authenticated (RLS aktif, tanpa policy,
--     hak akses tabel dicabut). Kunci "publishable/anon" yang terlihat di JS tidak
--     bisa membaca/mengubah/menghapus tabel secara langsung.
--   * Browser hanya boleh memanggil 3 fungsi aman (SECURITY DEFINER):
--       sg_save(...)           -> simpan/perbarui data MILIK anon_id sendiri
--       sg_list(...)           -> baca data MILIK anon_id sendiri saja
--       sg_delete_my_data(...) -> hapus seluruh data MILIK anon_id sendiri
--     anon_id = UUID acak di perangkat siswa (tidak bisa ditebak) -> bertindak
--     seperti token milik perangkat tersebut. Siswa lain tidak bisa melihat datanya.
--   * Guru BK / peneliti membaca rekap lewat Dashboard Supabase (role postgres)
--     menggunakan query di bagian paling bawah file ini. Tidak ada akses publik.
-- =====================================================================

create table if not exists screenings (
  id bigint generated always as identity primary key,
  anon_id text not null,
  kode_siswa text,
  total_skor int not null,
  kategori text not null check (kategori in ('Baik','Buruk')),
  c1 int, c2 int, c3 int, c4 int, c5 int, c6 int, c7 int,
  jawaban jsonb,
  created_at timestamptz default now()
);
create index if not exists idx_screenings_anon on screenings(anon_id, created_at desc);

create table if not exists sleep_diaries (
  id bigint generated always as identity primary key,
  anon_id text not null,
  kode_siswa text,
  tanggal date not null,
  jam_tidur text not null,
  jam_bangun text not null,
  durasi_menit int,
  kualitas text,
  kebiasaan text,
  catatan text,
  created_at timestamptz default now(),
  unique(anon_id, tanggal)
);
create index if not exists idx_diaries_anon on sleep_diaries(anon_id, tanggal desc);

create table if not exists challenges (
  id bigint generated always as identity primary key,
  anon_id text not null,
  kode_siswa text,
  hari_ke int not null check (hari_ke between 1 and 7),
  judul text,
  selesai boolean default true,
  created_at timestamptz default now()
);

create table if not exists reminders (
  id bigint generated always as identity primary key,
  anon_id text not null,
  kode_siswa text,
  jam_tidur_target text,
  jam_bangun_target text,
  created_at timestamptz default now()
);

-- Migrasi idempoten v1/v2 -> v2.1: buang duplikat lalu pasang unique index
delete from screenings a using screenings b
  where a.anon_id = b.anon_id and a.created_at = b.created_at and a.id < b.id;
delete from challenges a using challenges b
  where a.anon_id = b.anon_id and a.hari_ke = b.hari_ke and a.id < b.id;
delete from reminders a using reminders b
  where a.anon_id = b.anon_id and a.id < b.id;

create unique index if not exists uq_screenings_anon_ts on screenings(anon_id, created_at);
create unique index if not exists uq_challenges_anon_hari on challenges(anon_id, hari_ke);
create unique index if not exists uq_reminders_anon on reminders(anon_id);

-- ---------- KUNCI TABEL ----------
alter table screenings    enable row level security;
alter table sleep_diaries enable row level security;
alter table challenges    enable row level security;
alter table reminders     enable row level security;

drop policy if exists "open_all_prototype" on screenings;
drop policy if exists "open_all_prototype" on sleep_diaries;
drop policy if exists "open_all_prototype" on challenges;
drop policy if exists "open_all_prototype" on reminders;

revoke all on screenings, sleep_diaries, challenges, reminders from anon, authenticated;

-- ---------- FUNGSI SIMPAN (tervalidasi ketat) ----------
create or replace function public.sg_save(p_table text, p_anon_id text, p_kode text, p_row jsonb)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_kode text := nullif(left(trim(coalesce(p_kode,'')), 40), '');
  v_n int;
  v_skor int;
  v_tgl date;
  v_dur int;
  v_hari int;
  v_ts timestamptz;
  v_c int;
  v_k text;
  v_jt text;
  v_jb text;
begin
  if p_anon_id is null or p_anon_id !~ '^[A-Za-z0-9-]{8,64}$' then
    raise exception 'anon_id tidak valid';
  end if;
  if p_row is null or jsonb_typeof(p_row) <> 'object' or length(p_row::text) > 8000 then
    raise exception 'data tidak valid';
  end if;

  if p_table = 'screenings' then
    select count(*) into v_n from screenings where anon_id = p_anon_id;
    if v_n >= 200 then raise exception 'batas data tercapai'; end if;

    if nullif(p_row->>'total_skor','') is null then raise exception 'skor wajib diisi'; end if;
    v_skor := (p_row->>'total_skor')::int;
    if v_skor not between 0 and 21 then raise exception 'skor tidak valid'; end if;
    if coalesce(p_row->>'kategori','') not in ('Baik','Buruk') then raise exception 'kategori tidak valid'; end if;

    -- Validasi setiap komponen C1..C7 berada di rentang 0..3
    foreach v_k in array array['c1','c2','c3','c4','c5','c6','c7'] loop
      if nullif(p_row->>v_k,'') is not null then
        v_c := (p_row->>v_k)::int;
        if v_c not between 0 and 3 then raise exception 'komponen % tidak valid', v_k; end if;
      end if;
    end loop;

    -- Pertahankan waktu lokal klien (aman untuk sinkronisasi offline & idempoten)
    begin
      v_ts := nullif(p_row->>'created_at','')::timestamptz;
    exception when others then
      v_ts := null;
    end;
    if v_ts is null or v_ts < now() - interval '400 days' or v_ts > now() + interval '1 day' then
      v_ts := now();
    end if;

    insert into screenings(anon_id, kode_siswa, total_skor, kategori, c1,c2,c3,c4,c5,c6,c7, jawaban, created_at)
    values (
      p_anon_id, v_kode, v_skor, p_row->>'kategori',
      nullif(p_row->>'c1','')::int, nullif(p_row->>'c2','')::int, nullif(p_row->>'c3','')::int,
      nullif(p_row->>'c4','')::int, nullif(p_row->>'c5','')::int, nullif(p_row->>'c6','')::int,
      nullif(p_row->>'c7','')::int, p_row->'jawaban', v_ts
    )
    on conflict (anon_id, created_at) do nothing;

  elsif p_table = 'sleep_diaries' then
    if nullif(p_row->>'tanggal','') is null then raise exception 'tanggal wajib diisi'; end if;
    v_tgl := (p_row->>'tanggal')::date;
    if v_tgl not between current_date - 400 and current_date + 1 then
      raise exception 'tanggal tidak valid';
    end if;

    v_jt := coalesce(p_row->>'jam_tidur','');
    v_jb := coalesce(p_row->>'jam_bangun','');
    if v_jt !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    or v_jb !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'format jam tidak valid';
    end if;

    if nullif(p_row->>'durasi_menit','') is null then raise exception 'durasi wajib diisi'; end if;
    v_dur := (p_row->>'durasi_menit')::int;
    if v_dur not between 1 and 1440 then raise exception 'durasi tidak valid'; end if;

    select count(*) into v_n from sleep_diaries where anon_id = p_anon_id and tanggal <> v_tgl;
    if v_n >= 800 then raise exception 'batas data tercapai'; end if;

    insert into sleep_diaries(anon_id, kode_siswa, tanggal, jam_tidur, jam_bangun, durasi_menit, kualitas, kebiasaan, catatan)
    values (
      p_anon_id, v_kode, v_tgl, v_jt, v_jb, v_dur,
      left(coalesce(p_row->>'kualitas',''), 30),
      left(coalesce(p_row->>'kebiasaan',''), 300),
      left(coalesce(p_row->>'catatan',''), 1000)
    )
    on conflict (anon_id, tanggal) do update set
      kode_siswa = excluded.kode_siswa, jam_tidur = excluded.jam_tidur, jam_bangun = excluded.jam_bangun,
      durasi_menit = excluded.durasi_menit, kualitas = excluded.kualitas,
      kebiasaan = excluded.kebiasaan, catatan = excluded.catatan;

  elsif p_table = 'challenges' then
    if nullif(p_row->>'hari_ke','') is null then raise exception 'hari wajib diisi'; end if;
    v_hari := (p_row->>'hari_ke')::int;
    if v_hari not between 1 and 7 then raise exception 'hari tidak valid'; end if;

    insert into challenges(anon_id, kode_siswa, hari_ke, judul, selesai)
    values (
      p_anon_id, v_kode, v_hari,
      left(coalesce(p_row->>'judul',''), 120),
      coalesce((p_row->>'selesai')::boolean, true)
    )
    on conflict (anon_id, hari_ke) do update set
      selesai = excluded.selesai, judul = excluded.judul,
      kode_siswa = excluded.kode_siswa, created_at = now();

  elsif p_table = 'reminders' then
    v_jt := nullif(trim(coalesce(p_row->>'jam_tidur_target','')), '');
    v_jb := nullif(trim(coalesce(p_row->>'jam_bangun_target','')), '');
    -- Jika dikosongkan / dihapus pengguna, hapus baris pengingatnya
    if v_jt is null and v_jb is null then
      delete from reminders where anon_id = p_anon_id;
      return true;
    end if;
    if coalesce(v_jt,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    or coalesce(v_jb,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'format jam tidak valid';
    end if;
    insert into reminders(anon_id, kode_siswa, jam_tidur_target, jam_bangun_target)
    values (p_anon_id, v_kode, v_jt, v_jb)
    on conflict (anon_id) do update set
      jam_tidur_target = excluded.jam_tidur_target, jam_bangun_target = excluded.jam_bangun_target,
      kode_siswa = excluded.kode_siswa, created_at = now();

  else
    raise exception 'tabel tidak dikenal';
  end if;
  return true;
end $$;

-- ---------- FUNGSI BACA (hanya milik anon_id sendiri) ----------
create or replace function public.sg_list(p_table text, p_anon_id text, p_limit int default 100)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_lim int := least(greatest(coalesce(p_limit, 100), 1), 500);
  v_out jsonb;
begin
  if p_anon_id is null or p_anon_id !~ '^[A-Za-z0-9-]{8,64}$' then
    raise exception 'anon_id tidak valid';
  end if;

  if p_table = 'screenings' then
    select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb) into v_out from
      (select * from screenings where anon_id = p_anon_id order by created_at desc limit v_lim) t;
  elsif p_table = 'sleep_diaries' then
    select coalesce(jsonb_agg(to_jsonb(t) order by t.tanggal desc), '[]'::jsonb) into v_out from
      (select * from sleep_diaries where anon_id = p_anon_id order by tanggal desc limit v_lim) t;
  elsif p_table = 'challenges' then
    select coalesce(jsonb_agg(to_jsonb(t) order by t.hari_ke asc), '[]'::jsonb) into v_out from
      (select * from challenges where anon_id = p_anon_id order by hari_ke asc limit v_lim) t;
  elsif p_table = 'reminders' then
    select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb) into v_out from
      (select * from reminders where anon_id = p_anon_id order by created_at desc limit 1) t;
  else
    raise exception 'tabel tidak dikenal';
  end if;
  return v_out;
end $$;

-- ---------- FUNGSI HAPUS DATA MILIK SENDIRI (Privasi) ----------
create or replace function public.sg_delete_my_data(p_anon_id text)
returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  if p_anon_id is null or p_anon_id !~ '^[A-Za-z0-9-]{8,64}$' then
    raise exception 'anon_id tidak valid';
  end if;
  delete from screenings    where anon_id = p_anon_id;
  delete from sleep_diaries where anon_id = p_anon_id;
  delete from challenges    where anon_id = p_anon_id;
  delete from reminders     where anon_id = p_anon_id;
  return true;
end $$;

revoke all on function public.sg_save(text,text,text,jsonb) from public;
revoke all on function public.sg_list(text,text,int) from public;
revoke all on function public.sg_delete_my_data(text) from public;
grant execute on function public.sg_save(text,text,text,jsonb) to anon, authenticated;
grant execute on function public.sg_list(text,text,int) to anon, authenticated;
grant execute on function public.sg_delete_my_data(text) to anon, authenticated;

-- =====================================================================
-- QUERY REKAP UNTUK GURU BK / PENELITI (jalankan di SQL Editor, role postgres)
-- =====================================================================
-- 1. Skrining terbaru per siswa (pakai kode_siswa, tanpa nama):
--   select distinct on (coalesce(kode_siswa, anon_id))
--          coalesce(kode_siswa, anon_id) as siswa, total_skor, kategori, created_at
--   from screenings order by coalesce(kode_siswa, anon_id), created_at desc;
--
-- 2. Rata-rata durasi tidur 14 hari terakhir per siswa:
--   select coalesce(kode_siswa, anon_id) as siswa,
--          round(avg(durasi_menit)/60.0, 1) as rata_jam, count(*) as n_catatan
--   from sleep_diaries where tanggal >= current_date - 14 group by 1 order by 2;
--
-- 3. Progres Tantangan 7 Hari per siswa:
--   select coalesce(kode_siswa, anon_id) as siswa,
--          count(*) filter (where selesai) as misi_selesai
--   from challenges group by 1 order by 2 desc;

-- =====================================================================
-- VERIFIKASI OTOMATIS: hasil Run harus menampilkan 3 baris fungsi di bawah.
-- Jika yang muncul 0 rows, berarti script di atas gagal di tengah jalan
-- (cek pesan error merah) atau yang di-paste bukan file v2.1 ini.
-- =====================================================================
select proname as fungsi_rpc_aktif from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
and proname in ('sg_save','sg_list','sg_delete_my_data')
order by 1;
