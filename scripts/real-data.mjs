// Runs the app's own parser and engine over a published set of real vaccine-carrier recordings.
// Replay with: node scripts/real-data.mjs <folder with the unzipped dataset>
// The dataset, the method and what the numbers do not show are described in docs/real-data.md.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { REFERENCE_PROFILES } from '../src/core/profiles.js';
import { SAMPLE_PROFILES } from '../src/core/sample.js';
import { MAX_FILE_BYTES, MAX_READINGS } from '../src/core/intake.js';
import { assess, judgeAlone, parseLoggerCsv, stressTest } from '../src/engine/index.js';

const HOUR = 3600000;
const OUTPUT = new URL('../docs/proof/output/17-real-vaccine-carriers.json', import.meta.url);
const ROLES = { I: 'inside freeze-preventive carrier', S: 'inside standard carrier', A: 'ambient, outside the carrier', D: 'ice-pack freezer' };
// These two swap names against the Phase 2 coding list (serial 1000930122 is listed as ambient, 1000930129 as inside).
const CONFLICTS = /^(1000930122HA3PI|1000930129HA3PA) /;

// Fixed before any result was seen; docs/real-data.md gives the reasons.
const APART_C = 5; // a use is at least this much colder than the air outside, and gets this much colder than an hour before it began
const WINDOWS = [
  { id: 'cold-8h', hours: 8, from: 'cold', about: 'Main result: 8 hours from the first reading at or below 8 °C' },
  { id: 'cold-24h', hours: 24, from: 'cold', about: '24 hours from the first reading at or below 8 °C' },
  { id: 'onset-24h', hours: 24, from: 'onset', about: '24 hours from when the carrier is first 5 °C colder than the air outside, so the cool-down counts too' },
];

const profile = SAMPLE_PROFILES.find((p) => p.id === 'sample-vaccine');
const batch = { budgetMinutes: profile.budgetMinutes };
// Added on 22 December 2026, after the results with sample limits were known, and committed before this part was run.
// The same trips are judged again with the limits on three US labels, which count the total time out of the
// refrigerator and set no limit on one excursion. Every product and every window is reported.
const LABELS = REFERENCE_PROFILES.filter((p) => p.allowance === 'cumulative');
const add = (tally, key, n = 1) => { tally[key] = (tally[key] ?? 0) + n; };

/** What a logger measured, from the study phase in its folder and the post and role code in its file name. */
function classify(path) {
  const phase = /Phase (1a|1b|2)\b/.exec(path)?.[1];
  const code = phase === '1a'
    ? /(?:SUN|DHA)(IT|HA|SI|DA|PA) ?[0O](\d) *L([IAS])/.exec(basename(path))
    : /(IT|HA|SI|DA|PA)(\d)(?:P([IA])|([SD]))/.exec(basename(path));
  if (!phase || !code || CONFLICTS.test(basename(path))) return null;
  return { phase, post: code[1] + code[2], role: code[3] ?? code[4] };
}

/** 224 exports have no header row, so the app does not read them as given. The study adds the header the other exports carry. */
function withHeader(bytes) {
  const rows = bytes.toString('utf8').replace(/^\ufeff/, '').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('Note: '));
  return rows.every((l) => /^\d+,\d{4}-\d{2}-\d{2},/.test(l)) ? `Index,Date,Time,Temperature (°C),Type\n${rows.join('\n')}\n` : null;
}

const isHeaderless = (bytes) => withHeader(bytes) !== null;
const attempt = (input, options) => { try { return { ...parseLoggerCsv(input, options), code: 'read' }; } catch (e) { return { code: e.code ?? e.message }; } };

function nearest(readings, t) {
  let lo = 0;
  let hi = readings.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (readings[mid].t < t) lo = mid + 1; else hi = mid; }
  const best = [readings[lo - 1], readings[lo]].filter(Boolean).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0];
  return best && Math.abs(best.t - t) <= 10 * 60000 ? best.c : null;
}

