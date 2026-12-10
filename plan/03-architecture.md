# 3. Architecture

## Overview

Everything runs on Atlassian Forge. Data comes in through three doors, a pipeline of five steps works on it, and the result appears in Jira and Confluence. Rovo and the Teamwork Graph sit beside the pipeline.

```mermaid
flowchart TD
  WS[Warehouse staff] -->|attach logger file| JT[Jira ticket]
  RP[Receiving pharmacy] -->|upload at delivery| SD[Service desk portal]
  CF[CargoFlow feed] -->|readings and handovers| WT[Web trigger]

  JT -->|ticket created| IN
  SD -->|request created| IN
  WT -->|HTTPS call| IN

  subgraph APP[Cold Tab app on Forge]
    IN[1. Intake] --> EN[2. Engine]
    EN --> CS[3. Custody split]
    CS --> BT[4. Batch tab]
    BT --> VD[5. Verdict]
    ST[(Forge storage)]
    PP[Product profiles]
    RM[Route memory]
    PC[Pre-ship check]
    IN -->|saves readings| ST
    PP -->|limits| EN
    CS -->|minutes by route| RM
    BT -->|hours left| PC
  end

  VD -->|verdict and numbers| OUT[Jira panel, workflow, Confluence report]
  AG[Rovo agent and skill] -->|asks the engine| APP
  MCP[MCP tools] -->|call app actions| APP
  APP -->|who owns this?| TG[Teamwork Graph]
```

A hand-drawn version of this picture is in [`../docs/project-guide.html`](../docs/project-guide.html).

## One incident from start to finish

```mermaid
sequenceDiagram
  participant S as Staff
  participant J as Jira
  participant A as Cold Tab app
  participant G as Teamwork Graph
  participant Q as Quality lead
  participant C as Confluence

  S->>J: Attach logger file to ticket
  J->>A: Event: ticket created or updated
  A->>A: Parse file, find excursions, split by leg
  A->>A: Update batch tab, apply verdict rules
  A->>G: Who owns the procedure page for this product?
  G-->>A: Page owner
  A->>J: Set approver, status, verdict; show panel
  Q->>J: Review and sign off
  J->>A: Event: status changed
  A->>C: Create decision report page
```

## Components

| Component | Responsibility | Talks to |
| --- | --- | --- |
| Intake | Accepts a file or a feed message, checks it, turns it into readings | Jira attachments, web trigger, storage |
| Engine | Finds excursions, computes mean kinetic temperature. Pure functions with no side effects | Product profiles |
| Custody split | Intersects excursions with the legs of the trip | Shipment record |
| Batch tab | Keeps the budget, the entries and the balance per batch | Storage |
| Verdict | Applies the rules and records which rule fired | Batch tab, profiles |
| Product profiles | Stores limits, their source, and a version number | Storage |
| Route memory | Keeps counts and warm minutes per route and carrier | Storage, Jira (corrective-action tickets) |
| Pre-ship check | Compares remaining budget with a route's usual cost | Batch tab, route memory |
| Panel | Shows chart, tab, verdict, custody table on the ticket | Resolver functions |
| Report writer | Creates the Confluence decision page | Confluence REST API |
| Agent, skill, actions | Let Rovo call the engine and draft the report | Actions |
| MCP module | Exposes three actions as tools | Actions |
| Graph client | Reads owners, teams and goals | Teamwork Graph API |
| Seeder | Creates sample data on first open | Storage, Jira |

Keep the engine free of Forge imports. It is then easy to test and easy to prove deterministic.

## Forge modules

| Module | Used for | Notes |
| --- | --- | --- |
| `jira:issuePanel` | The Cold Tab panel on a ticket | Custom UI is needed for the chart |
| `trigger` | Reacts to `avi:jira:created:issue` and `avi:jira:updated:issue` | Filter to the deviation issue type |
| `webtrigger` | Receives the CargoFlow feed | Check a shared secret on every call |
| `function` | Handlers for all of the above | |
| `action` | `assess_excursion`, `get_lot_budget`, `lane_risk`, plus a report-context action for the agent | `actionVerb: GET` for read-only actions |
| `rovo:agent` | The Excursion Analyst | Prompt forbids changing numbers; it must quote action output |
| `rovo:skill` | Reusable instructions for reading a verdict | Preview. Needs `app.rovo` metadata from 5 January 2027; names are limited to 55 characters |
| `rovo:mcp` | Exposes the three tools | Preview. One per app. Needs Forge CLI 13.3.0 or later and `app.rovo` metadata from 5 January 2027 |
| Jira admin or project page | Product profiles, batches, route memory, pre-ship check | Choose the module when building; a project page is enough |
| `graph:connector` | Optional. Real external documents only | Jira-only; must not carry regulated health or financial data |

