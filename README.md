# Cold Tab

A release desk for temperature-sensitive medicine, built inside Jira.

Cold Tab keeps a running tab of how long each batch of medicine has been too warm. It then tells the quality team whether the batch can still be used: release, hold for review, or reject. The numbers behind every answer are shown.

**Status: phases 0 to 3 of the [build plan](plan/05-build-plan.md) are built, deployed to a Forge development environment and checked on a Jira development site.** See [Status](#status).

Built for [Atlassian Codegeist 2026](https://codegeist2026.devpost.com/) ("Build with context. Ship with confidence."), in the Apps for Specialized Industries category.

## The idea in one example

A vaccine can take 12 hours of warm time over its whole life (sample numbers).

| Event | Time warm | Left on the tab |
| --- | --- | --- |
| Warehouse door left open | 5 h | 7 h |
| Truck cooling fails | 4 h | 3 h |
| Wait on the airport tarmac | 2 h | 1 h |
| Delay at the clinic | 2 h | Over by 1 h: reject |

Checked one at a time, every incident is under the 12-hour limit and the batch goes out. Added up on one tab, the batch ran out of budget at the clinic. Cold Tab is the thing that adds them up, inside the tool where the quality team already works.

## How it works

1. A temperature logger file arrives on a Jira ticket, a service desk request, or an automatic feed.
2. A fixed calculation finds how long the batch was out of range. No AI is involved in this step.
3. The warm time is taken off the batch's remaining budget.
4. A verdict is shown on the ticket with all the numbers.
5. A quality lead signs off or overrides.
6. A report page is saved in Confluence for auditors.

## Status

| Phase | What it covers | Built | How it was checked |
| --- | --- | --- | --- |
| 0. Setup | Forge project, manifest, CI | Yes | Registered, deployed and installed. Forge reports the app as eligible for Runs on Atlassian |
| 1. Engine | File reading, excursions, mean kinetic temperature, batch tab, verdict rules | Yes | Automated tests cover every value and edge case in the [engine spec](plan/04-engine-spec.md) |
| 2. Main loop in Jira | Storage, attachment trigger, ticket panel, sign-off, issue properties, sample data | Yes | Automated tests, and checked on a live site: sample data, the trigger, the panel, sign-off and JQL |
| 3. Custody | Handover times, custody split, feed with a shared secret, EPCIS mapping | Yes | Automated tests. On a live site: the custody split and the feed's refusal of a bad secret. An accepted feed call has not been run there yet |
| 4. Report and portal | Confluence page per signed decision, re-run check; customer requests linked to their batch and answered in plain words | Yes | Automated tests, and checked on a live site |
| 5. Rovo | Three read-only tools, the Excursion Analyst agent, a skill and an MCP server | Yes | Automated tests, and the agent checked in Rovo chat on a live site |
| 6 to 8 | Teamwork Graph, looking-ahead features, submission | No | |

Where the build differs from the plan:

- The screens use Forge UI Kit, not Custom UI. The chart shows the limits as two lines instead of a shaded band.
- Sample data is loaded by a Jira admin with one click, not silently on first open.
- The app keeps the ticket's state (quarantined, under assessment, released, rejected) itself and writes it to an issue property. It ships a workflow validator that an admin can add to block the Jira transition; it does not create a Jira workflow.
- Until the Teamwork Graph lookup exists (phase 6), anyone who can edit the ticket can sign off. The decision is stored under their name.
- All three bundled product profiles are sample data. No real, sourced profile is included yet.

## Run it

```bash
nvm use            # Node 24
npm install
npm run check      # tests and manifest validation; no login needed
```

To deploy, and to see what was checked on a live site, read [`docs/setup.md`](docs/setup.md).

## What is in this repository

| Path | What it holds |
| --- | --- |
| [`src/engine/`](src/engine/) | The calculation: fixed arithmetic, no AI, no I/O |
| [`src/core/`](src/core/) | App logic: intake, batch tab, sign-off, custody, feed, decision report, customer requests, Rovo tools, sample data |
| [`skills/`](skills/), [`prompts/`](prompts/) | The Rovo skill and the Excursion Analyst agent's instructions |
| [`src/frontend/`](src/frontend/) | The ticket panel, the overview page and the admin page |
| [`manifest.yml`](manifest.yml) | Forge modules, permissions and the feed's fixed answers |
| [`test/`](test/) | Automated tests |
| [`docs/setup.md`](docs/setup.md) | Set up, deploy, and the checklist for a live site |
| [`docs/feed.md`](docs/feed.md) | The feed contract for a transport system such as CargoFlow |
| [`docs/project-guide.html`](docs/project-guide.html) | An illustrated guide with diagrams and a working example. Download it and open it in a browser |
| [`plan/`](plan/) | The plan: product, features, architecture, engine spec, build order, judging, references, risks. Start with [`plan/01-product.md`](plan/01-product.md) |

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
