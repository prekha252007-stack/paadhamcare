// ALL clinical thresholds live here. Every value below is a PLACEHOLDER that must be
// validated by the study team before clinical use. Bump `version` whenever changed.
export const CONFIG = {
  version: 'draft-1',
  // Trend rules: pct = relative change threshold (%), abs = absolute change threshold.
  trend: {
    ratio: { kind: 'pct', threshold: 15, lowerIsBetter: true },
    vegf: { kind: 'pct', threshold: 15, lowerIsBetter: false },
    ga: { kind: 'pct', threshold: 10, lowerIsBetter: true },
    saintElian: { kind: 'abs', threshold: 2, lowerIsBetter: true },
    gi: { kind: 'abs', threshold: 10, lowerIsBetter: false }, // shown, not scored
  },
  ratio: { balancedBelow: 1, moderateBelow: 2 },
  ga: { controlledBelow: 16, suboptimalBelow: 20 },
  gi: { adequateAtLeast: 70, moderateAtLeast: 40 },
  saintElian: { gradeI: [10, 15], gradeII: [16, 20], gradeIII: [21, 30], urgentAbove: 25 },
  vegf: { low: 150 }, // pg/mL - PLACEHOLDER, needs a source
  risk: { lowMax: 2, moderateMax: 5 },
} as const;