/** Finds each time the carrier was cooled: a stretch well below the air outside, that began with a real drop inside. */
function findUses(readings, ambient, skipped) {
  const runs = [];
  readings.forEach((r, i) => {
    const outside = nearest(ambient, r.t);
    if (outside === null || outside - r.c < APART_C) return;
    const last = runs.at(-1);
    if (last && r.t - readings[last.end].t <= HOUR) last.end = i;
    else runs.push({ start: i, end: i });
  });
  return runs.flatMap(({ start, end }) => {
    const before = readings.findLast((r) => r.t <= readings[start].t - HOUR);
    if (!before) return add(skipped, 'already cold when the recording starts') ?? [];
    const inside = readings.slice(start, end + 1);
    if (before.c - Math.min(...inside.map((r) => r.c)) < APART_C) return add(skipped, 'not a use: only the air outside got warmer') ?? [];
    return [{ onset: readings[start].t, cold: inside.find((r) => r.c <= profile.highC)?.t ?? null }];
  });
}

function summarize(rows) {
  const s = { windows: rows.length, outcomes: { release: 0, hold: 0, reject: 0 }, rules: {}, belowFreezeLimit: 0, sensitive: { all: 0, release: 0, hold: 0, reject: 0 }, releasesChangeTo: {}, withAWarmExcursion: 0, eachExcursionPassesAloneButNoRelease: { all: 0, byDecidingRule: {} } };
  for (const { result, stress, alone } of rows) {
    const { outcome, rule } = result.verdict;
    add(s.outcomes, outcome);
    add(s.rules, `${outcome}: ${rule}`); // the first rule that matched; a later one may match too
    if (result.stats.minC < profile.freezeLimitC) s.belowFreezeLimit += 1;
    if (stress.status === 'sensitive') {
      s.sensitive.all += 1;
      s.sensitive[outcome] += 1;
      for (const side of ['warmer', 'colder']) {
        if (outcome === 'release' && stress[side]?.withinTolerance) add(s.releasesChangeTo, `${side}: ${stress[side].outcome}, ${stress[side].rule}`);
      }
    }
    if (alone.each.length) s.withAWarmExcursion += 1;
    if (alone.allPassedAlone && result.verdict.outcome !== 'release') {
      s.eachExcursionPassesAloneButNoRelease.all += 1;
      add(s.eachExcursionPassesAloneButNoRelease.byDecidingRule, rule);
    }
  }
  return s;
}

/**
 * The running tab on repeated trips. The temperatures and their order are real. That one batch went on every trip of
 * a carrier is our assumption: the dataset does not say what was inside.
 * Fixed before any result was seen: each place's trips are taken in time order. Every trip is judged twice, with an
 * empty tab and with the earlier trips of the same batch on it. The batch goes on while both say release. When
 * either says hold or reject, a person would stop it, so the next trip starts a new batch with an empty tab.
 */
function repeatTrips(rows, limits = profile) {
  const s = { places: 0, trips: 0, batches: 0, stoppedByTheTripItself: 0, stoppedOnlyByEarlierTrips: { all: 0, rules: {}, onTripNumber: {} }, stillGoingAtTheEnd: 0, longestRunOfTrips: 0 };
  const places = new Map();
  for (const x of rows) {
    const key = `${x.what.phase} ${x.what.post} ${x.what.role}`;
    places.set(key, [...(places.get(key) ?? []), x]);
  }
  for (const trips of places.values()) {
    s.places += 1;
    let onTab = [];
    for (const trip of trips.sort((a, b) => a.start - b.start)) {
      s.trips += 1;
      if (!onTab.length) s.batches += 1;
      const input = { readings: trip.readings, fileHash: String(trip.start), profile: limits, batch: { budgetMinutes: limits.budgetMinutes } };
      const alone = limits === profile ? trip.result : assess(input);
      const withHistory = assess({ ...input, entries: onTab });
      s.longestRunOfTrips = Math.max(s.longestRunOfTrips, onTab.length + 1);
      if (alone.verdict.outcome !== 'release') { s.stoppedByTheTripItself += 1; onTab = []; continue; }
      if (withHistory.verdict.outcome !== 'release') {
        s.stoppedOnlyByEarlierTrips.all += 1;
        add(s.stoppedOnlyByEarlierTrips.rules, `${withHistory.verdict.outcome}: ${withHistory.verdict.rule}`);
        add(s.stoppedOnlyByEarlierTrips.onTripNumber, onTab.length + 1);
        onTab = [];
        continue;
      }
      onTab.push(withHistory);
    }
    if (onTab.length) s.stillGoingAtTheEnd += 1;
  }
  return s;
}

