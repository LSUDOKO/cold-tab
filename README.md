<p align="center">
  <img src="docs/brand/banner.png" alt="Cold Tab: every batch keeps one tab of warm time" width="100%">
</p>

<p align="center">
  <a href="https://cold-tab.adoranto737.workers.dev"><img alt="Website" src="https://img.shields.io/badge/website-cold--tab-38BDF8?style=flat-square&labelColor=0B1D33"></a>
  <img alt="Atlassian Forge" src="https://img.shields.io/badge/Atlassian-Forge-38BDF8?style=flat-square&labelColor=0B1D33&logo=atlassian&logoColor=white">
  <img alt="Runs on Atlassian" src="https://img.shields.io/badge/Runs%20on%20Atlassian-eligible-22C55E?style=flat-square&labelColor=0B1D33">
  <img alt="Tests" src="https://img.shields.io/badge/tests-78%20passing-22C55E?style=flat-square&labelColor=0B1D33">
  <img alt="Codegeist 2026" src="https://img.shields.io/badge/Codegeist-2026-F59E0B?style=flat-square&labelColor=0B1D33">
</p>

<p align="center">
  <b>A release desk for temperature-sensitive medicine, built inside Jira.</b><br>
  <a href="https://cold-tab.adoranto737.workers.dev">cold-tab.adoranto737.workers.dev</a><br>
  One running tab of warm time per batch. Release, hold or reject, with every number shown, for a person to sign off.
</p>

<p align="center">
  <a href="#see-it-working">See it working</a> ·
  <a href="#the-idea-in-one-example">The idea</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#features">Features</a> ·
  <a href="docs/proof/">Proof</a> ·
  <a href="#run-it">Run it</a>
</p>

---

Cold Tab keeps a running tab of how long each batch of medicine has been too warm. It then tells the quality team whether the batch can still be used: release, hold for review, or reject. The numbers behind every answer are shown, and a named person signs off.

