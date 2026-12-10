# 1. Product

## The problem

Many medicines and vaccines must stay between 2 °C and 8 °C. Each product can survive only a limited amount of warm time over its whole life. The industry calls this the stability budget.

A batch passes through many hands: a warehouse, a truck, an airport, another truck, a clinic. Small things go wrong at several of those stops. Each time, someone compares that one incident with the limit and says it is fine. Nobody adds the incidents together.

This causes two kinds of harm:

- Good batches are thrown away because no one can prove they are still safe.
- Spoiled batches are used because every single check passed.

Trade press, citing IQVIA, puts biopharma losses from temperature-control failures at about $35 billion a year. Treat this figure as indicative; find the primary source before quoting it in the submission.

## The idea

Treat the stability budget like money in a bank account. Every warm hour is a withdrawal. Cold Tab keeps the account for each batch, across every leg of its journey, and looks at the balance before anyone decides what to do with the batch.

The decision is one of three:

- **Release.** The batch can be used.
- **Hold.** The batch is quarantined until a quality lead reviews it.
- **Reject.** The batch has run out of budget or crossed a hard limit.

## Who uses it

| Person | What they do in Cold Tab |
| --- | --- |
| Warehouse or logistics staff | Attach the logger file to a Jira ticket when a shipment arrives |
| Quality lead | Reviews held batches, signs off, overrides when justified |
| Receiving pharmacist or clinic nurse | Uploads the logger file at delivery and gets a first answer |
| Logistics planner | Checks whether a batch has enough budget left for a planned route |
| Auditor | Reads the decision report in Confluence |

## The pitch

One sentence: "Cold Tab is a release desk for temperature-sensitive medicine that lives where the quality team's tickets already are."

Rules for the pitch:

- Sell the release decision. Never say "monitoring" or "tracking temperature". Logger hardware and alerting already exist (LogTag, Elitech, Vaisala and others).
- Do not claim the batch ledger is a new invention. Controlant, ExcurSure and ELPRO already sell budget tracking. The honest claim is that Cold Tab brings the decision into Jira and connects it to the approver, the procedure and the goal.
- Lead with the case that only a ledger catches: an incident that looks harmless alone but tips the batch over its budget.

## What it is not

- It is not a sensor or live-monitoring platform. It works from logger files and feeds a company already has.
- It is not a certified quality system. It is decision support, and a qualified person always signs off.
- It does not let AI decide. Verdicts come from fixed arithmetic.
- It does not handle patient data. It handles batches and shipments.

## Why this fits the hackathon

- The category "Apps for Specialized Industries" exists for industry tools. Last year's winners in it were a fleet incident app, a truck yard app and a compliance app for regulated life sciences.
- The theme is "Build with context. Ship with confidence." Here the context is the batch's full history, and shipping with confidence is literal.
- Public entries are crowded around release readiness, triage and decision memory. Only one public entry touches cold chain, and it judges a single fridge incident with no batch history.

See [`06-judging-and-submission.md`](06-judging-and-submission.md) for the detailed mapping.
