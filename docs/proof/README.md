# Proof: checks on a live site

Screenshots taken on 13 December 2026 on a Jira development site, with versions 4.1.0 to 4.4.0 of the app deployed to the Forge development environment. Each picture shows one feature working with real Forge storage, the Jira and Confluence REST APIs and the Teamwork Graph. The checklist with pass and fail results is in [`../setup.md`](../setup.md#checked-on-a-live-site).

Everything on the three `SAMPLE-LOT` batches is sample data. Batch `GARD-LOT-7` is a test batch on the Gardasil 9 profile, whose limits come from the WHO-prequalified package insert.

## Decision-insight evidence (18 December 2026)

The original 4.5.0 feature build was deployed to Forge development. Local code now passes 93 tests; subsequent draft-wording, split-validation, permission and saved-confirmation corrections need another deploy. **No new live screenshots are claimed.** Browser access was unavailable; the 23 images below still prove versions 4.1.0–4.4.0 only.

- [Output index](output/README.md): actual sample-core JSON/text, not live API/MCP transcripts.
- [Test run](output/test-run.txt): 93 passing tests.
- [Mermaid diagrams](../diagrams/): source, rendered SVG and PNG, visually checked in a clean headless browser. These are diagrams, not application screenshots.
- [New feature details](../features.md), [agent cases](../agent-tests.md) and [outside-client test](../mcp-outside-test.md).

Pending screenshots: incident-alone comparison/quality panel, outcome follow-up, hub Impact/Split/JQL, settings health/graph reads and dynamic sidebar. Capture these on the deployed build after the new UI/access checks; do not relabel old images as new proof.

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

The GIFs in [`../media/`](../media/) are built from these screenshots: the overview page, the ticket panel, the sourced profile and the paper trail.
