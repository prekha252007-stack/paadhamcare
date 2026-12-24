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
  vegf: number;
  cxcl8: number;
  cxcl10: number;
  ga_raw: number;
  albumin: number;
  saint_elian: number;
  rdw: number | null;
  neutrophil: number | null;
  lymphocyte: number | null;
  ratio: number;
  ga_pct: number;
  nlr: number | null;
  rdw_alb: number | null;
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
  mask_path: string | null;
  overlay_path: string | null;
}

/** Minimal values the scoring engine needs from an assessment. */
export interface Measures {
  ratio: number;
  vegf: number;
  ga_pct: number;
  saint_elian: number;
  gi_pct: number | null;
}
