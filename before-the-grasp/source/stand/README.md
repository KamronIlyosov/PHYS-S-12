# When does the cylinder start to tip?

**Proposed stand comparison · 144 positions · no physical trials recorded.** [The CSV](stand-comparison.csv) pairs blank observation fields with model predictions for the published DJI Mavic 2 Pro hover condition. Actual stand geometry, flow and object properties remain unconfirmed.

At 385 mm, the model predicts tip onset straight ahead and stays below threshold at 5°. Those centers are just 33.6 mm apart. Test each position separately. The model predicts the first loss of static equilibrium. It cannot tell whether the object falls over, where it lands or whether a gripper succeeds.

| Radius | Below threshold | Tip onset | Unresolved |
|---|---:|---:|---:|
| 330 mm | 54 | 8 | 10 |
| 385 mm | 60 | 6 | 6 |
| Total | 114 | 14 | 16 |

## A proposed test

1. **Check the setup.** Log rotor layout, height, operating point, floor, object dimensions, mass and friction under a setup ID. The 915 g reference quadcopter has 110 mm rotor radii and a nominal rotor height of 176 mm. A different stand or single rotor needs its own flow map. Matching thrust alone cannot establish local flow.
2. **Check the air.** The origin lies below the geometric center of the rotors. Zero degrees points forward along +x. Bearings increase counterclockwise toward +y on the plot. Without the cylinder, measure mean signed radial velocity 44 mm above each mark. Outward is positive. Compare its positive part with the CSV interval.
3. **Check the object.** Randomize positions and assign a run ID to each repeat. Fix the gradual load ramp, exposure, camera scale and detection threshold beforehand. Reset the cylinder for each trial. Hide columns N onward when reviewing video. Record the first event as `tip` (base pivots about one edge), `slide` (base translates first), `lift`, `still` or `unclear`. Log the event frame, video reference and deviations. Leave untested fields empty.
4. **Report disagreements.** Cross-tabulate predictions and observations, grouping repeats by position. Keep unresolved predictions, unclear footage and untested positions separate. Count observed motion below threshold. Check whether local airspeed also disagreed.

## Check a filled copy offline

Save [check_stand.py](check_stand.py) next to a filled copy named `trials.csv`. Use Python 3.9 or newer. Edit only columns F–M. Duplicate a position for each repeat and give each trial a distinct run ID. Keep one row per untested position.

```sh
python3 check_stand.py trials.csv
python3 check_stand.py trials.csv --matched-setup rig01
```

The first command checks the frozen fields and inventories observations. The second scores only the setup ID you confirm matches the reference. Replace `rig01` with that ID. The script cannot verify the hardware. Measured mass must equal 15 g unless you specify a tolerance agreed in advance with `--mass-tolerance-g`.

A blank event means no recorded outcome. Unresolved predictions and unclear events stay in the table and out of agreement counts. A slide or lift counts as motion, never as a tip. Trial counts include repeats. Each position counts once in the grouped check, and all clear repeats must agree to count as a match. Airspeed is checked separately.

## How to read the predictions

Assume a centered, upright 15 g cylinder, 40 mm across and 88 mm tall, resting on a pad with μs = 0.80. Approximate horizontal drag as D = ½ρ Cd A U², with ρ = 1.20 kg/m³, Cd = 1 and area A = 0.00352 m². Use the outward part U of the time-mean radial velocity at the center. Assume zero lift and g = 9.81 m/s².

- **Tip limit** equals (D/g) × (44 mm load height / 20 mm support radius). A 15 g object reaches it at 5.63 m/s.
- **Slip limit** equals D/(μs g). Sliding alone would require 7.47 m/s. Tipping comes first under gradually increasing load.

The CSV gives both critical masses in grams. **Tip onset** means the lower tip limit exceeds 15 g. **Below threshold** means both upper limits fall below 15 g. **Unresolved** covers five positions whose band spans the tip threshold and eleven without an exact legend color.

## Reading the source

Use only the nearest center pixel in Figure 20b (743 × 735), without shifts or a footprint. For radius r in mm and angle θ, round (413 + 74r cos θ / 110, 328.5 − 74r sin θ / 110) to ten decimals, then to the nearest integer with ties to even. Pixel indices start at zero in the upper left.

Match the legend colors in order. Code 0 gives an outward fraction of 0–0.5. Codes i = 1…9 span (i + 4)/10 through (i + 5)/10. Code 10 starts at 1.4 with no finite upper bound, so maximum fields stay blank. Code −1 marks an unreadable center. Multiply by 4.9 m/s to get U. Classification uses unrounded limits. Displayed ranges reflect legend bands only. Small shifts near color boundaries may change a reading. Gusts, other velocity components, variation across the object and feedback from the object remain unmodeled. Nearby positions share one measured flow field.

Adapted from C. Christian Wolf, Daniel Schanz, Clemens Schwarz, Alexander Heintz, Johannes Bosbach, Tobias Strübing and Andreas Schröder (2024), [*Volumetric wake investigation of a free-flying quadcopter using Shake-The-Box Lagrangian particle tracking*](https://doi.org/10.1007/s00348-024-03880-3), Table 1 and [Figure 20b](https://elib.dlr.de/223206/1/ELIB-Eintrag-2024-WolfCh-223206-PaperPublished.pdf#page=13), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The digitization, location choices, force calculations and proposed test are additions to the published measurements.
