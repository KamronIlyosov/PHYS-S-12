# Does reading the contour edges differently change the result?

After running `ml.py`, run `python edge_check.py wolf.pdf` in the research directory. Omit the PDF argument to fetch the hash-checked [Wolf et al. source, Fig. 20b](https://elib.dlr.de/223206/1/ELIB-Eintrag-2024-WolfCh-223206-PaperPublished.pdf#page=13). The script verifies the frozen recommendations, reproduces each original score, prints the grouped counts and writes `edge_check.csv`. No model is refitted and no position is reselected.

The primary rule requires exact legend colors. For a separate sensitivity check, consider an unmatched pixel only if its 3 × 3 neighborhood has exactly two adjacent legend bands. If the pixel lies within two RGB levels per channel of the closest linear blend of those colors, retain both bands as an interval. This uses only original neighbors. The rule can identify colors consistent with smoothing at a boundary, but it cannot establish the true measurement there.

## 48 directions with no extra allowance

| Method | Distinct positions | Strict passes / 28 | Edge-bracketed passes / 28 |
|---|---:|---:|---:|
| Nearest neighbor | 2 | 28 | 28 |
| Linear interpolation | 2 | 28 | 28 |
| Ridge regression | 2 | 1 | 25 |

Nearest and linear each chose 341 mm at 240° on 21 occasions and 341 mm at 295° on seven. Ridge chose 341 mm at 235° on 27 occasions. Of 104 distinct cells checked around that position, 13 missed the exact palette. All 13 met the alternative edge rule. This resolves 24 choices as passes. Three 5 g cases remain uncertain. These related decisions reuse one digitized map and do not measure pickup success.

## How to count

Group the CSV by `rays`, `method` and `stress` (0 for no allowance, 1 for the holdout allowance). Each group covers four sampling rotations and seven masses. Count each outcome in `strict` and `bracketed` separately. Count unique reach and bearing pairs only among recommendations. In the printed summary P, F, U and A mean pass, failure of robustness, unresolved and abstention, respectively. Blank cell counts indicate abstention. An unresolved cell prevents a pass, but an observed violation can still rule out a placement.

Across 840 rows, 208 passes, 62 failures and 322 abstentions stayed unchanged. Of 248 unresolved decisions, 203 became passes and 45 remained unresolved. This sensitivity check changes the interpretation of image colors only. The primary results retain the strict rule.
