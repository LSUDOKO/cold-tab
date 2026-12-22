// Verdict rules. They are checked in this order; the first match decides and is recorded by name.

export const fmtMinutes = (m) => {
  const sign = m < 0 ? '-' : '';
  const abs = Math.abs(m);
  const h = Math.floor(abs / 60);
  const min = abs % 60;
  if (h === 0) return `${sign}${min} min`;
  return min === 0 ? `${sign}${h} h` : `${sign}${h} h ${min} min`;
};

/** The mean kinetic temperature is not used for a one-time allowance, nor where the label gives a time limit and no such rule. */
const usesMkt = (profile) => profile.allowance !== 'one-time' && profile.useMkt !== false;

export const RULE_NAMES = {
  'absolute-max': 'Absolute maximum crossed',
  freeze: 'Freeze limit crossed',
  overdrawn: 'Warm-time budget overdrawn',
  'one-time-repeat': 'More than one excursion on a one-time allowance',
  'data-gap': 'Data gap in the record',
  'single-excursion': 'One excursion longer than allowed',
  'low-balance': 'Little budget left',
  'mkt-high': 'Mean kinetic temperature above range',
  'in-budget': 'Within budget and limits',
};

/**
 * @returns {{ outcome: 'release'|'hold'|'reject', rule: string, ruleName: string, reason: string, autoClose: boolean }}
 * "reject" is a recommendation. A qualified person confirms every decision except an auto-closed release.
 */
export function decide({ profile, maxC, minC, tab, gaps, excursions, mktC, earlierWarm = false }) {
  const warm = excursions.filter((e) => e.direction === 'warm');
  const cold = excursions.filter((e) => e.direction === 'cold');
  const longest = warm.reduce((m, e) => Math.max(m, e.minutes), 0);
  const holdBelow = (profile.holdBelowFraction ?? 0.25) * tab.budgetMinutes;
  const left = fmtMinutes(tab.balanceMinutes);
  const budget = fmtMinutes(tab.budgetMinutes);
  const result = (outcome, rule, reason) => ({ outcome, rule, ruleName: RULE_NAMES[rule], reason, autoClose: false });

  if (profile.absoluteMaxC != null && maxC > profile.absoluteMaxC) {
    return result('reject', 'absolute-max', `Peak of ${maxC} °C is above the absolute maximum of ${profile.absoluteMaxC} °C.`);
  }
  if (profile.freezeSensitive && profile.freezeLimitC != null && minC < profile.freezeLimitC) {
    return result('reject', 'freeze', `Lowest reading of ${minC} °C is below the freeze limit of ${profile.freezeLimitC} °C for a freeze-sensitive product.`);
  }
  if (tab.balanceMinutes < 0) {
    return result('reject', 'overdrawn', `The batch has used ${fmtMinutes(tab.usedMinutes)} of its ${budget} budget: over by ${fmtMinutes(-tab.balanceMinutes)}.`);
  }
  // A one-time allowance (such as WHO's controlled temperature chain) permits a single excursion just before use.
  // A second one, in this file or before it, means the goods went back into the cold chain and out again.
  if (profile.allowance === 'one-time' && warm.length > 0 && (earlierWarm || warm.length > 1)) {
    return result('hold', 'one-time-repeat', `${profile.name} has a one-time allowance for a single excursion, and this is not the first: ${earlierWarm ? 'the batch was already warm before this file' : `this file has ${warm.length} excursions above range`}.`);
  }
  if (gaps.length > 0) {
    const missing = gaps.reduce((sum, g) => sum + g.minutes, 0);
    return result('hold', 'data-gap', `The record has ${gaps.length} gap${gaps.length > 1 ? 's' : ''} (${fmtMinutes(missing)} with no readings). Missing time cannot be judged.`);
  }
  if (profile.singleExcursionMaxMinutes != null && longest > profile.singleExcursionMaxMinutes) {
    return result('hold', 'single-excursion', `One excursion lasted ${fmtMinutes(longest)}, longer than the ${fmtMinutes(profile.singleExcursionMaxMinutes)} allowed for a single excursion.`);
  }
  if (tab.balanceMinutes < holdBelow) {
    return result('hold', 'low-balance', `${left} of the ${budget} budget is left, less than the ${fmtMinutes(Math.round(holdBelow))} needed for release without review.`);
  }
  // Not for a one-time allowance: its label already permits a stay far above the storage range (for example up
  // to 40 °C for days), so the mean kinetic temperature would hold every use the label allows. The allowance is
  // checked by its own limits instead: the absolute maximum, the budget and the single excursion.
  if (usesMkt(profile) && mktC > profile.highC) {
    return result('hold', 'mkt-high', `Mean kinetic temperature of ${mktC.toFixed(2)} °C is above the ${profile.highC} °C limit.`);
  }
  const verdict = result('release', 'in-budget', `${left} of the ${budget} budget is left and no hard limit was crossed.`);
  verdict.autoClose = cold.length === 0 && longest <= (profile.autoCloseMaxMinutes ?? 0);
  return verdict;
}

/**
 * Every rule in order, with whether it matched, for the stored inputs of one assessment. Explains a verdict;
 * the first matching rule is the one `decide` returned.
 */
