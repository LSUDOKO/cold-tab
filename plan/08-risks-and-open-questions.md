# 8. Risks and open questions

## Risks

| Risk | Why it matters | What to do |
| --- | --- | --- |
| No proof from a real user | Judges ask whether the problem is real for a real person | Two interviews (see `06-judging-and-submission.md`). Until then, cite published evidence only |
| Limits look invented | The whole verdict rests on them | Show the source of every profile in the screen; badge sample data |
| The pitch sounds like a temperature monitor | Monitoring already exists; the innovation score drops | Sell the release decision only |
| A judge knows the industry products | The ledger alone is not new | Say so first, then show what Jira adds |
| Graph and Rovo look bolted on | The bonus prizes reward depth | The graph lookups change the approver; the agent gathers real context |
| Preview features change | The skill, MCP and Teamwork Graph API are all in Preview | Re-read the docs before each phase; keep the main loop free of them |
| `app.rovo` metadata is missing | It becomes required on 5 January 2027, during judging | Add it before submitting |
| Graph scopes need an organisation admin | A judge's install could fail | Test on a second site; fall back to a default approver when lookups fail |
| The app stops working during judging | Judging runs to 3 February 2027; the free development site lasts 90 days | Check the site's end date; keep the app deployed |
| Custody split without handover times | The headline claim would be empty | Sample data always has legs; unmatched minutes are shown, not guessed |
| Too many features | Last year's winners each did one thing | Build in the order of `05-build-plan.md`; demo only the main loop |
| A similar entry appears | The project gallery is not public yet | Check the gallery before submitting |

## Open questions

These need a decision from the team.

1. **The name.** "Cold Tab" is the working name. It was clear in a quick web and GitHub check, but the Devpost gallery could not be checked.
2. **CargoFlow as the feed.** Can it push sensor readings and custody events to a web address in the form the intake expects? If not, the hand-entered legs carry the demo.
3. **Which real products to load.** Choose one or two from the WHO table and read their package inserts.
4. **Storage choice.** Key-Value Store with Custom Entities, or Forge SQL for route statistics. Decide after reading the current limits.
5. **The optional graph connector.** Build it only if CargoFlow documents map honestly onto the Document type. Otherwise leave it out.
6. **The blanket rule for saved loss.** It needs a default that a quality manager would recognise. Ask in the interviews.
7. **Repository visibility.** This repository is private. Decide whether to make it public for the submission.

## Things this plan does not cover

- Pricing and licensing for a Marketplace listing.
- Validation of the app as a quality system.
- Support for logger formats beyond a simple CSV.
- Languages other than English.
