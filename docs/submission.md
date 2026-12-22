# Devpost entry

Ready to paste, one heading per Devpost field. Read it once and change the wording to your own voice. Everything here comes from the code, the automated checks or dated live evidence.

## Project name

Cold Tab

## Tagline

One running tab of warm time for every batch of medicine. When the evidence changes, the signed release expires.

## Category and prizes

- **Category:** Apps for Specialized Industries
- **Bonus prize:** Best Teamwork Graph integration. The approver comes from the owner of the product's procedure page, the corrective ticket goes to the route's team, and linked goals feed the draft goal update. Alternatives the app also qualifies for: Best Agents, Best app with Atlassian MCP.

## App ID and installation link

- App ID: `7ee0466e-850d-4dc5-95d4-ecb37be1cc23`
- [Installation link](https://developer.atlassian.com/console/install/7ee0466e-850d-4dc5-95d4-ecb37be1cc23?signature=AYABeEilAkrfwGdOws8w8xUelfQAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBnE6NFW3OKv%2FMjcMs9lP0EAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDOCPavY1rxt3KqbShwIBEIA7YfOFpCfr3jC3AAWsk3vcGISRJppzjFqibp4IeMiS4nNa7YECYrzTCQSFK2P0RGC%2BtpdrewCCNOEeXM4AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHLwl2ASsMgrSy%2FBGywKDxjAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMg25rwSUzSn34ZLHKAgEQgDtI%2BWdJDv5brei4ci8zApQ6ThRD0dMHsbvLsdAy1LAVjhDDCYpbWYDcVV9F5mRX5Zzhd2aLRPxTg9pRwQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAeEansp1eS%2F70EHTZyoCQjgAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy1ab07XG4lPLEg2zUCARCAOx7bE4wpEmdMbKxLEPnSPm4emhbCz9URHFcjYgemxVSiZNbVrug%2BxAD1mZ5sAdxLTFlB42DLyePqBKEwAgAAAAAMAAAQAAAAAAAAAAAAAAAAAF1xhKAao36jiLc8IPrmYbX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJO5t2bTq1nAPcOnV%2FrnoyQps57msemC%2Fks7w4gahk1nen5uNdfrSF5BdEpY1TnhDAXY1JK6Erf9W0izUrIgYNs%2B3Q%3D&product=jira&product=confluence). An **organization admin** installs it. Do not generate a new link in the developer console: that replaces this one.

## Testing instructions

1. Install with the link above as an organization admin.
2. Open **Apps → Cold Tab settings**, choose a test project, press **Load sample data**.
3. Follow [JUDGES.md](https://github.com/LSUDOKO/cold-tab/blob/main/JUDGES.md), about eight minutes. On a new ticket, open the panel with **View app actions** (four small squares) beside the title, then **Cold Tab**.

## Story

Paste from here to "Built with".

![Cold Tab: a running tab of warm time for every batch of medicine](https://cold-tab.adoranto737.workers.dev/brand/banner.png)

**Cold Tab is a release desk for temperature-sensitive medicine, inside Jira.** It keeps one running tab of warm time per batch, recommends release, hold or reject by fixed rules, and lets a person sign. When the evidence changes, the signature expires.

- **[Try it in your browser](https://cold-tab.adoranto737.workers.dev/try)**: nothing to install, runs the app's own rules
- **[Install it on your Jira site](https://cold-tab.adoranto737.workers.dev/install)**: needs an organization admin
- **[Eight-minute walkthrough](https://github.com/LSUDOKO/cold-tab/blob/main/JUDGES.md)** on sample data

**Category:** Apps for Specialized Industries. **Bonus prize:** Best apps with Teamwork Graph integration.

### In one minute

- **The problem.** Medicine may be warm for a limited total time. Each incident gets its own ticket, and nobody adds them up.
- **The answer.** Cold Tab keeps one balance per batch across every ticket, and nine fixed rules recommend release, hold or reject.
- **The new part.** A signature covers exactly the evidence that existed when it was made. If a late file or a failed calibration changes that evidence, the signature stops counting, and with our workflow check in place Jira refuses the release.
- **The Teamwork Graph** decides who must sign, who must fix a bad route and which goal a saved batch supports.
- **Rovo** explains the result from stored numbers. It cannot decide, and it cannot sign.
- **Proof.** It works on a live Jira site, 193 tests pass, and we ran it on 526 real temperature recordings.

## Impact: who it helps, and the proof

One US vaccine programme alone has about [38,000 provider sites](https://www.cdc.gov/vaccines-for-children/media/pdfs/2025/07/vfc-ops-guide-508.pdf). When [federal inspectors](https://oig.hhs.gov/reports/all/2012/vaccines-for-children-program-vulnerabilities-in-vaccine-management/) measured 45 of its providers for two weeks, 76% had kept vaccines at wrong temperatures for at least 5 hours in total. Each time, somebody has to decide whether the medicine can still be used.

**Who it helps**

- **The quality lead who signs** sees one balance per batch across every Jira ticket, the rule that decided, and how small a logger error would change the answer.
- **The clinic that is waiting** attaches its logger file to a request and gets a first answer in plain words, such as "keep it in quarantine" or "do not use it".
- **The team that owns the route** gets one corrective ticket when a route keeps failing, not a pile of separate incidents.
- **The auditor** gets a Confluence report with the readings, the rule, the person and the reason, and can calculate it again.

**The problem, what Cold Tab does, and the proof**

- **Small incidents pass one by one.** Cold Tab adds them up. On real recordings from vaccine carriers, with the 12-hour total on the US label of Comirnaty syringes, **37 of 236 batches were stopped only by their earlier trips.** Each trip alone was allowed. We assumed one batch per carrier, and the carriers did not hold this product. Longer label limits stopped fewer: 1 and 0 in the same test. [See the study](https://github.com/LSUDOKO/cold-tab/blob/main/docs/real-data.md)
- **A pass can hang on a tiny logger error.** Cold Tab tests every answer. On the same recordings, **14 of 239 releases** under our sample limits change within ±0.5 °C, the error WHO allows a logger. [See the study](https://github.com/LSUDOKO/cold-tab/blob/main/docs/real-data.md)
- **A signature outlives its evidence.** Cold Tab stops counting it, and **Jira refuses the release** once our workflow check is added. Shown on live Jira with sample data. [See the refusal](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/49-stale-release-blocked-in-jira.jpg)
- **A logger turns out to be faulty after the decision.** Cold Tab replays every batch that relied on it. On live Jira with sample data, **one past release became a hold and was reopened**, while three other decisions stood. [See the recheck](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/55-logger-recheck-release-at-risk.jpg)

No customer has used Cold Tab yet, so we do not claim doses or money saved. What we can show is that these failures are possible in real recordings, and that the working app catches them.

## Technology: one evidence engine across the Atlassian platform

- **One Forge app, five Atlassian surfaces.** 15 Forge functions run in Jira, Jira Service Management, Confluence, Rovo and the Teamwork Graph, with no outside backend and no outbound access. The manifest uses `jira:issuePanel`, `jira:issueContext`, `jira:globalPage`, `jira:adminPage`, `jira:workflowValidator`, `jira:entityProperty`, `rovo:agent`, `rovo:skill`, `rovo:mcp`, actions, a trigger and a web trigger. [See the manifest](https://github.com/LSUDOKO/cold-tab/blob/main/manifest.yml)
- **A deterministic rules engine, not a prompt.** Interval union counts each warm minute once when loggers overlap. Mean kinetic temperature and nine ordered rules give the recommendation. The same files run in Jira, in the tests and in your browser. [See the rules](https://github.com/LSUDOKO/cold-tab/blob/main/src/engine/verdict.js)
- **Versioned evidence under a lock.** Each batch has one evidence record with a revision number. A new file, its result and the new revision are saved together. The signature, the workflow validator, the Confluence report and the agent all check that revision. [See the intake code](https://github.com/LSUDOKO/cold-tab/blob/main/src/core/intake.js)
- **Teamwork Graph that changes what happens.** `confluencePageOwners` picks the approver, `atlassianUserInTeams` and `atlassianTeamMembers` find who fixes a route, and `jiraWorkItemGoals` finds the goal. Every query runs as the viewer and never writes. [See the graph code](https://github.com/LSUDOKO/cold-tab/blob/main/src/core/graph.js)
- **Rovo and MCP on one set of tools.** The agent has eight read-only actions and two skills, and a Forge MCP server offers the same eight tools. No language model decides or signs. The MCP server has not yet been used from an outside client. [See Rovo at work](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/34-rovo-impact-assessment.jpg)
- **193 automated tests** run on Node 22 and 24 for every change. [See the tests](https://github.com/LSUDOKO/cold-tab/tree/main/test)

## Innovation: a signature that knows its evidence

Stability budgets exist on other platforms. On competitors' public pages we did not find these two ideas: a signature that expires with its evidence, and a failed logger traced back through signed decisions.

- **The signature expires.** It is tied to the evidence revision it was made on. When a file on another ticket changes the batch, the old signature stops counting and Jira refuses the move. [See it refused](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/49-stale-release-blocked-in-jira.jpg)
- **The past can be checked again.** Enter a failed logger's serial and error. Every batch that used it is recalculated in order, including split batches, while stored readings stay unchanged. [See the recheck](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/55-logger-recheck-release-at-risk.jpg)
- **The answer tests itself.** The rules run again with readings shifted in 0.01 °C steps, up to ±0.5 °C. Our sample near miss flips from Release to Hold at 0.21 °C, and the signer sees that first. [See the stress test](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/50-stress-test-near-miss.jpg)
- **Warm time becomes stock.** The dispatch plan gives the hardest route the batch with the least time left that still arrives safely. [See the plan](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/47-hub-dispatch-plan.jpg)

## Product: one flow from logger file to audit record

1. **Attach** a logger file to a Jira ticket. It is assessed with no button to press.
2. **Count.** Its warm time is added to the batch, across every ticket.
3. **See** the result, the time left and the stress test in the panel.
4. **Sign** with a written reason, as the approver the Teamwork Graph found.
5. **Prove.** A Confluence report holds everything an auditor needs to recalculate it.

If the evidence changes, the ticket goes back to the top of **Needs a decision**. [See it return](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/52-late-file-reopens-release.jpg)

Every control is native Atlassian UI Kit. A status always has a word as well as a colour, warnings stay above the sign-off, and sample limits always carry a badge. [See the panel](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/57-one-screen-decision.jpg)

## Inspiration

Medicine that got warm leaves someone with a decision: use it, or throw it away. In [one health region of Brazil](https://doi.org/10.1590/0034-7167-2019-0762), 341 reports covered 398,336 vaccine doses with a temperature change. 58.6% were given to patients and 41.4% were lost.

![Published cases: 398,336 doses in Brazil, 23,000 people in Ventura County, 3.4 million pounds of vaccine in England, a 384 billion dollar market](https://cold-tab.adoranto737.workers.dev/devpost/problem.jpg)

Getting it wrong, or finding out late, is expensive:

- [Ventura County, California](https://www.vcstar.com/story/news/local/2019/03/14/more-than-16-000-people-not-vaccinated-massive-revaccination-effort/2956001002/) offered 23,000 people repeat vaccination after 13 months of deliveries that got too cold. The estimate for everyone was $1.355 million.
- [A California clinic](https://doi.org/10.1016/j.vaccine.2020.07.073) found 3,823 young patients with suspect vaccines and gave 2,547 repeat vaccinations.
- [England](https://assets.publishing.service.gov.uk/media/5a7f4240e5274a2e87db4c2c/PHE_9750_VU_242_March_2016_03_web.pdf) lost about £3.4 million of vaccine in reported primary care incidents in one year, most of it avoidable.
- In September 2026 the [FDA](https://www.fda.gov/inspections-compliance-enforcement-and-criminal-investigations/warning-letters/kdcone-chatsworth-inc-733205-09082026) told a drug maker its answer was inadequate, partly because it had not thoroughly reviewed what past excursions did to its products.

The need is large. Cold chain medicines were a [$384 billion market](https://www.iqvia.com/-/media/iqvia/pdfs/library/white-papers/iqvia-pharmas-frozen-assets%5Ffinal.pdf) in 2021. The US programme above sent out about 73 million doses in 2024.

We do not claim Cold Tab would have prevented these cases. They are why it exists.

### Nobody keeps the tab

The fault can be hard to see even when nobody makes a mistake. Picture batch B of a refrigerated vaccine. In its whole life it may spend 12 hours above 8 °C, and earlier trips used 8 of them. On this trip it warms twice: 140 minutes waiting at an airport, then 42 minutes in the last van. Each incident, checked alone, passes.

![Animation: two incidents of 140 and 42 minutes both pass, but with 480 earlier minutes the batch has used 662 of 720](https://cold-tab.adoranto737.workers.dev/devpost/two-incidents.gif)

Both answers are right, and the batch has 58 minutes left. Neither answer says so. That is our sample case, and Cold Tab started from it.

The science already works this way. A [2026 review in AAPS Open](https://link.springer.com/article/10.1186/s41120-026-00202-1) describes a "stability budget": a cumulative allowance that every excursion uses up. [USP chapter 1079](https://www.usp.org/sites/default/files/usp/document/supply-chain/apec-toolkit/USP%20GC1079.pdf) asks for each excursion to be documented and assessed. The assessment is a ticket. The budget has no home in the tracker, so somebody has to remember it.

There is a second trap. A release is a signature on the evidence of that day. The next morning a late logger file arrives, or the logger fails its calibration. The signature still looks valid.

## What it does

Cold Tab is for the quality lead who has to sign.

![Animation: a batch travels by truck, airport, plane and clinic, and every logger file is counted on the same tab](https://cold-tab.adoranto737.workers.dev/devpost/journey.gif)

### 1. It keeps the tab

Attach a logger file to a ticket. Its warm time is counted once against the batch, across every ticket. Nine fixed rules, always in the same order, recommend release, hold or reject. The first one that matches decides:

1. The peak is above the product's absolute maximum: **reject**
2. A freeze-sensitive product went below its freeze limit: **reject**
3. The batch has used more than its whole budget: **reject**
4. A one-time allowance is being used a second time: **hold**
5. The record has a gap, because missing time cannot be judged: **hold**
6. One excursion lasted longer than a single excursion may: **hold**
7. Less than a quarter of the budget is left (a site can change this share): **hold**
8. The mean kinetic temperature is above the storage range: **hold**
9. None of the above: **release**

A profile switches off a rule its label does not have. The ticket names the rule that decided, and Rovo can walk through all nine with the value each one checked.

This is how real labels work. In the US, [Gardasil 9](https://www.merck.com/product/usa/pi_circulars/g/gardasil_9/gardasil_9_pi.pdf) allows 72 hours out of the refrigerator in total, [Prevnar 20](https://www.pfizermedical.com/prevnar-20/storage-handling) allows 96, and [Comirnaty syringes](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=48c86164-de07-4041-b9dc-f2b5744714e5) 12. All three are built in, with their sources.

![Live ticket: both incidents pass alone, while the running tab says hold](https://cold-tab.adoranto737.workers.dev/devpost/judged-alone.jpg)

### 2. It says how sure it is

Every logger has an error. The rules run again with the readings shifted in 0.01 °C steps, up to the ±0.5 °C that WHO allows a logger to be off. In our near miss no alarm would sound, yet 0.21 °C turns Release into Hold. The signer sees that before signing.

![Live ticket: the decision stress test says a 0.21 degree logger error changes Release into Hold](https://cold-tab.adoranto737.workers.dev/devpost/stress-test.jpg)

### 3. It takes back a signature that no longer fits

A late file on another ticket puts batch B 62 minutes over. The earlier release now reads "Review required". With our workflow validator, Jira refuses the move until someone signs again. The signed ticket gets a comment, so the signer need not go looking.

This is a recording from our live Jira site: we signed the release, the late file overtook it, Jira refused the move, and we asked for a fresh decision.

![Recording from live Jira: a late file adds 120 minutes, the signed release needs review, and Jira refuses the transition](https://cold-tab.adoranto737.workers.dev/devpost/late-file.gif)

### 4. It traces a failed logger

Type the serial and the error found at calibration. Every batch that relied on it is replayed. Cold Tab lists the releases at risk and the rejections that may have been wrong, and one press reopens them. Stored readings are never rewritten.

![Recording from live Jira: a logger that read 0.3 degrees low puts one past release at risk](https://cold-tab.adoranto737.workers.dev/devpost/logger-check.gif)

### 5. It plans the next shipment

Warm time is stock. The hardest route gets the batch with the least time left that still arrives safely, so batches with plenty left stay free. The usual cost of a route comes from its recorded trips. It is a record, not a forecast.

![Live overview: the dispatch plan suggests a batch for each route](https://cold-tab.adoranto737.workers.dev/devpost/dispatch-plan.jpg)

### 6. Rovo explains, a person decides

Ask the Excursion Analyst why a ticket got a hold. It reads the stored result and quotes the numbers. The agent and the app's MCP server share eight read-only tools. No language model gives a verdict or signs.

![Recording from live Jira: Rovo explains why COLD-15 got a hold and walks through the rules](https://cold-tab.adoranto737.workers.dev/devpost/ask-rovo.gif)

## Teamwork Graph: it decides who acts

This is our bonus prize entry. Cold Tab can work out how much warm time is left. It cannot know who should sign, who should fix a bad route, or why the company cares. That knowledge already sits in Confluence, Teams and Goals, and the Teamwork Graph connects it. So the graph is not decoration here: without it, every ticket falls back to one default approver.

### The right person signs

A procedure page in Confluence has an owner. An admin links that page to the product once. When someone opens a ticket with a new logger file, Cold Tab asks `confluencePageOwners`. The owner becomes the approver, Jira assigns them the ticket, and a comment says why and links the page. Only that person or the default approver can sign.

![Live ticket: COLD-2 assigned to the owner of the product's procedure page](https://raw.githubusercontent.com/LSUDOKO/cold-tab/main/docs/proof/09-ticket-assigned-to-page-owner.jpg)

### The right team fixes the route

If a route has three incidents in 60 days, which is the default, Cold Tab opens one corrective ticket. Who should get it? An admin picks the owning team from a list that comes from `atlassianUserInTeams`. The people come from `atlassianTeamMembers`, and the first member Jira accepts as an assignee gets the ticket.

There was a catch. The corrective ticket is opened by a background trigger, and the graph only answers a signed-in person. So Cold Tab reads the members while an admin is there, and refreshes them at most once an hour while settings are open.

### The saved batch counts for something

`jiraWorkItemGoals` finds the Atlassian goal a ticket supports. The goal appears on the ticket. If the batch was released where a blanket scrap rule would have thrown it away, it counts towards that goal, and Cold Tab drafts an update for a person to post.

![Live ticket: the goal the ticket supports, with a drafted update for a person to post](https://raw.githubusercontent.com/LSUDOKO/cold-tab/main/docs/proof/20-ticket-goal-and-drafted-update.jpg)

### It can be trusted and checked

- **Permissions hold.** Every read runs as the person at the screen, so the app never sees more than they may see. It never writes to the graph.
- **It fails safely.** No owner found? The default approver is used, and the ticket says so. No default either? The ticket says that anyone who can edit it may sign. A failed lookup is tried again the next time the ticket is opened.
- **It follows changes.** If an admin links another page while a ticket is open, the approver is worked out again.
- **It is on record.** Admins see each query, its scopes, why it runs and when, with a log of the latest reads and whether they worked.

![Live settings: the health check, and the four Teamwork Graph queries with their scopes and purpose](https://raw.githubusercontent.com/LSUDOKO/cold-tab/main/docs/proof/33-admin-health-check.jpg)

The code is in [graph.js](https://github.com/LSUDOKO/cold-tab/blob/main/src/core/graph.js), with its [own tests](https://github.com/LSUDOKO/cold-tab/blob/main/test/graph.test.mjs).

## Rovo: eight tools, no power to decide

The Excursion Analyst is a Rovo agent for the questions people ask around a decision. It has eight actions, all read-only:

- **assess-excursion:** what happened on this ticket, and does the signature still cover the batch?
- **explain-verdict:** why this result? All nine rules, plus the smallest logger error that would change it
- **get-lot-budget:** how much warm time is left, and which files used it?
- **lane-risk:** which routes have had incidents, and who had the goods?
- **pre-ship-check:** can this batch survive this route?
- **pre-ship-clearance:** draft the note, with an empty line for a person's signature
- **dispatch-plan:** which batch should go on which route today?
- **logger-recheck:** this logger failed its calibration, so which past decisions are in doubt?

**It does real writing work.** Ask for an impact assessment and it works in steps: read the ticket, walk the rules, check the batch, look up the route, then write the draft. Here is the draft for ticket COLD-2, with the same numbers as the panel beside it.

![Live Rovo: the Excursion Analyst drafts an impact assessment for COLD-2 beside the ticket](https://raw.githubusercontent.com/LSUDOKO/cold-tab/main/docs/proof/34-rovo-impact-assessment.jpg)

It also drafts a pre-ship clearance. For our sample batch the answer is no: the route usually costs 90 minutes, 58 are left, and a usual trip would overdraw the batch by 32.

![Live Rovo: a pre-ship clearance draft that says do not ship this way](https://raw.githubusercontent.com/LSUDOKO/cold-tab/main/docs/proof/36-rovo-pre-ship-clearance.jpg)

**It is kept on a short lead.** Its instructions tell it to quote numbers exactly, do no arithmetic, say when data is missing, mark sample limits as sample and refuse medical questions. The real safety is in the design: there is no action that changes a verdict, a budget or a signature, so a wrong sentence cannot release a batch.

**The graph reaches the agent as well.** assess-excursion returns the approver and how they were chosen, so Rovo can say who has to sign and why.

**Two skills** hold the order of work, one for assessing an excursion and one for pre-ship clearance. **A Forge MCP server** offers the same eight tools to other AI clients. It is built and its tools are tested, but we have not yet run a session from an outside client.

## Real product limits, with their sources

A tab is only as good as its limit, so every profile says where its numbers come from.

- **Three US labels that limit the total time** between 8 and 25 °C: Gardasil 9, Prevnar 20 and the Comirnaty prefilled syringe.
- **Two WHO one-time allowances,** for Gardasil 9 and MenFive. They allow one trip outside the cold chain just before use, so a second one is held.
- **Sample limits** for the demo batches, with a badge.
- **Your own limits.** An admin adds a product with its source. Each version has a number, and a batch keeps the version it started with, so a later edit cannot change an old decision.

Each built-in label also states what Cold Tab does not track. For example, the WHO-listed Gardasil 9 insert allows 72 hours at 0 to 2 °C, and the ticket says that this allowance is not counted.

## The work around the decision

- **Split batches.** Every sub-lot inherits the warm time already used.
- **Handovers.** Warm minutes are shown per custodian, with a claim pack for the carrier.
- **Repeat routes.** A route that keeps failing gets one corrective ticket, assigned to its team.
- **Decision report.** Each signature creates a Confluence page an auditor can recalculate.
- **Jira search.** Verdict, balance and outcome are indexed JQL fields for filters and boards.
- **Impact.** The app counts files caught by the tab, time to decide and overrides from stored records.

![Live overview: the Impact tab, counted from stored decisions](https://cold-tab.adoranto737.workers.dev/devpost/impact-tab.jpg)

## One day on the live site

This is one session on our own Jira Cloud site, on 22 December 2026, with sample tickets and limits.

1. **A release is signed.** COLD-2 has two warm incidents and each passes alone. The batch began with 8 hours already used, so 58 minutes of 12 hours are left. A person signs the release. The signature covers one logger file.
2. **A late file arrives** on another ticket, COLD-14. The batch is now 1 hour 2 minutes over budget.
3. **The signature stops counting.** COLD-2 jumps to the top of the list as "Review required". It names the new file, shows the old and new balance, and keeps the first signature as history.
4. **The person decides again** and rejects the batch, now signing against both files.
5. **A logger fails its calibration.** It read 0.3 °C low. Cold Tab replays the batches it touched. On COLD-8, 12 hours left becomes 6 hours 55 minutes, and Release becomes Hold. Three other decisions stand.
6. **The doubtful release is reopened** and asks for a fresh signature.

![Live overview: a late file sends the signed ticket back to the top of the list](https://raw.githubusercontent.com/LSUDOKO/cold-tab/main/docs/proof/52-late-file-reopens-release.jpg)

The session also showed us two faults in our own screens. We fixed both the same day and wrote them down in the [proof index](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/README.md).

## We ran it on real recordings

We took 526 public logger files from vaccine carriers in Nepal ([PATH and BP Koirala Institute, CC BY 4.0](https://doi.org/10.17632/j277dvs69g.1)).

![Results on 526 recordings: 37 of 236 assumed batches stopped only by earlier trips, 14 of 239 releases changed by logger error](https://cold-tab.adoranto737.workers.dev/devpost/real-data.jpg)

- **They broke our parser first.** It read none of them. It now reads 287 as they are. Most of the others never say °C or °F, and guessing could release a ruined batch, so the app shows what it read and asks a person who knows. With that answer on record it can assess 129 more. On the way we found our own parser reading a °F file as °C, and fixed it.
- **The stress test earned its place.** Of 239 eight-hour trips that our sample limits would release, 14 change with a logger error within ±0.5 °C. A plain pass or fail would never show it.
- **The running tab changes decisions.** We followed each carrier from trip to trip, with the limits on three real US labels. With Comirnaty syringes' 12 hours in total, 37 of 236 batches were stopped only by their earlier trips; each trip alone was allowed. With Gardasil 9's 72 hours and Prevnar 20's 96 hours it was 1 and 0 in the same test, and 22 of 327 and 16 of 320 over longer trips.
- **What it cannot show.** The files have no batch histories, so one batch on every trip is our assumption, and the carriers did not hold these products. With our own invented sample limits, the tab alone decided only 3 of 423 batches at best. Every figure is in [the write-up](https://github.com/LSUDOKO/cold-tab/blob/main/docs/real-data.md).

**How we kept the test fair.** We fixed the time windows before we saw any result. We added the real label limits later, committed the products and rules before running that part, and publish every result, including the zeros. We left out 16 files whose names did not say clearly what the logger measured. Anyone can repeat it: download the dataset and run one script, with no network needed.

## Designed for the moment of signing

![Live overview: Needs a decision, with the most urgent ticket first and a reason for each](https://cold-tab.adoranto737.workers.dev/devpost/overview.jpg)

The overview opens on **Needs a decision**: the most urgent ticket first, each with its reason in plain words. On the ticket, the panel answers the questions a signer asks, in order, before any tab is opened: what do the rules say, what is left, how sure are they, can I sign.

- **A warning is never hidden in a tab.** New evidence, a failed logger or a fragile answer always stays above the sign-off.
- **Quiet when all is well.** Checks that found nothing take one line.
- **Colour is never alone.** Every status also has a word, and the chart is followed by a table.
- **It looks like Jira, because it is Jira.** Every control is a native UI Kit component, so there is no second tool to learn.
- **Sample limits always carry a badge,** so nobody mistakes a demo for a product label.

The evidence, batch history, handovers and record wait in four tabs below the decision.

![Live ticket: rejected on both files, with the reason, the person and the time](https://cold-tab.adoranto737.workers.dev/devpost/signed-on-both.jpg)

## Try it yourself in eight minutes

You need a Jira site where you are an admin. Everything below is sample data. With no site at hand, [the browser version](https://cold-tab.adoranto737.workers.dev/try) runs the same rules, and also accepts your own logger file, which never leaves the browser.

1. **Set up.** [Install the app](https://cold-tab.adoranto737.workers.dev/install), open **Apps → Cold Tab settings**, choose a test project and press **Load sample data**.
2. **Sign a release.** Open the ticket "Warm at the airport handover". Both incidents pass alone and the rules still say Hold, with 58 minutes left. Sign **Release** with a reason.
3. **Overtake it.** In the overview, press **Send the late logger file**. Open the first ticket again: it says **Review required**, and the batch is 62 minutes over.
4. **Fail a logger.** Sign the near miss as released. In **Logger recheck**, choose SAMPLE-LOG-1, too low, 0.3. The near miss is now a release at risk.
5. **Plan.** In **Dispatch plan**, the batch with 3 h 40 min left goes on the gentle route.
6. **Ask Rovo.** Open the Excursion Analyst and ask why the ticket got a hold.

On a new ticket, open the panel with **View app actions** (four small squares) beside the title, then **Cold Tab**. The [full walkthrough](https://github.com/LSUDOKO/cold-tab/blob/main/JUDGES.md) also shows how to let Jira refuse the release.

## Before and after

- **Two small incidents on two tickets.** Before: each can be closed alone. Now: both count on one balance.
- **A file that arrives after sign-off.** Before: the release still looks valid. Now: the signed ticket is told, and Jira can refuse the move.
- **A logger that fails calibration.** Before: old files have to be searched by hand. Now: every affected batch is replayed and listed.
- **Who signs.** Before: the ticket does not say. Now: the owner of the product's procedure, found through the Teamwork Graph.
- **What the auditor sees.** Before: the outcome. Now: a Confluence report with the readings, the rule, the person and the reason, which can be calculated again.

Stability budgets are not our invention. Controlant, ExcurSure, ELPRO and Sensitech work on them, on platforms of their own. Cold Tab brings the decision to the Jira ticket where the problem is already handled. On their public pages we did not find a signature that expires with its evidence, or a failed logger traced back through signed decisions. They may have them; we have not used the products.

## How we built it

![Animation of the architecture: Jira ticket or transport feed, intake, rules engine, Forge storage, then a person, Jira, Confluence and Rovo](https://cold-tab.adoranto737.workers.dev/devpost/architecture.gif)

Everything runs on Forge, with no outside backend and no outbound access:

- **Jira:** issue panel, issue context, overview page, settings page, workflow validator, indexed fields and an attachment trigger
- **Confluence:** decision reports and claim packs
- **Rovo:** the Excursion Analyst agent, two skills and an MCP server over the same eight tools
- **Teamwork Graph:** it changes what the app does. The owner of the product's procedure page becomes the approver, and the route's team gets the corrective ticket
- **Forge storage:** batches, evidence, readings and signatures

The engine is plain JavaScript with no Forge imports, so the same files run in the app, in 193 tests, on real logger recordings and [in your browser](https://cold-tab.adoranto737.workers.dev/try). Each batch has one evidence record with a lock and a revision number. The signature, the validator, the Confluence report and the agent all check that revision. That is why a late file and a failed calibration need only one rule for "this signature is out of date".

### What each part of Jira does

- **Issue panel:** the decision first, with four tabs of evidence below it
- **Sidebar card:** the result and the time left, without opening the panel
- **Attachment trigger:** a logger file is assessed when it is attached, with no button to press
- **Workflow validator:** an admin adds it to the release step. It checks for a current signature by a person and for unread logger files
- **11 search fields:** for example `coldTabVerdict = "hold"` or `coldTabMinutesLeft < 120`, for boards and filters
- **Jira Service Management:** a customer attaches a file to a request and gets an answer in plain words, without internal details

![Live Jira: moving an unsigned ticket to Done is refused with Cold Tab's message](https://raw.githubusercontent.com/LSUDOKO/cold-tab/main/docs/proof/40-workflow-validator-blocks-done.jpg)

### The hard parts

- **Counting each minute once.** Two loggers in one box overlap, and people attach the same file twice. Warm time is the union of the time intervals, and each file has a fingerprint, so a repeat on another ticket adds nothing.
- **One evidence record per batch.** A new file, its result and the batch's revision are saved together under a lock. A signature stores the revision it saw. If the numbers differ, it no longer counts.
- **A stress test with small steps.** An answer can change and change back between two coarse steps. We move the readings in steps of 0.01 °C up to ±0.5 °C, then in 0.1 °C steps up to 2 °C.
- **Replaying the past without rewriting it.** A calibration error is corrected in memory, and each batch is replayed in order, including sub-lots that inherited time. Stored readings stay as they were. If readings are missing, the result says "Check by hand" and never "Stands".
- **Work that stops halfway.** A button pressed twice, or a run that dies, picks up where it stopped and does not create a second ticket.

### Privacy and safety

- Forge hosts the code, the storage and the screens. The app sends nothing to an outside server.
- Tickets a person may not open stay hidden on every screen and in every Rovo answer. A hidden ticket and one that does not exist get the same reply.
- Transport systems can send files in through a web trigger that needs a secret and has limits on size and rate. Our tests show that a wrong secret is refused. A live accepted call is still to be done.
- Every signature needs a written reason. Releasing a batch that is over budget or has a rejected file is recorded as an override.

### Tested

193 automated tests run on Node 22 and 24 for every change. They cover the rules, overlapping files, late evidence, split batches, failed loggers, hidden tickets, graph fallbacks, the customer portal and the transport feed. The [proof folder](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/README.md) holds 59 live screenshots, with the version they show and what they do not prove.

## Challenges we ran into

- **Order.** Overlapping loggers must spend each minute once, and a batch that is split must hand its used time to every part.
- **Late facts.** Our first version let a signature stand after new evidence. Fixing that properly shaped the whole design.
- **Lists that lag behind writes.** Storage lists can miss a file that was just saved, so the revision record decides, not the list.
- **A recheck that looked right and was not.** A review found it missed sub-lots that inherited warm time. That now has a test.
- **Who may see what.** A review also found that the overview named tickets its viewer could not open. One filter now runs over every screen and agent answer.

## Accomplishments that we're proud of

- The whole story works on a live Jira site: sign, late file, refusal, fresh decision, failed logger.
- Every number on screen can be recalculated from stored readings, and the app says when it cannot.
- We publish the weak results next to the strong ones.
- Sample data, sourced limits, [live screenshots](https://github.com/LSUDOKO/cold-tab/tree/main/docs/proof) and test output are kept apart and labelled.

## What we learned

A clear recommendation is easy to trust too much. The most useful thing the app does is show when its own answer is fragile.

We also learned that:

- **"Signed" needs an object.** Signed against what? Once every signature named its evidence, late files, failed loggers and split batches became the same problem.
- **The answer is often already in the graph.** A separate list of approvers has to be kept up to date by hand. A procedure page already has an owner, so Cold Tab asks for that and keeps only one default approver as a fallback.
- **Real files are rude.** Our tidy sample files all worked. The first real dataset failed 526 times out of 526, and fixing that also exposed the °F fault.
- **An agent is safest when it has nothing dangerous to press.** A prompt can ask an agent not to sign. Read-only tools mean that it cannot.

## What's next

- **Sessions with quality leads,** to test the wording, the order of the screen and the default thresholds on people who sign for a living
- **Real product limits** from their own stability data, and more logger formats
- **A transport provider's live feed,** so files arrive without anyone attaching them
- **An outside MCP client,** so the same eight tools can be used from other AI assistants
- **A Marketplace listing**

### What is not done yet

Cold Tab has no customers. An install on a site outside our own, an accepted call to the transport feed and a session from an outside MCP client are still to be tested. The logger recheck assumes a constant error, so a logger that drifted needs its own assessment. Very large sites have not been load tested.

*Decision support only. If a product profile allows it, a very short, clean excursion can be closed by rule; every other release needs a person's signature. All Jira data shown is sample data; the 3D objects are illustrations.*

## Built with

Atlassian Forge, UI Kit, Forge KVS, Jira, Jira Service Management, Confluence, Rovo, Atlassian MCP, Teamwork Graph, JavaScript, Node.js, GitHub Actions, Cloudflare Workers (website only)

## Links

- Install on a Jira site: https://cold-tab.adoranto737.workers.dev/install (opens the Atlassian link above; Devpost accepts at most 255 characters)
- Try it without installing: https://cold-tab.adoranto737.workers.dev/try
- Code: https://github.com/LSUDOKO/cold-tab
- Walkthrough: https://github.com/LSUDOKO/cold-tab/blob/main/JUDGES.md

Video: https://youtu.be/i4tPOypZQes

## Gallery

All 15 places are used, in this order:

1. [Near miss](proof/57-one-screen-decision.jpg)
2. [Overtaken release](proof/53-release-needs-fresh-review.jpg)
3. [Logger recheck](proof/55-logger-recheck-release-at-risk.jpg)
4. [Judged alone](proof/29-ticket-judged-alone-table.jpg)
5. [Validator](proof/40-workflow-validator-blocks-done.jpg)
6. [Architecture](diagrams/architecture.png)
7. [The problem](devpost/problem.jpg)
8. [The gap](devpost/gap.jpg)
9. [Overview](devpost/overview.jpg)
10. [The signer is told](devpost/signer-is-told.jpg)
11. [Signed on both files](devpost/signed-on-both.jpg)
12. [Dispatch plan](devpost/dispatch-plan.jpg)
13. [Rovo](devpost/rovo.jpg)
14. [Real recordings](devpost/real-data.jpg)
15. [Impact](devpost/impact-tab.jpg)

## Video

[The film](https://youtu.be/i4tPOypZQes) runs 4:51. The narration is an AI copy of Arpit Singh's own voice. Every Jira and Confluence shot is the real app on sample data; the 3D objects are illustrations.

| Part | What it shows |
| --- | --- |
| A true story | Two published cases: Ventura County, California, and one health region in Brazil. Neither used Cold Tab |
| The gap | Two incidents pass alone while the batch runs out of warm time |
| 1. The running tab | A live ticket with 58 minutes left of 12 hours, and the rules say hold |
| 2. The signature | A person signs, a late file on another ticket overtakes it, and Jira refuses the release |
| 3. The logger check | A failed calibration is traced to the release that relied on it |
| 4. The dispatch plan | The batch with the least time left gets the gentlest route that is still safe |
| 5. Rovo | It quotes the stored numbers and cannot sign |
| Ten more features | Split batches, unit check, sourced limits, corrective action, reports, claim pack, outcome, impact, Jira search, health check |
| The study | 526 real recordings, and what they do not prove |
| The architecture | One file followed from Jira to the signed report |

The film was recorded before the ticket panel was rearranged. The same sections it shows are now split between the top of the panel and its four tabs.

The older [85-second narrated demo](media/cold-tab-judge-demo.mp4) does not show the recheck or the one-press late file.
