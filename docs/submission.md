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

**A signed medicine release should expire the moment its evidence changes. In Cold Tab, it does.**

Cold Tab is a release desk for temperature-sensitive medicine, inside Jira. It adds up warm time for each batch across every ticket, recommends release, hold or reject by fixed rules, and lets a person sign. If a late file or a failed logger changes the evidence, the signature stops counting and Jira refuses the release.

**[Try it in your browser](https://cold-tab.adoranto737.workers.dev/try)** (nothing to install) · **[Install on Jira](https://cold-tab.adoranto737.workers.dev/install)** · **[Eight-minute walkthrough](https://github.com/LSUDOKO/cold-tab/blob/main/JUDGES.md)**

**Category:** Apps for Specialized Industries. **Bonus prize:** Best apps with Teamwork Graph integration.

## See it work: one day on a live Jira site

![Recording from live Jira: a late file adds 120 minutes, the signed release needs review, and Jira refuses the transition](https://cold-tab.adoranto737.workers.dev/devpost/late-file.gif)

1. **Two incidents, two passes.** A batch warmed for 140 minutes at an airport and 42 minutes in a van. Each incident passes alone. Earlier trips used 8 of its 12 hours, so only 58 minutes are left, and Cold Tab recommends Hold.
2. **A person decides** to release it, with a written reason. The signature covers exactly the evidence on file. [Proof](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/51-release-signed-beside-verdict.jpg)
3. **A late logger file arrives on another ticket.** The batch is now 62 minutes over. [Proof](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/52-late-file-reopens-release.jpg)
4. **The signature expires.** The ticket needs review, and Jira refuses to move it. [Proof](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/49-stale-release-blocked-in-jira.jpg)
5. **The person decides again,** and rejects the batch on both files. [Proof](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/54-rejected-on-both-files.jpg)
6. **A logger fails its calibration.** One past release becomes a Hold and is reopened. Three others stand. [Proof](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/55-logger-recheck-release-at-risk.jpg)

This session ran on our own Jira Cloud site with sample tickets.

## Impact: the size of the problem

Medicine that got warm leaves someone with a decision: use it, or throw it away. Both mistakes are expensive.

![Published cases: 398,336 doses in Brazil, 23,000 people in Ventura County, 3.4 million pounds of vaccine in England, a 384 billion dollar market](https://cold-tab.adoranto737.workers.dev/devpost/problem.jpg)

- **398,336 vaccine doses** had a temperature change in [one region of Brazil](https://doi.org/10.1590/0034-7167-2019-0762). 58.6% were given to patients and 41.4% were lost.
- **23,000 people** were offered repeat vaccination in [Ventura County, California](https://www.vcstar.com/story/news/local/2019/03/14/more-than-16-000-people-not-vaccinated-massive-revaccination-effort/2956001002/), after 13 months of deliveries at the wrong temperature. The estimate for everyone was **$1.355 million**.
- **3,823 young patients** at [a California clinic](https://doi.org/10.1016/j.vaccine.2020.07.073) had suspect vaccines, and 2,547 repeat vaccinations were given.
- **£3.4 million** of vaccine was lost in reported primary care incidents in [England](https://assets.publishing.service.gov.uk/media/5a7f4240e5274a2e87db4c2c/PHE_9750_VU_242_March_2016_03_web.pdf) in one year, most of it avoidable.
- **76% of 45 providers** measured by [US inspectors](https://oig.hhs.gov/reports/all/2012/vaccines-for-children-program-vulnerabilities-in-vaccine-management/) kept vaccines at wrong temperatures for at least 5 hours in total over two weeks.
- **38,000 provider sites** and about **73 million doses** a year belong to [that one US programme](https://www.cdc.gov/vaccines-for-children/media/pdfs/2025/07/vfc-ops-guide-508.pdf).
- **$384 billion** was the [cold chain medicine market](https://www.iqvia.com/-/media/iqvia/pdfs/library/white-papers/iqvia-pharmas-frozen-assets%5Ffinal.pdf) in 2021.

**The gap is structural.** US labels limit the total time out of the refrigerator: [Gardasil 9](https://www.merck.com/product/usa/pi_circulars/g/gardasil_9/gardasil_9_pi.pdf) 72 hours, [Prevnar 20](https://www.pfizermedical.com/prevnar-20/storage-handling) 96, [Comirnaty syringes](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=48c86164-de07-4041-b9dc-f2b5744714e5) 12. But each incident gets its own ticket, and no ticket shows the total.

**Who gains**

- **The quality lead** sees one balance, the rule that decided, and how sure the answer is.
- **The clinic** attaches a file to a request and gets a first answer in plain words.
- **The route team** gets one corrective ticket when a route keeps failing.
- **The auditor** gets a Confluence report that can be calculated again from the readings.

### Tested on 526 real recordings

![Results on 526 recordings: 37 of 236 assumed batches stopped only by earlier trips, 14 of 239 releases changed by logger error](https://cold-tab.adoranto737.workers.dev/devpost/real-data.jpg)

We ran Cold Tab on public recordings from [vaccine carriers in Nepal](https://doi.org/10.17632/j277dvs69g.1).

- **The running tab changes decisions.** Under the 12-hour Comirnaty limit, **37 of 236 batches were stopped only by their earlier trips.** Each trip alone was allowed. We treated each carrier as one batch and applied the label to it. With the 72 and 96 hour labels it was 1 and 0, and up to 22 of 327 over longer trips.
- **Logger error changes decisions too.** 14 of 239 releases under our sample limits flip within ±0.5 °C, the error WHO allows.
- **Real files made the app stronger.** Our parser read none of them at first. Now it reads 287 as they are, and asks a person when a file does not say °C or °F.

[Read the method and every result](https://github.com/LSUDOKO/cold-tab/blob/main/docs/real-data.md)

## Innovation: signed against what?

Stability budgets already exist, on platforms such as Controlant, ExcurSure, ELPRO and Sensitech. Cold Tab starts from a question we did not see answered on their public pages: **signed against what?** Once every signature names its evidence, four things become possible.

**1. A release that expires.** The signature is tied to one revision of the batch's evidence. A new file on any ticket for that batch changes the revision, and the old signature stops counting.

**2. A failed logger traced through past decisions.** Enter its serial and error. Every batch it touched is replayed, including split batches, and stored readings are never rewritten.

![Recording from live Jira: a logger that read 0.3 degrees low puts one past release at risk](https://cold-tab.adoranto737.workers.dev/devpost/logger-check.gif)

**3. An answer that tests itself.** The rules run again with the readings shifted in 0.01 °C steps. In this near miss no alarm would sound, yet an error of 0.21 °C turns Release into Hold. The signer sees that before signing.

![Live ticket: the decision stress test says a 0.21 degree logger error changes Release into Hold](https://cold-tab.adoranto737.workers.dev/devpost/stress-test.jpg)

**4. Warm time planned like stock.** The dispatch plan matches the time each batch has left with the routes it can still survive.

![Live overview: the dispatch plan suggests a batch for each route](https://cold-tab.adoranto737.workers.dev/devpost/dispatch-plan.jpg)

## Design: built for the moment of signing

![Live overview: Needs a decision, with the most urgent ticket first and a reason for each](https://cold-tab.adoranto737.workers.dev/devpost/overview.jpg)

The ticket answers a quality lead's four questions in order, before any tab is opened:

1. **What do the rules say?** The recommendation, and the rule that decided.
2. **What is left?** One balance for the whole batch.
3. **How sure is it?** One calm line when the answer is firm, a full stress test when it is fragile.
4. **Can I sign?** The approver, the decision and the reason.

![Live ticket: both incidents pass alone, while the running tab says hold](https://cold-tab.adoranto737.workers.dev/devpost/judged-alone.jpg)

- **One queue.** "Needs a decision" shows the most urgent ticket first, with its reason.
- **Warnings never hide.** New evidence or a fragile answer stays above the sign-off.
- **Clear without colour.** Every status has a word, and the chart is followed by a table.
- **No new tool to learn.** Every control is native Atlassian UI Kit.

## Teamwork Graph: it decides who acts

- **The right person signs.** `confluencePageOwners` finds the owner of the product's procedure page. That person becomes the approver, and Jira assigns them the ticket.
- **The right team fixes the route.** After three incidents in 60 days, Cold Tab opens one corrective ticket. `atlassianUserInTeams` and `atlassianTeamMembers` find who should own it.
- **The saved batch counts.** `jiraWorkItemGoals` links it to an Atlassian goal and drafts the update for a person to post.

![Live ticket: COLD-2 assigned to the owner of the product's procedure page](https://raw.githubusercontent.com/LSUDOKO/cold-tab/main/docs/proof/09-ticket-assigned-to-page-owner.jpg)

Every read runs as the person at the screen, so nobody sees more than they may. [Graph code](https://github.com/LSUDOKO/cold-tab/blob/main/src/core/graph.js) · [Graph tests](https://github.com/LSUDOKO/cold-tab/blob/main/test/graph.test.mjs)

## Rovo explains, a person decides

![Recording from live Jira: Rovo explains why COLD-15 got a hold and walks through the rules](https://cold-tab.adoranto737.workers.dev/devpost/ask-rovo.gif)

The Excursion Analyst has eight read-only actions and two skills. It walks through the rules, checks a batch before shipping, and drafts an impact assessment from stored numbers. A Forge MCP server offers the same eight tools. **No action can change a verdict or sign, so a wrong sentence cannot release a batch.** [See a full assessment](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/34-rovo-impact-assessment.jpg)

## Technology: one evidence engine across Atlassian

![Animation of the architecture: Jira ticket or transport feed, intake, rules engine, Forge storage, then a person, Jira, Confluence and Rovo](https://cold-tab.adoranto737.workers.dev/devpost/architecture.gif)

Everything runs on Forge: 15 functions across Jira, Jira Service Management, Confluence, Rovo and the Teamwork Graph, with no outside backend and no outbound access. [Manifest](https://github.com/LSUDOKO/cold-tab/blob/main/manifest.yml)

- **A deterministic engine.** Nine ordered rules cover peak, freezing, total budget, one-time allowances, gaps, single excursions, remaining time and mean kinetic temperature. [Rules](https://github.com/LSUDOKO/cold-tab/blob/main/src/engine/verdict.js)
- **Each minute counted once.** Overlapping loggers are merged as time intervals, and a fingerprint stops the same file from counting twice.
- **Versioned evidence under a lock.** A new file, its result and the revision are saved together. The signature, the workflow validator, the Confluence report and Rovo all check that revision. [Intake](https://github.com/LSUDOKO/cold-tab/blob/main/src/core/intake.js)
- **Deep Jira integration.** An attachment trigger, issue panel, sidebar card, workflow validator and 11 JQL fields.
- **Private by design.** Tickets a person may not open stay hidden on every screen and in every Rovo answer.
- **193 automated tests** run on Node 22 and 24 for every change. [Tests](https://github.com/LSUDOKO/cold-tab/tree/main/test)

## All the proof in one place

- **Live Jira:** [59 dated screenshots](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/README.md)
- **Real data:** [526 recordings, every result](https://github.com/LSUDOKO/cold-tab/blob/main/docs/real-data.md)
- **Confluence:** [decision report](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/17-confluence-decision-report.jpg)
- **Rovo:** [pre-ship clearance](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/36-rovo-pre-ship-clearance.jpg)
- **Teamwork Graph:** [goal and drafted update](https://github.com/LSUDOKO/cold-tab/blob/main/docs/proof/20-ticket-goal-and-drafted-update.jpg)
- **Code:** [public repository](https://github.com/LSUDOKO/cold-tab)

## What's next

Sessions with quality leads, product limits from their own stability data, live feeds from transport providers, and a Marketplace listing.

*Decision support: the rules recommend and a person signs. A site can let very short, clean excursions close by rule. The 3D objects are illustrations.*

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
