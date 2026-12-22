# FAQ

**Does Cold Tab clear medicine for use?**
No. It recommends from configured evidence. A qualified person makes the release decision. It is not a regulatory certification or substitute for stability data.

**Is AI calculating the verdict?**
No. The pure JavaScript engine applies nine fixed rules. Rovo/MCP tools explain stored outputs and draft text; they do not alter a verdict, budget or sign-off.

**Why can every incident pass alone but the tab hold/reject?**
Earlier exposure still counts. The comparison ignores prior exposure and checks only warm incidents against individual limits; the full verdict also checks freeze, gaps, one-time allowance, balance and MKT. “Caught by the tab” is a comparison count, not proof of clinical benefit.

**Are the sample limits real?**
Three bundled profiles are sample data. Gardasil 9/MenFive examples cite package inserts but have stated modelling omissions. All limits and product applicability need qualified validation before real use.

**Do later profile changes refill a batch?**
No. The batch budget is fixed at creation. Subsequent assessments may use updated profile rules; stored assessments preserve their original profile/version.

**What if two files overlap or the same file is uploaded twice?**
The tab unions warm intervals and keys files by fingerprint per batch. Duplicate filenames do not spend budget again. Concurrent different-file runs are not fully serialized: the recomputed total remains correct, but a stored verdict may have missed another concurrent entry. High-concurrency qualification/per-batch queuing is still needed.

**Does a gap spend warm budget?**
Missing time is not silently charged. The gap is reported and the relevant rule can hold the batch; a person reviews the evidence.

**Does a quality flag change the verdict?**
No. Quality checks are separate clean/review/suspect signals. An impossible temperature can affect an existing engine rule and also flag the sensor; the quality module itself never changes the rule result.

**Does split divide the remaining allowance?**
No. Each child inherits the parent's total used minutes and original allowance. It has only the parent's remaining capacity before its own future exposure. The parent refuses new files. There is no undo in the app. The parent and its sub-lots are saved together or not at all.

**Why does a released ticket still have a hold label?**
The label is the engine recommendation. `coldTabDecision` is the person's decision. This preserves the distinction. Only release-vs-reject/reject-vs-release contradictions count as overrides; reviewed holds released are not marked as overrides.

**Who can sign?**
The selected approver or default approver, with Jira edit permission. With neither configured, any editor may sign and the panel warns. Configure qualified approvers before real use. The optional Jira workflow validator must be added by an admin.

**Is auto-close the same as human release?**
No. Small in-range/budget cases can close by a configured deterministic rule. They are displayed/count separately from manual signatures. Review auto-close settings with the quality team before real use.

**Are saved-loss figures verified money?**
They compare qualifying releases with a configured blanket scrap rule. Used confirms an existing qualifying record; later scrapped removes it. No batch value means no money inferred. These are not audited financial or clinical outcomes.

**Can follow-up be recorded after rejection?**
Scrapped, yes; used, no. Follow-up needs a decision. New evidence/sign-off clears the ticket's current outcome and its saving confirmation; fresh used follow-up is required. Already-published Confluence reports are not retroactively rewritten.

**Is the pre-ship cost a forecast?**
No. P75 of recent recorded trips, including incident-free trips, with at least five required. Sample history is disclosed. The draft is unsigned and does not record a release.

**Can the agent post a Goals update?**
No. Forge does not grant the required Goals write scope here. The app reads goals and drafts an update for a person to post.

**Do all tools enforce individual ticket visibility?**
`assess-excursion` and `explain-verdict` do. Batch/route tools expose site-level app records to users authorized to invoke them; they are not filtered by each originating Jira ticket. Admins must restrict app/MCP access accordingly. External client access requires Atlassian authentication and site-admin enablement.

**Why are JQL results delayed?**
The property index is asynchronous. Wait for indexing and verify the alias/decision-vs-verdict distinction. Labels can help with native boards and searches.

**What happens if Confluence is unavailable?**
The decision remains recorded; report publication can be retried. Check report-space access and health results. Reports have their own Confluence permissions.

**Is the feed ready for a real transport provider?**
There is a defined secret-authenticated JSON/EPCIS contract and tests, but no real CargoFlow connector or completed accepted live feed test. The rate limit is best effort, not an atomic abuse barrier.

**Are there new live screenshots?**
Yes, up to the 22 December development builds. The [proof index](proof/README.md) gives the version and date of each. JSON and text outputs are generated by the code from sample data, not taken from a live site.

**Is it production-ready or on Marketplace?**
No such claim is made. Source features, CI, MIT license and privacy/support docs exist. Live UI/accessibility, fresh install, concurrency/load, release security review, external MCP, distribution and Marketplace listing/review remain open.
