-- =====================================================================
-- SLEEPGEN Supabase schema v2.3 (aman dijalankan ulang / migrasi v1..v2.2)
-- Cara pakai: Supabase Dashboard > SQL Editor > New query > paste semua > Run
--
-- Model keamanan (tanpa login akun):
--   * SEMUA tabel TERKUNCI total untuk role anon/authenticated (RLS aktif, tanpa
--     policy terbuka, hak tabel dicabut). Publishable/anon key di JS tidak bisa
--     membaca/mengubah/menghapus tabel secara langsung.
--   * Browser siswa hanya boleh memanggil 3 fungsi milik anon_id sendiri:
--       sg_save(...)           -> simpan/perbarui data milik anon_id sendiri
--       sg_list(...)           -> baca data milik anon_id sendiri saja
--       sg_delete_my_data(...) -> hapus seluruh data milik anon_id sendiri
--   * Portal Guru/BK & Admin (guru.html) hanya memanggil 4 fungsi ber-kode-akses
--     (verifikasi hash bcrypt di server + proteksi brute-force 5x salah = kunci
--     15 menit + audit log, TANPA menyimpan nama siswa atau mengembalikan anon_id):
--       sg_guru_rekap(...)           -> rekap agregat per kode_siswa (viewer & admin)
--       sg_guru_detail(...)          -> riwayat tren 1 kode_siswa (viewer & admin)
--       sg_admin_delete_kode(...)    -> hapus data 1 kode_siswa (khusus admin)
--       sg_admin_manage_access(...)  -> kelola kode viewer & audit log (khusus admin)
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- TABEL DATA SISWA ----------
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
create index if not exists idx_screenings_kode on screenings(upper(trim(kode_siswa)), created_at desc)
  where kode_siswa is not null;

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
create index if not exists idx_diaries_kode on sleep_diaries(upper(trim(kode_siswa)), tanggal desc)
  where kode_siswa is not null;

create table if not exists challenges (
  id bigint generated always as identity primary key,
  anon_id text not null,
  kode_siswa text,
  hari_ke int not null check (hari_ke between 1 and 7),
  judul text,
  selesai boolean default true,
  created_at timestamptz default now()
);
create index if not exists idx_challenges_kode on challenges(upper(trim(kode_siswa)))
  where kode_siswa is not null;

create table if not exists reminders (
  id bigint generated always as identity primary key,
  anon_id text not null,
  kode_siswa text,
  jam_tidur_target text,
  jam_bangun_target text,
  created_at timestamptz default now()
);

