# Try Cold Tab in Jira

Cold Tab keeps one record of warm time for each batch of cold-chain medicine, across Jira tickets. It recommends release, hold or reject by fixed rules, and a person signs. These steps show the main idea: **a signed release stops being valid when the facts behind it change.**

Everything below uses sample data, labelled as such.

**No Jira site at hand?** [Try the rules in your browser](https://cold-tab.adoranto737.workers.dev/try). The page runs the app's own engine files on the same sample cases, or on your own logger file, which never leaves the browser.

## Set up (3 minutes)

1. **[Install Cold Tab](https://developer.atlassian.com/console/install/7ee0466e-850d-4dc5-95d4-ecb37be1cc23?signature=AYABeEilAkrfwGdOws8w8xUelfQAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBnE6NFW3OKv%2FMjcMs9lP0EAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDOCPavY1rxt3KqbShwIBEIA7YfOFpCfr3jC3AAWsk3vcGISRJppzjFqibp4IeMiS4nNa7YECYrzTCQSFK2P0RGC%2BtpdrewCCNOEeXM4AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHLwl2ASsMgrSy%2FBGywKDxjAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMg25rwSUzSn34ZLHKAgEQgDtI%2BWdJDv5brei4ci8zApQ6ThRD0dMHsbvLsdAy1LAVjhDDCYpbWYDcVV9F5mRX5Zzhd2aLRPxTg9pRwQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAeEansp1eS%2F70EHTZyoCQjgAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy1ab07XG4lPLEg2zUCARCAOx7bE4wpEmdMbKxLEPnSPm4emhbCz9URHFcjYgemxVSiZNbVrug%2BxAD1mZ5sAdxLTFlB42DLyePqBKEwAgAAAAAMAAAQAAAAAAAAAAAAAAAAAF1xhKAao36jiLc8IPrmYbX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJO5t2bTq1nAPcOnV%2FrnoyQps57msemC%2Fks7w4gahk1nen5uNdfrSF5BdEpY1TnhDAXY1JK6Erf9W0izUrIgYNs%2B3Q%3D&product=jira&product=confluence)** while signed in as an **organization admin** of the Jira site, and choose **Get app**. [Atlassian requires an organization admin](https://developer.atlassian.com/platform/teamwork-graph/limitations-and-considerations/) for apps that read the Teamwork Graph, so a site admin may not be enough. Connect Confluence too if you want decision reports.
2. In Jira, open **Apps → Cold Tab settings**, choose a test project and press **Load sample data**. It creates four sample tickets. Cold Tab then opens a fifth by itself, *Repeat temperature incidents on Distribution centre to Regional clinic*, because that route reaches its limit of three incidents in 60 days.

**Opening the panel:** on a new ticket, Jira keeps app panels closed. Choose **View app actions** (four small squares) beside the ticket title, then **Cold Tab**. The panel then stays on that ticket.

## 1. A late file overtakes a signed release (2 minutes)

**Apps → Cold Tab** has a box called **Try a sample release review** that walks through this.

1. Open the ticket it links to, *Warm at the airport handover* (`SAMPLE-LOT-B`). Two excursions each pass on their own, yet the rules say **Hold**: only **58 minutes** are left of the batch's 12 hours. Sign **Release** with a reason such as `Judge exercise: release on the first file.`
2. Back in the overview, press **Send the late logger file**. It arrives on a second ticket and adds **120 minutes**.
3. Reopen the first ticket. A new comment says the signed release no longer covers the batch, and the panel says **Review required**. The batch is **62 minutes over**, your earlier signature is kept as history, and the panel shows what the balance would be without the late file. The overview puts this ticket at the top of **Needs a decision**.

## 2. A logger fails its calibration (2 minutes)

1. Open the near miss, *In range on paper, but only just* (`SAMPLE-LOT-D`). No reading left 2–8 °C and the rules say **Release**. The **Decision stress test** says **Sensitive**: 0.21 °C of logger error would make it **Hold**. Sign **Release**.
2. In **Apps → Cold Tab → Logger recheck**, choose `SAMPLE-LOG-1`, **Too low**, `0.3`, and press **Check past decisions**. Cold Tab corrects two files, replays two batches and answers: the near miss is a **release at risk** (12 h left becomes 6 h 55 min, and Release becomes Hold), while the small slip from the same logger **stands**.
3. Press **Record the finding and open a fresh review**. The near miss needs a new signature. The stored readings and the original verdict are unchanged, and the panel shows both results.

Irish regulator guidance asks for this review: "Should a probe fail calibration then a review should be performed to assess any possible impact on previous readings" ([HPRA IA-G0011, section 7](https://assets.hpra.ie/data/docs/default-source/external-guidance-document-%28tracked%29/ia-g0011-guide-to-control-and-monitoring-of-storage-and-transportation-conditions-v3-changed-tracked.pdf)).

## 3. Plan the next shipments (1 minute)

In **Dispatch plan**, `SAMPLE-LOT-E` has 3 h 40 min left and goes on the gentle City hospital route. The Regional clinic route usually costs 1 h 30 min and gets `SAMPLE-LOT-F`. Overdrawn and undecided batches are left out, each with its reason.

## 4. Ask Rovo (1 minute)

Open the **Excursion Analyst** agent and ask *"Logger SAMPLE-LOG-1 was found to read 0.3 °C low. Which past decisions relied on it?"* or *"Why did this ticket get a hold?"* on the `SAMPLE-LOT-B` ticket. It calls Cold Tab's tools and quotes the numbers you just saw. It cannot sign or change anything. The same eight tools are offered to MCP clients ([procedure](docs/mcp-outside-test.md)).

## Optional: let Jira refuse the release

In a **company-managed** project, add the **Cold Tab release sign-off** validator to the transition into **Done** or **Released** and publish the workflow. Jira then refuses that transition until the current evidence has a human release signature, and refuses it again after steps 1 and 2. If your workflow has a matching transition, signing a release moves the ticket, so move it back before you test the refusal. [Atlassian's validator documentation](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-workflow-validator/)

## Without installing

- [Late file: exact results](docs/proof/output/12-late-evidence-release-review.json) and [logger recheck: exact results](docs/proof/output/16-logger-recheck.json), produced by the app's own code with in-memory Jira and storage.
- [Live screenshots and recordings](docs/proof/README.md), each with the version and date it shows.
- [What happened on real vaccine carrier logs](docs/real-data.md).
- `node scripts/compare-sample-decisions.mjs` shows that batch history changes three of five sample recommendations. These are designed examples, not field results.
