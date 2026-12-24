// Study configuration for ICMR STS2025-14536 (protocol sections 21.2-21.4).
//
// LBRS meaningful-change thresholds are deliberately EMPTY: the protocol says they must be
// justified per marker (analytical precision + within-person biological variation) before any
// categorical scoring. Until a marker has a threshold, its LBRS score is reported as
// "unavailable" and only the % change is shown.
//
// To set a threshold, either give thresholdPct directly, or give cvaPct and cviPct and the
// Reference Change Value is used:  RCV = 1.96 * sqrt(2) * sqrt(CVa^2 + CVi^2)   (in %).

export interface MarkerCfg {
  thresholdPct: number | null;
  cvaPct: number | null; // analytical CV (%)
  cviPct: number | null; // within-person biological CV (%)
}

export const CONFIG = {
  version: 'protocol-STS2025-14536-draft',
  lbrs: {
    nlr: { thresholdPct: null, cvaPct: null, cviPct: null } as MarkerCfg,
    hscrp: { thresholdPct: null, cvaPct: null, cviPct: null } as MarkerCfg,
    hba1c: { thresholdPct: null, cvaPct: null, cviPct: null } as MarkerCfg,
  },
  // Protocol 21.4 descriptive bands (3 markers, range -3..+3); exploratory, not validated.
  bands: { favourableMin: 2, unfavourableMax: -2 },
  // HbA1c is not scheduled at Week 6 (protocol section 11).
  hba1cTimepoints: [0, 12] as number[],
  saintElian: { min: 10, max: 30 },
} as const;
