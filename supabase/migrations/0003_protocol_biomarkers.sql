-- Switch the data model to the ICMR STS2025-14536 protocol:
-- systemic NLR, hsCRP, HbA1c; wound-fluid PDGF; Saint Elian; wound area; tissue composition; outcomes.
-- Old LFA columns stay (nullable) so nothing is lost.

alter table public.assessments
  alter column vegf drop not null,
  alter column cxcl8 drop not null,
  alter column cxcl10 drop not null,
  alter column ga_raw drop not null,
  alter column albumin drop not null;

alter table public.assessments
  add column if not exists hscrp numeric check (hscrp >= 0),                 -- mg/L
  add column if not exists hba1c numeric check (hba1c between 3 and 20),     -- %
  add column if not exists pdgf numeric check (pdgf >= 0),                   -- pg/mL (assay units)
  add column if not exists pdgf_unavailable boolean not null default false,  -- sample not obtainable safely
  add column if not exists infection_status text check (infection_status in ('infected', 'non_infected')),
  add column if not exists topical_pdgf boolean not null default false,      -- exogenous PDGF topical used (must be documented)
  add column if not exists treatment_notes text,
  add column if not exists wound_area_cm2 numeric check (wound_area_cm2 >= 0),
  add column if not exists scale_px_per_cm numeric check (scale_px_per_cm > 0);

-- Outcomes: one row per patient (12-week healing status, amputation, deterioration)
create table if not exists public.outcomes (
  patient_id uuid primary key references public.patients(id) on delete cascade,
  healing_status text check (healing_status in ('complete', 'incomplete')),
  healed_on date,
  amputation text not null default 'none' check (amputation in ('none', 'minor', 'major')),
  amputation_on date,
  amputation_indication text,
  deterioration boolean not null default false,   -- progression of infection or tissue involvement
  notes text,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  constraint healed_date_only_if_complete check (healing_status = 'complete' or healed_on is null)
);

alter table public.outcomes enable row level security;

drop policy if exists outcomes_select on public.outcomes;
create policy outcomes_select on public.outcomes for select
  using (exists (select 1 from public.patients p where p.id = outcomes.patient_id));
drop policy if exists outcomes_insert on public.outcomes;
create policy outcomes_insert on public.outcomes for insert
  with check (exists (select 1 from public.patients p where p.id = outcomes.patient_id));
drop policy if exists outcomes_update on public.outcomes;
create policy outcomes_update on public.outcomes for update
  using (exists (select 1 from public.patients p where p.id = outcomes.patient_id))
  with check (exists (select 1 from public.patients p where p.id = outcomes.patient_id));
drop policy if exists outcomes_delete on public.outcomes;
create policy outcomes_delete on public.outcomes for delete using (public.is_admin());
