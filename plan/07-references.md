# 7. References

Links were collected in December 2026. Atlassian's preview features change often, so re-read the docs before building each part.

## The hackathon

- [Codegeist 2026 on Devpost](https://codegeist2026.devpost.com/)
- [Official rules](https://codegeist2026.devpost.com/rules)
- [Resources page](https://codegeist2026.devpost.com/resources)
- [Winners of Codegeist 2025](https://www.atlassian.com/blog/development/meet-the-winners-of-codegeist-2025-atlassian-williams-racing-edition)
- Last year's winners in our category: [FleetOps](https://devpost.com/software/fleetops-smart-incident-reporting-for-fleet-operations), [YardMaster](https://devpost.com/software/test-6y0chd), [Compliant Workflows for Jira](https://devpost.com/software/compliant-workflows-for-jira)

## Forge

- [Getting started](https://developer.atlassian.com/platform/forge/getting-started/)
- [Manifest module reference](https://developer.atlassian.com/platform/forge/manifest-reference/modules/) (index; look up the web trigger, Rovo agent and Rovo skill modules here)
- [Jira issue panel module](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-issue-panel/)
- [Automate Jira using triggers](https://developer.atlassian.com/platform/forge/automate-jira-using-triggers/)
- [Product events reference](https://developer.atlassian.com/platform/forge/events-reference/product_events/)
- [Platform quotas and limits](https://developer.atlassian.com/platform/forge/platform-quotas-and-limits/)
- [Key-Value Store and Custom Entity limits](https://developer.atlassian.com/platform/forge/limits-kvs-ce/)
- [Key-Value Store transactions](https://developer.atlassian.com/platform/forge/storage-reference/kvs-transactions/)

## Rovo

- [Extend Atlassian products with a Forge Rovo agent](https://developer.atlassian.com/platform/forge/extend-atlassian-products-with-a-forge-rovo-agent/)
- [Rovo action module](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/)
- [Rovo MCP module](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/)
- [Build a Rovo MCP hello world app](https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/)
- [Read Jira issues with a Rovo MCP tool](https://developer.atlassian.com/platform/forge/read-jira-issues-with-a-rovo-mcp-tool/)
- Remote agents reference app, for background only: `atlassian-labs/explore-forge-remote-agent` on GitHub

Facts noted from these docs:

- The skill and MCP modules are in Preview.
- Both need `app.rovo` metadata in the manifest from 5 January 2027.
- An app can have one `rovo:mcp` module. It needs Forge CLI 13.3.0 or later.
- Access from outside clients (Claude, Cursor) is switched on per installation.
- Skill names are limited to 55 characters.

## Teamwork Graph

- [Overview](https://developer.atlassian.com/platform/teamwork-graph/)
- [Call the Teamwork Graph API](https://developer.atlassian.com/platform/teamwork-graph/call-the-teamwork-graph-api/)
- [Curated queries](https://developer.atlassian.com/platform/teamwork-graph/curated-queries/)
- [Scopes](https://developer.atlassian.com/platform/teamwork-graph/scopes/)
- [Limitations and considerations](https://developer.atlassian.com/platform/teamwork-graph/limitations-and-considerations/)
- [Rate limits](https://developer.atlassian.com/platform/teamwork-graph/rate-limits/)
- [Object types](https://developer.atlassian.com/platform/teamwork-graph/object-types/)
- [Connector requirements and best practices](https://developer.atlassian.com/platform/teamwork-graph/connector-requirements-and-best-practices/) (only if the optional connector is built)

Facts noted from these docs:

- The API is in Preview. New apps use curated queries or persisted Cypher; raw Cypher is not available.
- Only Jira and Confluence apps can use it.
- An organisation admin must approve the scopes at install.
- Connectors are Jira-only and must not carry emails, calendar data, HR data, or regulated financial or health data.

## Marketplace

- [Listing Forge apps](https://developer.atlassian.com/platform/marketplace/listing-forge-apps/)
- [Runs on Atlassian](https://developer.atlassian.com/platform/marketplace/runs-on-atlassian/)

## The method behind the engine

- [Temperature Excursion Management: A Tier-Based Approach](https://consensus.app/papers/details/w:f3e0123e-11b7-4fbd-99ba-0a35f1f9624c/?utm_source=claude_desktop) (AAPS Journal, 2024). The three-tier way of sorting incidents.
- [Systematic approaches to determining the disposition of temperature-compromised drug products](https://consensus.app/papers/details/w:73e5d8ef-8515-46f4-ac67-65273599c073/?utm_source=claude_desktop). Why disposition should rest on stability data and mean kinetic temperature.
- [Stability of Refrigerated Medications at Room Temperature](https://consensus.app/papers/details/w:3f32d28e-b764-4c9a-975a-89f0d8238b83/?utm_source=claude_desktop). Evidence that guidance at the point of receipt is thin and waste is costly.
- [Comprehensive Temperature Excursion Management Program](https://consensus.app/papers/details/w:b384c40a-0552-4bbe-958a-b0abb26a4a39/?utm_source=claude_desktop). What a full programme covers.
- USP general chapter 1079.2, on mean kinetic temperature in the evaluation of temperature excursions. Get the current text from USP.
- [ELPRO: Stability budget explained](https://www.elpro.com/en/learn/stability-budget-explained). A plain introduction to the concept.

Read each paper before citing it in the submission.

## Sources for product limits

- [WHO Technical Report Series 961, Annex 9](https://www.who.int/publications/m/item/trs961-annex9). Model guidance for storing and transporting time- and temperature-sensitive medicines. Use for method, not for per-product numbers.
- [WHO table of vaccines prequalified for a controlled temperature chain](https://cdn.who.int/media/docs/default-source/immunization/supply-chain/table_vaccines_prequal_ctc.pdf?sfvrsn=aa6d0b1b_4). Threshold temperature and maximum time per product, with links to package inserts. These are one-time allowances before use.
- [WHO: Temperature sensitivity of vaccines](https://www.who.int/publications/m/item/temperature-sensitivity-of-vaccines). Charts of heat and freeze sensitivity by vaccine.
- [ICH Q1A(R2)](https://www.ema.europa.eu/en/scientific-guidelines/ich-q1a-r2-stability-testing-new-drug-substances-drug-products). How stability data is produced. Use for background.

Take every number from the current document, not from this repository.

## Similar products and entries

Know these before pitching.

| Name | What it does | How Cold Tab differs |
| --- | --- | --- |
| [Controlant](https://www.controlant.com/zerotouch) | Releases shipments automatically when products stayed within their stability budget | Own platform, own hardware; not in Jira |
| [ExcurSure](https://www.getexcursure.co.uk/) | Follows a batch's temperature history across every handover | The closest in concept; standalone |
| [Sensitech Lynx FacTOR](https://www.sensitech.com/en/products/software/lynx-factor/) | Evaluates time out of range for release decisions | Standalone |
| [Eupry](https://eupry.com/products/dual-compliance-platform/) | Tracks stability budgets live across facility and shipment data | Monitoring platform |
| [ColdChain Verdict](https://devpost.com/software/coldchain-verdict) | A Codegeist 2026 entry: a verdict for one fridge incident from a pasted file | No batch history, no custody, no graph, no MCP |

Two patent applications cover managing a stability time budget in real time (US20260228674A1 and WO2024121381). This does not matter for a hackathon demo. Get advice before selling the app.