Built for [Atlassian Codegeist 2026](https://codegeist2026.devpost.com/) ("Build with context. Ship with confidence."), in the Apps for Specialized Industries category. Phases 0 to 7 of the [build plan](plan/05-build-plan.md) and the code parts of phase 8 are built, deployed to a Forge development environment and checked on a Jira development site. See [Status](#status).

## The idea in one example

A vaccine can take 12 hours of warm time over its whole life (sample numbers).

| Event | Time warm | Left on the tab |
| --- | --- | --- |
| Warehouse door left open | 5 h | 7 h |
| Truck cooling fails | 4 h | 3 h |
| Wait on the airport tarmac | 2 h | 1 h |
| Delay at the clinic | 2 h | **Over by 1 h: reject** |

Checked one at a time, every incident is under the 12-hour limit and the batch goes out. Added up on one tab, the batch ran out of budget at the clinic. Cold Tab is the thing that adds them up, inside the tool where the quality team already works.

## See it working

Screenshots from a live Jira development site with the app deployed to Forge. Sample batches are labelled as sample data.

### The overview page

Every batch on its tab, at a glance: which are overdrawn or nearly so, route memory and its corrective-action ticket, the pre-ship check, and the loss saved.

<img src="docs/media/overview-tour.gif" alt="Animated tour of the Cold Tab overview page in Jira" width="100%">

### The ticket panel

The verdict where the work happens: the approver from the Teamwork Graph, the rule that fired, the batch tab, the temperature chart with excursion shapes, custody, the goal the ticket supports and the claim pack.

<img src="docs/media/ticket-tour.gif" alt="Animated tour of the Cold Tab panel on a Jira ticket" width="100%">

<table>
<tr>
<td width="50%"><b>Sourced profiles</b><br>Gardasil 9, limits from the WHO-prequalified insert. First excursion: release for a person to confirm. Second excursion on the same batch: hold.<br><br><img src="docs/media/sourced-profile.gif" alt="First excursion release, second excursion hold"></td>
<td width="50%"><b>The paper trail</b><br>A claim pack for the custodian with the most warm time, a decision report for auditors, and the corrective-action ticket.<br><br><img src="docs/media/audit-trail.gif" alt="Claim pack, decision report and corrective-action ticket"></td>
</tr>
</table>

## How it works

| | Step | What happens |
| --- | --- | --- |
| 1 | A logger file arrives | On a Jira ticket, a service desk request, or an automatic feed with a shared secret |
| 2 | Warm time is measured | A fixed calculation finds the excursions, their shape and the mean kinetic temperature. No AI is involved |
| 3 | The tab is updated | The warm time is taken off the batch's remaining budget, across every ticket the batch has had |
| 4 | A verdict is shown | Release, hold or reject on the ticket, naming the rule that fired, with all the numbers |
| 5 | A person signs off | The procedure page owner, found through the Teamwork Graph, signs off or overrides |
| 6 | A report is saved | A Confluence decision report with the numbers, the engine version and a re-run check |

## Features

| Area | What Cold Tab does |
| --- | --- |
| **Jira** | Attachment trigger, ticket panel with a verdict banner and stats, sign-off, issue properties for JQL, a workflow validator, and an overview page with a stats row |
| **Teamwork Graph** | The procedure page owner becomes approver and assignee; the team that owns a route gets its corrective-action ticket; the goal a ticket supports is shown |
| **Rovo** | The Excursion Analyst agent, three read-only tools, a skill and an MCP server. It answers with the same numbers as the screens |
| **Confluence** | One decision report per signed decision, with a re-run check; a claim pack per custodian |
| **Looking ahead** | Route memory (3 incidents in 60 days open one corrective ticket), pre-ship check, incident shapes and similar incidents, saved-loss figure |
| **Custody** | Handover times split the warm time by custodian; EPCIS mapping; a feed with a shared secret |
| **Profiles** | Sample profiles, plus two sourced from WHO-prequalified inserts (Gardasil 9, MenFive) with a one-time allowance rule |

## Screenshots

<table>
<tr>
<td><a href="docs/proof/22-overview-stats-row.jpg"><img src="docs/proof/22-overview-stats-row.jpg" alt="Overview stats row"></a><br><sub>Overview with its stats row</sub></td>
<td><a href="docs/proof/07-overview-pre-ship-check.jpg"><img src="docs/proof/07-overview-pre-ship-check.jpg" alt="Pre-ship check"></a><br><sub>Pre-ship check: do not ship this way</sub></td>
<td><a href="docs/proof/06-overview-routes-corrective-ticket.jpg"><img src="docs/proof/06-overview-routes-corrective-ticket.jpg" alt="Route memory"></a><br><sub>Route memory and its corrective ticket</sub></td>
</tr>
<tr>
<td><a href="docs/proof/23-ticket-verdict-banner-and-stats.jpg"><img src="docs/proof/23-ticket-verdict-banner-and-stats.jpg" alt="Verdict banner and stats"></a><br><sub>Verdict banner and stat cards</sub></td>
<td><a href="docs/proof/12-ticket-custody-route-flag-approver.jpg"><img src="docs/proof/12-ticket-custody-route-flag-approver.jpg" alt="Custody and approver"></a><br><sub>Custody, route flag, approver from the graph</sub></td>
<td><a href="docs/proof/20-ticket-goal-and-drafted-update.jpg"><img src="docs/proof/20-ticket-goal-and-drafted-update.jpg" alt="Goal"></a><br><sub>The goal and a drafted update</sub></td>
</tr>
<tr>
<td><a href="docs/proof/03-settings-route-team-from-teamwork-graph.jpg"><img src="docs/proof/03-settings-route-team-from-teamwork-graph.jpg" alt="Route team"></a><br><sub>Route team from the Teamwork Graph</sub></td>
<td><a href="docs/proof/17-confluence-decision-report.jpg"><img src="docs/proof/17-confluence-decision-report.jpg" alt="Decision report"></a><br><sub>Confluence decision report</sub></td>
<td><a href="docs/proof/18-rovo-agent-pre-ship-check.jpg"><img src="docs/proof/18-rovo-agent-pre-ship-check.jpg" alt="Rovo agent" height="160"></a><br><sub>Rovo agent, same numbers</sub></td>
</tr>
</table>

All 23 screenshots, with what each one shows, are in [`docs/proof/`](docs/proof/).

## Status

| Phase | What it covers | Built | How it was checked |
| --- | --- | --- | --- |
| 0. Setup | Forge project, manifest, CI | Yes | Registered, deployed and installed. Forge reports the app as eligible for Runs on Atlassian |
| 1. Engine | File reading, excursions, mean kinetic temperature, batch tab, verdict rules | Yes | Automated tests cover every value and edge case in the [engine spec](plan/04-engine-spec.md) |
| 2. Main loop in Jira | Storage, attachment trigger, ticket panel, sign-off, issue properties, sample data | Yes | Automated tests, and checked on a live site: sample data, the trigger, the panel, sign-off and JQL |
| 3. Custody | Handover times, custody split, feed with a shared secret, EPCIS mapping | Yes | Automated tests. On a live site: the custody split and the feed's refusal of a bad secret. An accepted feed call has not been run there yet |
| 4. Report and portal | Confluence page per signed decision, re-run check; customer requests linked to their batch and answered in plain words | Yes | Automated tests, and checked on a live site |
| 5. Rovo | Three read-only tools, the Excursion Analyst agent, a skill and an MCP server | Yes | Automated tests, and the agent checked in Rovo chat on a live site |
| 6. Teamwork Graph | Procedure page per product; its owner (from the graph) becomes the approver and assignee; default approver fallback; the team that owns a route gets its corrective-action tickets; goals linked to the ticket shown in the panel | Yes | Automated tests, and checked on a live site: the page owner became the approver and assignee, and a route's team and its members were read from the graph. The goal linked to a ticket is shown in the panel |
| 7. Looking ahead | Route memory and the corrective-action ticket; pre-ship check (screen and Rovo tool); incident shape and similar incidents; saved-loss figure; claim pack | Yes; the goal update is drafted for a person to post (see below) | Automated tests against each "done when" line in the features list, and checked on a live site: route memory opened one corrective-action ticket, the pre-ship check (on the overview page and through the Rovo agent), incident shapes and similar incidents, the saved-loss figure with its drafted goal update, and the claim pack |
| 8. Proof, polish and submission | Sourced profiles, honest-label review, interviews, fresh-install test, Marketplace, video | Code parts only: two sourced profiles (Gardasil 9, MenFive) with a one-time allowance rule; every screen, comment and customer answer reviewed for the honest-label rules. The rest needs people | Automated tests, and checked on a live site: a first excursion on the Gardasil 9 profile was recommended for release, and a second one on the same batch was held |

<details>
<summary><b>Where the build differs from the plan</b></summary>

- The screens use Forge UI Kit, not Custom UI. The chart shows the limits as two lines instead of a shaded band.
- Sample data is loaded by a Jira admin with one click, not silently on first open.
- The app keeps the ticket's state (quarantined, under assessment, released, rejected) itself and writes it to an issue property. It ships a workflow validator that an admin can add to block the Jira transition; it does not create a Jira workflow.
- The Teamwork Graph API can only be called as a user, so the approver is looked up when someone opens the ticket's panel, not by the background trigger. It is fixed once per assessed file, so an open ticket keeps its approver and the next ticket picks up a new page owner. It is worked out again only when an admin links a different procedure page or changes the default approver. The lookup sees only what the person viewing the ticket may see.
- Only the approver or the default approver can sign off. With no procedure page linked and no default approver set, anyone who can edit the ticket can sign off, so the sample data works with no setup, and the ticket says so.
- A route's team is chosen by a Jira admin from the teams they belong to, and its members are read from the Teamwork Graph then (and again when the settings page is opened more than an hour later), because the corrective-action ticket is opened by a trigger that cannot ask the graph. The first member Jira accepts as an assignee gets the ticket, so an app or bot account in the team is skipped.
- Route memory groups trips by origin and destination, not also by custodian; the custodians are shown per route. See the engine spec.
- Loading the sample data also loads six earlier sample trips on the sample route, so the pre-ship check has history, and the bad-handover sample opens a corrective-action ticket as the third incident on that route within 60 days.
- The saved-loss figure is kept and shown. When the released ticket supports a goal, the batch is tied to that goal and the ticket shows an update for a person to post there. Cold Tab does not post it: Forge refuses the Goals write scope (`forge deploy` rejects `write:update:goals` as an invalid permission, checked on 13 December 2026), and only read scopes for goals exist for Forge apps.
- The claim pack is aimed at the custodian who held the goods for most of the warm time. It is saved in the report space; a person decides whether to send it.
- Three bundled profiles are sample data. Two are sourced from WHO-prequalified package inserts, as listed in WHO's table of vaccines prequalified for the controlled temperature chain: Gardasil 9 (up to 40 °C for 96 hours) and MenFive (up to 40 °C for 15 days). They are one-time allowances: a second excursion holds the batch, the mean kinetic temperature rule does not apply to them, and every excursion goes to a person. Each profile says what Cold Tab does not check (for example Gardasil 9's separate 72-hour allowance at 0 to 2 °C, and MenFive's vial monitor and expiry date). The figures were read from the inserts on 11 December 2026; recheck them before relying on them.

</details>

## Run it

```bash
nvm use            # Node 24
bun install
npm run check      # tests and manifest validation; no login needed
```

To deploy, and to see what was checked on a live site, read [`docs/setup.md`](docs/setup.md).

The landing page lives in [`site/`](site/). It is static HTML served by Cloudflare Workers:

```bash
site/build.sh                                  # copies brand, GIFs and screenshots into site/dist
npx wrangler deploy -c site/wrangler.jsonc     # publishes it
```

## What is in this repository

| Path | What it holds |
| --- | --- |
| [`src/engine/`](src/engine/) | The calculation: fixed arithmetic, no AI, no I/O |
| [`src/core/`](src/core/) | App logic: intake, batch tab, sign-off, custody, feed, decision report, customer requests, Rovo tools, Teamwork Graph lookups, route memory, saved loss, sample data |
| [`skills/`](skills/), [`prompts/`](prompts/) | The Rovo skill and the Excursion Analyst agent's instructions |
| [`src/frontend/`](src/frontend/) | The ticket panel, the overview page and the admin page |
| [`manifest.yml`](manifest.yml) | Forge modules, permissions and the feed's fixed answers |
| [`test/`](test/) | Automated tests |
| [`docs/setup.md`](docs/setup.md) | Set up, deploy, and the checklist for a live site |
| [`docs/proof/`](docs/proof/) | Screenshots of each feature working on a live site |
| [`docs/submission.md`](docs/submission.md) | A draft of the Devpost entry, the video shot list and the submission checklist |
| [`docs/feed.md`](docs/feed.md) | The feed contract for a transport system such as CargoFlow |
| [`docs/project-guide.html`](docs/project-guide.html) | An illustrated guide with diagrams and a working example. Download it and open it in a browser |
| [`plan/`](plan/) | The plan: product, features, architecture, engine spec, build order, judging, references, risks. Start with [`plan/01-product.md`](plan/01-product.md) |
| [`site/`](site/) | The landing page, deployed to Cloudflare Workers |
| [`docs/brand/`](docs/brand/), [`docs/media/`](docs/media/) | Logo, banner and the GIF tours |

## Platform

- **Atlassian Forge** hosts the whole app: functions, storage and screens.
- **Jira** holds the deviation ticket, the panel and the sign-off workflow.
- **Jira Service Management** provides the upload form for a receiving pharmacy.
- **Confluence** holds the decision reports.
- **Rovo** provides the agent, the skill and the MCP tools.
- **Teamwork Graph** tells the app who should approve and which goal the work supports.

## Honest notes

- Tracking a stability budget is established practice in pharma, and several companies sell it on their own platforms. Cold Tab's contribution is the release decision inside Jira, tied to the approver, the procedure and the goal the team already keeps there.
- Cold Tab supports a decision. A qualified person always signs off. It makes no claim of regulatory certification.
- All example numbers in this repository are sample data unless a source is given.
