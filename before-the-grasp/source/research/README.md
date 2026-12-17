# Before the grasp

**Can a drone reach a light parcel from closer in by putting its gripper off to one side?**

In one published hover map, an upright **15 g cylinder at 330 mm and 30°** passes a static check for sliding and tipping. Every forward position from 330 to 418 mm fails the same check at all nine tested combinations of friction and drag. The result depends on how much of the airflow map we sample. When we include a region the size of the cylinder’s base, gaps in the figure leave the 330 mm placement unresolved.

Wolf and colleagues measured airflow. This analysis models the parcel’s response. There were no new flights, force measurements on parcels or pickup trials.

Open [replicate.ipynb](replicate.ipynb) in Jupyter with the research files together. Run all cells to audit a limiting pixel, recompute the search and compare sparse choices. The chart is embedded. Install Matplotlib to redraw it. The [change log](CHANGELOG.md) traces the design choices and follow-up checks.

## Read the four controls

The positions below use the same object, hover condition, 5 mm placement tolerance and five possible registrations of the published image. A bearing of 0° points forward. Reach is the horizontal distance from the center of the rotor layout to the pickup point. It does not specify a physical arm length or mounting path.

| Reach | Bearing | Threshold mass at nominal coefficients | 15 g verdict |
|---|---|---|---|
| 330 mm | 0° | At least 33.77 g, upper limit unknown | Fail |
| 330 mm | 30° | 4.31–6.20 g | Pass |
| 374 mm | 0° | 29.12–33.77 g | Fail |
| 374 mm | 30° | 4.31–6.20 g | Pass |

At 374 mm, changing the bearing moves the object away from a region of strong outward flow. Keeping the new angle and shortening the reach by 44 mm leaves it in the same velocity band. The 44 mm difference applies only to these two example reaches. No forward reach passes for 15 g within the search grid, so the saving relative to the shortest passing forward design is undefined.

The four sites were known before the sweep. The 15 g example was selected afterward from masses of 5, 10, 15, 20, 30, 40 and 60 g because it was the only one with this contrast across the full coefficient grid. See [the four controls](physics_controls.csv) and [every coefficient comparison](physics_comparison.csv).

## Reproduce the analysis

