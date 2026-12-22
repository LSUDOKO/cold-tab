# Set up, deploy and check

## What you need

- Node 24 (`nvm use` reads `.nvmrc`). Node 22.12 or later runs the tests, but the Forge CLI needs 22.23.4+, 24.22.1+ or 26.12.1+.
- An Atlassian account and an API token for the Forge CLI.

The Forge CLI is installed inside this project. Always run it as `npx forge`, so it cannot be confused with any other program called `forge` on your machine (Foundry has one).

## First time

```bash
nvm use
bun install
npx forge login                 # asks for your Atlassian email and an API token
npx forge site provision        # only if you have no development site yet
npx forge register cold-tab     # writes a real app id into manifest.yml
npx forge deploy
npx forge install --product jira --site <your-site>.atlassian.net
npx forge install --product confluence --site <your-site>.atlassian.net   # optional: needed for decision report pages
```

Then, in Cold Tab settings, choose the Confluence space in which report pages are saved.

### Customer requests (optional)

In a Jira Service Management project, add a request type such as "Report a delivery temperature" with the summary, description and attachment fields. In Cold Tab settings, choose that project under "Customer requests". A new request that names exactly one batch is linked to it, its logger file is assessed, and the customer gets a public answer. All other Cold Tab comments are internal notes, so the customer does not see minutes, rules or reasons.

`forge register` replaces the placeholder `app.id` in `manifest.yml`. Commit that change once, so the whole team deploys the same app.

After a change:

```bash
npm run check     # tests and manifest validation
npx forge deploy
```

`npx forge tunnel` runs your local code against the site while you work. `npx forge logs` shows what the functions logged.

### Approvers from the Teamwork Graph

In Cold Tab settings, under **Approvers**, link each product to its procedure page in Confluence. When someone opens a deviation ticket for that product, Cold Tab asks the Teamwork Graph for the page's owner (`confluencePageOwners`), makes them the approver, assigns the ticket to them, and says so in a comment. Only the approver or the default approver can then sign off. The panel also shows any Atlassian goal linked to the ticket (`jiraWorkItemGoals`).

Choose a **default approver** for when a product has no procedure page or the graph names no owner. Without one, anyone who can edit the ticket may sign off, and the ticket says so.

The Teamwork Graph scopes (`read:graph:page:confluence`, `read:graph:user:atlassian`, `read:graph:issue:jira`, `read:graph:goal:atlassian`, `read:graph:team:atlassian`) and `read:page:confluence` were added in phases 6 and 7. After deploying, run `npx forge install --upgrade` for Jira (and Confluence, if installed) so an organisation admin can approve them. A scope that is not granted gives no error, only empty answers, so a missing approval looks like "no owner found". Check the grants under Atlassian Administration, Connected apps, Cold Tab, Permissions.

To check it live: link a sample profile to a page you own, open a new ticket for that product, and confirm you are the approver. Change the page owner in Confluence, open another new ticket, and confirm the approver changed.

### Routes, pre-ship check, saved loss and claim packs

- **Route memory.** A shipment gets a route from the feed (`origin`, `destination`) or from the origin and destination fields next to the handover times on a ticket. When a route has 3 incidents within 60 days (both are settings under **Route memory**), Cold Tab opens one corrective-action ticket, in the chosen project or else the project of the latest incident, and opens no other while it is open. Choose the team that owns a route in the same section; the first member Jira accepts as an assignee gets the ticket.
- **Pre-ship check.** On the Cold Tab page, choose a batch and a route. The answer compares the batch's time left with the 75th percentile of warm time over the route's recent trips, and needs at least five trips. Rovo and MCP clients can ask the same through the `pre-ship-check` tool.
- **Incident shape.** Each warm excursion is labelled spike, step, drift or sawtooth, with its likely cause, and the panel lists earlier incidents of the same shape. These are suggestions to confirm.
- **Saved loss.** Give a batch a value when you create it, and set the blanket rule and currency under **Saved loss**. The Cold Tab page shows the batches the tab released that the blanket rule would have scrapped.
- **Claim pack.** On a ticket with warm time attributed to a custodian, **Make a claim pack** saves a Confluence page in the report space with the chart, the handover times and the verdict.

