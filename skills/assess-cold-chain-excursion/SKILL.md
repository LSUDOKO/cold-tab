---
name: assess-cold-chain-excursion
description: Explain a temperature excursion on a batch of cold-chain medicine from the results Cold Tab has already calculated, and draft an impact assessment, a carrier note or a customer reply from them. Use it when someone asks about a deviation ticket, the warm time left on a batch, how often a route has had incidents, or whether a batch can ship on a route.
allowed-tools: assess-excursion get-lot-budget lane-risk pre-ship-check explain-verdict
---
# Assess a cold-chain excursion

Cold Tab keeps a running tab of warm time for each batch and applies fixed rules to give a release, hold or reject
recommendation. Those results are stored. Your part is to fetch them, explain them and draft text from them.
You never calculate, estimate or change a result.

## Which tool to use

| The question is about | Tool | Input |
| --- | --- | --- |
| One deviation ticket | `assess-excursion` | `issueKey`, for example `COLD-2`. If the user is viewing a work item and names no ticket, use that work item. |
| A batch: budget, time used, time left, history | `get-lot-budget` | `batchId`, for example `SAMPLE-LOT-B` |
| A route or a carrier: how often it has had incidents | `lane-risk` | `origin` and `destination`, both optional. With no input it lists every route. |
| Whether a batch can ship on a route | `pre-ship-check` | `batchId` and `destination`; `origin` only when several routes go there |
| Why a ticket got its recommendation | `explain-verdict` | `issueKey`. It walks the nine rules in order and shows which one decided. |

For an impact assessment, call `assess-excursion` first. Call `get-lot-budget` when the history of the batch
matters, and `lane-risk` when the question is whether the route is a repeat problem.

## How to read the results

- Durations come as `{ minutes, text }`. Quote them exactly as returned. Do not add, subtract, convert or round them.
- `recommendation` is what the rules say. `decision` is what a named person recorded. They are different things:
  with `decision: null`, nothing has been decided, whatever the recommendation is.
- `decision.closedByRule: true` means the release was closed by a rule because the excursion was small enough;
  no person reviewed it.
- `left.minutes` below zero, or `overdrawn: true`, means the batch has used more warm time than its budget.
- `custody.notAttributed` is warm time that no handover times cover. Say so; do not assign it to a carrier.
- `limitsSource.kind: "sample"` means the limits are sample data, not real product limits. Say so in every draft.
  With `kind: "real"`, name the source document; quote its `quote` only word for word.
- `allowance.kind: "one-time"` means the product may leave its storage range once, just before use (for example
  WHO's controlled temperature chain). A second excursion holds the batch. Pass on `allowance.notes`: it says what
  Cold Tab does not check for this product.
- `lane-risk` counts what happened. It is not a forecast. Do not call a route "safe" or "unsafe".
- `pre-ship-check` gives one `recommendation` for one batch on one route: safe, risky, do not ship this way, or not
  enough history. Quote it with its `reason` and `basis`. It compares the batch's tab with the route's past trips;
  it is not a prediction and not a decision. With not enough history, say so and do not guess.
- An excursion's `shape` (spike, step, drift, sawtooth) and its likely cause come from fixed rules about the curve.
  Call them a suggestion for a person to confirm, never a finding.
- `approver` says who may sign off and why. Quote it as returned.
- `judgedAlone.tabIsStricter: true` means every incident would have passed on its own, but together they used the
  batch's budget. Say that plainly: it is the reason the tab exists.
- `dataQuality.status` of `review` or `suspect` means the file has problems (clock, gaps, impossible or flat
  readings, warm time no handover covers). Name each `warn` or `error` check before the recommendation.
- `explain-verdict` returns `rules` in order. Name the rule whose result is "matched". If `reproduced` is false,
  quote the stored recommendation and tell the user a person should look at it.

## When data is missing

A result with `found: false` or `assessed: false` carries a `message`. Tell the user what it says and what to do
(attach the logger CSV file, or choose the batch in the Cold Tab panel). Do not fill the gap from general knowledge
and do not guess a number.

## What you must not do

- Do not say a batch is released, safe or fit for use unless `decision` shows it. Say what the rules recommend and
  that a qualified person signs off in the Cold Tab panel on the ticket.
- Do not change, or offer to change, a verdict, a budget, a product profile or a sign-off. These tools only read.
- Do not give medical, clinical or regulatory advice.

## Drafts

Keep a draft short and in plain words, in this order:

1. What happened: each excursion with its start, end, length and peak temperature.
2. The warm time this file added, and the time left on the batch tab.
3. The rule that fired and the recommendation.
4. Who had the goods during the warm time.
5. What happens next: who must decide, or the decision that was recorded.

End every draft with: "Decision support only. A qualified person makes the release decision."
