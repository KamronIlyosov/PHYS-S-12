# Sparse measurements and the gripper decision

This retrospective test uses [Wolf et al. (2024), Fig. 20](https://link.springer.com/article/10.1007/s00348-024-03880-3/figures/20), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Digitization converts the legend to 11 ordered categories. Panel b measures mean radial flow at 44 mm above the floor. Only this panel drives decisions. Panel a uses a different hover height and a measurement plane 88 mm above the floor. It provides a separate reconstruction check. Both figures were already known when planning the study.

## Reproduction

Use Python 3.10 or later with NumPy, Pillow and pypdf. Generate `field.npz` with `field.py` first. Run these commands in the research directory.

```sh
python ml.py sample
python ml.py predict
python ml.py score
python ml_qa.py
```

Running `python ml.py` performs the first three steps. The prediction step reads only `ml_samples.csv` for airflow observations. It uses the field geometry and physics functions. It writes choices to `ml_recommendations.csv` and hashes the inputs and predictions in `ml_freeze.json`. Scoring verifies these hashes before reading the full map. The hashes detect file changes within a run. They do not establish prospective validation.

## Measurement budget

Each phase shifts a uniform 12-, 24- or 48-ray grid by 0, ¼, ½ or ¾ of a spacing. Each ray samples nine radii from 330 to 418 mm. Off-palette samples have code −1 and are omitted during fitting. Any required footprint containing a **known** missing sample is excluded. Other gaps remain hidden until scoring.

Each radius gets its own angular fit. The mean model ignores bearing. Nearest uses circular distance and resolves ties toward the smaller sampled angle. Linear connects observations around the circle. The fourfold model fits a constant and sine and cosine at harmonic four. Ridge regression fits all harmonics through a chosen order and leaves the constant unpenalized.

Four folds withhold consecutive 90° sectors. Ridge chooses one order and penalty per panel, budget and phase using pooled absolute ordinal error on available withheld samples. Orders 2, 4, 6, 8 and 10 must be below half the valid training sample count on every ring in every fold. Penalties are 0.1, 1 and 10. Ties prefer lower order, then smaller penalty. Scores are clipped to 0–10. The stress allowance is the largest absolute held-out residual rounded upward across all rings and sectors after tuning. This deliberately severe test has no statistical coverage guarantee.

## Decisions and limitations

Predictions interpolate between rings at cell centers across the 5 mm error disk and five map registrations. The score is the maximum predicted band, rounded to nearest with half ties upward. The stress test adds the allowance and caps at band 10. Both sparse and exhaustive policies search 504 poses at 341–407 mm. Both exclude edge rings to avoid extrapolation. Ties favor lower band, then smaller angle.

`ml_reconstruction.csv` reports errors on available grid bearings outside each sampling grid. `ml_decisions.csv` separates clear violations, unresolved cases, refusals and full-map passes. `ml.json` averages reconstruction errors equally over phases. Each decision row there covers 28 scenarios, four offsets times seven masses. Added reach is averaged only over verified passes. Missed opportunities include refusals and unverified choices when a passing alternative exists.

With 48 rays and no allowance, linear interpolation verified all 28 decisions using only two distinct poses. Ridge made 27 unresolved choices at one pose, 341 mm and 235°, where 13 of 104 required cells had no exact palette match. This result is sensitive to image boundaries, repeated choices and tie-breaking. The held-out sectors are much wider than typical sampling gaps. The test compares choices on one digitized hover map. It cannot establish general aircraft performance or physical pickup reliability.

The QA script reruns prediction with no full map, checks rejection of altered files, independently refits curves and reconstructs padded and unpadded decisions, then checks the full-map geometry and scores.
