# User guide

Decision support only. A qualified person makes the release decision. Sample profiles are examples, not real stability authorizations.

## 1. Create or choose a batch

Open the **Cold Tab** overview. Under **Batches**, create a batch with its validated profile, earlier warm minutes/evidence and optional value. Batch IDs use letters, numbers, dots, dashes and underscores (up to 80 characters). A profile change does not refill its original budget.

Use **Product profiles** to see the source, version and allowance type. Ask the quality team to validate limits; do not substitute a similar product's allowance.

## 2. Link a deviation ticket and attach the logger file

Open the ticket's **Cold Tab** panel and choose the batch. Attach the logger CSV. The attachment event assesses it; **Check attachments now** retries processing when appropriate. If the file has no header row, the panel shows what it read and asks whether the readings are in °C. Say how you know, and press **Confirm °C and assess**. If you do not know, export the file again with its unit.

An exact file already counted on the batch is not charged again, even if attached under another name/ticket. A malformed/Fahrenheit/conflicting file shows an error and does not spend the tab. Split parents cannot receive new files; choose the child that actually travelled.

## 3. Read the evidence

The top of the panel holds what you need to decide: the recommendation, what is left on the batch, any warning, and the sign-off. Four tabs below hold the rest: **Evidence** (incidents, chart, excursions), **Batch history** (every file, how the tab ran down, similar incidents), **Handovers** (custody and claim packs) and **Record** (checklist, Confluence report, logger serial, engine version).

- **Verdict:** recommendation and the first matching rule. Release is not a qualified person's authorization.
- **Data quality:** clean/review/suspect. Clock, sensor, cadence, duplicates, gap and handover checks are separate from the verdict. Missing time is not silently charged; review it.
- **Batch tab:** original budget, used warm time and current balance across tickets.
- **Chart/excursions:** crossings, durations, temperatures and heuristic shapes. A shape is a suggestion, not a diagnosed cause.
- **Judged alone, and on the tab:** each warm incident compared with its own limits versus the actual verdict. Passing incidents alone do not authorize cumulative exposure.
- **Custody/similar incidents:** attribution and recorded history, not a forecast.

The compact **Cold Tab** sidebar shows the stored state: Not linked, No file yet, an advised outcome, or the signed decision. Full details stay in the panel.

## 4. Record handovers

Use the handover editor to enter route, custodian and times. Warm minutes are attributed to recorded legs; time outside all legs remains unattributed. These edits do not change the batch's actual warm time. Claim packs use the custodian with most attributed warm time; a person decides whether to send them.

## 5. Sign off

The procedure-page owner/default approver can sign; without either configured, any ticket editor may sign and the panel warns. Sign in and supply a reason of the required minimum length. Decide release/reject based on your qualified assessment and source evidence, not just the UI colour.

The app stores signer/time/reason/fingerprint, writes a Jira comment/property and attempts a matching workflow transition. A release against a reject recommendation, or a reject against release, is marked as an override. A hold released after review is not labelled an override by this model.

New evidence clears the current decision, follow-up and that ticket's saving confirmation; a replacement sign-off also needs fresh follow-up. A Confluence report is saved if configured; **Recalculate from stored data** checks reproducibility. Report failure does not erase the recorded Jira decision.

## 6. Record what happened

After sign-off, **What happened to the batch** records used/scrapped with optional note. A rejected batch cannot be recorded as used. Used confirms an existing qualifying saved-loss record; scrapped after release removes it. This is outcome tracking, not medical advice or an inferred monetary benefit.

The outcome is shown on the panel, indexed for Jira search and included in labels/comments. It does not rewrite an already-published report.

## 7. Split a batch

Under **Batches → Split a batch**, select an unsplit parent and enter 2–20 distinct child IDs separated by commas. Every child inherits all warm time already used by the parent and then tracks future exposure independently. The parent becomes closed to new files.

Check IDs carefully: the current UI has no undo/merge. Splits are not transactional under concurrent/storage failures; ask the admin to verify records if a split fails.

## 8. Plan a route

Under **Pre-ship check**, choose batch/route. The usual route cost is P75 of recent recorded trips, including trips without incidents, with at least five trips required. It is historical evidence, not a forecast.

Read remaining budget, after-trip balance, sample flags and recommendation/reason. If history is insufficient, do not invent a cost. Overdrawn batches must not be treated as having capacity. A draft pre-ship clearance is unsigned decision support, never an approval.

## 9. Overview and Jira search

- **Impact:** file outcome counts, comparison misses, quality flags, open/manual/automatic decisions, overrides, outcomes and median manual time.
- **Saved loss:** qualifying released batches compared with the configured blanket scrap rule; confirmed-used count; no value recorded means no money inferred.
- **Routes:** incidents, custodians, P75 and corrective-action ticket.
- **Jira searches:** waiting sign-off, holds, rejects, data quality, overrides, low balance and missing follow-up. JQL indexing may lag.

Counts are stored-file/site counts, not unique patients, guaranteed savings or clinical efficacy.

## 10. Ask Excursion Analyst

Examples:

- “Explain the excursion on COLD-2.”
- “Why did COLD-2 get a hold?”
- “Draft an impact assessment for COLD-2.”
- “Draft a pre-ship clearance for SAMPLE-LOT-B to the Regional clinic.”

Replace ticket IDs with yours. The agent must quote stored numbers, distinguish sample limits/history, ask when the route is ambiguous, and leave the decision to a person. It cannot change a profile, verdict or tab. If the rule walk doesn't reproduce the stored verdict, stop and ask the quality/admin team to investigate.

## Evidence and help

See [feature catalogue](features.md), [FAQ](faq.md), [support](support.md), and [proof index](proof/README.md). Live screenshots are dated in the proof index. Keyboard and screen-reader acceptance has not been claimed.
