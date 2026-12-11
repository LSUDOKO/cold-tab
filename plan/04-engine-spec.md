# 4. Engine specification

The engine is a set of pure calculations. The same inputs always give the same outputs. No AI model is called anywhere in this file.

This document describes the rules in words and gives test values. It contains no code.

## Inputs

- **Readings:** a list of (timestamp, temperature in °C).
- **Profile:** the product's limits (see the data model in `03-architecture.md`).
- **Legs:** an optional list of (name, custodian, start, end).
- **Tab:** the batch's budget and its earlier entries.

## Step 1: read the file

- Accept a CSV with a timestamp column and a temperature column. Match common header names without regard to case.
- Sort readings by time. Drop exact duplicates.
- Reject the file, with a message on the ticket, when it has fewer than two readings, when a temperature is not a number, or when the unit is not Celsius.
- Compute a SHA-256 fingerprint of the file's bytes.
- Find the usual gap between readings (the median). Any gap more than three times that is a **data gap**. Data gaps are reported and never counted as warm or cold time.

## Step 2: find excursions

- A point is out of range when its temperature is above the profile's high limit or below its low limit.
- Between two readings, assume the temperature moves in a straight line. Use that line to find the moment it crosses a limit.
- An excursion runs from one crossing to the next. Record its start, end, length in minutes, peak temperature and direction (warm or cold).
- Round lengths to the nearest minute.

## Step 3: mean kinetic temperature

Mean kinetic temperature (MKT) is one number that sums up the heat stress of a whole record. Hot periods count for more than cool ones. Use the standard formula from USP chapter 1079.2:

    MKT = (ΔH / R) / ( −ln( ( e^(−ΔH / (R·T1)) + … + e^(−ΔH / (R·Tn)) ) / n ) )

- T1 to Tn are the readings in kelvin.
- ΔH is the activation energy. Use the conventional default of 83.14472 kJ/mol unless the profile gives another.
- R is the gas constant, 8.314472 J/(mol·K).
- Convert the result back to °C.

MKT is reported on every verdict. It is used as a rule only where stated in step 6.

## Step 4: split by custody

- For each warm excursion, measure how much of it falls inside each leg.
- Minutes that fall outside every leg are **not attributed**. Show them as such. Never assign them by guesswork.
- When no legs are given, all minutes are not attributed.

## Step 5: update the tab

- Warm minutes are subtracted from the batch's budget.
- **No double counting by file.** If the same fingerprint was already applied to this batch, do nothing and say so.
- **No double counting by time.** If two files for one batch cover the same period, count each minute once. Use the earlier entry and add only the minutes it did not cover.
- Each entry stores the ticket, the minutes, the per-leg split, the engine version, the profile version and the fingerprint.
- Cold excursions are not subtracted from the warm budget. They are handled by the freeze rule in step 6.

## Step 6: verdict

Check the rules in this order. The first one that matches decides, and its name is stored with the verdict.

| Order | Rule | Verdict |
| --- | --- | --- |
| 1 | Any reading above the profile's absolute maximum | Reject |
| 2 | The product is freeze-sensitive and any reading is below its freeze limit | Reject |
| 3 | The tab is overdrawn | Reject |
| 3a | The profile is a one-time allowance and this is not the first warm excursion: the file has two or more, or the batch was warm before (an earlier file, or warm time recorded before tracking) | Hold |
| 4 | The file has a data gap | Hold |
| 5 | One excursion is longer than the profile's single-excursion maximum | Hold |
| 6 | Less than the hold fraction of the budget is left (default one quarter) | Hold |
| 7 | MKT over the whole record is above the profile's high limit | Hold |
| 8 | None of the above | Release |

- Rule 3a and the one-time allowance were added in engine 1.1.0, for products labelled for WHO's controlled temperature chain (a single excursion up to a stated temperature, for a stated time, just before use). For such a profile the budget is the permitted time, the absolute maximum is the permitted temperature, and rule 7 (MKT) does not apply, because the label already permits a stay far above the storage range. Profiles without a one-time allowance give the same results as engine 1.0.0.
- "Reject" is a recommendation. A quality lead confirms it.
- A quality lead can override any verdict with a written reason. The override and the reason are stored and shown in the report.
- Only a release with no excursion longer than a few minutes should close automatically. Make that threshold a profile setting.

The published tier-based approach (see `07-references.md`) sorts incidents into those that can be released on existing data, those that need review, and those that need a full assessment. Rules 8, 4 to 7 and 1 to 3 correspond to those three tiers.

## Route memory

