import { CONFIG } from './config';
import type { Measures } from './types';

export type Trend = 'improving' | 'stable' | 'worsening';
export type Risk = 'Low' | 'Moderate' | 'High';
export type ResponseClass = 'Responder' | 'Slow responder' | 'Non-responder';
export type Axis = 'Inflammatory' | 'Metabolic' | 'Vascular';
type RuleKey = keyof typeof CONFIG.trend;

function finite(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n);
}

/** Compare a follow-up value with the patient's own baseline. */
export function trendOf(key: RuleKey, base: number, cur: number): Trend {
  const rule = CONFIG.trend[key];
  if (!finite(base) || !finite(cur)) throw new Error(`Missing value for ${key}`);
  let change: number;
  if (rule.kind === 'pct') {
    if (base === 0) throw new Error(`Baseline ${key} is zero; cannot compute % change`);
    change = ((cur - base) / Math.abs(base)) * 100;
  } else {
    change = cur - base;
  }
  if (Math.abs(change) < rule.threshold) return 'stable';
  const increased = change > 0;
  const better = rule.lowerIsBetter ? !increased : increased;
  return better ? 'improving' : 'worsening';
}

/** Risk points: higher = higher risk. Improving 0, stable 1, worsening 2. */
export function riskPoints(t: Trend): 0 | 1 | 2 {
  return t === 'improving' ? 0 : t === 'stable' ? 1 : 2;
}

export function riskBand(composite: number): Risk {
  if (composite <= CONFIG.risk.lowMax) return 'Low';
  if (composite <= CONFIG.risk.moderateMax) return 'Moderate';
  return 'High';
}

export function responseClassOf(r: Risk): ResponseClass {
  return r === 'Low' ? 'Responder' : r === 'Moderate' ? 'Slow responder' : 'Non-responder';
}

export interface FollowUpResult {
  trends: { ratio: Trend; vegf: Trend; ga: Trend; saintElian: Trend; gi: Trend | null };
  points: { ratio: number; vegf: number; ga: number; saintElian: number };
  composite: number;
  risk: Risk;
  responseClass: ResponseClass;
  axes: Axis[];
  flags: string[];
  nextStep: string;
  configVersion: string;
}

export function evaluateFollowUp(base: Measures, cur: Measures, timepoint: 6 | 12): FollowUpResult {
  const trends = {
    ratio: trendOf('ratio', base.ratio, cur.ratio),
    vegf: trendOf('vegf', base.vegf, cur.vegf),
    ga: trendOf('ga', base.ga_pct, cur.ga_pct),
    saintElian: trendOf('saintElian', base.saint_elian, cur.saint_elian),
    gi:
      finite(base.gi_pct) && finite(cur.gi_pct) ? trendOf('gi', base.gi_pct, cur.gi_pct) : null,
  };
  const points = {
    ratio: riskPoints(trends.ratio),
    vegf: riskPoints(trends.vegf),
    ga: riskPoints(trends.ga),
    saintElian: riskPoints(trends.saintElian),
  };
  const composite = points.ratio + points.vegf + points.ga + points.saintElian; // 0-8, GI not scored
  const risk = riskBand(composite);
  const responseClass = responseClassOf(risk);

  const axes: Axis[] = [];
  const giPoor = finite(cur.gi_pct) && cur.gi_pct < CONFIG.gi.moderateAtLeast;
  if (trends.ratio === 'worsening' || (trends.ratio === 'stable' && cur.ratio >= CONFIG.ratio.moderateBelow))
    axes.push('Inflammatory');
  if (
    (trends.ga === 'worsening' || (trends.ga === 'stable' && cur.ga_pct >= CONFIG.ga.suboptimalBelow)) &&
    trends.gi !== 'improving'
  )
    axes.push('Metabolic');
  if ((cur.vegf < CONFIG.vegf.low || trends.vegf === 'worsening') && giPoor) axes.push('Vascular');

  const flags: string[] = [];
  if (cur.saint_elian > CONFIG.saintElian.urgentAbove)
    flags.push('Saint Elian score above 25: urgent referral at or before Week 6.');
  if (timepoint === 6) flags.push('Week 6 result is provisional; the definitive classification is at Week 12.');

  const actions: string[] = [];
  if (axes.includes('Inflammatory'))
    actions.push('Inflammatory: empirical antibiotics (e.g. amoxiclav) and wound swab for C&S via district hospital; reassess at Week 6.');
  if (axes.includes('Metabolic'))
    actions.push('Metabolic: optimise glycaemia at PHC; if no improvement by Week 6, consider escalating metformin to a sulfonylurea.');
  if (axes.includes('Vascular'))
    actions.push('Vascular: early referral to a tertiary centre.');

  let nextStep: string;
  if (responseClass === 'Responder') nextStep = timepoint === 6 ? 'Continue care; review at Week 12, then Week 24.' : 'Review at Week 24.';
  else if (responseClass === 'Slow responder') nextStep = 'Continue with closer monitoring; review at Week 18 or 24.';
  else nextStep = actions.length ? actions.join(' ') : 'Axis-based intervention or referral per clinician judgement.';

  return { trends, points, composite, risk, responseClass, axes, flags, nextStep, configVersion: CONFIG.version };
}

export interface BaselineProfile {
  inflammation: string;
  glycation: string;
  gradeLabel: string;
  gi: string;
  angiogenesis: string;
  gaDisclaimer: string | null;
}

export function baselineProfile(m: Measures): BaselineProfile {
  const inflammation =
    m.ratio < CONFIG.ratio.balancedBelow ? 'Balanced' : m.ratio <= CONFIG.ratio.moderateBelow ? 'Moderate inflammation' : 'Inflammatory dominant';
  const glycation =
    m.ga_pct < CONFIG.ga.controlledBelow ? 'Controlled' : m.ga_pct <= CONFIG.ga.suboptimalBelow ? 'Suboptimal' : 'Poor';
  const se = m.saint_elian;
  const gradeLabel = se <= CONFIG.saintElian.gradeI[1] ? 'Grade I' : se <= CONFIG.saintElian.gradeII[1] ? 'Grade II' : 'Grade III';
  const gi =
    m.gi_pct == null ? 'Not assessed' : m.gi_pct >= CONFIG.gi.adequateAtLeast ? 'Adequate' : m.gi_pct >= CONFIG.gi.moderateAtLeast ? 'Moderate' : 'Poor';
  const lowVegf = m.vegf < CONFIG.vegf.low;
  const poorGi = m.gi_pct != null && m.gi_pct < CONFIG.gi.moderateAtLeast;
  const angiogenesis =
    m.gi_pct == null
      ? lowVegf ? 'Low VEGF (granulation not assessed)' : 'VEGF adequate (granulation not assessed)'
      : lowVegf && poorGi ? 'Impaired angiogenesis (low VEGF, poor granulation)'
      : lowVegf || poorGi ? 'Partially impaired' : 'Adequate';
  return {
    inflammation, glycation, gradeLabel, gi, angiogenesis,
    gaDisclaimer: m.ga_pct >= CONFIG.ga.controlledBelow ? 'Interpretation may be influenced by inflammatory or hepatic conditions.' : null,
  };
}
