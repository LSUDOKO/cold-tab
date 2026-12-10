# 6. Judging and submission

## The hackathon in brief

- **Event:** Atlassian Codegeist 2026, "Build with context. Ship with confidence."
- **Deadline:** 22 December 2026, 12:00 PST (23 December, 01:30 IST).
- **Judging:** 5 January to 3 February 2027. Winners announced around 15 February 2027.
- **Our category:** Apps for Specialized Industries. Prizes per category are $15,000, $8,000 and $5,000.
- **Bonus prizes:** four of them, six winners each at $1,500.
- **Rule to remember:** the project must be new, or rebuilt on Forge after the submission period opened. It needs a Forge manifest and at least one Forge module.

Read the official rules before submitting. This summary may be out of date.

## The five criteria

Each counts for 20%.

| Criterion | How Cold Tab meets it | What to show |
| --- | --- | --- |
| Technological implementation | A tested, deterministic engine; idempotent tab updates; five Atlassian products used for real work; no data leaves Atlassian | The test list, the "recalculate" action giving the same verdict, the module list |
| Design | One ticket panel answers the whole question: chart, tab, verdict, who caused it | The panel on a sample ticket, in light and dark |
| Potential impact | Fewer good batches scrapped and fewer spoiled ones used; one batch can be worth more than a year of software | The saved-loss figure, a real user's words, the loss figure with its source |
| Innovation | The first cold-chain release desk inside Jira; the cumulative tab catches what single-incident checks miss | The "last straw" case, side by side with a single-incident check |
| Presentation | A four-minute video with three cases and one clear idea | The demo script below |

## The four bonus prizes

| Bonus | What qualifies | Cold Tab's entry | Depth |
| --- | --- | --- | --- |
| Best Agents | `rovo:agent`, `rovo:skill` with actions, or `rovo:agentConnector` | The Excursion Analyst agent and the skill | Deep: it gathers context from Jira, Confluence and the graph to draft a report |
| Best app with Atlassian MCP | A `rovo:mcp` module | Three working tools | Working, but a thin layer over the engine. Do not oversell it |
| Best Teamwork Graph integration | A connector, or use of the Teamwork Graph API | API lookups that set the approver, the team and the goal | Deep only if the lookups change what the app does. They do |
| Best Marketplace app | A listing link or a review ticket link | Submission in phase 8 | A matter of doing it |

Put the most effort into the agent and the graph lookups.

## What a judge who knows pharma will ask

| Question | Answer |
| --- | --- |
| Does this already exist? | Budget tracking does, on vendors' own platforms. The decision inside Jira, tied to the team's approver and procedures, does not |
| Where do the limits come from? | Each profile shows its source. Sample ones are labelled |
| Does the AI decide? | No. Fixed arithmetic decides. The agent only drafts and explains |
| Is it certified? | No. It is decision support, and a qualified person signs off |
| How do you know which carrier caused it? | Handover times from the feed or from a form. Unmatched minutes are shown as not attributed |

## Proof from real users

This can only be done by a person on the team. It is the biggest gap in the entry.

1. Find two people: a quality manager at a medicine distributor, and a pharmacist or clinic nurse who receives cold deliveries.
2. Ask how they decide today after a temperature incident, how long it takes, and what a wrong call costs.
3. Show them the "last straw" case and ask whether it happens.
4. Ask permission to quote them by role.

Use only what they actually say. Never invent a quote or a figure.

## Sample data

The seeder must create this on install.

**Profiles**

| Profile | Limits | Source |
| --- | --- | --- |
| Example vaccine | 2–8 °C, 12 h budget | Sample data |
| One or two real products | From the WHO controlled-temperature-chain table | Linked in the screen, labelled as a one-time allowance |

**Cases**

| Case | What happened | The tab | Verdict |
| --- | --- | --- | --- |
| A small slip | Door open during loading, 9 °C for 20 minutes | 12 h → 11 h 40 min | Release |
| A bad handover | Three-leg trip; warm for 182 minutes, mostly at the airport | 4 h → 58 min | Hold |
| The last straw | A 2-hour delay at the clinic | 1 h → over by 1 h | Reject |

The second case uses the readings and legs from the test values in `04-engine-spec.md`.

## Demo script (under four minutes)

| Time | Scene | What is said |
| --- | --- | --- |
| 0:00 | A box of vaccine and four small incidents | "Each of these passed its check. The batch was still spoiled." |
| 0:25 | The tab: 12 h counting down to zero | "Cold Tab adds them up." |
| 0:45 | Case 1: attach a file, automatic release | "Small incident, lots of budget left. Released." |
| 1:15 | Case 2: the panel, the custody table | "Held. And it was the handover, not either carrier." |
| 1:55 | Approver set from the procedure page owner | "The right person is asked, because the app read the Teamwork Graph." |
| 2:15 | Case 3: the last straw | "Harmless alone. On the tab, it is the end. Rejected." |
| 2:45 | The agent drafts the report; the numbers match | "The agent writes. It never decides." |
| 3:10 | An MCP tool answers "Can this batch ship to Delhi?" | "The same engine, from any assistant." |
| 3:30 | The Confluence report and "recalculate" | "Same inputs, same answer, a year later." |
| 3:45 | Close | "Cold Tab. The release decision, where your tickets already are." |

Record with the real app on the development site. Do not use mock-ups.

## Submission checklist

- [ ] The app installs on a fresh site and shows the three cases with no setup
- [ ] Installation link works for someone outside the team
- [ ] Public YouTube video, under five minutes, in English
- [ ] Category selected: Apps for Specialized Industries
- [ ] Bonus prizes selected, each with one line on how the app qualifies
- [ ] Written explanation in English: problem, what it does, how it was built, what is next
- [ ] Every third-party source and API is one we are allowed to use
- [ ] Marketplace listing link or review ticket link
- [ ] `app.rovo` metadata is in the manifest (required for the skill and MCP modules from 5 January 2027, which is inside the judging window)
- [ ] The app will keep working until 3 February 2027
- [ ] No screen shows an unsourced limit without the "Sample data" badge
- [ ] No claim of certification anywhere
- [ ] A final check of the Devpost project gallery for a similar entry or the same name

## How last year's winners in this category did it

| Winner | What it was | What to copy |
| --- | --- | --- |
| FleetOps (1st) | Incident tickets with a photo; AI reads it, links the vehicle, recommends next steps; a Rovo agent for fleet questions | Sample data created on install; a setup guide; high test coverage |
| YardMaster (2nd) | Each vehicle is a Jira issue; movement is a workflow transition | The domain modelled in native Jira objects |
| Compliant Workflows (3rd) | Audits Jira workflows against regulatory rules, with guided fixes and reports | Real domain knowledge; everything inside Atlassian |

All three did one thing well. Keep the demo on the main loop.
