// Sample data. Everything here is invented for demonstration and is labelled "Sample data" on screen.

const MIN = 60000;
export const SAMPLE_DAY = Date.UTC(2026, 11, 1);
const iso = (minute) => new Date(SAMPLE_DAY + minute * MIN).toISOString();

const sampleSource = { kind: 'sample', title: 'Sample data: invented limits for demonstration', url: '' };

export const SAMPLE_PROFILES = [
  {
    id: 'sample-vaccine', name: 'Example vaccine (2–8 °C)', lowC: 2, highC: 8, budgetMinutes: 720,
    holdBelowFraction: 0.25, singleExcursionMaxMinutes: 240, absoluteMaxC: 25, freezeLimitC: 0,
    freezeSensitive: true, autoCloseMaxMinutes: 30, source: sampleSource,
  },
  {
    id: 'sample-insulin', name: 'Example insulin (2–8 °C)', lowC: 2, highC: 8, budgetMinutes: 2880,
    holdBelowFraction: 0.25, singleExcursionMaxMinutes: 720, absoluteMaxC: 30, freezeLimitC: 0,
    freezeSensitive: true, autoCloseMaxMinutes: 60, source: sampleSource,
  },
  {
    id: 'sample-room-temp', name: 'Example tablet (15–25 °C)', lowC: 15, highC: 25, budgetMinutes: 1440,
    holdBelowFraction: 0.25, singleExcursionMaxMinutes: 480, absoluteMaxC: 40, freezeLimitC: null,
    freezeSensitive: false, autoCloseMaxMinutes: 60, source: sampleSource,
  },
];

const PRIOR_NOTE = 'Sample history: warm time recorded before this demonstration.';
export const SAMPLE_BATCHES = [
  { id: 'SAMPLE-LOT-A', productProfileId: 'sample-vaccine', priorMinutes: 0, priorNote: '' },
  { id: 'SAMPLE-LOT-B', productProfileId: 'sample-vaccine', priorMinutes: 480, priorNote: PRIOR_NOTE },
  { id: 'SAMPLE-LOT-C', productProfileId: 'sample-vaccine', priorMinutes: 660, priorNote: PRIOR_NOTE },
  { id: 'SAMPLE-LOT-D', productProfileId: 'sample-vaccine', priorMinutes: 0, priorNote: '' },
  { id: 'SAMPLE-LOT-E', productProfileId: 'sample-vaccine', priorMinutes: 500, priorNote: PRIOR_NOTE },
  { id: 'SAMPLE-LOT-F', productProfileId: 'sample-vaccine', priorMinutes: 60, priorNote: PRIOR_NOTE },
];

export const SAMPLE_SHIPMENT = {
  id: 'SAMPLE-SHP-B',
  origin: 'Distribution centre',
  destination: 'Regional clinic',
  legs: [
    { name: 'Road to airport', custodian: 'Carrier A', start: iso(0), end: iso(480) },
    { name: 'Airport handover', custodian: 'Airport handler', start: iso(480), end: iso(720) },
    { name: 'Flight and last mile', custodian: 'Carrier B', start: iso(720), end: iso(1440) },
  ],
};

const DAY = 1440;
const pastTrip = (n, daysBefore, perLeg, destination = SAMPLE_SHIPMENT.destination) => ({
  id: `SAMPLE-SHP-H${n}`, origin: SAMPLE_SHIPMENT.origin, destination, legs: [], source: 'sample',
  recorded: { at: SAMPLE_DAY - daysBefore * DAY * MIN, warmMinutes: perLeg.reduce((s, l) => s + l.minutes, 0), perLeg },
});
/**
 * Six earlier trips on the sample route, recorded without files: the history route memory and the pre-ship
 * check read. Two incidents fall within 60 days of the sample trip, so the bad handover is the third.
 */
export const SAMPLE_ROUTE_HISTORY = [
  pastTrip(1, 85, []),
  pastTrip(2, 70, [{ name: 'Road to airport', custodian: 'Carrier A', minutes: 30 }]),
  pastTrip(3, 55, []),
  pastTrip(4, 40, [{ name: 'Airport handover', custodian: 'Airport handler', minutes: 90 }]),
  pastTrip(5, 25, []),
  pastTrip(6, 10, [{ name: 'Flight and last mile', custodian: 'Carrier B', minutes: 45 }]),
  // A second, gentler route, so the dispatch plan has a choice to make.
  ...[0, 10, 0, 15, 20, 0].map((minutes, i) => pastTrip(7 + i, 80 - 12 * i, minutes ? [{ name: 'City van', custodian: 'Carrier C', minutes }] : [], 'City hospital')),
];

