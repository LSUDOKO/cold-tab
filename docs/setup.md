# Set up, deploy and check

## What you need

- Node 24 (`nvm use` reads `.nvmrc`). Node 22.12 or later runs the tests, but the Forge CLI needs 22.23.4+, 24.22.1+ or 26.12.1+.
- An Atlassian account and an API token for the Forge CLI.

The Forge CLI is installed inside this project. Always run it as `npx forge`, so it cannot be confused with any other program called `forge` on your machine (Foundry has one).

## First time

```bash
nvm use
npm install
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

### Rovo agent, skill and MCP tools

The app adds an agent called **Excursion Analyst** to Rovo chat, a skill other agents can use, and three read-only tools:

| Tool | What it returns |
| --- | --- |
| `assess-excursion` | The stored assessment of one deviation ticket. The caller must be allowed to see the ticket. |
| `get-lot-budget` | The warm-time tab of one batch and every file counted on it. |
| `lane-risk` | Incidents per route, counted from assessed files. A record, not a forecast. |

The tools read stored results. No language model takes part in a verdict, and no tool can change one.

To use the tools from another AI client, a site admin first turns them on in Atlassian Administration under Apps, Sites, your site, Connected apps, Cold Tab. The client then connects to `https://mcp.atlassian.com/forge/<app id>`, where the app id is the last part of `app.id` in `manifest.yml`.

## Commands

| Command | What it does |
| --- | --- |
| `npm test` | Runs all automated tests. Needs no login and no network |
| `npm run validate` | Checks `manifest.yml` with Forge's own validator. Needs no login |
| `npm run check` | Both of the above |
| `npm run lint` | `forge lint`. Needs a login |

## Checked on a live site

Checked on 11 December 2026 on a Jira development site, with the app deployed to the Forge development environment.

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
| The feed accepts a call with the right secret and opens a ticket | Not yet run on the site; covered by automated tests |
| A file in Fahrenheit, and the same file on a second ticket | Not yet run on the site; covered by automated tests |
| The handover-time editor | Not yet run on the site; covered by automated tests |
| The workflow validator blocks a transition | Not yet run on the site |

To run the feed check yourself, create a secret in Cold Tab settings and send the example from [`feed.md`](feed.md):

```bash
curl -X POST "<the feed address>" \
  -H "Content-Type: application/json" \
  -H "X-ColdTab-Secret: <the secret>" \
  --data '{"shipmentId":"SHP-CHECK-1","batchId":"SAMPLE-LOT-A","readings":[{"t":"2026-12-02T08:00:00Z","c":6},{"t":"2026-12-02T08:10:00Z","c":12},{"t":"2026-12-02T08:20:00Z","c":6}]}'
```

The first deploy found one fault, now fixed: text typed quickly into a form field lost characters, because the fields were bound to state that lags behind the keyboard. The fields are now uncontrolled.

### Optional: block the Jira transition

In a company-managed project, edit the workflow, select the transition into your "Released" status, and add the validator **Cold Tab release sign-off**. Jira then refuses that transition until the decision has been signed in the panel.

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