export function traceRules({ profile, maxC, minC, tab, gaps, excursions, mktC, earlierWarm = false }) {
  const warm = excursions.filter((e) => e.direction === 'warm');
  const longest = warm.reduce((m, e) => Math.max(m, e.minutes), 0);
  const holdBelow = (profile.holdBelowFraction ?? 0.25) * tab.budgetMinutes;
  const oneTime = profile.allowance === 'one-time';
  const row = (rule, outcome, applies, matched, checked) => ({ rule, ruleName: RULE_NAMES[rule], outcome, applies, matched: applies && matched, checked });
  const rows = [
    row('absolute-max', 'reject', profile.absoluteMaxC != null, maxC > profile.absoluteMaxC,
      profile.absoluteMaxC != null ? `Peak ${maxC} °C against an absolute maximum of ${profile.absoluteMaxC} °C` : 'The profile has no absolute maximum'),
    row('freeze', 'reject', Boolean(profile.freezeSensitive && profile.freezeLimitC != null), minC < profile.freezeLimitC,
      profile.freezeSensitive ? `Lowest ${minC} °C against a freeze limit of ${profile.freezeLimitC} °C` : 'The product is not freeze-sensitive'),
    row('overdrawn', 'reject', true, tab.balanceMinutes < 0, `${fmtMinutes(tab.balanceMinutes)} left of ${fmtMinutes(tab.budgetMinutes)}`),
    row('one-time-repeat', 'hold', oneTime, warm.length > 0 && (earlierWarm || warm.length > 1),
      oneTime ? `${warm.length} excursion(s) in this file; earlier warm time: ${earlierWarm ? 'yes' : 'no'}` : 'The profile is cumulative, not a one-time allowance'),
    row('data-gap', 'hold', true, gaps.length > 0, `${gaps.length} gap(s) in the record`),
    row('single-excursion', 'hold', profile.singleExcursionMaxMinutes != null, longest > profile.singleExcursionMaxMinutes,
      profile.singleExcursionMaxMinutes != null ? `Longest excursion ${fmtMinutes(longest)} against ${fmtMinutes(profile.singleExcursionMaxMinutes)}` : 'The profile has no single-excursion limit'),
    row('low-balance', 'hold', true, tab.balanceMinutes < holdBelow, `${fmtMinutes(tab.balanceMinutes)} left, review below ${Number(holdBelow.toFixed(3))} min`),
    row('mkt-high', 'hold', usesMkt(profile), mktC > profile.highC, oneTime ? 'Not used for a one-time allowance' : !usesMkt(profile) ? 'Not used: the label sets a time limit, not a mean temperature' : `Mean kinetic temperature ${Number(mktC).toFixed(2)} °C against ${profile.highC} °C`),
    row('in-budget', 'release', true, true, 'No earlier rule matched'),
  ];
  const first = rows.findIndex((r) => r.matched);
  return rows.map((r, i) => ({ ...r, decided: i === first, reached: i <= first }));
}

/** Returns a list of problems with a product profile; empty when it is usable. */
export function validateProfile(p) {
  const errors = [];
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const optional = (v) => v == null || num(v);
  if (!p?.name?.trim()) errors.push('Name is required.');
  if (!num(p?.lowC) || !num(p?.highC) || p.lowC >= p.highC) errors.push('The safe range needs a low limit below a high limit, in °C.');
  if (!num(p?.budgetMinutes) || p.budgetMinutes <= 0) errors.push('The warm-time budget must be more than zero minutes.');
  if (!optional(p?.holdBelowFraction) || (p?.holdBelowFraction != null && (p.holdBelowFraction < 0 || p.holdBelowFraction > 1))) errors.push('The hold fraction must be between 0 and 1.');
  if (!optional(p?.absoluteMaxC) || (num(p?.absoluteMaxC) && num(p?.highC) && p.absoluteMaxC <= p.highC)) errors.push('The absolute maximum must be above the high limit.');
  if (!optional(p?.freezeLimitC) || (num(p?.freezeLimitC) && num(p?.lowC) && p.freezeLimitC > p.lowC)) errors.push('The freeze limit must not be above the low limit.');
  if (p?.freezeSensitive && !num(p?.freezeLimitC)) errors.push('A freeze-sensitive product needs a freeze limit.');
  if (!optional(p?.singleExcursionMaxMinutes) || p?.singleExcursionMaxMinutes < 0) errors.push('The single-excursion maximum must be zero or more minutes.');
  if (!optional(p?.autoCloseMaxMinutes) || p?.autoCloseMaxMinutes < 0) errors.push('The auto-close threshold must be zero or more minutes.');
  if (![undefined, null, 'cumulative', 'one-time'].includes(p?.allowance)) errors.push('The allowance must be cumulative or one-time.');
  if (!['real', 'sample'].includes(p?.source?.kind)) errors.push('The source must be marked as real or sample.');
  if (p?.source?.kind === 'real' && !(p.source.title?.trim() && /^https:\/\//.test(p.source.url ?? ''))) errors.push('A real source needs a title and an https link.');
  return errors;
}
