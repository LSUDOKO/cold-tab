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

## Inspiration

Vaccines and biologics may spend only a limited number of hours outside 2 to 8 °C over their whole life. Each warm incident usually becomes its own ticket, and each ticket is judged on its own. Four incidents can each pass and still use up one batch's allowance. Nobody sees it, because nobody keeps the tab.

There is a second problem. A release is a signature on the evidence available that day. Then a late logger file arrives, or the logger itself fails its yearly calibration. The signature still looks valid.

## What it does

Cold Tab is a release desk inside Jira.

- **One tab per batch.** Every logger file on every ticket is counted once against the batch's warm-time allowance. Nine fixed rules recommend release, hold or reject, and the panel names the rule that decided. A person signs. No language model decides anything.
- **A verdict that knows how sure it is.** The rules run again with every reading shifted in 0.01 °C steps, up to the ±0.5 °C a WHO-specified logger may be off. In the sample near miss no alarm would sound, yet 0.21 °C of logger error turns Release into Hold. Cold Tab says so and leaves it to a person.
- **A release that expires.** A signature covers a named set of files. When a late file arrives on another ticket, the release needs a fresh review, and the workflow validator refuses the Jira transition until someone signs again.
- **A failed logger, traced back.** Enter the serial and the error found at calibration. Cold Tab corrects the readings, replays every batch and sub-lot, and lists the releases at risk and the rejections that may have been wrong. One press opens the reviews. Stored data is never rewritten.
- **Warm time spent on purpose.** The dispatch plan gives the hardest route the batch with the least time left that still arrives safely.
- **An agent that explains, not decides.** Rovo's Excursion Analyst and MCP clients share eight read-only tools that quote stored numbers.

## How we built it

Forge hosts everything: UI Kit screens, storage, triggers, the workflow validator, a Rovo agent and an MCP server. There is no external backend and no egress permission.

The engine is plain JavaScript with no Forge imports, so the same code runs in the app, in the tests and on real logger files. One batch has one evidence record with a lock and a revision number. Signatures, the validator, the Confluence report and the agent all check that revision, so a late file and a failed calibration both use one rule for "this signature is out of date".

Jira holds the work, with searchable fields in JQL. Confluence holds the decision reports. Jira Service Management takes customer reports. The Teamwork Graph supplies the approver, the route team and the goals.

166 automated tests run on every change, and CI fails if a published sample result no longer matches the code.

## Challenges we ran into

- **Order matters.** Overlapping loggers must spend each minute once, and a batch that is split must pass its used time to every part.
- **Late facts.** The first version let a signature stand after new evidence. Fixing it properly meant one evidence revision that everything checks.
- **The recheck looked right and was not.** An independent review of our first version found that it missed sub-lots which inherited warm time, and that it could describe a file from a ticket the viewer cannot open. Both now have tests.
- **Real files are messy.** Public recordings from vaccine carriers broke our parser: it could read none of the 526 files. It now reads 287 and refuses the rest with a reason. The same work exposed a dangerous fault, a Fahrenheit file read as Celsius, which is fixed.

## Accomplishments that we're proud of

- We ran the app's own rules on 461 real vaccine carrier uses recorded in Nepal. In 14 of the 239 releases, a logger error within ±0.5 °C would change the answer. That data cannot test batch history, and [our write-up](https://github.com/LSUDOKO/cold-tab/blob/main/docs/real-data.md) says so.
- Every number on screen can be recalculated from stored readings, and the app says when it cannot.
- Sample data, sourced limits, live screenshots and test output are kept apart and labelled.

## What we learned

A recommendation is easy to trust too much. The most useful thing the app does is say when its own answer is fragile: when the logger's error could flip it, when evidence arrived later, when readings are missing.

## What's next

- Talk to quality leads and test with their product limits.
- Read more logger formats directly, and connect a transport provider's feed.
- Load tests, a full accessibility review and a Marketplace listing.

## Built with

Atlassian Forge, UI Kit, Forge KVS, Jira, Jira Service Management, Confluence, Rovo, Atlassian MCP, Teamwork Graph, JavaScript, Node.js, GitHub Actions, Cloudflare Workers (website only)

## Links

- Code: https://github.com/LSUDOKO/cold-tab
- Website: https://cold-tab.adoranto737.workers.dev
- Video: add the public YouTube link, under five minutes

## Gallery

Use these in this order: [banner](brand/banner.png), [near miss](proof/50-stress-test-near-miss.jpg), [decision list](proof/46-hub-needs-a-decision.jpg), [ticket panel](proof/27-ticket-verdict-and-data-quality.jpg), [dispatch plan](proof/47-hub-dispatch-plan.jpg), [Rovo](proof/48-rovo-dispatch-plan.jpg), [architecture](diagrams/architecture.png).

## Video plan

Show, do not explain. About three minutes:

| Time | On screen | Say |
| --- | --- | --- |
| 0:00 | Near miss panel: Release, Sensitive | No alarm went off. The rules say release. One fifth of a degree of logger error says hold. |
| 0:25 | `SAMPLE-LOT-B` panel | Two incidents, both fine alone. Together they leave 58 minutes. |
| 0:55 | Sign, press **Send the late logger file**, reopen | I sign. A late file arrives on another ticket. My release is no longer valid, and Jira knows. |
| 1:35 | **Logger recheck** | A logger fails calibration. Which releases relied on it? This one. Not that one. |
| 2:10 | Dispatch plan | Warm time left is stock. Spend the tight batch on the gentle route. |
| 2:30 | Rovo | Ask why. It quotes the numbers and cannot sign. |
| 2:50 | Real data table | We ran it on real vaccine carrier logs. State the result and its limit. |

The older [85-second narrated demo](media/cold-tab-judge-demo.mp4) does not show the recheck or the one-press late file.

## Before you submit

| Item | Status |
| --- | --- |
| Install on a separate site | Not done. Ask a friend with their own free Jira site to try the link |
| Public YouTube link, under five minutes | To do |
| Outside MCP client session, accepted live feed call | Not done, and not claimed |
| Interviews and a sourced loss figure | None. Do not invent them |
| Code repository | Public |
