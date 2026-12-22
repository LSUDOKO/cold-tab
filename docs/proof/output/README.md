# Executable sample-code proof

`npm run proof` runs the core and tool functions against bundled sample fixtures and the in-memory Jira and Forge adapters in `test/support.mjs`.

The fake clock starts at 10 December 2026 UTC; timestamps in the JSON are fixture execution timestamps, not the capture date. Ticket IDs such as `CCD-103` and `acc-qp` are fake; live-site keys differ.

## Files and what they establish

| File | Actual function/result |
| --- | --- |
| [01-judged-alone-and-quality.json](01-judged-alone-and-quality.json) | Hold sample: two incidents (140/42 min), both pass alone; cumulative hold/low-balance; clean quality |
| [02-explain-verdict.json](02-explain-verdict.json) | Nine rules, low-balance first match, later rules not reached; `reproduced: true` |
| [03-pre-ship-clearance.json](03-pre-ship-clearance.json) | 58 min current capacity, usual 90 min/7 trips, after-trip -32 min, sample/history basis, draft flag |
| [03-pre-ship-clearance-note.txt](03-pre-ship-clearance-note.txt) | Exact draft text, corrected to describe overdrawn rather than positive capacity; no record/approval |
| [04-lozenges.json](04-lozenges.json) | Stored-state sidebar labels: Released / Hold advised / Reject advised |
| [05-outcome-property-and-labels.json](05-outcome-property-and-labels.json) | After a manual release and used follow-up: property, coldtab-hold/coldtab-used labels and adapter comment |
| [06-split.json](06-split.json) | Two children inherit 20 used minutes, same budget/profile version and parent ID |
| [07-impact.json](07-impact.json) | 4 files; 2 release/1 hold/1 reject, 2 caught by tab, 1 manual/1 automatic decision, 2 open, 1 used, 1 confirmed qualifying saving with no value |
| [08-onboarding-and-jql.json](08-onboarding-and-jql.json) | Actual setup-state checklist and seven native Jira searches |
| [09-health-check.json](09-health-check.json) | Schema 2/storage/batches OK; sample sources and missing optional/configuration items warn |
| [10-assess-excursion-tool.json](10-assess-excursion-tool.json) | Stored recommendation remains hold while signed decision is released and outcome is used; detailed evidence and provenance |
| [11-labels-example.json](11-labels-example.json) | Label add/remove selection for recommendation, quality and override |
| [12-late-evidence-release-review.json](12-late-evidence-release-review.json) | A second ticket adds 120 minutes, bringing the signed batch from +58 to −62 minutes. The validator changes from allow to refuse, Rovo/MCP return review required, and re-uploading the same file creates no new assessment |
| [13-stress-test-near-miss.json](13-stress-test-near-miss.json) | A file that never left the range still gets Release, but 0.21 °C of logger error would make it Hold. Status `sensitive`, not closed by rule |
| [14-dispatch-plan.json](14-dispatch-plan.json) | Seven batches (six samples and one test batch) against two routes. The batch with 3 h 40 min left goes on the gentle route, one with 11 h left on the hard one; overdrawn and undecided batches are not plannable |
| [15-single-ticket-comparison.json](15-single-ticket-comparison.json) | The five sample files with and without batch history: three recommendations change |
| [16-logger-recheck.json](16-logger-recheck.json) | Logger SAMPLE-LOG-1 found to read 0.3 °C low: two files corrected, the signed near miss is at risk (Release becomes Hold), the small slip stands. After the review is opened, the validator changes from allow to refuse |
| [17-real-vaccine-carriers.json](17-real-vaccine-carriers.json) | The same engine on public recordings from vaccine carriers. [Method and limits](../../real-data.md) |
| [test-run.txt](test-run.txt) | Automated test capture, 22 December 2026, 188 passing cases |

## Execution order matters

The script first loads/migrates sample data, captures the hold/rule/draft/lozenge results, then manually releases the hold sample and records used, then splits the release sample. Hub/health/tool outputs reflect this later state. That is why the original recommendation still says hold while the current ticket decision says released.

The fake clock advances by seconds, so the median manual decision time is **0 min**. Do not claim a real-world speed improvement. No monetary value is present in the qualifying saving; do not replace it with an invented currency amount.

## Reproduce

From the repository root:

```bash
nvm use
npm run check
npm run proof
```

The generator needs no credentials/network. CI re-runs it and checks committed JSON/draft text for drift on Node 22/24. Test durations/timestamps in a test-run capture may differ; the evidence is the pass/fail result, not timing performance.

Live UI, new Rovo orchestration and external MCP authentication remain pending; see [setup](../../setup.md), [agent cases](../../agent-tests.md), [MCP test](../../mcp-outside-test.md).