- A route is identified by origin, destination and custodian.
- After each trip, store whether it had an incident and how many warm minutes it cost.
- Flag a route when it has three or more incidents within 60 days. Both numbers are settings.
- A flag opens one corrective-action ticket. Do not open another while that ticket is open.

## Pre-ship check

- The usual cost of a route is the 75th percentile of warm minutes over its recent trips.
- With fewer than five recorded trips, answer "not enough history". Do not guess.
- Compare the usual cost with the batch's balance:
  - balance after the trip stays above the hold fraction: **safe**
  - balance stays positive but falls below the hold fraction: **risky**
  - balance would be overdrawn: **do not ship this way**

## Incident fingerprint

A rule-based label for the shape of a warm excursion. It is a suggestion for a person to confirm.

| Label | Shape | Likely cause |
| --- | --- | --- |
| Spike | Fast rise, short, fast fall | A door was open |
| Step | Fast rise, then flat for a long time | The cooling unit failed |
| Drift | Slow, steady rise | The cooling pack ran out |
| Sawtooth | Repeated small peaks at regular intervals | Defrost cycles |

Choose the thresholds from real sample files during the build and write them into this table.

Thresholds as built (`src/engine/fingerprint.js`), chosen against the sample files and synthetic test curves. No real customer file has been checked yet. Rules are applied in this order; "near the peak" means at least 80 % of the way from the high limit to the peak.

| Label | Rule |
| --- | --- |
| Sawtooth | The file has 3 or more warm excursions, none longer than 60 min, starting at regular intervals (coefficient of variation of the gaps between starts at most 0.25). All of them get this label |
| Spike | The excursion lasts 45 min or less |
| Step | It is near the peak within 30 min of crossing the limit, and at least half of its readings are near the peak |
| Drift | It takes longer than 30 min to get near the peak, and peaks in the second half of the excursion |
| Unclear | None of the above |

The fingerprint is stored beside the engine result and never changes the tab or the verdict. Similar incidents are earlier files whose longest warm excursion has the same label, ranked by shared route (counts double), shared main custodian and shared product, then newest first.

As built, route memory groups trips by origin and destination only. The custodian is shown per route, with the warm minutes each one held, rather than splitting a route by custodian: one trip usually has several custodians, so a repeat problem at a handover would otherwise be spread over several half-routes.

## Saved loss

- A company's blanket rule is a setting, for example "scrap any batch with an excursion over 60 minutes".
- When the tab releases a batch that the blanket rule would have scrapped, add the batch's value to the saved-loss figure.
- If the batch has no value recorded, count it as one saved batch and add no money.

## Test values

These must all pass before any screen is built.

### Tab and verdict

Budget 12 h, hold fraction one quarter, incidents in this order:

| Incident | Warm time | Balance after | Expected verdict |
| --- | --- | --- | --- |
| Warehouse | 5 h | 7 h | Release |
| Truck | 4 h | 3 h | Release (exactly one quarter is not "less than") |
| Airport | 2 h | 1 h | Hold |
| Clinic | 2 h | −1 h | Reject |

### Excursions and custody

High limit 8 °C. Readings as (hour, °C):

    (0, 5) (3, 4.6) (6, 5.2) (8, 5.5) (8.33, 8) (9, 12) (9.6, 13) (10.2, 11) (10.67, 8)
    (11.5, 5.5) (14, 5) (17.5, 5.4) (17.8, 8) (18.15, 10) (18.5, 8) (19, 5.5) (24, 5)

Legs: Carrier A from hour 0 to 8, airport handover from 8 to 12, Carrier B from 12 to 24.

| Leg | Expected warm minutes |
| --- | --- |
| Carrier A | 0 |
| Airport handover | 140 |
| Carrier B | 42 |
| Total | 182 |

Peaks: 13 °C in the first excursion, 10 °C in the second.

### Mean kinetic temperature

Readings every 10 minutes over 24 hours (144 readings), default ΔH:

| Record | Expected MKT |
| --- | --- |
| 5 °C throughout | 5.00 °C |
| 20 hours at 5 °C, then 4 hours at 25 °C | 12.88 °C |
| 130 readings at 5 °C and 14 readings at 13 °C | 6.21 °C |

### Edge cases to cover

- The same file applied twice changes the tab once.
- Two files that overlap by one hour count that hour once.
- A file with a 2-hour hole in 10-minute data gives Hold by the data-gap rule.
- A freeze-sensitive product with one reading at −1 °C gives Reject by the freeze rule, even with a full budget.
- A file in Fahrenheit is rejected with a message, not converted silently.
- An excursion that starts before the first reading or ends after the last is measured only over the recorded period and flagged as open-ended.