-- ---------- TABEL AKSES GURU / ADMIN & AUDIT (v2.3) ----------
create table if not exists guru_access (
  id bigint generated always as identity primary key,
  label text not null,
  role text not null check (role in ('viewer','admin')),
  pin_hash text not null,
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists guru_auth_guard (
  id int primary key check (id = 1),
  failed_attempts int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
insert into guru_auth_guard(id, failed_attempts) values (1, 0) on conflict (id) do nothing;

create table if not exists guru_audit_log (
  id bigint generated always as identity primary key,
  access_label text not null,
  role text not null,
  action text not null,
  target text,
  created_at timestamptz not null default now()
);
create index if not exists idx_guru_audit_ts on guru_audit_log(created_at desc);

-- Migrasi idempoten v1/v2 -> v2.3: buang duplikat lalu pasang unique index
delete from screenings a using screenings b
  where a.anon_id = b.anon_id and a.created_at = b.created_at and a.id < b.id;
delete from challenges a using challenges b
  where a.anon_id = b.anon_id and a.hari_ke = b.hari_ke and a.id < b.id;
delete from reminders a using reminders b
  where a.anon_id = b.anon_id and a.id < b.id;

create unique index if not exists uq_screenings_anon_ts on screenings(anon_id, created_at);
create unique index if not exists uq_challenges_anon_hari on challenges(anon_id, hari_ke);
create unique index if not exists uq_reminders_anon on reminders(anon_id);

-- ---------- KUNCI SEMUA TABEL (RLS aktif, tanpa policy, revoke total) ----------
alter table screenings      enable row level security;
alter table sleep_diaries   enable row level security;
alter table challenges      enable row level security;
alter table reminders       enable row level security;
alter table guru_access     enable row level security;
alter table guru_auth_guard enable row level security;
alter table guru_audit_log  enable row level security;

drop policy if exists "open_all_prototype" on screenings;
drop policy if exists "open_all_prototype" on sleep_diaries;
drop policy if exists "open_all_prototype" on challenges;
drop policy if exists "open_all_prototype" on reminders;

revoke all on screenings, sleep_diaries, challenges, reminders,
  guru_access, guru_auth_guard, guru_audit_log
  from anon, authenticated;

-- =====================================================================
-- 1. FUNGSI SISWA: SIMPAN, BACA, HAPUS MILIK ANON_ID SENDIRI
-- =====================================================================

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

    foreach v_k in array array['c1','c2','c3','c4','c5','c6','c7'] loop
      if nullif(p_row->>v_k,'') is not null then
        v_c := (p_row->>v_k)::int;
        if v_c not between 0 and 3 then raise exception 'komponen % tidak valid', v_k; end if;
      end if;
    end loop;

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

-- =====================================================================
-- 2. FUNGSI PORTAL GURU / BK (VIEWER) & ADMIN (v2.3)
-- =====================================================================

-- Helper internal (TIDAK diberikan izin execute ke anon/authenticated)
create or replace function public._sg_verify_guru(p_pin text, p_require_admin boolean default false)
returns table(
  ok boolean,
  access_id bigint,
  access_label text,
  access_role text,
  err_msg text,
  locked_seconds int
)
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_clean text := trim(coalesce(p_pin, ''));
  v_active_count int;
  v_fail int;
  v_lock timestamptz;
  v_rem int;
  v_id bigint;
  v_label text;
  v_role text;
begin
  -- Pastikan minimal 1 kode akses sudah dibuat oleh pemilik
  select count(*) into v_active_count from guru_access where aktif = true;
  if v_active_count = 0 then
    return query select false, null::bigint, null::text, null::text,
      'Belum ada kode akses guru/admin yang aktif di database. Buat kode pertama di SQL Editor Supabase (lihat contoh di supabase/schema.sql).',
      0;
    return;
  end if;

  -- Kunci baris guard agar rate-limit akurat walau ada percobaan paralel
  insert into guru_auth_guard(id, failed_attempts) values (1, 0) on conflict (id) do nothing;
  select g.failed_attempts, g.locked_until into v_fail, v_lock
    from guru_auth_guard g where g.id = 1 for update;

  if v_lock is not null and v_lock > now() then
    v_rem := greatest(1, ceil(extract(epoch from (v_lock - now())))::int);
    return query select false, null::bigint, null::text, null::text,
      'Terlalu banyak percobaan kode salah. Akses dikunci sementara untuk keamanan.',
      v_rem;
    return;
  end if;

  if length(v_clean) >= 4 and length(v_clean) <= 80 then
    select a.id, a.label, a.role into v_id, v_label, v_role
      from guru_access a
      where a.aktif = true
        and a.pin_hash = crypt(v_clean, a.pin_hash)
      limit 1;
  end if;

  if v_id is null then
    v_fail := coalesce(v_fail, 0) + 1;
    if v_fail >= 5 then
      update guru_auth_guard
        set failed_attempts = v_fail,
            locked_until = now() + interval '15 minutes',
            updated_at = now()
        where id = 1;
      insert into guru_audit_log(access_label, role, action, target)
        values ('tidak_dikenal', 'none', 'terkunci_5x_salah', null);
      return query select false, null::bigint, null::text, null::text,
        'Kode akses salah 5 kali berturut-turut. Akses dikunci 15 menit.',
        900;
    else
      update guru_auth_guard
        set failed_attempts = v_fail, locked_until = null, updated_at = now()
        where id = 1;
      insert into guru_audit_log(access_label, role, action, target)
        values ('tidak_dikenal', 'none', 'login_gagal', 'percobaan_' || v_fail);
      return query select false, null::bigint, null::text, null::text,
        'Kode akses salah. Sisa percobaan sebelum terkunci sementara: ' || (5 - v_fail) || '.',
        0;
    end if;
    return;
  end if;

  -- Login valid: reset counter gagal
  update guru_auth_guard
    set failed_attempts = 0, locked_until = null, updated_at = now()
    where id = 1;

  if p_require_admin and v_role <> 'admin' then
    insert into guru_audit_log(access_label, role, action, target)
      values (v_label, v_role, 'akses_admin_ditolak', null);
    return query select false, v_id, v_label, v_role,
      'Aksi ini khusus peran Admin Pengelola.',
      0;
    return;
  end if;

  return query select true, v_id, v_label, v_role, null::text, 0;
end $$;

-- Rekap agregat per kode_siswa (Viewer & Admin) — TANPA nama & TANPA anon_id
create or replace function public.sg_guru_rekap(p_pin text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_auth record;
  v_siswa jsonb;
  v_summary jsonb;
  v_no_kode int := null;
begin
  select * into v_auth from public._sg_verify_guru(p_pin, false);
  if not v_auth.ok then
    return jsonb_build_object(
      'ok', false,
      'error', v_auth.err_msg,
      'locked_seconds', v_auth.locked_seconds
    );
  end if;

  insert into guru_audit_log(access_label, role, action, target)
    values (v_auth.access_label, v_auth.access_role, 'lihat_rekap', null);

  if v_auth.access_role = 'admin' then
    select
      (select count(*) from screenings    where nullif(trim(coalesce(kode_siswa,'')),'') is null) +
      (select count(*) from sleep_diaries where nullif(trim(coalesce(kode_siswa,'')),'') is null) +
      (select count(*) from challenges    where nullif(trim(coalesce(kode_siswa,'')),'') is null)
    into v_no_kode;
  end if;

  with codes as (
    select upper(trim(kode_siswa)) as k from screenings    where nullif(trim(coalesce(kode_siswa,'')),'') is not null
    union
    select upper(trim(kode_siswa)) as k from sleep_diaries where nullif(trim(coalesce(kode_siswa,'')),'') is not null
    union
    select upper(trim(kode_siswa)) as k from challenges    where nullif(trim(coalesce(kode_siswa,'')),'') is not null
  ),
  skr_ranked as (
    select
      upper(trim(kode_siswa)) as k,
      total_skor,
      kategori,
      created_at,
      row_number() over (partition by upper(trim(kode_siswa)) order by created_at desc, id desc) as rn
    from screenings
    where nullif(trim(coalesce(kode_siswa,'')),'') is not null
  ),
  skr_agg as (
    select
      k,
      max(total_skor) filter (where rn = 1) as psqi_terakhir,
      max(kategori)   filter (where rn = 1) as psqi_kategori,
      max(total_skor) filter (where rn = 2) as psqi_sebelumnya,
      max(created_at) filter (where rn = 1) as psqi_tanggal,
      count(*)::int as psqi_jumlah,
      (count(*) filter (where rn in (1,2) and kategori = 'Buruk') = 2) as psqi_buruk_2x
    from skr_ranked
    group by k
  ),
  diary_agg as (
    select
      upper(trim(kode_siswa)) as k,
      round((avg(durasi_menit) filter (where tanggal >= current_date - 6)) / 60.0, 1)  as rata_jam_7h,
      (count(*) filter (where tanggal >= current_date - 6))::int                      as n_diary_7h,
      round((avg(durasi_menit) filter (where tanggal >= current_date - 13)) / 60.0, 1) as rata_jam_14h,
      (count(*) filter (where tanggal >= current_date - 13))::int                     as n_diary_14h,
      count(*)::int as n_diary_total,
      max(created_at) as diary_terakhir
    from sleep_diaries
    where nullif(trim(coalesce(kode_siswa,'')),'') is not null
    group by upper(trim(kode_siswa))
  ),
  ch_agg as (
    select
      upper(trim(kode_siswa)) as k,
      (count(distinct hari_ke) filter (where selesai))::int as tantangan_selesai,
      max(created_at) as ch_terakhir
    from challenges
    where nullif(trim(coalesce(kode_siswa,'')),'') is not null
    group by upper(trim(kode_siswa))
  ),
  joined as (
    select
      c.k as kode_siswa,
      s.psqi_terakhir,
      s.psqi_kategori,
      s.psqi_sebelumnya,
      s.psqi_tanggal,
      coalesce(s.psqi_jumlah, 0) as psqi_jumlah,
      coalesce(s.psqi_buruk_2x, false) as psqi_buruk_2x,
      d.rata_jam_7h,
      coalesce(d.n_diary_7h, 0) as n_diary_7h,
      d.rata_jam_14h,
      coalesce(d.n_diary_14h, 0) as n_diary_14h,
      coalesce(d.n_diary_total, 0) as n_diary_total,
      coalesce(ch.tantangan_selesai, 0) as tantangan_selesai,
      (
        coalesce(s.psqi_buruk_2x, false)
        or (coalesce(d.rata_jam_14h, d.rata_jam_7h) is not null and coalesce(d.rata_jam_14h, d.rata_jam_7h) < 7.0)
      ) as perlu_perhatian,
      array_remove(array[
        case when coalesce(s.psqi_buruk_2x, false) then 'PSQI Buruk 2x beruntun' end,
        case when coalesce(d.rata_jam_14h, d.rata_jam_7h) is not null
              and coalesce(d.rata_jam_14h, d.rata_jam_7h) < 7.0 then 'Rata-rata tidur < 7 jam' end
      ], null) as alasan_perhatian,
      greatest(s.psqi_tanggal, d.diary_terakhir, ch.ch_terakhir) as aktivitas_terakhir
    from codes c
    left join skr_agg s    on s.k = c.k
    left join diary_agg d  on d.k = c.k
    left join ch_agg ch    on ch.k = c.k
  )
  select
    coalesce(
      jsonb_agg(
        to_jsonb(j)
        order by j.perlu_perhatian desc, j.psqi_terakhir desc nulls last, j.kode_siswa asc
      ),
      '[]'::jsonb
    ),
    jsonb_build_object(
      'total_siswa', count(*)::int,
      'perlu_perhatian', (count(*) filter (where j.perlu_perhatian))::int,
      'psqi_buruk_terakhir', (count(*) filter (where j.psqi_kategori = 'Buruk'))::int,
      'rata_jam_sekolah', round(avg(coalesce(j.rata_jam_14h, j.rata_jam_7h)), 1),
      'tanpa_kode_rows', v_no_kode
    )
  into v_siswa, v_summary
  from joined j;

  return jsonb_build_object(
    'ok', true,
    'role', v_auth.access_role,
    'label', v_auth.access_label,
    'generated_at', now(),
    'summary', v_summary,
    'siswa', v_siswa
  );
end $$;

-- Detail riwayat tidur 1 kode_siswa untuk konseling BK/UKS (tanpa nama & tanpa anon_id)
create or replace function public.sg_guru_detail(p_pin text, p_kode text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_auth record;
  v_kode text := upper(trim(coalesce(p_kode, '')));
  v_skr jsonb;
  v_diary jsonb;
  v_ch jsonb;
begin
  select * into v_auth from public._sg_verify_guru(p_pin, false);
  if not v_auth.ok then
    return jsonb_build_object('ok', false, 'error', v_auth.err_msg, 'locked_seconds', v_auth.locked_seconds);
  end if;
  if length(v_kode) < 1 or length(v_kode) > 40 then
    return jsonb_build_object('ok', false, 'error', 'Kode siswa tidak valid.');
  end if;

  insert into guru_audit_log(access_label, role, action, target)
    values (v_auth.access_label, v_auth.access_role, 'lihat_detail', v_kode);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb) into v_skr from (
    select total_skor, kategori, c1, c2, c3, c4, c5, c6, c7, created_at
    from screenings
    where upper(trim(coalesce(kode_siswa,''))) = v_kode
    order by created_at desc
    limit 10
  ) t;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.tanggal desc), '[]'::jsonb) into v_diary from (
    select tanggal, jam_tidur, jam_bangun, durasi_menit, kualitas, kebiasaan
    from sleep_diaries
    where upper(trim(coalesce(kode_siswa,''))) = v_kode
    order by tanggal desc
    limit 14
  ) t;

  select coalesce(jsonb_agg(hari_ke order by hari_ke asc), '[]'::jsonb) into v_ch from (
    select distinct hari_ke
    from challenges
    where upper(trim(coalesce(kode_siswa,''))) = v_kode and selesai = true
  ) t;

  return jsonb_build_object(
    'ok', true,
    'kode_siswa', v_kode,
    'screenings', v_skr,
    'diaries', v_diary,
    'challenges', v_ch
  );
end $$;

-- Hapus data 1 kode_siswa (KHUSUS ADMIN — tercatat di audit log)
create or replace function public.sg_admin_delete_kode(p_pin text, p_kode text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_auth record;
  v_kode text := upper(trim(coalesce(p_kode, '')));
  n_skr int := 0;
  n_diary int := 0;
  n_ch int := 0;
  n_rem int := 0;
begin
  select * into v_auth from public._sg_verify_guru(p_pin, true);
  if not v_auth.ok then
    return jsonb_build_object('ok', false, 'error', v_auth.err_msg, 'locked_seconds', v_auth.locked_seconds);
  end if;
  if length(v_kode) < 2 or length(v_kode) > 40 then
    return jsonb_build_object('ok', false, 'error', 'Kode siswa minimal 2 karakter.');
  end if;

  delete from screenings    where upper(trim(coalesce(kode_siswa,''))) = v_kode;
  get diagnostics n_skr = row_count;
  delete from sleep_diaries where upper(trim(coalesce(kode_siswa,''))) = v_kode;
  get diagnostics n_diary = row_count;
  delete from challenges    where upper(trim(coalesce(kode_siswa,''))) = v_kode;
  get diagnostics n_ch = row_count;
  delete from reminders     where upper(trim(coalesce(kode_siswa,''))) = v_kode;
  get diagnostics n_rem = row_count;

  insert into guru_audit_log(access_label, role, action, target)
    values (v_auth.access_label, v_auth.access_role, 'hapus_kode',
            v_kode || ' (' || (n_skr + n_diary + n_ch + n_rem) || ' baris)');

  return jsonb_build_object(
    'ok', true,
    'kode_siswa', v_kode,
    'deleted', jsonb_build_object(
      'screenings', n_skr,
      'sleep_diaries', n_diary,
      'challenges', n_ch,
      'reminders', n_rem
    )
  );
end $$;

-- Kelola kode akses Viewer & baca audit log (KHUSUS ADMIN)
create or replace function public.sg_admin_manage_access(
  p_pin text,
  p_action text,
  p_label text default null,
  p_new_pin text default null,
  p_target_id bigint default null
)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_auth record;
  v_label text := left(trim(coalesce(p_label, '')), 60);
  v_new text := trim(coalesce(p_new_pin, ''));
  v_target_label text;
  v_new_state boolean;
  v_list jsonb;
  v_logs jsonb;
begin
  select * into v_auth from public._sg_verify_guru(p_pin, true);
  if not v_auth.ok then
    return jsonb_build_object('ok', false, 'error', v_auth.err_msg, 'locked_seconds', v_auth.locked_seconds);
  end if;

  if p_action = 'create_viewer' then
    if length(v_label) < 2 then
      return jsonb_build_object('ok', false, 'error', 'Label kode guru minimal 2 karakter.');
    end if;
    if length(v_new) < 8 or length(v_new) > 64 then
      return jsonb_build_object('ok', false, 'error', 'Kode akses guru minimal 8 karakter (disarankan huruf + angka, misal BK-SMK4-26).');
    end if;
    insert into guru_access(label, role, pin_hash, aktif)
      values (v_label, 'viewer', crypt(v_new, gen_salt('bf', 10)), true);
    insert into guru_audit_log(access_label, role, action, target)
      values (v_auth.access_label, v_auth.access_role, 'buat_kode_viewer', v_label);

  elsif p_action = 'toggle_viewer' then
    if p_target_id is null then
      return jsonb_build_object('ok', false, 'error', 'ID kode akses tidak valid.');
    end if;
    update guru_access
      set aktif = not aktif
      where id = p_target_id and role = 'viewer'
      returning label, aktif into v_target_label, v_new_state;
    if v_target_label is null then
      return jsonb_build_object('ok', false, 'error', 'Hanya kode peran Viewer yang dapat diubah dari web.');
    end if;
    insert into guru_audit_log(access_label, role, action, target)
      values (v_auth.access_label, v_auth.access_role,
              case when v_new_state then 'aktifkan_viewer' else 'nonaktifkan_viewer' end,
              v_target_label);

  elsif p_action <> 'list' then
    return jsonb_build_object('ok', false, 'error', 'Aksi tidak dikenal.');
  end if;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.role asc, t.aktif desc, t.created_at desc), '[]'::jsonb)
    into v_list
    from (select id, label, role, aktif, created_at from guru_access) t;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
    into v_logs
    from (select id, access_label, role, action, target, created_at from guru_audit_log order by created_at desc limit 30) t;

  return jsonb_build_object(
    'ok', true,
    'access_list', v_list,
    'audit_log', v_logs
  );
