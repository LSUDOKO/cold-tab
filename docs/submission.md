# Submission draft

A draft of the Devpost entry for Atlassian Codegeist 2026, with the submission checklist. Everything here comes from repository code, automated checks or explicitly dated development-site evidence. Edit it in your own words before submitting.

Interview quotes and a claimed saving are deliberately absent. The README cites published figures for the size of the problem. Only the team can supply interviews, permission to quote them and a primary source; do not invent them.

## Short description

Cold Tab gives quality teams one warm-time record for a batch of cold-chain medicine. When a late logger file changes the evidence, the protected Jira release transition requires the qualified person to review the current batch. The earlier sign-off and its evidence stay available for audit.

## The decision a reviewer can reproduce

A quality lead signs a sample release with 58 minutes left on the batch. A logger arrives on a different ticket. It adds 120 warm minutes, leaving the batch 62 minutes over its allowance. Jira preserves the earlier signature and requires a fresh review. The updated panel also calculates what the balance would be without each newly assessed file, keeping overlapping evidence from other loggers. A reviewer can see exactly which reading history affects the decision.

Across all four onboarding files and the late logger, including batch history changes three of five file recommendations across two batches. These are synthetic examples run through the same decision engine. Each result identifies the rule and remaining allowance. [Per-file comparison](proof/output/15-single-ticket-comparison.json)

## Category and bonus prizes

**Category:** Apps for Specialized Industries. Confirm the current competition requirements before submission; this is not an eligibility certification.

| Bonus prize | Implemented capability and evidence boundary |
| --- | --- |
| Best Agents | Excursion Analyst, two Rovo skills and seven read-only tools. Drafts explanations, impact assessments and pre-ship notes from stored numbers. Impact-assessment and pre-ship drafting flows verified live on 4.6.0 ([34](proof/34-rovo-impact-assessment.jpg), [36](proof/36-rovo-pre-ship-clearance.jpg)) |
| Best app with Atlassian MCP | A `rovo:mcp` module exposes the seven tools. Contracts and direct functions are tested; an authenticated outside-client session remains pending |
| Best Teamwork Graph integration | Procedure-page owner becomes approver/assignee; route team supplies corrective-ticket assignees; linked goals support drafts. New provenance/read-log tests complement earlier live graph screenshots |
| Best Marketplace app | MIT license and draft privacy/support assets exist. A listing or review-ticket link is still needed; no Marketplace approval is claimed |

## Evidence status

- Existing live captures document Forge development **4.6.0** (21 December 2026) and earlier builds.
- The stress test, dispatch plan and decision list were deployed to development and checked live on 22 December 2026. On the live site Jira refused to move COLD-6 to Done because its signed release has no current evidence record ([screenshot](proof/49-stale-release-blocked-in-jira.jpg)). The full replay, with a late file arriving on a second ticket after a new sign-off, is pending.
- The [judge walkthrough](../JUDGES.md) reproduces a release that becomes stale after a late logger file on a second Jira ticket. The [adapter output](proof/output/12-late-evidence-release-review.json) records the exact expected transition and tool results.
- **128 automated cases pass** against an in-memory Forge/Jira adapter.
- [Executable sample outputs](proof/output/) are actual core/tool returns, generated with `npm run proof`. They are not external MCP transcripts or production outcomes.
- [50 live screenshots](proof/) and nine GIFs: 01–23 show versions 4.1.0–4.4.0 (13 December); 24–45 and five new GIFs show 4.6.0 (21 December); 46–50 show the 22 December development builds.
- [Four Mermaid diagrams](diagrams/) have matching source, rendered SVG and PNG, visually checked locally. Diagrams explain the design, not a live application session.
- New UI interactions, new Rovo flows and workflow enforcement were verified live on 4.6.0. Outside-client MCP authentication, an accepted live feed call and a fresh-site check remain pending. See [setup](setup.md).

## The story

### The problem

