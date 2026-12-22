# Admin guide

Cold Tab is decision support, not an automatic clinical release system. Use a development/test site and sample batches until a qualified quality team validates profiles, workflow and operating procedures.

## Install or upgrade

Use [setup.md](setup.md) for Forge login, deployment and installation. The existing project is already registered; do not register it again. Node 24 is the runtime. Run `npm run check` and `npx forge lint` before deployment. For new permissions/major changes, install with `--upgrade` and obtain organisation approval.

Deployed versions and what was checked live are listed in the [README](../README.md#current-status-and-what-the-proof-means). Judges install through the link in [JUDGES.md](../JUDGES.md).

## First-run checklist

1. Open **Cold Tab settings** as Jira admin.
2. Load sample data into a test project, or create validated product profiles.
3. Choose a Confluence report space.
4. Link each profile to its procedure page and select a default approver.
5. Create a batch, recording any earlier warm exposure and its evidence.
6. Link a ticket and assess a logger CSV.
7. Run **Health check**; review every warning/failure.
8. Validate sign-off permissions, search indexing, customer visibility and reports on the site.

The overview's onboarding status reads five stored facts: profiles, batches, files, report space and approver. Completion is setup progress, not regulatory readiness.

## Profiles and batches

Profiles include safe range, budget, hold fraction, optional single excursion/maximum/freeze constraints, allowance type, source and notes. Real sources require a title and HTTPS link. Every save increments profile version; a batch keeps its original budget. Subsequent files can use the current profile, so revalidate changes and don't treat a changed profile as a retroactive release.

Three bundled profiles are **sample**. Five are sourced examples with stated omissions: three US labels with a cumulative limit (Gardasil 9, Prevnar 20, Comirnaty prefilled syringe) and two WHO one-time allowances (Gardasil 9, MenFive). The US labels give no mean-temperature limit, so that rule is off for them, and it stays off when you edit them here; source citations do not replace manufacturer/site-specific validation. Recheck current documents before use.

A batch ID permits letters, numbers, dots, dashes and underscores, up to 80 characters. Earlier warm minutes must be a nonnegative integer, with a note when nonzero. Monetary value is optional; choose a consistent currency under Saved loss.

Splits are made in the overview. Children inherit all used warm time, never a fresh budget. The split parent no longer accepts new files. A split is irreversible through the current UI and nontransactional in KVS; verify child IDs before pressing **Split**.

## Approvers and Teamwork Graph

Link a profile's Confluence procedure page. On panel open, Cold Tab reads the page owner as the current viewer and selects/assigns the approver. The default approver is the fallback and can also sign. Without either, any ticket editor may sign; the UI warns. Configure approvers before real use.

An admin selects each route's owning team from their teams. Members are cached for assignment by the trigger and refreshed when settings are opened after the cache window. First member Jira accepts is assigned. Goals linked to tickets are displayed; updates are drafted for a person to post, not written by the app.

**What Cold Tab reads from the Teamwork Graph** shows four queries, purpose and scopes. The last 25 reads show query/subject/time/result/count/error; storage keeps at most 50. Empty successful results are not proof of complete visibility. Failed requests are logged even when the UI supplies an explanatory fallback.

## Jira workflow, labels and searches

The app maintains the assessment state; it does not create a workflow. In a company-managed workflow, add **Cold Tab release sign-off** to your release transition. It runs a Forge function that reads the stored decision and checks it against the batch's current evidence, so a signature made before a late file no longer passes. This is an optional workflow guard, not a tamper-proof signature system. Test your actual transition before relying on it.

On sign-off, the app attempts a transition whose name matches release/reject. Make the project's workflow compatible. The panel and compact sidebar both reflect stored recommendations/decisions.

Eleven indexed aliases and seven prebuilt searches are in the [README](../README.md#jira-native-operations). Labels remain the engine recommendation; a manually released hold may still carry `coldtab-hold`, with `coldTabDecision = released`. Only a release against a reject (or a reject against a release) is marked as an override. JQL indexing may be delayed.

## Reports and portal

Choose a report space visible to the app. Reports retain the recorded evidence, reason, signer, engine/profile versions and reproducibility check. Check Confluence permissions: anyone with page access can read the report even if they cannot open the originating Jira ticket. Follow-up does not rewrite a previously published report.

For JSM, configure a request project/type with summary, description and attachments, then choose it in settings. New requests naming exactly one known batch are linked; ambiguous/no-batch requests are not guessed. Assessment details are internal notes; public answers avoid technical budget/decision detail. Test this with a real customer account.

## Feed

Only enable it if needed. Choose the deviation project, create a secret and copy it once into your transport system. Do not paste it into docs, issues, screenshots or support reports. Rotation invalidates the previous secret; keep the caller updated. The assistant does not handle the live secret.

See [feed.md](feed.md) for contract and curl examples. Maximum body: **512 KiB**. Site-wide best-effort **60 calls per minute**, including unsuccessful authentication. Responses are fixed; no stored verdict is returned. Rate storage is not atomic and is not an internet-grade anti-abuse control. Upstream retries must back off appropriately. Split parents are refused.

## Health results

| Check | Typical warning/failure and action |
| --- | --- |
| Storage | Write/read/delete failure: investigate Forge storage/service status |
| Schema | Reopen settings to rerun idempotent migration to schema 2 |
| Product profiles | No profiles fails; sample sources warn. Validate real limits |
| Batches | Orphan profile reference fails; restore the correct profile |
| Feed secret/project | Missing warns; optional unless feed is used |
| Confluence | No connection/space warns; inaccessible configured space fails |
| Approver | No procedure/default warns; configure qualified signers |
| Teamwork Graph | No recent reads warns; failed recent reads warn/fail; check grants and visibility |

The health button performs a small storage probe and displays a timestamp. It is not a penetration test, uptime guarantee or clinical validation. [Actual sample output](proof/output/09-health-check.json).

## Scope review

No additional scope was introduced by the decision-insight features.

| Scope | Needed for |
| --- | --- |
| `read:jira-work` | Tickets, attachments, projects, permissions and transitions |
| `write:jira-work` | Comments, properties, labels, assignments, attachments, transitions, corrective tickets |
| `storage:app` | App records and secret storage |
| `read:space:confluence` | Space picker/health |
| `read:page:confluence` | Procedure page details |
| `write:page:confluence` | Reports/claim packs |
| `read:graph:page:confluence` | Procedure owner |
| `read:graph:user:atlassian` | Owner/team users |
| `read:graph:issue:jira` | Work item context |
| `read:graph:goal:atlassian` | Linked goals, read-only |
| `read:graph:team:atlassian` | Admin teams/member reads |

No external fetch permissions, no Goals write permission. Atlassian/MCP clients and user-posted reports are still separate sharing boundaries; see [privacy](privacy.md).

## Acceptance before production

- Fresh site install/upgrade, migration and sample top-up without duplicated tickets.
- Panel, sidebar, hub Impact/Split/JQL and settings health used in a browser.
- Keyboard navigation, focus, labels, error states and screen-reader checks.
- User permission matrix (viewer/editor/approver/admin/customer), reports and MCP visibility.
- Accepted live feed request, size/rate refusal and split-parent refusal.
- Workflow validator on the actual release transition.
- Per-batch concurrency/partial-write recovery and large-record performance qualification.
- Retention/deletion plan, operational monitoring, security review and support arrangements.

These checks are not all complete. Do not describe deployment as production readiness.