end $$;

-- ---------- HAK EKSEKUSI FUNGSI ----------
revoke all on function public._sg_verify_guru(text, boolean) from public, anon, authenticated;

revoke all on function public.sg_save(text,text,text,jsonb) from public;
revoke all on function public.sg_list(text,text,int) from public;
revoke all on function public.sg_delete_my_data(text) from public;
revoke all on function public.sg_guru_rekap(text) from public;
revoke all on function public.sg_guru_detail(text,text) from public;
revoke all on function public.sg_admin_delete_kode(text,text) from public;
revoke all on function public.sg_admin_manage_access(text,text,text,text,bigint) from public;

grant execute on function public.sg_save(text,text,text,jsonb) to anon, authenticated;
grant execute on function public.sg_list(text,text,int) to anon, authenticated;
grant execute on function public.sg_delete_my_data(text) to anon, authenticated;
grant execute on function public.sg_guru_rekap(text) to anon, authenticated;
grant execute on function public.sg_guru_detail(text,text) to anon, authenticated;
grant execute on function public.sg_admin_delete_kode(text,text) to anon, authenticated;
grant execute on function public.sg_admin_manage_access(text,text,text,text,bigint) to anon, authenticated;

-- =====================================================================
-- 3. PANDUAN BUAT / ROTASI KODE AKSES PERTAMA (jalankan terpisah di SQL Editor)
--    Ganti teks kode di bawah dengan kode rahasia pilihan Anda (min. 8 karakter)!
-- =====================================================================
-- -- Buat 1 kode Admin (pegang sendiri / koordinator):
-- insert into guru_access(label, role, pin_hash)
-- values ('Admin Utama SLEEPGEN', 'admin', extensions.crypt('GANTI-KODE-ADMIN-2026', extensions.gen_salt('bf', 10)));
--
-- -- Buat 1 kode Guru BK / UKS (Viewer read-only — bisa juga dibuat dari web oleh Admin):
-- insert into guru_access(label, role, pin_hash)
-- values ('Guru BK Semester 1', 'viewer', extensions.crypt('BK-SEKOLAH-2026', extensions.gen_salt('bf', 10)));
--
-- -- Nonaktifkan kode lama jika ingin rotasi lewat SQL:
-- -- update guru_access set aktif = false where label = 'Guru BK Semester 1';
--
-- -- Reset kunci sementara (bila 5x salah saat uji coba):
-- -- update guru_auth_guard set failed_attempts = 0, locked_until = null where id = 1;

-- =====================================================================
-- VERIFIKASI OTOMATIS: hasil Run harus menampilkan 7 fungsi RPC aktif.
-- =====================================================================
select proname as fungsi_rpc_aktif from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and proname in (
    'sg_save','sg_list','sg_delete_my_data',
    'sg_guru_rekap','sg_guru_detail',
    'sg_admin_delete_kode','sg_admin_manage_access'
  )
order by 1;