Many medicines and vaccines require refrigerated storage; the actual permissible excursions depend on the product. Separate temperature incidents can each fit an allowance while their accumulated warm time consumes the batch's budget. Conversely, a blanket scrap rule can discard a batch that a sourced, product-specific assessment would recommend releasing.

Cold Tab makes that accumulated evidence visible at the point where a qualified person decides. It is decision support, not clinical clearance or proof of potency.

Add the team's real interview findings here, with permission and attribution by role.

### What it does

Cold Tab is a release desk inside Jira.

1. A logger file arrives on a deviation ticket or service-desk request. A secret-authenticated feed can also accept readings; its accepted live path is not yet verified.
2. A deterministic engine finds excursions, unions overlapping warm intervals and debits the batch's tab. No language model takes part in this calculation.
3. The panel shows the recommendation, first matching rule, chart, cumulative exposure, custody, incident-alone comparison and data-quality warnings.
4. A permitted approver signs off with a reason. The product's procedure-page owner can supply the approver through the Teamwork Graph; an explicit fallback is configurable.
5. A decision report is saved in Confluence with its engine version, profile snapshot, fingerprint and reproducibility check.
6. Used/scrapped follow-up distinguishes an expected saving from a confirmed qualifying saving. A new decision or new evidence clears that ticket's follow-up confirmation.

The broader workflow includes:

| Capability | What to show |
| --- | --- |
| Decision stress test | A file that never left the range is still flagged: 0.21 °C of logger error would turn Release into Hold, so a person decides |
| Dispatch plan | Batches with little warm time left go on gentle routes; undecided and overdrawn batches are left out with the reason |
| Needs a decision | The overview opens on open decisions, with stale releases on top |
| Incident-alone comparison | Two sample incidents of 140 and 42 minutes pass alone while the full recommendation is hold; the stored rule explains why |
| Quality checks | Clock faults, impossible temperatures, irregular cadence, repeated rows, flatline, gaps and missing handover coverage; warnings never override the engine |
| Impact | File recommendation counts, incidents caught by the full assessment, open/manual/automatic decisions, overrides, follow-up and decision timing |
| Split | Two to twenty child batches inherit used exposure, budget and profile version; split parents cannot accept new files or a pre-ship check |
| Route memory | Repeated incidents flag a route and open one corrective-action ticket while the prior one is open |
| Pre-ship draft | Remaining capacity versus historical route P75; an unsigned draft, not release authorization |
| Shapes and similar incidents | Fixed-rule suggestions such as spike and drift, with recorded similar incidents for a person to inspect |
| Saved loss | A release that beats a configured blanket scrap rule; no invented money, and scrapped follow-up removes the saving |
| Claim pack | Confluence evidence for the custodian assigned the most warm time |
| Jira discovery | Compact sidebar, stored-state lozenge, labels, eleven indexed JQL aliases and native search links |
| Operational checks | Schema migration, onboarding checklist, health diagnostics and bounded graph-read provenance |

Two profiles carry sourced limits from WHO-prequalified package inserts, Gardasil 9 and MenFive, with stated omissions. Sample limits and sample route history are labelled. These profiles do not establish certification or replace the qualified decision-maker.

### How we built it

- **Forge** hosts functions, KVS storage and UI Kit surfaces: issue panel, issue-context sidebar, overview and admin page.
- **Jira** provides attachments, issue properties, JQL, labels, assignments and transition integration. Server-side viewer/admin permission checks guard interactive changes.
- **Jira Service Management** accepts customer reports and keeps internal verdict details separate from the public answer.
- **Confluence** holds decision reports, claim packs and procedure pages, with independent page access controls.
- **Rovo and MCP** expose seven read-only tools and two skills. They read stored evidence and cannot sign off or change recommendations.
- **Teamwork Graph** supplies procedure owners, route teams and goals. Read provenance is visible; failures do not manufacture relationships.
- The **plain JavaScript engine** has no Forge imports, I/O or AI. The **128-test** suite exercises engine and core behavior using the in-memory adapter.
- **CI** runs tests and manifest validation and checks committed proof outputs for drift on Node 22/24. The updated workflow has not yet run remotely.