Jira Service Management needs no custom module for the receipt portal. A normal request type with an attachment field is enough; the same `trigger` picks it up.

Module keys and fields change between Forge releases. Check each against the manifest reference before writing the manifest (links in `07-references.md`).

## Data model

| Entity | Key fields |
| --- | --- |
| ProductProfile | id, name, lowC, highC, budgetMinutes, holdBelowFraction, singleExcursionMaxMinutes, absoluteMaxC, freezeLimitC, freezeSensitive, source (title, url, kind: real or sample), version |
| Batch | id (lot number), productProfileId, profileVersion, budgetMinutes, usedMinutes, status, value (optional, for saved-loss) |
| Shipment | id, batchIds, origin, destination, legs |
| Leg | name, custodian, start, end |
| LoggerFile | fileHash, batchId, shipmentId, ticketKey, readingCount, firstAt, lastAt, readings |
| Excursion | loggerFileHash, start, end, minutes, peakC, direction (warm or cold), fingerprint |
| TabEntry | batchId, ticketKey, minutes, perLeg (list of leg and minutes), notAttributedMinutes, engineVersion, profileVersion, fileHash, at |
| Verdict | ticketKey, batchId, outcome, ruleFired, balanceAfterMinutes, mktC, overriddenBy, overrideReason |
| RouteStat | routeKey (origin, destination, custodian), trips, incidents, warmMinutesPerTrip (recent list) |

## Storage

Use Forge hosted storage so that data stays inside the customer's Atlassian site.

- Key-Value Store or Custom Entities cover everything here. A 24-hour trip at one reading every 10 minutes is 144 readings, so one logger file fits in one value.
- Known limits to design around: a key is at most 500 characters, a query returns at most 20 results per page, and a transaction holds at most 25 operations and 4 MB.
- Update a batch's tab and add its entry in one transaction, so a failure cannot leave them out of step.
- Forge SQL may suit route statistics better. Check its current status and limits before choosing it.

Also write the verdict and the balance to Jira issue properties, so they can be searched and reported on from Jira itself.

## Permissions

- Jira: read and write work items, read attachments.
- Confluence: read pages, create pages.
- Storage: app storage.
- Teamwork Graph: the read scopes for the curated queries used. An organisation admin must approve these at install.
- Rovo: whatever the agent, skill and MCP modules require at build time.

Ask for the smallest set that works. List every scope and its reason in the Marketplace listing.

## Teamwork Graph use

The app reads the graph through curated queries. It writes nothing to it unless the optional connector is used.

| Question | Curated query | Used for |
| --- | --- | --- |
| Who owns the procedure page for this product? | `confluencePageOwners` | Setting the approver |
| Who is on the team that owns this route? | `atlassianTeamMembers` | Assigning the corrective-action ticket |
| Which goal does this ticket support? | `jiraWorkItemGoals` | Linking the deviation to the waste-reduction goal |

The endpoint is `POST https://<site>.atlassian.net/gateway/api/graphql/twg`. New apps must use curated queries or persisted Cypher; raw Cypher is not available. If a lookup returns nothing, fall back to a configured default approver and say so on the ticket.

## Security and privacy

- No patient data. Only batches, shipments and temperatures.
- Raw readings stay in Forge storage. Only metadata would ever go to the graph.
- The web trigger checks a shared secret and rejects anything else.
- A file's fingerprint (SHA-256) is stored with every tab entry.
- No calls leave Atlassian. CargoFlow pushes data in; the app never calls out. This keeps the app eligible for Runs on Atlassian; confirm the current criteria before claiming it.

## Deliberate simplifications

| Choice | Ceiling | When to revisit |
| --- | --- | --- |
| Whole logger file stored as one value | Fails for very long or very dense files | When a file exceeds the value size limit; then split by day |
| Route statistics kept as a short recent list | No long-term trends | When customers want year-on-year views; then move to Forge SQL |
| One temperature channel per file | Multi-probe loggers are not supported | When a real customer file has several probes |
| Celsius only | Fahrenheit files are rejected with a clear message | When a customer needs it |