### Rovo agent, skill and MCP tools

The app adds an agent called **Excursion Analyst** to Rovo chat, two skills other agents can use, and eight read-only tools:

| Tool | What it returns |
| --- | --- |
| `assess-excursion` | The stored assessment of one deviation ticket. The caller must be allowed to see the ticket. |
| `get-lot-budget` | The warm-time tab of one batch and every file counted on it. |
| `lane-risk` | Incidents per route, counted from recorded trips. A record, not a forecast. |
| `pre-ship-check` | Historical route/budget check recommendation: safe, risky, do not ship this way, or not enough history; never release authorization. |
| `explain-verdict` | Nine ordered rules, first match and whether they reproduce the stored recommendation. |
| `dispatch-plan` | Every batch against every route, with one suggested batch per route and the reason a batch cannot be planned. Reserves nothing. |
| `logger-recheck` | Which past decisions relied on a logger that failed its calibration, and which would change with corrected readings. Opens no review. |
| `pre-ship-clearance` | Plain-text unsigned draft with the tab, historical route cost and sample notices. |

The tools read stored results. No language model takes part in a verdict, and no tool can change one.

To use the tools from another AI client, a site admin first turns them on in Atlassian Administration under Apps, Sites, your site, Connected apps, Cold Tab. The client then connects to `https://mcp.atlassian.com/forge/<app id>`, where the app id is the last part of `app.id` in `manifest.yml`.

The outside-client procedure and its pending status are in [mcp-outside-test.md](mcp-outside-test.md). Eight agent acceptance prompts are in [agent-tests.md](agent-tests.md); direct core tests do not establish the agent's actual tool choices.

## Decision-insight update (18–21 December 2026)

The Jira and Confluence captures in [proof 24–45](proof/README.md) record Forge development **4.6.0** on 21 December 2026. For the evidence-aware release workflow, use the [judge walkthrough](../JUDGES.md) after deploying the current build.

Added incident-alone comparison, data-quality checks, Impact, inherited batch split, outcome follow-up, explanation/draft tools and second skill, graph provenance/log, health/onboarding, issue-context lozenge, labels and expanded JQL. [Feature catalogue](features.md), [admin guide](admin-guide.md) and [user guide](user-guide.md) explain the details.

| New acceptance check | Status |
| --- | --- |
| Core feature outputs and negative cases | Automated pass; [real sample outputs](proof/output/) |
| Schema migration/idempotence, health and permission-denial cases | Automated pass |
| Mermaid architecture/sequence/verdict/data model | Rendered locally to SVG/PNG and visually checked |
| New panel/Impact/Split/follow-up/health/sidebar interactions | Live pass on 4.6.0 ([24–33](proof/README.md)) |
| New JQL aliases/labels on the real site | Live pass: `coldTabVerdict`, `coldTabOutcome`, labels |
| New Rovo flows | Live pass ([34–37](proof/README.md)) |
| External MCP session | Pending; direct functions tested |
| Workflow enforcement | Live pass: unsigned Done refused ([40](proof/40-workflow-validator-blocks-done.jpg)) |
| Fresh-site upgrade and accepted live feed | Pending |
| Keyboard/screen-reader and large-site/concurrency qualification | Pending |

Live checks on 21 December 2026 were made in a signed-in browser on the development site. Pictures 01–23 remain labelled as earlier versions.

## Production environment

Deployed 20 December 2026 (major version 2). The Forge CLI needs Node `^22.23.4`, `^24.22.1` or `>=26.12.1`; with nvm, run `nvm use 24.24.0` first.

```bash
npx forge deploy -e production
npx forge install -e production --site <site>.atlassian.net --product jira
npx forge install -e production --site <site>.atlassian.net --product confluence
```

