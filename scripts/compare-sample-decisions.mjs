// Replay with: node scripts/compare-sample-decisions.mjs
import { readFile } from 'node:fs/promises';
import { SAMPLE_BATCHES, SAMPLE_CASES, SAMPLE_PROFILES } from '../src/core/sample.js';
import { assess, parseLoggerCsv } from '../src/engine/index.js';

const priorFiles = new Map();
const lateFile = {
  batchId: 'SAMPLE-LOT-B',
  filename: 'sample-late-logger.csv',
  csv: await readFile(new URL('../docs/samples/sample-late-logger.csv', import.meta.url), 'utf8'),
};

function summarize(result) {
  return { recommendation: result.verdict.outcome, rule: result.verdict.rule, minutesLeft: result.tab.balanceMinutes };
}

function compare({ batchId, filename, csv }) {
  const lot = SAMPLE_BATCHES.find(({ id }) => id === batchId);
  const profile = SAMPLE_PROFILES.find(({ id }) => id === lot.productProfileId);
  const batch = { budgetMinutes: profile.budgetMinutes };
  const parsed = parseLoggerCsv(csv);
  const input = { readings: parsed.readings, fileHash: parsed.fileHash, profile };
  const entries = priorFiles.get(batchId) ?? [];
  const singleTicket = assess({ ...input, batch });
  const cumulative = assess({ ...input, batch: { ...batch, priorMinutes: lot.priorMinutes }, entries });
  priorFiles.set(batchId, [...entries, cumulative]);
  return {
    batchId, filename, initialWarmMinutes: lot.priorMinutes, earlierLoggerFiles: entries.length,
    singleTicket: summarize(singleTicket), cumulative: summarize(cumulative),
  };
}

const files = [...SAMPLE_CASES, lateFile].map(compare);
const changed = files.filter(row => row.singleTicket.recommendation !== row.cumulative.recommendation);
console.log(JSON.stringify({
  population: 'All four synthetic onboarding logger files plus the late-file walkthrough. One batch appears twice.',
  method: 'Each file runs through the same production rules and sample profile twice. The single-ticket run starts with zero prior warm minutes and no earlier files. The cumulative run includes the recorded initial exposure and preceding files for the same batch.',
  interpretation: 'Recommendations on designed examples. No independent ground truth, practitioner timing, financial outcomes or estimates of field performance.',
  filesCompared: files.length, distinctBatches: new Set(files.map(row => row.batchId)).size,
  changedRecommendations: changed.length, distinctBatchesWithChanges: new Set(changed.map(row => row.batchId)).size,
  files,
}, null, 2));
