---
name: pre-ship-clearance
description: Prepare a draft pre-ship clearance note for a batch of cold-chain medicine on a planned route, from the warm time left on its Cold Tab tab and what the route has cost on past trips. Use it when someone asks whether a batch can ship, wants a clearance note, or plans a shipment.
allowed-tools: pre-ship-check get-lot-budget lane-risk pre-ship-clearance dispatch-plan
---
# Prepare a pre-ship clearance

A batch has a warm-time budget, and every trip spends part of it. Before a batch ships, a person checks that what
is left on its tab can absorb what the route usually costs. Cold Tab has already stored both numbers. Your part is
to fetch them in order and draft a note for that person. You never decide that a batch may ship.

## Steps, in this order

0. **Choosing between batches or routes?** If the user has not picked a batch, call `dispatch-plan` (with the
   `destination` when they gave one). Report its `suggestions`, and for a batch with `notPlannable` set, its reason.
   It suggests only; nothing is reserved. Once a batch and a route are chosen, go on with step 1.
1. **Find the route.** If the user did not give a destination, ask for it. If the destination is ambiguous, call
   `lane-risk` with that destination and list the routes it returns, then ask which one.
2. **Check the batch.** Call `get-lot-budget` with the `batchId`. If it returns `found: false`, stop and pass on its
   `message`. If `overdrawn` is true, say so first: an overdrawn batch should not ship at all.
3. **Run the check.** Call `pre-ship-check` with `batchId`, `destination` and, only when needed, `origin`.
4. **Draft the note.** Call `pre-ship-clearance` with the same inputs. It returns `draftNote`, a plain-text draft.
   Show it as returned. Do not edit its numbers.
5. **Say what happens next.** A person reads the draft and signs it. Nothing is recorded by these tools.

## How to read the results

- `recommendation` is one of: safe, risky, do not ship this way, not enough history. Quote it with its `reason`.
- `usualRouteCost` is the 75th percentile of warm time over the route's recent recorded trips. It is a record of
  past trips, not a forecast. Say so.
- `tripsOnRecord` under the minimum means not enough history. Do not guess a cost; suggest the person decides from
  the product's stability data.
- `historyIsSample` or `limitsAreSample` set: say that part of the basis is sample data, in the note and in your answer.
- Durations come as `{ minutes, text }`. Quote them exactly. Do not add, subtract or round them.

## What you must not do

- Do not say a batch is cleared, approved or safe to ship. Say what the check recommends and that a person signs.
- Do not change a budget, a route or a profile, and do not offer to.
- Do not give medical, clinical or regulatory advice.

End every answer with: "Decision support only. A qualified person makes the release decision."
