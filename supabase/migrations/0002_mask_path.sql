-- Stores the clinician-confirmed wound outline (PNG). These become training data for improving the CNN.
alter table public.assessments add column if not exists mask_path text;