Production storage is separate from development: load sample data from the settings page and set the feed secret again. To install on another site without the source code, an organization admin can use the [installation link](https://developer.atlassian.com/console/install/7ee0466e-850d-4dc5-95d4-ecb37be1cc23?signature=AYABeEilAkrfwGdOws8w8xUelfQAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBnE6NFW3OKv%2FMjcMs9lP0EAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDOCPavY1rxt3KqbShwIBEIA7YfOFpCfr3jC3AAWsk3vcGISRJppzjFqibp4IeMiS4nNa7YECYrzTCQSFK2P0RGC%2BtpdrewCCNOEeXM4AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHLwl2ASsMgrSy%2FBGywKDxjAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMg25rwSUzSn34ZLHKAgEQgDtI%2BWdJDv5brei4ci8zApQ6ThRD0dMHsbvLsdAy1LAVjhDDCYpbWYDcVV9F5mRX5Zzhd2aLRPxTg9pRwQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAeEansp1eS%2F70EHTZyoCQjgAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy1ab07XG4lPLEg2zUCARCAOx7bE4wpEmdMbKxLEPnSPm4emhbCz9URHFcjYgemxVSiZNbVrug%2BxAD1mZ5sAdxLTFlB42DLyePqBKEwAgAAAAAMAAAQAAAAAAAAAAAAAAAAAF1xhKAao36jiLc8IPrmYbX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJO5t2bTq1nAPcOnV%2FrnoyQps57msemC%2Fks7w4gahk1nen5uNdfrSF5BdEpY1TnhDAXY1JK6Erf9W0izUrIgYNs%2B3Q%3D&product=jira&product=confluence).

## Commands

| Command | What it does |
| --- | --- |
| `npm test` | Runs all automated tests. Needs no login and no network |
| `npm run validate` | Checks `manifest.yml` with Forge's own validator. Needs no login |
| `npm run check` | Both of the above |
| `npm run lint` | `forge lint`. Needs a login |
| `npm run proof` | Regenerates sample-core JSON/text evidence; no live APIs or credentials |

## Checked on a live site

Checked on 11 and 13 December 2026 on a Jira development site, with the app deployed to the Forge development environment. Screenshots are in [`proof/`](proof/). Version 4.4.0 (the verdict banner and stat cards on the ticket panel, and the stats row on the overview page) was checked on the same site: pictures 22 and 23.

| Check | Result |
| --- | --- |
| The panel, the overview page and the admin page open | Pass |
| **Load sample data** creates three tickets with their CSV files attached | Pass |
| The sample tickets show Release (11 h 40 min left), Hold (58 min left) and Reject (over by 1 h) | Pass |
| The hold sample shows two excursions (2 h 20 min, peak 13 °C; 42 min, peak 10 °C) and custody of 0, 140 and 42 minutes | Pass |
| A CSV attached to a newly linked ticket is assessed by the trigger; a comment and the issue property appear | Pass, in under a minute |
| The same batch's tab adds both tickets (20 min + 3 h 2 min) | Pass |
| Sign-off with a reason shows "Released" with the approver's name and writes the property | Pass |
| JQL on `coldTabVerdict`, `coldTabBatch` and `coldTabMinutesLeft` finds the tickets | Pass |
| The feed refuses a call with no secret, a wrong secret, or the wrong method (401), and stores nothing | Pass |
| A signed decision saves a report page in Confluence, links it on the ticket, and the re-run check reports the same verdict | Pass |
| A customer request that names one batch is linked and assessed; the customer answer is public and the verdict note is internal; a request with no batch number is not guessed | Pass |
| The Excursion Analyst agent appears in Rovo chat, calls the tools, and its draft for the hold sample quotes 3 h 2 min (182 minutes) added and 58 min left, as the panel shows; it refuses to change a verdict | Pass |
| After an upgrade, **Add new sample data** adds the sourced profiles (two at the time) and the earlier sample trips, and creates no ticket | Pass |
| A procedure page linked to a product: the page owner, read from the Teamwork Graph, becomes the approver and the assignee of an open ticket, and the ticket gets a comment saying why | Pass |
| The team list for a route and the team's members are read from the Teamwork Graph | Pass |
| Route memory flags the sample route (3 incidents within 60 days) and opens one corrective-action ticket; the ticket panel links it | Pass |
| The pre-ship check answers "Do not ship this way" for the batch with 58 min left on a route that usually costs 1 h 30 min | Pass |
| Excursions show a shape (drift, spike, step), also for files assessed before the upgrade | Pass |
| A claim pack page is saved in Confluence for the custodian with the most warm time | Pass |
| A release that a blanket "scrap over 1 h" rule would have scrapped appears in the saved-loss figure with the batch's value | Pass |
| Gardasil 9 profile: a first excursion of 2 h is recommended for release; a second excursion on the same batch is held by the one-time allowance rule | Pass |
| The goal linked to a ticket (the Goals field in Jira) is read from the Teamwork Graph and shown in the panel | Pass |
| A release that counts as a saved batch on a ticket with a goal shows the drafted goal update, and the overview lists the goal | Pass |
| The handover-time editor: a route and one leg entered on a ticket give that custodian the warm time (2 h) | Pass |
| A similar past incident (same shape, same product) is listed on the ticket | Pass |
| The corrective-action ticket is assigned to the first member of the route's team | Not yet run on the site (the ticket was opened before a team was chosen); covered by automated tests |
| The Excursion Analyst agent answers "Can SAMPLE-LOT-B ship to the Regional clinic?" with the `pre-ship-check` tool, and its numbers match the overview page | Pass |
| The feed accepts a call with the right secret and opens a ticket | Not yet run on the site; covered by automated tests |
| A file in Fahrenheit is refused with a comment that says to export it in °C; the tab does not change | Pass |
| The same file attached to a second ticket of the batch is not counted again, and a comment says where it was counted | Pass (the comment was posted twice; fixed, see below) |
| The workflow validator blocks a transition | Not yet run on the site |

To run the feed check yourself, create a secret in Cold Tab settings and send the example from [`feed.md`](feed.md):

```bash
curl -X POST "<the feed address>" \
  -H "Content-Type: application/json" \
  -H "X-ColdTab-Secret: <the secret>" \
  --data '{"shipmentId":"SHP-CHECK-1","batchId":"SAMPLE-LOT-A","readings":[{"t":"2026-12-02T08:00:00Z","c":6},{"t":"2026-12-02T08:10:00Z","c":12},{"t":"2026-12-02T08:20:00Z","c":6}]}'
```

The check on 13 December found five faults, now fixed, each with a test:

- An install that had loaded sample data before an upgrade never received the sample profiles and trips the upgrade added. Loading sample data now tops these up every time and still creates tickets only once.
- A ticket opened before its product had a procedure page kept "no approver" after an admin linked the page. The approver is now worked out again when the linked page or the default approver changes.
- Files assessed before incident shapes existed showed no shape. They now get their shapes the first time their ticket is opened.
- Two logger files attached close together start two runs of the trigger, and both could handle one file: the tab stayed right (an entry is stored once per file) but the "already counted" comment was posted twice. Each run now claims a file before working on it. **Check attachments now** takes over a claim left by a run that died.
- A route team's first member can be an app or bot account. The corrective-action ticket now goes to the first member Jira accepts as an assignee.

The first deploy found one fault, now fixed: text typed quickly into a form field lost characters, because the fields were bound to state that lags behind the keyboard. The fields are now uncontrolled.

### Optional: block the Jira transition

In a company-managed project, edit the workflow, select the transition into your "Released" status, and add the validator **Cold Tab release sign-off**. Jira checks that a person signed the current logger evidence for the batch and that the ticket has no pending or unreadable logger attachments. A pre-upgrade signature without an evidence record requires fresh sign-off. Auto-closed assessments still need a human release signature for this transition.

The validator reads Forge storage directly. Jira properties and JQL reflect the last write to each ticket. Use the Cold Tab panel, sidebar or Impact review queue to check whether an earlier release still covers the batch. Cold Tab evaluates the protected transition when Jira attempts it. A completed ticket stays in its existing Jira status when late evidence arrives.

If the workflow has statuses whose names contain "Released" or "Rejected", Cold Tab moves the ticket there on sign-off.

## Where things are

| Path | Holds |
| --- | --- |
| `src/engine/` | The calculation. No Forge imports, no I/O, no AI |
| `src/core/` | App logic written against an `io` object: intake, tab, sign-off, custody, feed, sample data |
| `src/forge-io.js` | The only file that talks to Forge storage and the Jira REST API |
| `src/index.js` | Forge entry points: three resolvers, the trigger, the web trigger |
| `src/frontend/` | The three screens, in UI Kit |
| `test/` | Automated tests. `support.mjs` is an in-memory stand-in for storage and Jira |
