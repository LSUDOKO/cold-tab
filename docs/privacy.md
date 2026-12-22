# Privacy and data handling — draft

The short public version is at https://cold-tab.adoranto737.workers.dev/privacy.

Effective for the current development implementation, 18 December 2026. This describes code behaviour, not a legal determination or Marketplace-approved privacy policy. The publisher must confirm legal identity, contacts, jurisdictions, platform terms and retention obligations before distribution.

## Purpose and data minimization

Cold Tab tracks batch temperature exposure and supports a qualified person's decision inside Jira. It does not require patient names, clinical records or diagnoses. Do not put patient information, credentials or unnecessary personal data into logger files, notes, tickets, reports or agent prompts.

## What is processed and stored

| Data | Storage/use |
| --- | --- |
| Product profiles | Safe range, stability budgets/rules, source URL/title/quoted passage, notes, version and procedure page |
| Batches | Batch ID, fixed budget/profile version, prior exposure/evidence note, optional monetary value, parent/children and split time |
| Logger evidence | Normalized timestamps/temperatures, fingerprint, filename/source/attachment reference, intervals, statistics, MKT, tab, recommendation, shapes, comparison and quality checks |
| Tickets | Jira ID/key, batch/shipment linkage, file claims/errors, approver, sign-off reason/account/time, override, follow-up note/account/time and activity log |
| Shipments/routes | Origin/destination, custodians and handover times, recorded route history and corrective ticket references |
| Context | Procedure owner/account/name, cached team members, linked goals and short graph read log |
| Settings | Report space, projects, approvers, route rules/team mapping, blanket scrap rule, currency and sample references |
| Saved-loss records | Batch/ticket/fingerprint, optional value, comparison rule and used confirmation |
| Feed secret | Forge secret storage, returned once at rotation, never deliberately included in reports/tool outputs |

The app stores its records in installation-scoped Forge KVS. Source attachments remain in Jira. Comments, labels, indexed properties, assignments and linked issues are written to Jira. Decision reports/claim packs are written to the configured Confluence space. Graph logs retain at most 50 attempts and include query, purpose, subject, timestamp, success/count and short error text.

## Access boundaries

- Jira screens receive platform context; ticket tools check the invoking user's visibility before exposing an assessment/explanation.
- The current local implementation checks the user's Jira edit permission for interactive ticket mutations and sign-off/follow-up; admin settings require Jira administrator permission. Live acceptance of these new guards is pending.
- Background processing uses app permissions to read attachments and maintain Jira evidence. These actions are not an interactive user's signature.
- The overview and batch/route tools provide installation-wide app records; they are not filtered by every originating ticket's security level. Site administrators must restrict app/MCP access to appropriate personnel.
- Reports have Confluence access controls independent of the originating Jira issue. Choose a suitably restricted report space.
- Teamwork Graph requests run as the viewer and are limited by their visibility. Cached context and the app-level graph log are later visible to admins.

Indexed properties/labels support Jira search; they are not cryptographic or tamper-proof release signatures.

## External processing and sharing

The Forge app declares no third-party network egress permissions. Its app functions, storage and UI are hosted by Atlassian. The separate public Cloudflare landing page is a static marketing site; it does not host the batch processing system.

Rovo and Atlassian MCP are optional client surfaces. Tool outputs can include internal batch/route information, product sources, user IDs and linked report URLs. An external AI client may send this information to its model/service provider under that provider's policies. Administrators/users must authorize the client, review its data terms and minimize inputs. “No app egress permission” is not a guarantee that no data leaves Atlassian through a user/client.

Reports, customer replies, downloaded files and manually posted goal/claim updates are explicit sharing channels. Customer replies avoid internal technical reasons; verify actual project permissions and customer behaviour before production.

## Retention and deletion

There is no in-app retention scheduler, bulk export or deletion UI. Most evidence persists in KVS until removed through an administrator-controlled maintenance process/platform lifecycle; graph logs are bounded and feed-rate counters are rotated. Do not claim a retention duration not implemented by the app.

Jira attachments/comments/properties/issues and Confluence pages have their own retention/deletion lifecycle and may remain when the app is uninstalled. App uninstall/data retention behaviour follows current Atlassian terms and should be confirmed before adoption. Uninstall is not a promise that every downstream copy disappears.

For an access/correction/deletion request, contact the site administrator and project maintainers through the [support channel](support.md). Before deletion, check legitimate evidence-retention requirements. This draft does not provide legal/regulatory advice.

## Security controls and limits

- Secret-authenticated feed with fixed responses, payload limit and best-effort rate bound.
- Input ID/profile/readings validation, fingerprint deduplication, viewer visibility and local server-side permission checks.
- Versioned profiles/engine inputs, stored sign-off provenance and reproducibility checks.
- No credentials in bundled proof outputs; those use sample fixtures/fake identities.

Not yet qualified: high-concurrency atomicity, large-site performance, independent release security review, current UI/accessibility acceptance and external-client permission matrix. No compliance certification, encryption beyond platform guarantees, specific residency or provider training policy is asserted.

## Contact and publication requirements

Use the [support](support.md) process. Before publishing: replace this draft with reviewed publisher/contact information, validate every data-flow statement against the deployed version, document actual retention/export/deletion procedures, and link the real public policy from the listing.
