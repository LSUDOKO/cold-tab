# 2. Features

Each feature has a priority and a test for "done".

- **Must:** the app is not complete without it.
- **Should:** adds clear value; build after every Must works.
- **Could:** build last.

The main loop that everything else supports: an incident arrives, the batch's tab is updated, a verdict is shown, a person signs off.

## Core engine

| ID | Feature | Priority | What it does | Done when |
| --- | --- | --- | --- | --- |
| F1 | Product profiles | Must | Holds each product's safe range, warm-time budget and hard limits, with the source and a link for every number | A profile page lists at least three profiles; each shows its source; made-up ones carry a "Sample data" badge |
| F2 | Logger intake | Must | Reads a temperature file from a Jira attachment, a service desk request or the CargoFlow feed | A valid file produces readings; a bad file produces a clear error on the ticket |
| F3 | Excursion maths | Must | Finds each period out of range, its length, its peak, and the mean kinetic temperature | Results match the test values in `04-engine-spec.md` |
| F4 | Batch tab | Must | Subtracts each incident from the batch's budget and keeps the history | The same file uploaded twice is counted once; the history lists every incident |
| F5 | Verdict rules | Must | Turns the balance and the hard limits into release, hold or reject, and names the rule that fired | The three sample cases give the three verdicts |

## Workflow in Jira

| ID | Feature | Priority | What it does | Done when |
| --- | --- | --- | --- | --- |
| F6 | Deviation ticket and panel | Must | Opens or enriches a ticket per incident; a panel shows the chart, the tab and the verdict | Opening a sample ticket shows all three without extra clicks |
| F7 | Sign-off workflow | Must | Statuses Quarantined, Under assessment, Released, Rejected; the approver is set automatically | A hold cannot move to Released without a named approver and a reason |
| F8 | Custody split | Must | Assigns warm minutes to the leg and carrier that had the goods | The sample trip shows 0, 140 and 42 minutes for its three legs; unmatched minutes show as "not attributed" |
| F9 | Claim pack | Could | Collects chart, handover times and verdict for a carrier claim | One click produces a page with all three |
| F10 | Decision report | Must | Saves a Confluence page per verdict with engine version, profile version and file fingerprint | Re-running the stored inputs gives the same verdict |
| F11 | Receipt portal | Should | A service desk form where a pharmacy uploads the logger file and gets a first answer | A request with a sample file gets a "hold" or "use" comment within a minute |

## Looking ahead

| ID | Feature | Priority | What it does | Done when |
| --- | --- | --- | --- | --- |
| F12 | Route memory | Should | Counts incidents by route and carrier; opens a corrective-action ticket for repeat problems | The third incident on one route within 60 days opens a ticket |
| F13 | Pre-ship check | Should | Compares a batch's remaining budget with what a route usually costs | A batch with 3 h left on a route that usually costs 4 h is flagged "do not ship this way" |
| F14 | Incident fingerprint | Could | Classifies the curve shape, suggests a cause, finds similar past incidents | Spike, drift and step samples are each labelled correctly |
| F15 | Saved-loss goal | Could | Updates an Atlassian Goal with the value of batches kept from scrap | A release that a blanket rule would have scrapped adds to the goal's figure |

## Rovo and the Teamwork Graph

| ID | Feature | Priority | What it does | Done when |
| --- | --- | --- | --- | --- |
| F16 | Excursion Analyst agent | Must | Gathers the batch's past incidents, the procedure page and its owner; drafts the deviation report; quotes the engine's numbers exactly | Asked to draft a report for a sample ticket, it produces one whose numbers match the panel |
| F17 | Rovo skill | Should | A reusable instruction set that teaches any Rovo agent how to read a Cold Tab verdict | Another agent with the skill explains a verdict correctly |
| F18 | MCP tools | Must | `assess_excursion`, `get_lot_budget`, `lane_risk` exposed through `rovo:mcp` | Each tool answers correctly from a Rovo Studio agent |
| F19 | Graph lookups | Must | Reads the owner of the product's procedure page, the team that owns the route, and the goal linked to the ticket | The approver on a sample ticket equals the owner of the linked procedure page |

## Trust and setup

| ID | Feature | Priority | What it does | Done when |
| --- | --- | --- | --- | --- |
| F20 | Sample data on install | Must | Creates profiles, batches, trips and logger files on first open | A fresh install shows three ready-made cases |
| F21 | Engine tests | Must | Automated tests for every rule in the engine spec | All test values in `04-engine-spec.md` pass |
| F22 | Honest labels | Must | "Sample data" badges; decision-support wording; no certification claims | No screen shows an unsourced limit without the badge |
| F23 | Marketplace submission | Should | The app is submitted for listing | A listing link or a review ticket link exists |

## Left out on purpose

| Item | Why |
| --- | --- |
| An agent hosted outside Atlassian (`rovo:agentConnector`) | It would only wrap the engine, and it sends customer data outside Atlassian |
| Pushing "shipment", "batch" or "carrier" objects into the Teamwork Graph | The graph has no such object types; forced mappings look fake |
| Live monitoring and alarms | Existing products do this; it is not the gap |
| AI-written verdicts | A verdict must be repeatable and explainable |

The `graph:connector` module stays optional. Use it only for real external documents, such as logger reports and shipping papers from CargoFlow, and only if they map honestly onto the graph's Document type.
