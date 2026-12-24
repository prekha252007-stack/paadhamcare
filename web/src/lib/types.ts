export type Role = 'admin' | 'clinician';

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  role: Role;
  site_id: string | null;
  active: boolean;
}

export interface Patient {
  id: string;
  site_id: string;
  study_id: string;
  name: string | null;
  age: number | null;
  sex: 'M' | 'F' | null;
  dm_type: 'T1DM' | 'T2DM' | null;
  enrolled_on: string | null;
}

export interface Assessment {
  id: string;
  patient_id: string;
  timepoint: 0 | 6 | 12;
  assessed_on: string;
  // systemic
  neutrophil: number | null;
  lymphocyte: number | null;
  nlr: number | null;
  hscrp: number | null;
  hba1c: number | null;
  // wound fluid
  pdgf: number | null;
  pdgf_unavailable: boolean;
  // clinical
  saint_elian: number;
  infection_status: 'infected' | 'non_infected' | null;
  topical_pdgf: boolean;
  treatment_notes: string | null;
  // wound image measures
  wound_area_cm2: number | null;
  scale_px_per_cm: number | null;
  gi_pct: number | null;
  slough_pct: number | null;
  eschar_pct: number | null;
  ai_gi_pct: number | null;
  ai_slough_pct: number | null;
  ai_eschar_pct: number | null;
  analysis_method: string | null;
  model_version: string | null;
  tissue_reviewed: boolean;
  notes: string | null;
  photo_path: string | null;
  overlay_path: string | null;
  mask_path: string | null;
}

export interface Outcome {
  patient_id: string;
  healing_status: 'complete' | 'incomplete' | null;
  healed_on: string | null;
  amputation: 'none' | 'minor' | 'major';
  amputation_on: string | null;
  amputation_indication: string | null;
  deterioration: boolean;
  notes: string | null;
}

/** Plain numbers the scoring code needs (null = not recorded). */
export interface Measures {
  nlr: number | null;
  hscrp: number | null;
  hba1c: number | null;
  pdgf: number | null;
  saint_elian: number | null;
  wound_area_cm2: number | null;
  gi_pct: number | null;
  slough_pct: number | null;
  eschar_pct: number | null;
}
