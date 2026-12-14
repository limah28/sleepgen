-- =====================================================================
-- SLEEPGEN v2 Pro — Upgrade Aditif Supabase v2.4 (100% kompatibel v1 & v2.3)
-- Prasyarat: jalankan supabase/schema.sql v2.3 terlebih dahulu (jika belum).
--
-- Yang ditambahkan oleh patch ini (TANPA merusak v1):
--   1. Tabel `guru_sessions` (RLS terkunci): token sesi acak berumur 30 menit
--      (hanya hash SHA-256 yang disimpan di server; PIN tidak pernah disimpan
--      di browser; refresh halaman tidak memutus sesi guru).
--   2. Proteksi brute-force progresif (anti-DoS tidak sengaja):
--      5x salah -> kunci 60 detik, 10x -> 5 menit, 15x+ -> 15 menit.
--   3. `_sg_verify_guru` diperluas agar menerima EITHER token sesi (`sg_sess_...`)
--      MAUPUN PIN asli — sehingga v1 dan v2 sama-sama berjalan mulus!
--   4. 2 RPC baru: `sg_guru_login(p_pin)` & `sg_guru_logout(p_token)`.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create table if not exists guru_sessions (
  token_hash text primary key,
  access_id bigint not null references guru_access(id) on delete cascade,
  access_label text not null,
  access_role text not null check (access_role in ('viewer','admin')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_guru_sessions_exp on guru_sessions(expires_at);

alter table guru_sessions enable row level security;
revoke all on guru_sessions from anon, authenticated;

-- Perluas helper internal agar mendukung token sesi (v2 Pro) sekaligus PIN (v1/v2.3)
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
  v_hash text;
  v_active_count int;
  v_fail int;
  v_lock timestamptz;
  v_rem int;
  v_lock_sec int;
  v_id bigint;
  v_label text;
  v_role text;
begin
  -- Jalur 1: Verifikasi token sesi berumur 30 menit (dipakai v2 Pro)
  if left(v_clean, 8) = 'sg_sess_' and length(v_clean) between 32 and 120 then
    v_hash := encode(digest(v_clean, 'sha256'), 'hex');
    delete from guru_sessions where expires_at < now();

    select s.access_id, a.label, a.role
      into v_id, v_label, v_role
      from guru_sessions s
      join guru_access a on a.id = s.access_id
      where s.token_hash = v_hash
        and s.expires_at > now()
        and a.aktif = true
      limit 1;

    if v_id is null then
      return query select false, null::bigint, null::text, null::text,
        'Sesi telah berakhir atau dinonaktifkan. Silakan masukkan kode akses kembali.',
        0;
      return;
    end if;

    -- Perpanjang masa aktif sesi 30 menit (sliding session)
    update guru_sessions set expires_at = now() + interval '30 minutes' where token_hash = v_hash;

    if p_require_admin and v_role <> 'admin' then
      insert into guru_audit_log(access_label, role, action, target)
        values (v_label, v_role, 'akses_admin_ditolak', null);
      return query select false, v_id, v_label, v_role,
        'Aksi ini khusus peran Admin Pengelola.',
        0;
      return;
    end if;

    return query select true, v_id, v_label, v_role, null::text, 0;
    return;
  end if;

  -- Jalur 2: Verifikasi kode akses (PIN) dengan bcrypt + backoff progresif
  select count(*) into v_active_count from guru_access where aktif = true;
  if v_active_count = 0 then
    return query select false, null::bigint, null::text, null::text,
      'Belum ada kode akses guru/admin yang aktif di database.',
      0;
    return;
  end if;

  insert into guru_auth_guard(id, failed_attempts) values (1, 0) on conflict (id) do nothing;
  select g.failed_attempts, g.locked_until into v_fail, v_lock
    from guru_auth_guard g where g.id = 1 for update;

  if v_lock is not null and v_lock > now() then
    v_rem := greatest(1, ceil(extract(epoch from (v_lock - now())))::int);
    return query select false, null::bigint, null::text, null::text,
      'Terlalu banyak percobaan kode salah. Mohon tunggu sebentar sebelum mencoba lagi.',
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
    if v_fail >= 15 then
      v_lock_sec := 900;  -- 15 menit
    elsif v_fail >= 10 then
      v_lock_sec := 300;  -- 5 menit
    elsif v_fail >= 5 then
      v_lock_sec := 60;   -- 60 detik (mencegah DoS panjang bila siswa iseng)
    else
      v_lock_sec := 0;
    end if;

    if v_lock_sec > 0 then
      update guru_auth_guard
        set failed_attempts = v_fail,
            locked_until = now() + make_interval(secs => v_lock_sec),
            updated_at = now()
        where id = 1;
      insert into guru_audit_log(access_label, role, action, target)
        values ('tidak_dikenal', 'none', 'terkunci_sementara', v_lock_sec || 's (percobaan_' || v_fail || ')');
      return query select false, null::bigint, null::text, null::text,
        'Terlalu banyak percobaan kode salah. Tunggu sejenak lalu coba lagi.',
        v_lock_sec;
    else
      update guru_auth_guard
        set failed_attempts = v_fail, locked_until = null, updated_at = now()
        where id = 1;
      insert into guru_audit_log(access_label, role, action, target)
        values ('tidak_dikenal', 'none', 'login_gagal', 'percobaan_' || v_fail);
      return query select false, null::bigint, null::text, null::text,
        'Kode akses tidak cocok. Periksa kembali huruf besar/kecil atau hubungi admin sekolah.',
        0;
    end if;
    return;
  end if;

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

-- Login: tukar PIN menjadi token sesi acak berumur 30 menit
create or replace function public.sg_guru_login(p_pin text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_auth record;
  v_token text;
  v_hash text;
  v_exp timestamptz := now() + interval '30 minutes';
begin
  select * into v_auth from public._sg_verify_guru(p_pin, false);
  if not v_auth.ok then
    return jsonb_build_object(
      'ok', false,
      'error', v_auth.err_msg,
      'locked_seconds', v_auth.locked_seconds
    );
  end if;

  delete from guru_sessions where expires_at < now();
  v_token := 'sg_sess_' || encode(gen_random_bytes(24), 'hex');
  v_hash := encode(digest(v_token, 'sha256'), 'hex');

  insert into guru_sessions(token_hash, access_id, access_label, access_role, expires_at)
    values (v_hash, v_auth.access_id, v_auth.access_label, v_auth.access_role, v_exp);

  insert into guru_audit_log(access_label, role, action, target)
    values (v_auth.access_label, v_auth.access_role, 'login_sukses', null);

  return jsonb_build_object(
    'ok', true,
    'token', v_token,
    'role', v_auth.access_role,
    'label', v_auth.access_label,
    'expires_at', v_exp
  );
end $$;

-- Logout: cabut token sesi segera di server
create or replace function public.sg_guru_logout(p_token text)
returns boolean
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_clean text := trim(coalesce(p_token, ''));
  v_hash text;
begin
  if left(v_clean, 8) = 'sg_sess_' then
    v_hash := encode(digest(v_clean, 'sha256'), 'hex');
    delete from guru_sessions where token_hash = v_hash;
  end if;
  return true;
end $$;

revoke all on function public._sg_verify_guru(text, boolean) from public, anon, authenticated;
revoke all on function public.sg_guru_login(text) from public;
revoke all on function public.sg_guru_logout(text) from public;
grant execute on function public.sg_guru_login(text) to anon, authenticated;
grant execute on function public.sg_guru_logout(text) to anon, authenticated;

-- Verifikasi otomatis v2.4 (harus tampil 9 fungsi RPC aktif)
select proname as fungsi_rpc_aktif from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and proname in (
    'sg_save','sg_list','sg_delete_my_data',
    'sg_guru_rekap','sg_guru_detail',
    'sg_admin_delete_kode','sg_admin_manage_access',
    'sg_guru_login','sg_guru_logout'
  )
order by 1;
