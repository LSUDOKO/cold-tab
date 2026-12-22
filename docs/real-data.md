# Cold Tab on real vaccine-carrier recordings

We ran the app's own parser, rules and stress test on temperature files recorded in Nepal between 2018 and 2019. The files broke our parser first. This page gives the results as they came out.

**Source.** Sibole, Diesburg and Kumar (PATH; BP Koirala Institute of Health Sciences), *Long-range freeze-preventive vaccine carriers in Nepal: thermal data*, 2021, [doi:10.17632/j277dvs69g.1](https://doi.org/10.17632/j277dvs69g.1), licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The files are not copied here; we cut them into windows and calculated the figures below. PATH and the institute did not take part in this work and do not endorse it.

## What the files made us fix

| 526 CSV files | Before | After |
| --- | --- | --- |
| Read by the parser as given | 0 | 287 |
| Of those, also within the app's limit of 5,000 readings | 0 | 224 |
| Not read as given: no header row, so no stated unit | 526 (302 of them had a header we failed to recognise) | 224 |
| Of those, assessed by the app once a person confirms °C | 0 | 129 |
| Refused: day and month order not proven | not reached | 9 |
| Refused: a reading such as "> 85.0" from a faulty sensor | not reached | 6 |

- The degree sign in 302 files is stored in an older text encoding, so the header was not recognised. The same fault let a Fahrenheit file in that encoding be read as Celsius. It is now refused.
- Dates such as 5/13/2018 2:31 PM are now read, but only when a number above 12 proves the order. Otherwise the file is still refused.
- A file without a header is no longer a dead end. A person who knows the unit can confirm °C on the ticket, with a reason, and must then sign the decision. Of the 224 files, 129 can be assessed this way. Another 87 have more than 5,000 readings, and 8 have a missing or out-of-scale reading, so they are still refused.
- No file is over the app's 1 MB limit. Of the 503 files the study could use, 150 have more than 5,000 readings, so the app would ask for shorter files. The limit is unchanged.

## Method

- **Which loggers.** The study folder and the code in each file name say what a logger measured, as set out in the dataset's coding lists: 164 files from inside freeze-preventive carriers, 115 from inside standard carriers, 164 from the air outside and 67 from freezers. We left out 16 files: names with no clear code, a code (LF) the lists do not define, and two that contradict the list. Only loggers inside carriers are judged. As a separate check, 262 of the inside files also give a serial number: 251 match the list for that place, 10 serials are not in the list and 1 is listed for another place.
- **Files without a header.** The script adds one to the 224 files, in °C. Where such a file overlaps one with a header from the same place, all 79,771 shared times agree within 0.1 °C. No Phase 2 file has a header, so for Phase 2 the unit rests on the identical format and on plausible room temperatures.
- **One window per use.** A month of recording is mostly an empty carrier at room temperature. A use starts when the inside is at least 5 °C colder than the logger outside, and falls at least 5 °C below its own temperature an hour before that. We found 678 uses in 183 recordings after removing overlapping exports. The authors' own counts, made with logbooks we do not have, add up to 730.
- **Main window.** Eight hours from the first reading at or below 8 °C. The [authors' paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC8867128/) works out at about 4.5 to 7 hours of readings per cool-down. The two other windows below were also fixed before we saw any result.
- **Limits.** The bundled sample vaccine: 2 to 8 °C, 12 hours of warm time, 4 hours for one excursion, never above 25 °C or below 0 °C. These are invented sample limits, not a real product's. Each window starts with nothing on the tab.

## Results

| | Main: 8 h from cold | 24 h from cold | 24 h with cool-down |
| --- | --- | --- | --- |
| Windows | 461 | 388 | 523 |
| Release | 239 | 175 | 146 |
| Hold | 116 | 16 | 31 |
| Reject | 106 | 197 | 346 |
| Changed by an error within ±0.5 °C | 32 of 461 (7%) | 22 of 388 (6%) | 30 of 523 (6%) |
| The same, among releases | 14 of 239 (6%) | 12 of 175 (7%) | 16 of 146 (11%) |
| Every warm excursion passes alone, but no release | 32 of 461 | 0 of 388 | 5 of 523 |

**Rules behind the main result.** Release: 239 within budget. Hold: 86 for one long excursion, 30 for a high mean kinetic temperature. Reject: 99 above 25 °C, 7 below 0 °C. These count the first rule that matched. In all, 13 windows went below 0 °C; 6 of them were already rejected for heat.

**By carrier, main window.** Freeze-preventive: 135 release, 90 hold, 3 reject (228). Standard: 104 release, 26 hold, 103 reject (233). All 13 windows below 0 °C are in standard carriers. Of the 14 releases a small error would change, 7 would become a reject for freezing and 7 a hold for warmth.

**One window cannot test the running tab.** An 8-hour window holds at most 480 warm minutes and starts from an empty tab, so the budget rules, which need more than 540, cannot fire there. In the 32 windows where every excursion passes alone, the mean kinetic temperature (30) or freezing (2) decided. In the 24-hour windows the budget did decide 74 and 116 rejects, but each of those also had an excursion that failed on its own.

**Then we followed each carrier from trip to trip.** WHO says an unopened vial with a heat indicator may go out on outreach any number of times until the indicator shows the discard point ([WHO/V&B/02.35](https://iris.who.int/server/api/core/bitstreams/b7b5239d-0059-4a7b-a53b-e2ad0cbcbde3/content), question 3.6), so warm time does add up over trips. The temperatures and their order here are real. **That one batch went along each time is our assumption**, because the dataset does not say what was inside. A batch travels until a verdict other than release stops it; the next trip then starts a new batch. The method was written down before we saw a result.

| | Main: 8 h from cold | 24 h from cold | 24 h with cool-down |
| --- | --- | --- | --- |
| Trips, assumed batches | 461, 296 | 388, 274 | 523, 423 |
| Stopped by the trip itself | 222 | 213 | 377 |
| **Stopped only by earlier trips** | **0** | **0** | **3** |

In those 3 cases the trip alone would have been released, and the running tab said hold on the fourth, fourth and fifth trip. So the rule can matter on real temperatures, but here it did so rarely, and not at all in the main window. A single bad trip was by far the more common reason to stop. The heat indicator on a vial is also a running record; Cold Tab adds the files, the reasons and the signature.

**With the limits on real labels.** Our sample limits include an invented rule: hold after 4 hours in one excursion. The US labels of three vaccines have no such rule. They limit the *total* time between 8 and 25 °C over every excursion: [Gardasil 9](https://www.merck.com/product/usa/pi_circulars/g/gardasil_9/gardasil_9_pi.pdf) 72 hours, [Prevnar 20](https://www.pfizermedical.com/prevnar-20/storage-handling) 96 hours, [Comirnaty prefilled syringes](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=48c86164-de07-4041-b9dc-f2b5744714e5) 12 hours. So we followed the same trips again with those limits. We added this after seeing the results above; the products, windows and rules were [committed](https://github.com/LSUDOKO/cold-tab/pull/46/commits) before this part was run, and every result is shown.

Batches stopped **only by earlier trips**, out of all assumed batches. In brackets: those over the label's own limit. The rest were held for review because less than a quarter of the limit was left, which is Cold Tab's policy and not the label's.

| Limits used | Main: 8 h from cold | 24 h from cold | 24 h with cool-down |
| --- | --- | --- | --- |
| Comirnaty prefilled syringe, 12 h in total | **37 of 236** (22) | 1 of 267 (1) | 9 of 410 (3) |
| Gardasil 9, 72 h in total | 1 of 204 (0) | 15 of 214 (0) | 22 of 327 (2) |
| Prevnar 20, 96 h in total | 0 of 204 (0) | 9 of 209 (0) | 16 of 320 (0) |
| Our invented sample limits | 0 of 296 (0) | 0 of 274 (0) | 3 of 423 (0) |

The count matters most when the limit is short compared with a trip. With 12 hours in total and 8-hour trips, 26 of the 37 batches were stopped on their second trip: each trip was allowed, the two together were not. With 72 or 96 hours it takes three trips or more. The carriers did not hold these products; this shows what the labels' limits do on real temperatures, not what happened to any vaccine.

**Speed.** The five largest files (8,031 readings, about 305 KB) each took under 0.2 s to parse, 0.01 s to judge and 0.6 s to stress test, on one busy laptop. A 24-hour window is far smaller.

## What this does not show

- How often one batch really makes several trips. The order of the trips is real; one batch on all of them is our assumption.
- Nothing about whether any vaccine was good or bad. The recommendations have no outcome to be compared with.
- When vaccine was inside. The logbooks are not in the dataset. Many rejects are probably carriers opened and emptied after a session, more so in the 24-hour windows. Do not read them as vaccine loss.
- A fair test of the carriers. They are specified for 0 to 10 °C, and we applied 2 to 8 °C. In Phase 1 (381 of the 461 main windows) they held dummy vaccine; only Phase 2 (80) carried real vaccine.
- Uses that never got cold. 210 of 678 never reached 8 °C (185 of 413 freeze-preventive, 25 of 265 standard) and are missing from the two windows that start from cold, which flatters those results. The last column includes them.
- Independent samples. The same 24 health posts appear many times, and 13 inside-carrier files were unreadable, 9 of them because of missing or out-of-scale readings.
- How far these loggers were really off. The ±0.5 °C is the WHO requirement for such loggers, applied as one constant error.

## Repeat it

Download and unzip the dataset, then run `node scripts/real-data.mjs <folder>` with Node 24. It needs no network and takes about a minute. The full output, with every rule count and the files left out, is in [17-real-vaccine-carriers.json](proof/output/17-real-vaccine-carriers.json). Only the timings change between runs.
