import { CONFIG, type MarkerCfg } from './config';
import type { Assessment, Measures } from './types';

export type MarkerKey = 'nlr' | 'hscrp' | 'hba1c';

const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export function measuresOf(a: Assessment): Measures {
  return {
    nlr: num(a.nlr), hscrp: num(a.hscrp), hba1c: num(a.hba1c), pdgf: a.pdgf_unavailable ? null : num(a.pdgf),
    saint_elian: num(a.saint_elian), wound_area_cm2: num(a.wound_area_cm2),
    gi_pct: num(a.gi_pct), slough_pct: num(a.slough_pct), eschar_pct: num(a.eschar_pct),
  };
}

/** Protocol 21.2: (follow-up - baseline) / baseline x 100. Null when it cannot be computed reliably. */
export function pctChange(base: number | null, cur: number | null): number | null {
  if (base == null || cur == null || base === 0) return null;
  return ((cur - base) / Math.abs(base)) * 100;
}

/** Protocol 21.3: RCV = 1.96 x sqrt(2) x sqrt(CVa^2 + CVi^2), in %. */
export function rcvPct(cva: number, cvi: number): number {
  return 1.96 * Math.SQRT2 * Math.sqrt(cva * cva + cvi * cvi);
}

export function thresholdFor(cfg: MarkerCfg): number | null {
  if (cfg.thresholdPct != null) return cfg.thresholdPct;
  if (cfg.cvaPct != null && cfg.cviPct != null) return rcvPct(cfg.cvaPct, cfg.cviPct);
  return null;
}

export interface MarkerResult {
  key: MarkerKey;
  label: string;
  base: number | null;
  cur: number | null;
  pctChange: number | null;
  threshold: number | null;
  score: 1 | 0 | -1 | null; // +1 meaningful decrease (favourable), 0 stable, -1 meaningful increase
  reason: string | null;    // why no score
}

export interface LbrsResult {
  timepoint: 6 | 12;
  markers: MarkerResult[];
  total: number | null;
  range: [number, number];
  band: string | null;
  note: string | null;
  configVersion: string;
}

const LABELS: Record<MarkerKey, string> = { nlr: 'NLR', hscrp: 'hsCRP (mg/L)', hba1c: 'HbA1c (%)' };

export function lbrs(base: Measures, cur: Measures, timepoint: 6 | 12): LbrsResult {
  const keys: MarkerKey[] = (['nlr', 'hscrp', 'hba1c'] as MarkerKey[]).filter(
    (k) => k !== 'hba1c' || CONFIG.hba1cTimepoints.includes(timepoint),
  );
  const markers: MarkerResult[] = keys.map((key) => {
    const b = base[key], c = cur[key];
    const change = pctChange(b, c);
    const threshold = thresholdFor(CONFIG.lbrs[key]);
    let score: MarkerResult['score'] = null;
    let reason: string | null = null;
    if (b == null || c == null) reason = 'value missing';
    else if (change == null) reason = 'baseline is zero; % change unstable';
    else if (threshold == null) reason = 'meaningful-change threshold not yet defined';
    else score = change <= -threshold ? 1 : change >= threshold ? -1 : 0;
    return { key, label: LABELS[key], base: b, cur: c, pctChange: change, threshold, score, reason };
  });
  const n = markers.length;
  const complete = markers.every((m) => m.score !== null);
  const total = complete ? markers.reduce((s, m) => s + (m.score as number), 0) : null;
  let band: string | null = null;
  let note: string | null = null;
  if (total == null) {
    note = 'Composite LBRS unavailable (protocol 21.4): every marker needs a justified threshold and both values. Individual % changes are shown.';
  } else if (n === 3) {
    band = total >= CONFIG.bands.favourableMin ? 'Predominantly favourable systemic biomarker response'
      : total <= CONFIG.bands.unfavourableMax ? 'Predominantly unfavourable systemic biomarker response'
      : 'Mixed or relatively stable systemic biomarker response';
  } else {
    note = 'HbA1c is not scheduled at Week 6, so this is a 2-marker partial score. The protocol defines descriptive bands for 3 markers only.';
  }
  return { timepoint, markers, total, range: [-n, n], band, note, configVersion: CONFIG.version };
}

export interface Changes {
  pdgfAbs: number | null; pdgfPct: number | null;
  saintElianDelta: number | null;
  areaPct: number | null; areaAbs: number | null;
  giDelta: number | null; sloughDelta: number | null; escharDelta: number | null;
}

const diff = (a: number | null, b: number | null) => (a == null || b == null ? null : b - a);

/** Descriptive change measures. PDGF gets no favourable/unfavourable label (protocol 21.5). */
export function changes(base: Measures, cur: Measures): Changes {
  return {
    pdgfAbs: diff(base.pdgf, cur.pdgf), pdgfPct: pctChange(base.pdgf, cur.pdgf),
    saintElianDelta: diff(base.saint_elian, cur.saint_elian),
    areaPct: pctChange(base.wound_area_cm2, cur.wound_area_cm2), areaAbs: diff(base.wound_area_cm2, cur.wound_area_cm2),
    giDelta: diff(base.gi_pct, cur.gi_pct), sloughDelta: diff(base.slough_pct, cur.slough_pct), escharDelta: diff(base.eschar_pct, cur.eschar_pct),
  };
}
