// Incident fingerprint: a rule-based label for the shape of each warm excursion, with the cause it usually
// points to. It is a suggestion for a person to confirm. It never affects the tab or the verdict.

const MINUTE = 60000;

/** The thresholds, chosen against the sample files and the test curves. Listed in plan/04-engine-spec.md. */
export const SHAPE_RULES = {
  spikeMaxMinutes: 45, // an excursion this short is a spike
  plateauLevel: 0.8, // "near the peak" means at least this share of the way from the limit to the peak
  stepRiseMaxMinutes: 30, // a step gets near its peak this fast...
  stepPlateauShare: 0.5, // ...and stays there for at least this share of its readings
  driftPeakShare: 0.5, // a drift peaks in the second half of the excursion
  sawtoothMinCount: 3, // a sawtooth is at least this many warm excursions in one file...
  sawtoothMaxMinutes: 60, // ...each this short or shorter...
  sawtoothMaxSpread: 0.25, // ...starting at regular intervals (coefficient of variation at most this)
};

export const SHAPES = {
  spike: { label: 'Spike', cause: 'A door was probably left open' },
  step: { label: 'Step', cause: 'The cooling unit probably failed' },
  drift: { label: 'Drift', cause: 'The cooling pack probably ran out' },
  sawtooth: { label: 'Sawtooth', cause: 'Probably defrost cycles' },
  unclear: { label: 'Unclear', cause: null },
};

function isSawtooth(warm, rules) {
  if (warm.length < rules.sawtoothMinCount || warm.some((e) => e.minutes > rules.sawtoothMaxMinutes)) return false;
  const steps = warm.slice(1).map((e, i) => e.start - warm[i].start);
  const mean = steps.reduce((a, b) => a + b, 0) / steps.length;
  const spread = Math.sqrt(steps.reduce((sum, s) => sum + (s - mean) ** 2, 0) / steps.length);
  return mean > 0 && spread / mean <= rules.sawtoothMaxSpread;
}

function shapeOf(readings, excursion, highC, rules) {
  if (excursion.minutes <= rules.spikeMaxMinutes) return 'spike';
  const inside = readings.filter((r) => r.t >= excursion.start && r.t <= excursion.end);
  const height = excursion.peakC - highC;
  if (!inside.length || height <= 0) return 'unclear';
  const near = inside.filter((r) => r.c >= highC + rules.plateauLevel * height);
  const riseMinutes = (near[0].t - excursion.start) / MINUTE;
  if (riseMinutes <= rules.stepRiseMaxMinutes && near.length / inside.length >= rules.stepPlateauShare) return 'step';
  const peakAt = inside.find((r) => r.c === excursion.peakC)?.t ?? near[0].t;
  if (riseMinutes > rules.stepRiseMaxMinutes && peakAt - excursion.start >= rules.driftPeakShare * (excursion.end - excursion.start)) return 'drift';
  return 'unclear';
}

/**
 * One shape per excursion, in the same order. Cold excursions get null: the table only describes warm ones.
 * @param {{t: number, c: number}[]} readings
 * @param {object[]} excursions from findExcursions
 * @param {number} highC the profile's high limit
 */
export function classifyExcursions(readings, excursions, highC, rules = SHAPE_RULES) {
  const warm = excursions.filter((e) => e.direction === 'warm');
  const sawtooth = isSawtooth(warm, rules);
  return excursions.map((e) => {
    if (e.direction !== 'warm') return null;
    return sawtooth ? 'sawtooth' : shapeOf(readings, e, highC, rules);
  });
}
