# Submission draft

A draft of the Devpost entry for Atlassian Codegeist 2026, with the status of the submission checklist. Everything here is taken from the repository and from checks on the development site. Edit it in your own words before submitting.

Two things are left blank on purpose, because only a person on the team can supply them: quotes from the user interviews, and a loss figure with a primary source. Do not fill them with invented text.

## Short description (one line)

Cold Tab keeps a running tab of warm time for every batch of cold-chain medicine and gives a release, hold or reject recommendation inside Jira, for a qualified person to sign off.

## Category and bonus prizes

**Category:** Apps for Specialized Industries.

| Bonus prize | How Cold Tab qualifies |
| --- | --- |
| Best Agents | A `rovo:agent` (Excursion Analyst) and a `rovo:skill` with four read-only actions. The agent drafts impact assessments and answers pre-ship questions by quoting stored numbers. It cannot change a verdict |
| Best app with Atlassian MCP | A `rovo:mcp` module that offers the same four tools to other AI clients |
| Best Teamwork Graph integration | Teamwork Graph API reads that change what the app does: the owner of a product's procedure page becomes the approver and assignee; a route's team gets its corrective-action tickets; the goal a ticket supports is shown, and a saved batch is counted towards it |
| Best Marketplace app | Needs a listing link or a review ticket link. Not done yet |

## The story

### The problem

Many medicines and vaccines must stay between 2 °C and 8 °C. A product can survive only a limited amount of warm time over its whole life. Each warm incident is usually judged on its own: the door was open for 20 minutes, the truck's cooling failed for two hours. Each one passes. Nobody adds them up, so a batch can leave the last check spoiled, or a good batch can be scrapped to be safe.

<!-- Add here: what the two people you interviewed said about how they decide today. Quote them by role, with permission. -->

### What it does

Cold Tab is a release desk inside Jira.

1. A temperature logger file arrives on a Jira ticket, on a service desk request from a clinic, or from a transport system's feed.
2. A fixed calculation finds each excursion and takes the warm time off the batch's remaining budget. No AI takes part in this step.
3. The ticket shows the recommendation (release, hold or reject), the rule that fired, the chart, the batch's tab, and who held the goods while they were warm.
4. The approver signs off or overrides with a reason. The approver is the owner of the product's procedure page in Confluence, read from the Teamwork Graph.
5. A decision report is saved in Confluence with the numbers, the engine version and the file fingerprint. A re-run of the stored readings must give the same verdict.

It also looks ahead:

- **Route memory.** Three incidents on one route within 60 days open one corrective-action ticket for the team that owns the route.
- **Pre-ship check.** Before a batch leaves, compare what is left on its tab with what the route usually costs.
- **Incident shape.** Each excursion is labelled spike, step, drift or sawtooth by fixed rules, as a suggestion, and similar past incidents are listed.
- **Saved loss.** Batches that were released but that a blanket "scrap over one hour" rule would have thrown away are counted, with their value, towards the goal the ticket supports.
- **Claim pack.** A Confluence page for the custodian who held the goods for most of the warm time.

Two product profiles carry real limits, from WHO-prequalified package inserts (Gardasil 9 and MenFive). Every other number in the app is labelled as sample data.

### How we built it

- **Atlassian Forge** hosts everything: functions, storage and the three screens (UI Kit). The app is eligible for Runs on Atlassian; no data leaves Atlassian.
- **Jira** holds the deviation ticket, the panel, the sign-off, issue properties for JQL, and a workflow validator.
- **Jira Service Management** takes the customer's delivery report and answers in plain words.
- **Confluence** holds decision reports, claim packs and procedure pages.
- **Rovo** provides the agent, the skill and the MCP tools.
- **Teamwork Graph** supplies the approver, the route team and the goal.
- The engine is plain JavaScript with no I/O. 78 automated tests cover the engine spec and the app logic against an in-memory stand-in for Forge.

### Challenges

- The Teamwork Graph can only be read as a user, so the approver and goal lookups run when someone opens the ticket, not in the background trigger.
- Forge refuses the Goals write scope, so Cold Tab cannot post a goal update itself. It drafts the update and a person posts it.
- Jira sends one event per attached file, so two runs of the trigger can overlap. Each run claims a file before assessing it.
- Checking on a real site found faults the tests had not: an upgrade that left old installs without new sample data, an approver that never updated, and a comment posted twice. Each is fixed and has a test.

### What we are proud of

- The same file, profile version and earlier entries always give the same verdict, and the report page proves it with a re-run.
- The "last straw" case: a two-hour delay that is harmless alone and ends the batch on the tab.
- Honest labels: sample limits are badged, sourced limits link to the document, and nothing claims certification.

### What we learned

<!-- Write this yourselves. -->

### What is next

- Interviews with a quality manager and a receiving pharmacist, and changes that follow from them.
- More sourced product profiles.
- A connection from the CargoFlow transport system to the feed.
- A Marketplace listing.

## Demo video shot list

The demo script is in [`plan/06-judging-and-submission.md`](../plan/06-judging-and-submission.md). Every scene can be recorded on the development site as it is now. The matching still pictures are in [`proof/`](proof/).

| Scene | Where to record it | Still |
| --- | --- | --- |
| The tab counting down | Cold Tab overview page, Batches and Incidents tabs | 04, 05 |
| Case 1, a small slip: release | COLD-1 | |
| Case 2, the bad handover: hold, custody table | COLD-2 | 10, 11, 12 |
| The approver from the procedure page owner | COLD-2, Sign-off section | 09, 12 |
| Case 3, the last straw: reject | COLD-3 | |
| Route memory and the corrective-action ticket | Overview page, Routes tab; COLD-5 | 06, 19 |
| The agent answers "Can SAMPLE-LOT-B ship to the Regional clinic?" | Rovo chat, Excursion Analyst | 18 |
| A real product: first excursion released, second held | COLD-6 and COLD-7 | 14, 15 |
| Saved loss and the goal | Overview page, Saved loss tab; COLD-6 | 08, 20 |
| The decision report and the re-run check | Confluence space CTR | 17 |

## Links and media for the entry

- Landing page: https://cold-tab.adoranto737.workers.dev (static, on Cloudflare Workers; source in [`site/`](../site/))
- Gallery images: the banner [`brand/banner.png`](brand/banner.png) and screenshots from [`proof/`](proof/), for example 22, 23, 07 and 17
- GIF tours for the description or a tweet: [`media/`](media/) (overview, ticket panel, sourced profile, paper trail)

## Submission checklist

| Item | Status |
| --- | --- |
| The three sample cases appear after one click on **Load sample data** | Done on the development site. Not yet tried on a second, fresh site |
| Installation link works for someone outside the team | Not done. Needs a production deploy (`npx forge deploy -e production`) and a distribution link from the developer console |
| Public YouTube video, under five minutes, in English | Not done |
| Category and bonus prizes selected | Draft above |
| Written explanation in English | Draft above |
| Marketplace listing link or review ticket link | Not done |
| Landing page and repo link work for judges | The landing page is live. Its "Source on GitHub" button points at a private repo until the team makes it public or shares it |
| `app.rovo` metadata in the manifest | Done |
| No screen shows an unsourced limit without the "Sample data" badge | Done, and covered by tests |
| No claim of certification anywhere | Done |
| Two user interviews | Not done. Only a person on the team can do this |
| A loss figure with a primary source | Not done. The plan's figure is from trade press; find the primary source or leave it out |
| A last look at the Devpost gallery for a similar entry or the same name | Not done |
| The repository is visible to judges | The repository is private. Decide whether to make it public or invite the judges |