The manifest has no app egress permissions. This does **not** mean information can never leave Atlassian: a user can share reports or enable an external MCP client, and the client may send results to its own model provider. Batch/route views are installation-wide rather than individually filtered by source-ticket permissions. See [privacy](privacy.md) before making data-residency or compliance claims. No Runs on Atlassian badge or certification is asserted here.

### Challenges

- Teamwork Graph reads use the current user, so approver and goal lookups happen during an interactive view rather than the attachment trigger.
- The Goals write scope is not available to this app. It drafts goal updates for a person to post; it does not publish them.
- Multiple attachment events can overlap. Fingerprints prevent double counting; claims, KVS writes and split/rate counters are best effort, not transactional concurrency guarantees.
- Earlier live checks exposed upgrade, approver-refresh and duplicate-comment faults that unit tests had missed. Each has a regression test.
- Unsigned pre-ship text must distinguish remaining capacity from an overdraw. The local draft now correctly states that a usual 90-minute trip against 58 minutes left would overdraw the tab by 32 minutes.
- Automated core outputs cannot prove a Rovo agent's actual tool choices or an outside client's authentication. Those acceptance checks remain separate.

### What we are proud of

- Stored evidence can reproduce the deterministic verdict without relying on a model's explanation.
- The comparison makes the difference between incident-alone checks and the full assessment explicit.
- Sample data, sourced limits, human decisions and measured versus fixture outcomes stay distinguishable.
- The README includes real older screenshots, reproducible current sample outputs and fully rendered diagrams without relabelling them as newer live proof.

### What we learned

Write the team's own account here after the new live acceptance session.

### What is next

- Redeploy the latest corrections and record the new UI/agent golden paths and negative cases.
- Verify an authenticated outside-client MCP session, accepted live feed, workflow validator and fresh-site upgrade.
- Conduct real user interviews and apply their findings.
- Qualify concurrent assessment, large-site load, accessibility and operational data retention before a production-readiness claim.
- Add more reviewed product sources and, if needed, a real transport-provider connector.
- Prepare Marketplace review assets.

## Demo video

[English narrated demo](media/cold-tab-judge-demo.mp4), 85 seconds. The video identifies recorded Jira footage and executable sample replay. The final Devpost entry needs a public YouTube URL.

### Additional footage

The earlier script is in [`plan/06-judging-and-submission.md`](../plan/06-judging-and-submission.md). The following stills belong to the earlier live build; ticket keys are that development site's examples, not universal installation keys.

| Scene | Existing location | Earlier still |
| --- | --- | --- |
| Tab counting down | Overview, Batches/Incidents | 04, 05 |
| Hold recommendation and custody | COLD-2 | 10, 11, 12 |
| Procedure owner as approver | COLD-2 | 09, 12 |
| Route corrective action | Routes; COLD-5 | 06, 19 |
| Agent pre-ship check | Rovo, Excursion Analyst | 18 |
| Sourced one-time allowance | COLD-6/COLD-7 | 14, 15 |
| Saved loss and goal draft | Saved loss; COLD-6 | 08, 20 |
| Decision report/re-run | Confluence | 17 |

**New recording required after redeployment:** incident-alone/quality panel; signed decision and used/scrapped follow-up; Impact; split children; JQL and sidebar; health/graph provenance; explain-verdict and pre-ship draft. Use the [eight agent acceptance cases](agent-tests.md), not an invented transcript. An outside-client MCP scene requires a real authenticated session.

## Links and media

