# Proof: checks on a live site

Screenshots taken on 13 December 2026 on a Jira development site, with versions 4.1.0 to 4.4.0 of the app deployed to the Forge development environment. Each picture shows one feature working with real Forge storage, the Jira and Confluence REST APIs and the Teamwork Graph. The checklist with pass and fail results is in [`../setup.md`](../setup.md#checked-on-a-live-site).

Everything on the three `SAMPLE-LOT` batches is sample data. Batch `GARD-LOT-7` is a test batch on the Gardasil 9 profile, whose limits come from the WHO-prequalified package insert.

## Version 4.6.0 live checks (21 December 2026)

The current `main` was deployed to Forge development as version 4.6.0 and each new feature was used by hand on the same development site in a signed-in browser. Pictures 24–45 and the five new GIFs come from that session. Pictures 01–23 stay labelled as versions 4.1.0–4.4.0.

What the session changed on the site: batch `DEMO-LOT-9` was created (90 min prior warm time) and split into `DEMO-LOT-9-A` and `DEMO-LOT-9-B`; COLD-1 got a "used" outcome and was moved to Done; the Cold Tab release sign-off validator was added to the Done transition of the COLD workflow.

| Picture | What it shows |
| --- | --- |
| [24](24-hub-batches-after-split.jpg) | Overview after a split: the parent is marked Split, each sub-lot starts with the parent's 1 h 30 min used |
| [25](25-hub-impact.jpg) | Impact tab: 8 files (4 release, 3 hold, 1 reject), 3 caught by the tab, median time to decision, overrides, waiting for sign-off |
| [26](26-hub-impact-jira-searches.jpg) | Caught-by-the-tab table and the seven ready-made Jira searches built on the indexed fields |
| [27](27-ticket-verdict-and-data-quality.jpg) | Ticket panel: Hold banner, stat cards, data quality "Clean" |
| [28](28-ticket-chart-and-judged-alone.jpg) | Chart with excursion shapes and the start of "Judged alone, and on the tab" |
| [29](29-ticket-judged-alone-table.jpg) | Both incidents pass alone; the tab says hold. Similar past incidents |
| [30](30-ticket-custody-repeat-route-signoff.jpg) | Custody legs, repeat-route warning linking COLD-5, claim pack, sign-off with the approver from the Teamwork Graph |
| [31](31-issue-context-card.jpg) | The compact issue-context card in the Jira sidebar with the Released and Release lozenges |
| [32](32-outcome-recorded.jpg) | Outcome follow-up recorded: "the batch was used", with who and when |
| [33](33-admin-health-check.jpg) | Settings health check: storage, schema 2, engine 1.1.0, batches, Confluence and Teamwork Graph OK; three admin to-dos flagged honestly |
| [34](34-rovo-impact-assessment.jpg) | Rovo Excursion Analyst drafts an impact assessment for COLD-2 from Cold Tab tools |
| [35](35-rovo-impact-rule-and-custody.jpg) | The same draft: rule `low-balance`, hold, custody minutes that match the panel |
| [36](36-rovo-pre-ship-clearance.jpg) | Rovo drafts a pre-ship clearance: do not ship, overdrawn by 32 min |
| [37](37-rovo-pre-ship-draft-note.jpg) | The draft note with a blank "Cleared by" line for a person |
| [38](38-workflow-validator-in-rule-picker.jpg) | Jira's rule picker lists "Cold Tab release sign-off" as a validator |
| [39](39-workflow-validator-on-done.jpg) | The validator on the Done transition |
| [40](40-workflow-validator-blocks-done.jpg) | Moving unsigned COLD-2 to Done fails with Cold Tab's message. Through REST, COLD-2 got HTTP 400 and signed COLD-1 got 204 |
| [41](41-hub-saved-loss.jpg) | Saved loss: 1 batch kept, worth 48,000, linked to its goal |
| [42](42-hub-routes.jpg) | Routes with trips, incidents, usual cost, team and the corrective-action ticket |
| [43](43-hub-incidents.jpg) | Every assessed file with its verdict, including the JSM requests CCR-1 and CCR-2 |
| [44](44-hub-pre-ship-check-result.jpg) | Pre-ship check result, same numbers as the Rovo draft. The split parent is not offered for shipping |
| [45](45-hub-product-profiles.jpg) | Product profiles with sources and versions; sample limits badged |
| [46](46-hub-needs-a-decision.jpg) | Needs a decision: stale releases first, then reject, holds, and the sensitive near miss (COLD-8). 22 December build |
| [47](47-hub-dispatch-plan.jpg) | Dispatch plan: SAMPLE-LOT-E, with 3 h 40 min left, goes on the gentle City hospital route |
| [48](48-rovo-dispatch-plan.jpg) | Rovo's answer to "Which batch should go to which route today?", closing notes: a record, not a forecast; sample data; reserves nothing |
| [49](49-stale-release-blocked-in-jira.jpg) | Jira refuses to move COLD-6 to Done: its signed release has no current evidence record |
| [50](50-stress-test-near-miss.jpg) | Stress test on COLD-8: no alarm, but a 0.21 °C logger error turns Release into Hold, so a person must decide. Version 4.10.0 |

## Late file and logger recheck (22 December 2026)

One session on the development build of commit `44878ce`, in the order the pictures show. All tickets and limits are sample data. It signed COLD-2 and COLD-8, created COLD-14 for the late file, and left comments on those tickets.

| Picture | What it shows |
| --- | --- |
| [51](51-release-signed-beside-verdict.jpg) | COLD-2 is released with 58 min left. The signature covers 1 logger file |
| [52](52-late-file-reopens-release.jpg) | One press sends a late file on a second ticket, COLD-14. COLD-2 goes to the top of the list: new evidence arrived after the release was signed |
| [53](53-release-needs-fresh-review.jpg) | COLD-2 now needs a fresh review: 2 files, 1 h 2 min over budget, and the file that changed the balance. The earlier signature stays as history |
| [54](54-rejected-on-both-files.jpg) | The same person rejects the batch, this time signing against both files |
| [55](55-logger-recheck-release-at-risk.jpg) | Logger recheck: SAMPLE-LOG-1 read 0.3 °C low. The COLD-8 release is at risk (12 h left becomes 6 h 55 min); three others stand |
| [56](56-logger-finding-reopens-release.jpg) | After the finding is recorded, COLD-8 needs a fresh signature. Both results are in view and the stored verdict is unchanged |
| [57](57-one-screen-decision.jpg) | Version 4.18.0, COLD-16. The new ticket layout: what is left, the stress test and the sign-off on one screen |
| [58](58-sign-off-and-four-tabs.jpg) | The same ticket. The evidence, batch history, handovers and record sit in four tabs under the sign-off |
| [59](59-signed-ticket-told-about-late-file.jpg) | COLD-15. After the late file, the signed ticket got a comment: the release no longer covers the batch, now 1 h 2 min over |

The session also exposed two faults, fixed the same day: a release overtaken by new evidence was still counted as a batch kept from scrap, and the recheck said "No signed decision is in doubt" right after opening a review.

Also checked through Jira REST: `coldTabVerdict = "hold"` returns COLD-7, COLD-2, CCR-1; `coldTabOutcome = "used"` returns COLD-1; COLD-1 carries the labels `coldtab-release` and `coldtab-used`.

New GIFs in [`../media/`](../media/): `agent-impact-assessment.gif`, `agent-pre-ship-clearance.gif`, `workflow-validator-block.gif`, `batch-split.gif`, `outcome-follow-up.gif`.

Not covered by this session: an accepted call to the transport feed, an outside-client MCP session and a fresh-site install.

Other evidence: [output index](output/README.md) (actual tool returns), [test run](output/test-run.txt) (189 passing), [diagrams](../diagrams/).

## Settings

| Picture | What it shows |
| --- | --- |
| [01](01-settings-sample-data-top-up.jpg) | Sample data is loaded. **Add new sample data** adds what an upgrade brings (here the two sourced profiles and six earlier trips) without creating tickets again |
| [02](02-settings-procedure-page-linked.jpg) | A Confluence procedure page is linked to a product. Its owner becomes the approver |
| [03](03-settings-route-team-from-teamwork-graph.jpg) | The team that owns a route. The team list and the members were read from the Teamwork Graph |

## Overview page

| Picture | What it shows |
| --- | --- |
| [22](22-overview-stats-row.jpg) | Version 4.4.0: the stats row above the tabs (batches on a tab, batches that need attention, files assessed, routes with a corrective action, batches kept from scrap) |
| [04](04-overview-batches.jpg) | Every batch with its budget, the warm time used and what is left |
| [05](05-overview-incidents.jpg) | Every assessed file with its verdict |
| [06](06-overview-routes-corrective-ticket.jpg) | Route memory: 3 incidents within 60 days flagged the route and opened one corrective-action ticket, COLD-5 |
| [07](07-overview-pre-ship-check.jpg) | Pre-ship check: the batch has 58 min left and the route usually costs 1 h 30 min, so the answer is "Do not ship this way" |
| [19](19-corrective-action-ticket.jpg) | The corrective-action ticket itself: the three incidents, and the warm time by who had the goods |
| [08](08-overview-saved-loss.jpg) | Saved loss: one batch kept that a blanket "scrap over 1 h" rule would have thrown away, worth 48,000, counted towards the goal its ticket supports |

## The ticket panel

| Picture | What it shows |
| --- | --- |
| [23](23-ticket-verdict-banner-and-stats.jpg) | Version 4.4.0: the verdict as a banner naming the recommendation and the rule, then four stat cards (left on the tab, added by this file, used so far, budget) |
| [09](09-ticket-assigned-to-page-owner.jpg) | The ticket is assigned to the owner of the procedure page |
| [10](10-ticket-hold-verdict-and-batch-tab.jpg) | Hold, the rule that fired, and the batch tab |
| [11](11-ticket-chart-shapes-similar-incidents.jpg) | The temperature chart, each excursion with its shape (drift, spike), and similar past incidents |
| [12](12-ticket-custody-route-flag-approver.jpg) | Who held the goods while they were warm, the repeat-incident flag with its ticket, and the approver "from the Teamwork Graph" |
| [20](20-ticket-goal-and-drafted-update.jpg) | The goal the ticket supports, read from the Teamwork Graph, and the update drafted for it because the release was kept from a blanket scrap rule |
| [21](21-ticket-handover-editor-and-similar-incident.jpg) | After the handover editor: the warm 2 h goes to the custodian entered, the route is set, and a similar past incident (same shape and product) is listed |
| [13](13-ticket-claim-pack-link.jpg) | The claim pack made for the custodian with the most warm time |

## A sourced profile with a one-time allowance

| Picture | What it shows |
| --- | --- |
| [14](14-sourced-profile-first-excursion-release.jpg) | Gardasil 9, limits linked to the package insert. The first excursion (2 h at 12 °C) is inside the 96 h allowance: Release, for a person to confirm |
| [15](15-sourced-profile-second-excursion-hold.jpg) | A second excursion on the same batch: Hold, "More than one excursion on a one-time allowance" |

## Confluence

| Picture | What it shows |
| --- | --- |
| [16](16-confluence-claim-pack.jpg) | The claim pack page |
| [17](17-confluence-decision-report.jpg) | The decision report saved at sign-off, with the reason, the numbers, engine version 1.1.0 and the re-run check |

## Rovo

| Picture | What it shows |
| --- | --- |
| [18](18-rovo-agent-pre-ship-check.jpg) | The Excursion Analyst agent answers "Can SAMPLE-LOT-B ship to the Regional clinic?" with the `pre-ship-check` tool. Its numbers match the overview page: 58 min left, a usual cost of 1 h 30 min, over by 32 min |

## GIF tours

The four older GIFs in [`../media/`](../media/) are built from pictures 01–23. The five 4.6.0 GIFs are direct recordings of the live session.
