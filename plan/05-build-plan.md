# 5. Build plan

Build in this order. Each phase ends with something that works on its own. Do not start a phase until the one before it passes its check.

The submission deadline is 22 December 2026, 12:00 PST (23 December, 01:30 IST). The phases are ordered by importance, so if time runs short, stop at the end of a phase and submit what works.

## Phase 0: Setup

1. Install Node 20 or later and the Forge CLI (`npm install -g @forge/cli`), then `forge login`.
2. Create a free development site with `forge site provision`. It comes with Jira, Confluence, Jira Service Management and Rovo, plus demo data.
3. Create the app from a Jira issue panel template with Custom UI.
4. Deploy the empty app and install it on the development site.
5. In Jira, create a project "Cold Chain Deviations" with an issue type "Deviation".

**Check:** the empty panel shows on a Deviation ticket.

## Phase 1: Engine

Build the engine as plain functions with no Forge imports, test-first, from `04-engine-spec.md`.

1. File reader and validation.
2. Excursion finder with straight-line crossing.
3. Mean kinetic temperature.
4. Custody split.
5. Tab update with both no-double-counting rules.
6. Verdict rules, in order, returning the rule that fired.

**Check:** every test value and edge case in `04-engine-spec.md` passes.

## Phase 2: The main loop in Jira

1. Storage for profiles, batches, logger files and tab entries.
2. A trigger on ticket created and updated that finds a new attachment and runs the engine.
3. The panel: temperature chart with the safe range shaded, the tab as a bar and a list, the verdict with the rule that fired.
4. The workflow: Quarantined, Under assessment, Released, Rejected. Block Released without an approver and a reason.
5. Write the verdict and balance to issue properties.
6. The seeder: on first open, create three profiles, three batches and the three sample cases.

**Check:** on a fresh install, the three sample tickets show release, hold and reject without any setup.

## Phase 3: Custody

1. Shipment and leg records, with a short form to enter legs by hand.
2. The custody table in the panel, including a "not attributed" row.
3. The web trigger for the CargoFlow feed, protected by a shared secret.
4. Map CargoFlow custody events to legs, and sensor readings to a logger file.

**Check:** the sample trip shows 0, 140 and 42 minutes. A message with a wrong secret is rejected.

## Phase 4: Report and portal

1. Create a Confluence page per verdict: numbers, chart data, custody table, rule fired, approver, engine version, profile version, fingerprint.
2. A "recalculate" action that re-runs the stored inputs and confirms the same verdict.
3. A service desk request type "Report a delivery temperature" with an attachment field.
4. A first-answer comment on the request: hold or use, and what happens next.

**Check:** a signed-off sample ticket links to its report page. A portal request with the sample file gets its comment.

## Phase 5: Rovo

1. Actions: `assess_excursion`, `get_lot_budget`, `lane_risk`, and one that returns the context for a report.
2. The `rovo:mcp` module listing the first three as tools.
3. The Excursion Analyst agent. Its prompt must say: quote numbers from actions exactly, never compute or change a verdict, say when data is missing.
4. The skill: how to read a Cold Tab verdict and explain it.

**Check:** from a Rovo Studio agent, each tool returns the same numbers as the panel. The agent's draft report for the hold case contains 182 minutes and 58 minutes left.

## Phase 6: Teamwork Graph

1. Link each product profile to its procedure page in Confluence.
2. Look up the page owner and set the approver.
3. Look up the team for a route and assign corrective-action tickets to it.
4. Look up the goal linked to the ticket and show it in the panel.
5. A default approver setting for when a lookup returns nothing.

**Check:** changing the owner of the procedure page changes the approver on the next ticket.

## Phase 7: Looking ahead

1. Route memory and the repeat-problem ticket.
2. Pre-ship check screen.
3. Incident fingerprint and similar-incident list.
4. Saved-loss figure and the goal update.
5. Claim pack.

**Check:** each feature meets its "done when" line in `02-features.md`.

## Phase 8: Proof, polish and submission

1. Replace sample profiles with sourced ones where possible, and show the source in the screen.
2. Do the two user interviews (see `06-judging-and-submission.md`).
3. Review every screen for the honest-label rules.
4. Test a fresh install on a second site.
5. Submit to the Marketplace and keep the review ticket link.
6. Record the video and write the Devpost entry.

**Check:** every box in the submission checklist is ticked.

## Order if time is short

| Must ship | Can be cut |
| --- | --- |
| Phases 0 to 2 (the main loop and sample data) | Phase 7 entirely |
| The custody table from phase 3 with hand-entered legs | The CargoFlow feed |
| The report page from phase 4 | The portal |
| The three MCP tools from phase 5, working live | The skill |
| The approver lookup from phase 6 | The team and goal lookups |
| Phase 8 | |

One bonus feature that works live is worth more than three that are promised.
