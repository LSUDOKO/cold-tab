# Cold Tab

A release desk for temperature-sensitive medicine, built inside Jira.

Cold Tab keeps a running tab of how long each batch of medicine has been too warm. It then tells the quality team whether the batch can still be used: release, hold for review, or reject. The numbers behind every answer are shown.

**Status: planning only. This repository has no code yet.** Everything needed to build the app is in [`plan/`](plan/).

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

## What is in this repository

| Path | What it holds |
| --- | --- |
| [`plan/01-product.md`](plan/01-product.md) | The problem, the users, the pitch, and what the app is not |
| [`plan/02-features.md`](plan/02-features.md) | Every feature, its priority, and how to tell it is done |
| [`plan/03-architecture.md`](plan/03-architecture.md) | Components, diagrams, Forge modules, data model, permissions |
| [`plan/04-engine-spec.md`](plan/04-engine-spec.md) | The calculation rules, with test values |
| [`plan/05-build-plan.md`](plan/05-build-plan.md) | The build order, phase by phase |
| [`plan/06-judging-and-submission.md`](plan/06-judging-and-submission.md) | How the app meets each judging criterion, the demo script, the submission checklist |
| [`plan/07-references.md`](plan/07-references.md) | Hackathon pages, Atlassian docs, research, sources for product limits, similar products |
| [`plan/08-risks-and-open-questions.md`](plan/08-risks-and-open-questions.md) | Known risks, and decisions still open |
| [`docs/project-guide.html`](docs/project-guide.html) | An illustrated guide with diagrams and a working example. Download it and open it in a browser. |

Start with `plan/01-product.md`, then read the files in order.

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