const root = process.argv[2];
if (!root) throw new Error('Give the folder that holds the unzipped dataset.');
const paths = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.csv')).sort();
const asGiven = {};
const confirmed = {}; // files without a header, once a person confirms °C
let confirmedAccepted = 0;
const refusedInside = {};
const roles = {};
const unclassified = [];
const files = [];
for (const path of paths) {
  const bytes = readFileSync(join(root, path));
  const what = classify(path);
  if (what) add(roles, ROLES[what.role]);
  else unclassified.push(basename(path));
  let parsed = attempt(bytes);
  add(asGiven, parsed.code);
  const headerAdded = isHeaderless(bytes);
  if (headerAdded) {
    const asC = attempt(bytes, { confirmedUnit: 'C' });
    add(confirmed, asC.code);
    if (asC.readings?.length <= MAX_READINGS && bytes.length <= MAX_FILE_BYTES) confirmedAccepted += 1;
    parsed = attempt(withHeader(bytes) ?? '');
  }
  if (parsed.code !== 'read' && (what?.role === 'I' || what?.role === 'S')) add(refusedInside, parsed.code);
  files.push({ path, bytes, what, headerAdded, readings: parsed.readings ?? null });
}

// Exports of the same logger overlap: keep the longest and add only those that cover another time.
const byPlace = new Map();
for (const f of files.filter((x) => x.what && x.readings)) {
  const key = `${f.what.phase} ${f.what.post} ${f.what.role}`;
  byPlace.set(key, [...(byPlace.get(key) ?? []), f]);
}
const sameUnit = { overlappingPairs: 0, sharedTimes: 0, largestDifferenceC: 0 };
let droppedInside = 0;
const droppedReadings = { inside: 0, ambient: 0 };
for (const [key, list] of byPlace) {
  for (const a of list.filter((f) => !f.headerAdded)) {
    const at = new Map(a.readings.map((r) => [r.t, r.c]));
    for (const b of list.filter((f) => f.headerAdded)) {
      const shared = b.readings.filter((r) => at.has(r.t));
      if (shared.length) sameUnit.overlappingPairs += 1;
      sameUnit.sharedTimes += shared.length;
      for (const r of shared) sameUnit.largestDifferenceC = Math.max(sameUnit.largestDifferenceC, Math.round(Math.abs(r.c - at.get(r.t)) * 10) / 10);
    }
  }
  const kept = [];
  for (const f of list.sort((a, b) => b.readings.length - a.readings.length)) {
    const [from, to] = [f.readings[0].t, f.readings.at(-1).t];
    if (kept.every((k) => to < k.readings[0].t || from > k.readings.at(-1).t)) kept.push(f);
    else {
      const lost = f.readings.filter((r) => kept.every((k) => r.t < k.readings[0].t || r.t > k.readings.at(-1).t)).length;
      if ('IS'.includes(f.what.role)) { droppedInside += 1; droppedReadings.inside += lost; }
      if (f.what.role === 'A') droppedReadings.ambient += lost;
    }
  }
  byPlace.set(key, kept);
}

const skipped = {};
const uses = [];
let recordings = 0;
let noAmbient = 0;
for (const f of [...byPlace.values()].flat().filter((x) => 'IS'.includes(x.what.role))) {
  recordings += 1;
  const ambient = (byPlace.get(`${f.what.phase} ${f.what.post} A`) ?? []).flatMap((a) => a.readings).sort((a, b) => a.t - b.t);
  if (!f.readings.some((r) => nearest(ambient, r.t) !== null)) { noAmbient += 1; continue; }
  for (const use of findUses(f.readings, ambient, skipped)) uses.push({ ...use, f });
}

const countUses = (role) => {
  const mine = uses.filter((u) => u.f.what.role === role);
  return { found: mine.length, neverAtOrBelow8C: mine.filter((u) => u.cold === null).length };
};