/** Builds a 24-hour CSV at one reading every 10 minutes from (minute, °C) keyframes, joined by straight lines. */
function csv(keyframes) {
  const lines = ['timestamp,temperature_c'];
  for (let minute = 0; minute <= 1440; minute += 10) {
    const next = keyframes.findIndex(([m]) => m >= minute);
    const [m1, c1] = keyframes[next];
    const [m0, c0] = next > 0 ? keyframes[next - 1] : keyframes[next];
    const c = m1 === m0 ? c1 : c0 + ((c1 - c0) * (minute - m0)) / (m1 - m0);
    lines.push(`${iso(minute)},${c.toFixed(2)}`);
  }
  return `${lines.join('\n')}\n`;
}

/** The late logger file of the replay: 120 warm minutes a day after the handover. The same bytes as docs/samples/sample-late-logger.csv. */
export const SAMPLE_LATE = {
  batchId: 'SAMPLE-LOT-B',
  summary: 'Sample: late logger file for the same batch (batch SAMPLE-LOT-B)',
  description: 'A second logger file for the batch arrived after the release was signed. It was warm for 120 minutes.',
  filename: 'sample-late-logger.csv',
  csv: `timestamp,temperature_c\n${Array.from({ length: 25 }, (_, i) => i * 10)
    .map((m) => `${iso(1440 + m)},${m === 60 || m === 180 ? 8 : m > 60 && m < 180 ? 10 : 5}\n`).join('')}`,
};

export const SAMPLE_CASES = [
  {
    batchId: 'SAMPLE-LOT-A',
    summary: 'Sample: door open during loading (batch SAMPLE-LOT-A)',
    description: 'Sample case 1, a small slip. The door stayed open during loading and the box read 9 °C for 20 minutes.',
    filename: 'sample-small-slip.csv',
    logger: 'SAMPLE-LOG-1',
    // 20 minutes above 8 °C (06:05 to 06:25), peak 9 °C.
    csv: csv([[0, 5], [350, 5.2], [360, 7], [370, 9], [380, 9], [390, 7], [400, 5.3], [1440, 5]]),
  },
  {
    batchId: 'SAMPLE-LOT-B',
    shipmentId: 'SAMPLE-SHP-B',
    summary: 'Sample: warm at the airport handover (batch SAMPLE-LOT-B)',
    description: 'Sample case 2, a bad handover. A three-leg trip was warm for 182 minutes, mostly while the box waited at the airport.',
    filename: 'sample-bad-handover.csv',
    logger: 'SAMPLE-LOG-2',
    // 140 minutes above 8 °C during the handover (08:20 to 10:40, peak 13 °C) and 42 minutes with Carrier B.
    csv: csv([[0, 5], [180, 4.6], [360, 5.2], [480, 5.5], [490, 6.6], [500, 8], [510, 9.4], [540, 12], [580, 13],
      [610, 11], [630, 9.2], [640, 8], [650, 7.2], [690, 5.5], [840, 5], [1050, 5.4], [1070, 7.4], [1080, 9.4],
      [1090, 10], [1110, 9], [1120, 7], [1140, 5.5], [1440, 5]]),
  },
  {
    batchId: 'SAMPLE-LOT-C',
    summary: 'Sample: two-hour delay at the clinic (batch SAMPLE-LOT-C)',
    description: 'Sample case 3, the last straw. A two-hour delay at the clinic would pass a single-incident check. On this batch\'s tab it is one incident too many.',
    filename: 'sample-last-straw.csv',
    logger: 'SAMPLE-LOG-2',
    // 120 minutes above 8 °C (10:05 to 12:05), peak 10 °C.
    csv: csv([[0, 5], [590, 5.4], [600, 6], [610, 10], [720, 10], [730, 6], [740, 5.2], [1440, 5]]),
  },
  {
    batchId: 'SAMPLE-LOT-D',
    summary: 'Sample: in range on paper, but only just (batch SAMPLE-LOT-D)',
    description: 'Sample case 4, the near miss. No reading left the safe range, so an alarm stays silent. The box sat at 7.8 °C for five hours, closer to the limit than a logger is accurate.',
    filename: 'sample-near-miss.csv',
    logger: 'SAMPLE-LOG-1',
    // Never above 8 °C: five hours at 7.8 °C (09:00 to 14:00). A logger reading a little over 0.2 °C low would hide a long excursion.
    csv: csv([[0, 5], [480, 5.2], [540, 7.8], [840, 7.8], [900, 5.4], [1440, 5]]),
  },
];
