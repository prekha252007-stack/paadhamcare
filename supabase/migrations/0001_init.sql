-- PaadhamCare schema. Run once in Supabase → SQL Editor.
-- Tenancy: every clinician belongs to one hospital (site); admins see all sites.

create extension if not exists pgcrypto;

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  role text not null check (role in ('admin', 'clinician')),
  site_id uuid references public.sites(id),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint clinician_needs_site check (role = 'admin' or site_id is not null)
);

-- Helpers used by every policy (security definer so they can read profiles).
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and active);
$$;

create or replace function public.my_site() returns uuid
language sql stable security definer set search_path = public as $$
  select site_id from public.profiles where id = auth.uid() and active;
$$;

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites(id),
  study_id text not null,                 -- use a study code, not a hospital ID
  name text,                              -- optional; prefer leaving empty
  age smallint check (age between 1 and 120),
  sex text check (sex in ('M', 'F')),
  dm_type text check (dm_type in ('T1DM', 'T2DM')),
  enrolled_on date,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (site_id, study_id)
);

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  timepoint smallint not null check (timepoint in (0, 6, 12)),
  assessed_on date not null default current_date,

  -- Left channel (wound exudate)
  vegf numeric not null check (vegf >= 0),
  cxcl8 numeric not null check (cxcl8 >= 0),
  cxcl10 numeric not null check (cxcl10 > 0),
  -- Right channel (serum)
  ga_raw numeric not null check (ga_raw >= 0),
  albumin numeric not null check (albumin > 0),
  -- Clinical
  saint_elian smallint not null check (saint_elian between 10 and 30),
  -- CBC adjuncts (recorded, not scored)
  rdw numeric,
  neutrophil numeric,
  lymphocyte numeric,

  -- Derived values computed once, in the database
  ratio numeric generated always as (cxcl8 / cxcl10) stored,
  ga_pct numeric generated always as (ga_raw / albumin * 100) stored,
  nlr numeric generated always as (neutrophil / nullif(lymphocyte, 0)) stored,
  rdw_alb numeric generated always as (rdw / albumin) stored,

  -- Wound tissue: final (clinician-confirmed) values and what the model said
  gi_pct numeric check (gi_pct between 0 and 100),
  slough_pct numeric check (slough_pct between 0 and 100),
  eschar_pct numeric check (eschar_pct between 0 and 100),
  ai_gi_pct numeric,
  ai_slough_pct numeric,
  ai_eschar_pct numeric,
  analysis_method text,                   -- 'cnn' | 'manual'
  model_version text,
  tissue_reviewed boolean not null default false,

  notes text,
  photo_path text,
  overlay_path text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),

  unique (patient_id, timepoint),
  constraint tissue_sums_to_100 check (
    gi_pct is null or abs(gi_pct + slough_pct + eschar_pct - 100) <= 1
  )
);

create index on public.assessments (patient_id);
create index on public.patients (site_id);

-- ───────── Row-level security ─────────
alter table public.sites enable row level security;
alter table public.profiles enable row level security;
alter table public.patients enable row level security;
alter table public.assessments enable row level security;

create policy sites_read on public.sites for select
  using (public.is_admin() or id = public.my_site());
create policy sites_admin_write on public.sites for all
  using (public.is_admin()) with check (public.is_admin());

-- Profiles are written only by the server (service role bypasses RLS).
create policy profiles_read on public.profiles for select
  using (id = auth.uid() or public.is_admin());

create policy patients_select on public.patients for select
  using (public.is_admin() or site_id = public.my_site());
create policy patients_insert on public.patients for insert
  with check (public.is_admin() or site_id = public.my_site());
create policy patients_update on public.patients for update
  using (public.is_admin() or site_id = public.my_site())
  with check (public.is_admin() or site_id = public.my_site());
create policy patients_delete on public.patients for delete
  using (public.is_admin());

-- The sub-select on patients is itself filtered by patients' RLS.
create policy assessments_select on public.assessments for select
  using (exists (select 1 from public.patients p where p.id = assessments.patient_id));
create policy assessments_insert on public.assessments for insert
  with check (exists (select 1 from public.patients p where p.id = assessments.patient_id));
create policy assessments_update on public.assessments for update
  using (exists (select 1 from public.patients p where p.id = assessments.patient_id))
  with check (exists (select 1 from public.patients p where p.id = assessments.patient_id));
create policy assessments_delete on public.assessments for delete
  using (public.is_admin());

-- ───────── Private storage for wound photos ─────────
-- Files live at  {site_id}/{patient_id}/tp{N}-original.jpg
insert into storage.buckets (id, name, public)
values ('wound-images', 'wound-images', false)
on conflict (id) do nothing;

create policy wound_images_select on storage.objects for select
  using (bucket_id = 'wound-images'
         and (public.is_admin() or (storage.foldername(name))[1] = public.my_site()::text));
create policy wound_images_insert on storage.objects for insert
  with check (bucket_id = 'wound-images'
         and (public.is_admin() or (storage.foldername(name))[1] = public.my_site()::text));
create policy wound_images_update on storage.objects for update
  using (bucket_id = 'wound-images'
         and (public.is_admin() or (storage.foldername(name))[1] = public.my_site()::text));
create policy wound_images_delete on storage.objects for delete
  using (bucket_id = 'wound-images' and public.is_admin());

-- ───────── Bootstrap the first admin ─────────
-- 1. Authentication → Users → Add user (your email + password).
-- 2. Run (with your email):
--
--   insert into public.profiles (id, email, full_name, role)
--   select id, email, 'Your Name', 'admin' from auth.users where email = 'you@example.com';