const results = WINDOWS.map(({ id, hours, from, about }) => {
  const left = { neverAtOrBelow8C: 0, recordingEndsEarly: 0, startsInsideThePreviousWindow: 0 };
  const rows = [];
  let last = null;
  for (const use of uses) {
    const start = use[from];
    if (start === null) { left.neverAtOrBelow8C += 1; continue; }
    const end = start + hours * HOUR;
    if (last?.f === use.f && start < last.end) { left.startsInsideThePreviousWindow += 1; continue; }
    if (use.f.readings.at(-1).t < end) { left.recordingEndsEarly += 1; continue; }
    last = { f: use.f, end };
    const input = { readings: use.f.readings.filter((r) => r.t >= start && r.t <= end), fileHash: `${use.f.path} ${start}`, profile, batch };
    const result = assess(input);
    rows.push({ what: use.f.what, start, readings: input.readings, result, stress: stressTest(input), alone: judgeAlone({ profile, excursions: result.excursions, tabOutcome: result.verdict.outcome }) });
  }
  const only = (role, phase) => summarize(rows.filter((r) => r.what.role === role && (!phase || r.what.phase === phase)));
  return {
    id, about, repeatTripsWithLabelLimits: Object.fromEntries(LABELS.map((p) => [p.id, repeatTrips(rows, p)])), repeatTrips: { all: repeatTrips(rows), freezePreventive: repeatTrips(rows.filter((x) => x.what.role === 'I')), standard: repeatTrips(rows.filter((x) => x.what.role === 'S')) }, usesFound: uses.length, usesLeftOut: left, ...summarize(rows),
    freezePreventive: only('I'), standard: only('S'),
    freezePreventiveByPhase: { '1a, dummy vaccine': only('I', '1a'), '1b, dummy vaccine': only('I', '1b'), '2, real vaccine': only('I', '2') },
  };
});

// Whole recordings, as someone would attach them, and the time the largest take.
const whole = {};
const ms = (run) => { const t = performance.now(); const value = run(); return [value, Math.round((performance.now() - t) * 10) / 10]; };
const inside = files.filter((f) => f.readings && 'IS'.includes(f.what?.role ?? 'x'));
for (const f of inside) add(whole, assess({ readings: f.readings, fileHash: 'x', profile, batch }).verdict.rule);
const largest = files.filter((f) => f.readings).sort((a, b) => b.readings.length - a.readings.length || b.bytes.length - a.bytes.length).slice(0, 5).map((f) => {
  const text = f.headerAdded ? withHeader(f.bytes) : f.bytes;
  const [parsed, parseMs] = ms(() => parseLoggerCsv(text));
  const input = { readings: parsed.readings, fileHash: parsed.fileHash, profile, batch };
  return { readings: parsed.readings.length, kilobytes: Math.round(f.bytes.length / 1024), parseMs, assessMs: ms(() => assess(input))[1], stressTestMs: ms(() => stressTest(input))[1] };
});

const report = {
  source: {
    title: 'Long-range freeze-preventive vaccine carriers in Nepal: thermal data', authors: 'Sibole, Diesburg, Kumar (PATH; BP Koirala Institute of Health Sciences)',
    year: 2021, doi: '10.17632/j277dvs69g.1', licence: 'CC BY 4.0', note: 'The authors and their institutions did not take part in this work or endorse it.',
  },
  limits: { note: 'Bundled sample limits, invented for demonstration. Not the limits of a real product.', ...Object.fromEntries(['id', 'lowC', 'highC', 'budgetMinutes', 'singleExcursionMaxMinutes', 'absoluteMaxC', 'freezeLimitC', 'holdBelowFraction'].map((k) => [k, profile[k]])) },
  files: {
    csvFiles: paths.length, readByTheParserAsGiven: asGiven,
    acceptedByTheAppAsGiven: files.filter((f) => !f.headerAdded && f.readings && f.readings.length <= MAX_READINGS && f.bytes.length <= MAX_FILE_BYTES).length,
    headerAddedByThisScript: files.filter((f) => f.headerAdded).length, usableInThisStudy: files.filter((f) => f.readings).length,
    filesWithoutHeaderOnceCelsiusIsConfirmed: { readByTheParser: confirmed, acceptedByTheApp: confirmedAccepted },
    unitCheckOfFilesWithoutHeader: sameUnit,
    overTheAppsReadingLimit: files.filter((f) => f.readings?.length > MAX_READINGS).length, overTheAppsSizeLimit: files.filter((f) => f.bytes.length > MAX_FILE_BYTES).length,
  },
  classification: { byFileName: roles, leftOut: unclassified.length, leftOutFiles: unclassified },
  insideCarrier: { files: roles[ROLES.I] + roles[ROLES.S], notReadable: refusedInside, overlappingExportsLeftOut: droppedInside, readingsOnlyInThoseExports: droppedReadings, recordings, withoutAmbientLogger: noAmbient, stretchesLeftOut: skipped, uses: { freezePreventive: countUses('I'), standard: countUses('S') } },
  results,
  wholeRecordings: { files: inside.length, decidingRule: whole },
  timing: { note: `Differs between machines and runs. Node ${process.version}, ${process.arch}.`, largest },
};
writeFileSync(OUTPUT, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