- Landing page: https://cold-tab.adoranto737.workers.dev — static Cloudflare site, source in [`site/`](../site/); not republished for this update.
- Gallery: [`brand/banner.png`](brand/banner.png), [earlier live screenshots](proof/), and [rendered diagrams](diagrams/). Label diagrams as diagrams, not screenshots.
- [Four GIF tours](media/) are assembled from the older screenshots, not new screen recordings.
- [Main README](../README.md), [full feature catalogue](features.md), [proof index](proof/output/README.md), [admin guide](admin-guide.md), [user guide](user-guide.md), [FAQ](faq.md), [privacy](privacy.md), [support](support.md), [MIT license](../LICENSE).

## Submission checklist

| Item | Status |
| --- | --- |
| Four sample cases load | Pass on development, and on the empty production installation on 22 December; separate-site check pending |
| Current automated tests/manifest/lint | Local pass; remote CI for this change has not run |
| New feature sample outputs | Generated by real core functions; not live API/MCP proof |
| Four rendered Mermaid diagrams | Source/SVG/PNG included and visually checked |
| Latest corrections deployed | Done: Forge development 4.6.0, 21 December |
| New UI/Rovo screenshots and acceptance | Done: proof 24–45 and five GIFs on 4.6.0; keyboard/screen-reader check pending |
| Outside-client MCP session | Pending |
| Workflow validator | Done: unsigned COLD-2 refused, signed COLD-1 allowed ([40](proof/40-workflow-validator-blocks-done.jpg)) |
| Accepted live feed call | Pending; needs the owner's feed secret. Do not put it in the entry |
| Production deploy | Done: Forge production, major version 2 (20 December 2026), installed in Jira; Confluence production install is a separate step |
| Installation link for judges | Done, opened 22 December: [installation link](https://developer.atlassian.com/console/install/7ee0466e-850d-4dc5-95d4-ecb37be1cc23?signature=AYABeEilAkrfwGdOws8w8xUelfQAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBnE6NFW3OKv%2FMjcMs9lP0EAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDOCPavY1rxt3KqbShwIBEIA7YfOFpCfr3jC3AAWsk3vcGISRJppzjFqibp4IeMiS4nNa7YECYrzTCQSFK2P0RGC%2BtpdrewCCNOEeXM4AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHLwl2ASsMgrSy%2FBGywKDxjAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMg25rwSUzSn34ZLHKAgEQgDtI%2BWdJDv5brei4ci8zApQ6ThRD0dMHsbvLsdAy1LAVjhDDCYpbWYDcVV9F5mRX5Zzhd2aLRPxTg9pRwQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAeEansp1eS%2F70EHTZyoCQjgAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy1ab07XG4lPLEg2zUCARCAOx7bE4wpEmdMbKxLEPnSPm4emhbCz9URHFcjYgemxVSiZNbVrug%2BxAD1mZ5sAdxLTFlB42DLyePqBKEwAgAAAAAMAAAQAAAAAAAAAAAAAAAAAF1xhKAao36jiLc8IPrmYbX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJO5t2bTq1nAPcOnV%2FrnoyQps57msemC%2Fks7w4gahk1nen5uNdfrSF5BdEpY1TnhDAXY1JK6Erf9W0izUrIgYNs%2B3Q%3D&product=jira&product=confluence). Generating a new link in the developer console replaces it |
| App ID (Devpost asks for it) | `7ee0466e-850d-4dc5-95d4-ecb37be1cc23` |
| Public English demo under five minutes | Pending |
| Category/bonus prizes and written explanation | Draft above; team must verify competition requirements |
| Marketplace listing/review-ticket link | Pending |
| Privacy/support/license | Draft assets and MIT license present; operator/legal review pending |
| Landing page | Previously live; current update not republished |
| `app.rovo` metadata | Present in manifest |
| Sourced/sample labels | Implemented, tested and seen on the 4.6.0 screens |
| Interviews and sourced loss figure | Pending team work; nothing invented |
| Public/restricted repository access for judges | Repository was private at the last check; visibility not changed |
| Final gallery/name check | Pending team work |
