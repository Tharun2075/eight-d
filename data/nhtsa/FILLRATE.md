# D2 draft fill rate on real public NHTSA complaints (n=50), 2026-12-18
Every number below is from results.csv via stats.py (output saved in stats.txt), except the seed contrast (seedcheck.txt).
Data: NHTSA complaints received in 2026 (SOURCE.txt; pool 77,483 complaints), 50 drawn with random.Random(20261218), no hand-picking (SAMPLE-META.txt).
Parser: the shipped draft5W2H from [src/lib/eightd.js](../../src/lib/eightd.js), imported unchanged (sha256 in SOURCE.txt).

## Result: a limit, not a headline
| mode | what the parser gets | mean filled | median | spread |
|---|---|---|---|---|
| text | the complaint text only (as the description) | 0.66 of 7 | 1 | 0 fields: 19, 1 field: 29, 2 fields: 2 |
| jira | same text in a new work item, summary = NHTSA's "MAKE MODEL YEAR: COMPONENT", created 2026-12-18 | 2.66 of 7 | 3 | 2: 19, 3: 29, 4: 2 |

The jira mode adds exactly What (from the summary, 50/50) and When (the work item's creation date, 50/50). That "When" is the day the item was made, not the day of the failure, so the honest parser number is the text mode: 0.66 of 7.

Per field, text mode (jira mode in brackets when different):
- What: 0/50 (50/50 from the summary)
- Where found: 0/50
- When found: 0/50 (50/50 from the creation date)
- Who detected: 2/50
- Why it matters: 30/50
- How detected: 1/50
- How many: 0/50

Weakest fields: Where found and How many, 0/50 in both modes (What and When also 0/50 from the text itself).

Fill is not the same as right. 17 of the 30 "Why it matters" lines were picked only by the words recall, warranty, held or scrap, not by safety, risk or impact (stats.py, mechanical proxy). Many of those 17 are about warranty or paperwork, not about why the defect matters, for example ODINO 11749408: "I even purchase extended warranty, because of the high mileage it had 77,000 miles".

Why so low: the parser is built for plant quality complaints with labelled lines ("Where found: ...", "How many: ...") and part/lot/line numbers. NHTSA complaints are free-text driver stories with no labels, no part counts and no lot numbers. For contrast only: on the app's own 10 synthetic demo complaints (labelled, written for it) the same parser fills 6 of 7 on every case (seedcheck.txt).

What holds up: on every one of the 50 the missing fields came back as "unknown - please fill in" and are listed by name; the parser had nothing else to copy, so it wrote "unknown" instead of a guess. The wrong fills it does make are copied sentences from the text, which a person sees before pressing Approve.

## 3 honest misses (quoted from results-values.jsonl and sample50.jsonl)
1. ODINO 11710019, Why it matters = "There is no evidence of impact damage, road debris, or external chemical exposure". The word "impact" picked a sentence that says the opposite of an impact.
2. ODINO 11771895, Who detected = "10/18/2026  The vehicle is available for inspection". The "from ... inspection" pattern read the text "...15 days from 10/18/2026 The vehicle is available for inspection" as the detector. When found stays unknown although the text has a date: the parser has no free-text date pattern at all (When 0/50).
3. ODINO 11762530 (text: "With 2100 miles on the Hyundai Palasade ... we were driving on a well established dirt and gravel road when we experienced a loud pop or bang ... The tire went flat"). Where (a dirt and gravel road), How detected (tyre pressure warning light) and the mileage all stay unknown: the patterns want "found at", "lot/line" ids, "during ... inspection" and counts of "parts/pcs/units". The only fill, Who = "Customer", comes from the phrase "a negative customer experience" near the end of the text, not from someone who detected the defect.

## Re-run
The 47 MB NHTSA zip is not in the repo. From the repo root (after `npm install`):
`cd data/nhtsa && mkdir -p raw && curl -o raw/COMPLAINTS_RECEIVED_2025-2026.zip https://static.nhtsa.gov/odi/ffdd/cmpl/COMPLAINTS_RECEIVED_2025-2026.zip && python3 -I sample.py raw/COMPLAINTS_RECEIVED_2025-2026.zip && node run.mjs && python3 -I stats.py && node seedcheck.mjs`
NHTSA republishes the file daily, so a new download can give a different 2026 pool and sample (SOURCE.txt has the sha256 of the copy used here). To re-check only the parser on the exact 50 used here, skip the download and sample steps: `cd data/nhtsa && node run.mjs && python3 -I stats.py`.