Use a writable copy of this directory. Each script regenerates its own result files. The tested environment used CPython 3.12.16 and the versions in [requirements.txt](requirements.txt). In a macOS or Linux shell, run the following commands here.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python field.py
python field_sensitivity.py
python physics.py
python physics_qa.py
python ml.py sample
python ml.py predict
python ml.py score
python ml_qa.py
```

The two field scripts use a local `wolf.pdf` if present. Otherwise each fetches the [DLR paper](https://elib.dlr.de/223206/1/ELIB-Eintrag-2024-WolfCh-223206-PaperPublished.pdf#page=13). Both also accept a local PDF path as their first argument. They check the exact file against the SHA-256 digest in [field_meta.json](field_meta.json). A mismatch requires checking the figures and calibration against the new edition.

For an offline rerun with dependencies installed, start at `python physics.py` using the supplied `field.json` and `field.npz`. The six analytical tests alone need only Python and run with `python physics.py --test`. Keep Python assertions enabled for the field and learning checks. The shortcut `python ml.py` runs all three learning stages.

## How the decision works

**Airflow.** [Figure 20b](https://link.springer.com/article/10.1007/s00348-024-03880-3#Fig20) shows a 915 g quadcopter hovering with its reference rotor plane 176 mm above the floor. The measurement plane is at 44 mm. Each color gives a range for the mean radial velocity divided by the reference speed of 4.9 m/s. We keep only the outward component. The lowest band spans 0–0.5 after clipping inward flow to zero. The highest starts at 1.4 with no upper limit. Colors outside the exact legend remain unknown.

**Object.** The assumed cylinder is 40 mm across and 88 mm tall. We use its projected area of 0.00352 m² and apply a steady horizontal load halfway up. For each velocity endpoint, compute the following in SI units.

```text
U = 4.9 × outward normalized speed
D = 0.5 × air density × drag coefficient × projected area × U²
N = mass × gravity − centered upward force
threshold mass = [centered upward force + max(D / friction, D × 0.044 / 0.020)] / gravity
```

Contact requires positive normal force N. The first term inside the maximum checks sliding. The second checks the overturning moment about the rim. Sliding governs for all tested friction coefficients because each is below 20/44. The default assumes air density 1.20 kg/m³, gravity 9.81 m/s², static friction coefficient 0.30, drag coefficient 1.0 and zero upward force.

**Uncertainty.** For each position, take the largest lower and upper thresholds over all image cells touched by the error disk. Repeat at the nominal origin and four shifts of two pixels along the axes. A pass needs complete coverage, a mass above the largest upper limit and room inside the gripper. One known lower limit above the parcel mass refutes a pass, even with gaps elsewhere. A clear geometry miss also fails. Equality and remaining ambiguities are unresolved. These bounds describe the selected scenarios and color bands. They have no statistical confidence level.

**Geometry.** A 64 mm opening leaves 12 mm of radial clearance. A mounting error of angle δ adds up to `2 × reach × sin(|δ| / 2)` to the placement error. With 5 mm of placement error and 2° of mounting error, every tested reach exceeds that clearance. This check moves the jaws relative to the target while leaving the airflow map fixed.

## What changes the result?

- **Bearing and reach.** The search covers nine radii in 11 mm steps and 72 bearings in 5° steps. It minimizes passing reach, then the upper mass threshold, then the bearing. At 15 g, 221 positions pass, 133 fail and 294 remain unresolved. At the shortest tested reach, 240° and 295° tie for the greatest margin. The 30° example is another passing choice. A fixed 45° design first passes at 341 mm.
- **Friction and drag.** Crossing friction values of 0.20, 0.30 and 0.40 with drag coefficients of 0.7, 1.0 and 1.3 gives a largest upper mass limit of 12.096 g at 330 mm and 30°. The smallest known lower limit across all forward candidates is 15.288 g. The 15 g example clears the second boundary by only about 0.29 g. A hypothetical centered upward force of about 0.0285 N would erase the angled design’s margin at the most adverse coefficient pair.
- **Coverage.** Expanding the 5 mm disk by the 20 mm base radius reduces fully covered positions from 251 to 35 of 648. The shortest confirmed 15 g choice changes to 363 mm at 295°. A separate sensitivity check bounds likely blended contour pixels by adjacent colors. Under that assumption, the 330 mm choice at 30° passes again. This dependence on image processing matters. The expanded disk checks nearby speeds without integrating pressure over the object.

## Can a sparse map recover the decision?

The replay samples 12, 24 or 48 directions at four offsets. To avoid extrapolation, every method and the full-map comparison use the same 504 positions at 341–407 mm. The prediction stage records and hashes recommendations before scoring against the full digitized map.

At 48 directions without an extra error allowance, nearest-bearing lookup and circular linear interpolation each produced 28 confirmed choices in 28 scenarios. Linear interpolation used just two distinct positions. Ridge regression produced one confirmed choice and 27 unresolved choices. All 27 fell at the same position, where 13 of 104 required cells had no exact color match. Four offsets and seven masses recycle one map. They cannot establish performance across aircraft. [The learning notes](ml_notes.md) explain held-out sectors, tuning, refusals and the separate 88 mm measurement plane.

## File guide

| Files | What to check |
|---|---|
| [field_audit.csv](field_audit.csv), [field_cases.csv](field_cases.csv), [field_meta.json](field_meta.json) | Twelve coordinate checks, coverage, limiting pixels and legend calibration |
| [field.json](field.json), `field.npz`, [field_sensitivity.json](field_sensitivity.json) | Candidate neighborhoods, masked rasters and alternate contour treatment |
| [physics_bands.csv](physics_bands.csv), [physics_candidates.csv](physics_candidates.csv), [physics_geometry.csv](physics_geometry.csv) | Speed and mass bounds, individual outcomes and alignment |
| [physics_search.csv](physics_search.csv), [physics.json](physics.json) | All 6,804 policy rows and the compact summary. The separate QA script rechecks each row using force and moment inequalities |
| [ml_samples.csv](ml_samples.csv), [ml_tuning.csv](ml_tuning.csv), `ml_fitted.npy` | Sparse inputs, tuning scores and fitted bands |
| [ml_recommendations.csv](ml_recommendations.csv), [ml_freeze.json](ml_freeze.json), [ml_decisions.csv](ml_decisions.csv) | Frozen choices, checksums and scored decisions |
| [ml_reconstruction.csv](ml_reconstruction.csv), [ml.json](ml.json) | Reconstruction errors and decision summaries |

The key `5-0` means 5 mm of center error and zero added footprint radius. `nominal` uses the unshifted figure and `cases` includes all five registrations. A blank upper limit or JSON `null` means no finite bound is available. A blank choice means no candidate passed. The output label `unknown` means unresolved.

## Scope and credit

The source figure represents an already measured aircraft without the proposed hardware. A real arm and parcel could change its wake and trim. Mean radial speed omits tangential flow, gusts and vertical forces. Squaring the mean also loses the effect of velocity fluctuations. The study does not predict travel after sliding, mechanical clearance along the arm, flight stability or actual pickup success.

C. Christian Wolf, Daniel Schanz, Clemens Schwarz, Alexander Heintz, Johannes Bosbach, Tobias Strübing and Andreas Schröder, [*Volumetric wake investigation of a free-flying quadcopter using Shake-The-Box Lagrangian particle tracking*](https://doi.org/10.1007/s00348-024-03880-3), *Experiments in Fluids* **65**, 152 (2024), Table 1 and Figure 20. The source and the adapted figure data are available under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Adaptations include digitization, masking, coordinate conversion, neighborhood aggregation and derived threshold calculations. The original authors reported the directional outwash pattern. They did not evaluate these proposed gripper positions.

The project builds on a student’s question about rotor airflow and friction during pickup. OpenAI Codex agents helped design the computational extension, wrote and ran the analysis scripts and tests, and prepared this documentation. The calculations use the published measurements above. No review by the original researchers or a student mentor is implied.

### Additional check on contour edges

After scoring, run `python edge_check.py` or `python edge_check.py wolf.pdf` to reproduce the effect of the alternative edge treatment on all 840 choices. See [the comparison](edge_check.md) and [the 840 decisions](edge_check.csv). The alternative edge rule changes only the scoring of the frozen recommendations in that comparison. The primary placement search always uses exact colors.
