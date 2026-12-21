# Try Cold Tab in Jira

Cold Tab gives a quality lead one warm-time record for a batch across Jira tickets. This walkthrough shows how a late logger file can make a previous release decision stale and how the reviewer can act on that evidence.

## Set up a judge site

1. Install the organizer-provided Cold Tab distribution build on a Jira site with a **company-managed** test project. Connect Confluence if you want to exercise decision reports. See the [installation guide](docs/setup.md) and [Atlassian distribution instructions](https://developer.atlassian.com/platform/forge/distribute-your-apps/).
2. In Jira, open **Apps → Cold Tab settings** and choose **Load sample data** for the test project. Use the ticket links that the app returns. If you want reports, choose a Confluence test space before signing.
3. Add **Cold Tab release sign-off** to a transition into **Done** or **Released** on the test workflow and publish the workflow. Use a transition you can attempt on an open work item. On upgrade, check that this rule still appears on the transition. [Atlassian workflow validator documentation](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-workflow-validator/)

## Two-minute look

1. **Apps → Cold Tab** opens on **Needs a decision**: the reject, the hold and the near miss, most urgent first.
2. Open the near miss, *In range on paper, but only just* (`SAMPLE-LOT-D`). No reading left 2–8 °C and the rules say **Release**. The **Decision stress test** says **Sensitive**: 0.21 °C of logger error would make it **Hold**, so Cold Tab left it for a person.
3. Back in the overview, open **Dispatch plan**. `SAMPLE-LOT-E` has 3 h 40 min left and goes on the gentle City hospital route. The Regional clinic route usually costs 1 h 30 min and gets `SAMPLE-LOT-F`. The overdrawn and undecided batches are left out, each with its reason.

## Replay a late logger file

1. Open the sample **Warm at the airport handover** work item for `SAMPLE-LOT-B`. The batch has **58 minutes left**, and the file recommends **Hold**. The two excursions pass individually. Try the protected transition. Jira should refuse it without a human signature.
2. As the configured approver, sign a **Release** for this sample case. Use a reason such as `Synthetic judge exercise: release for the initial evidence.` Cold Tab saves the decision against one logger file. A configured release transition might move the issue automatically. If it does, move it back to the test workflow’s starting status before continuing.
3. Create a second work item in the same test project. Attach [sample-late-logger.csv](docs/samples/sample-late-logger.csv) and link it to `SAMPLE-LOT-B` in Cold Tab. The file contributes **120 minutes**, takes the batch **62 minutes over**, and gets a **Reject** recommendation. The timeline marks the late file **Last straw**.
4. Reopen the original work item and refresh its panel. Expect **Review required**, the previous decision with its signer and rationale, and a link to the second ticket when you can view it. Retry the same Jira transition. Cold Tab should refuse it until the current evidence has a human release signature. **Apps → Cold Tab → Impact** lists the stale release. If Confluence is connected, the first report still shows the earlier evidence and balance.
5. Sign **Reject** on the original ticket with a sample rationale. The decision is now current against two files. The protected release transition still refuses the rejection. Upload another copy of the late file to see that the tab and decision stay the same.

In Rovo, ask **Excursion Analyst** to explain whether the release still covers the batch before step 5. The `assess-excursion` tool carries the same review status, balances and visible source tickets for MCP clients. [MCP setup and verification](docs/mcp-outside-test.md)

The [recorded adapter output](docs/proof/output/12-late-evidence-release-review.json) shows the actual return values for these cases. It runs with synthetic data and in-memory Jira and storage adapters. [Earlier Jira and Confluence recordings](docs/proof/README.md) show the previously deployed version. For the workflow context behind Cold Tab, see Health Canada’s guidance on reviewing transportation excursions and referring them to an appropriate decision-maker. [GUI-0069, section 5.4](https://www.canada.ca/en/health-canada/services/drugs-health-products/compliance-enforcement/good-manufacturing-practices/guidance-documents/guidelines-temperature-control-drug-products-storage-transportation-0069.html)
