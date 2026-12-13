-- SLEEPGEN Supabase schema (gratis tier OK)
-- Cara pakai: Supabase Dashboard > SQL Editor > paste & Run
-- Tanpa login: pakai anon_id (UUID teks dari browser). RLS dibuka untuk prototipe.
-- Untuk produksi: ketatkan policy + tambah auth guru.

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
create index if not exists idx_challenges_anon on challenges(anon_id, hari_ke);

create table if not exists reminders (
  id bigint generated always as identity primary key,
  anon_id text not null,
  kode_siswa text,
  jam_tidur_target text,
  jam_bangun_target text,
  created_at timestamptz default now()
);
create index if not exists idx_reminders_anon on reminders(anon_id, created_at desc);

-- RLS prototipe (tanpa login): izinkan anon read/write.
-- Catatan: ini untuk demo BKP. Jangan simpan data sensitif.
alter table screenings enable row level security;
alter table sleep_diaries enable row level security;
alter table challenges enable row level security;
alter table reminders enable row level security;

drop policy if exists "open_all_prototype" on screenings;
drop policy if exists "open_all_prototype" on sleep_diaries;
drop policy if exists "open_all_prototype" on challenges;
drop policy if exists "open_all_prototype" on reminders;

create policy "open_all_prototype" on screenings for all using (true) with check (true);
create policy "open_all_prototype" on sleep_diaries for all using (true) with check (true);
create policy "open_all_prototype" on challenges for all using (true) with check (true);
create policy "open_all_prototype" on reminders for all using (true) with check (true);
