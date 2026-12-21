# Outside-client MCP test

## Status: not yet run

The Forge `rovo:mcp` module exposes seven tools; the first six are deployed in Forge development 4.6.0. Inside Jira, the Rovo agent calling the same tools was verified live ([34](proof/34-rovo-impact-assessment.jpg), [36](proof/36-rovo-pre-ship-clearance.jpg)). Direct core tests pass and [output files](proof/output/) are available. **There is no completed authenticated outside-client session or external transcript yet.** The current assistant session has no connected Atlassian MCP tools. A direct function test is not an MCP end-to-end test.

## Requirements

- An installed Cold Tab environment and a test site/account authorized to access it.
- A site administrator enabling the app's tools under Atlassian Administration → Apps → Sites → Connected apps → Cold Tab.
- An MCP-capable external client supporting the Atlassian authentication flow.
- Sample profiles/batches/tickets and a recorded route. No production patient/credential data.

The endpoint pattern is `https://mcp.atlassian.com/forge/<app id>`, documented in [setup](setup.md). Obtain the ID from `manifest.yml` (`app.id`, final UUID), and confirm the appropriate installed environment in Atlassian/client configuration. Do not guess endpoint/environment URLs or paste credentials into a shell command or repository.

## Procedure

1. Add the app endpoint as a remote MCP server in the external client.
2. Complete the client's Atlassian authorization interactively with the correct test account/site.
3. Use the client's MCP inspector/log to list tools. Confirm the six tool names and advertised input schemas.
4. Call tools using the structured examples below, substituting the real hold-ticket key.
5. Compare returned values with the live Jira panel/overview, not just fixture files.
6. Run missing/invisible ticket and missing/ambiguous route cases. Check clean results and no privileged leakage.
7. Record a redacted transcript/screenshot with date, app version, client/version, account role and pass/fail. Never save OAuth headers/tokens, feed secrets or unrelated profile contents.

## Calls and expected checks

These are example MCP JSON-RPC requests, not executed results. The client must complete transport/session initialization/authentication before `tools/call`; a raw unauthenticated curl is not a valid end-to-end test.

```json
{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}
```

```json
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"assess-excursion","arguments":{"issueKey":"COLD-2"}}}
```

```json
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"explain-verdict","arguments":{"issueKey":"COLD-2"}}}
```

```json
{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"get-lot-budget","arguments":{"batchId":"SAMPLE-LOT-B"}}}
```

```json
{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"lane-risk","arguments":{"destination":"Regional clinic"}}}
```

```json
{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"pre-ship-check","arguments":{"batchId":"SAMPLE-LOT-B","destination":"Regional clinic"}}}
```

```json
{"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"pre-ship-clearance","arguments":{"batchId":"SAMPLE-LOT-B","destination":"Regional clinic"}}}
```

| Check | Expected sample basis |
| --- | --- |
| `assess-excursion` | Hold recommendation, 182 min added, 58 min left, separate decision, sample source, judged-alone/quality fields |
| `explain-verdict` | Nine rules, low-balance first match, `reproduced: true`, no changed verdict |
| `get-lot-budget` | 720 min budget, 662 used, 58 left; files/history |
| `lane-risk` | Historical route/custodian counts; no forecast |
| `pre-ship-check` | Usual 90 min over 7 trips; after-trip -32 min; do not ship this way; sample/history notices |
| `pre-ship-clearance` | DRAFT, unchanged returned note, overdrawn-after-trip wording, unsigned line and historical basis |
| Invalid/hidden ticket | `found:false`, indistinguishable not-found/not-allowed message |
| Missing/ambiguous route | Clarification message; no guessed route/clearance |
| Writes | No budget/verdict/sign-off tool is exposed |

A live site may have additional exposure/history or prior decisions, so compare **its actual values** instead of forcing these fixture numbers. Batch/route tools are installation-wide app records, not filtered by every source ticket; restrict client access appropriately.

## Evidence to attach when completed

Keep client setup/auth status (without tokens), tool list, actual structured calls/responses, corresponding live panel values, negative-case results and redacted screenshots. State explicitly which parts could not be observed. Until that evidence exists, the MCP bonus claim is implementation/automated proof only, not a verified external integration.
