# Before the grasp

[Watch the 13-second research preview](https://kamronilyosov.github.io/PHYS-S-12/before-the-grasp/?demo=1) · [Stand protocol](source/stand/README.md) · [Comparison table](source/stand/stand-comparison.csv)

Can a drone's own airflow knock over the object it's trying to pick up? The preview compares two nearby hover positions. The drone moves around an upright 15 g cylinder at a fixed horizontal radius of 385 mm. The cylinder starts 5° off the drone's forward axis in the final comparison. A 33.6 mm move puts it straight ahead.

| Cylinder bearing | Mean outward speed at the center | Estimated drag | Model prediction |
|---|---:|---:|---|
| 5° | 4.90–5.39 m/s | 50.7–61.4 mN | Stays upright |
| 0° | 6.37–6.86 m/s | 85.7–99.4 mN | Starts to tip |

For this particular cylinder and pad, gravity resists tipping up to a horizontal load of **66.9 mN** at mid-height. Static friction allows 117.7 mN before sliding. The modeled tipping speed is about 5.63 m/s. The two positions straddle that threshold. Five degrees is the comparison spacing. The angle at which a real object starts moving remains unmeasured.

## Explore the results

The [research page](https://kamronilyosov.github.io/PHYS-S-12/before-the-grasp/#airflow) follows the tipping example with the [placement search](source/research/README.md), [error analysis](source/research/field_sensitivity.json), [sparse reconstruction](source/research/ml_notes.md) and [contour sensitivity test](source/research/edge_check.md). Start with [replicate.ipynb](source/research/replicate.ipynb) for a worked example.

The two setups use the same mass and cylinder dimensions. Only the film and stand worksheet assume the high-grip pad and a point reading. The 648-position search allows 5 mm of error, checks five image registrations and uses a static friction coefficient of 0.30 by default. This gives a lower force limit for sliding than for tipping. A passing result is a candidate for further testing. It does not establish successful pickup.

### Reproduce the figures

From the source directory, install the [research dependencies](source/research/requirements.txt). Use Python 3.12 and the included CSV and NumPy files to redraw the five SVG figures or check them against the supplied versions.

```sh
python -B figures.py
python -B figures.py --check
```

The plots use the masked array in field.npz, the per-position results in physics_candidates.csv and the original blank stand worksheet. Use a separate copy for any observations. The map shows the published velocity bands on a circular crop. The aircraft symbols are schematic and the placement rings are spaced for legibility. The force bars show band limits. They do not estimate statistical confidence.

## What the film shows

The page plays a precomputed simulation. The source data are a published hover map for a 915 g quadcopter, 176 mm rotor height and 44 mm measurement height. [The flight code](source/preview/flight.js) checks 12 nominal center samples from 55° down to 0°. It takes the first tipping prediction into [a two-dimensional rigid-body calculation](source/preview/tip.js). The last move is shown in close-up. The fall is slowed by a factor of six.

The 40 mm wide, 88 mm tall cylinder is modeled as uniform and rigid. The pad is an assumed high-grip surface with static and kinetic friction coefficients of 0.80 and 0.60. At a static coefficient of 0.30 the same model predicts sliding first. The preview uses the midpoint of the final velocity band and a constant, uniform horizontal flow during the fall. Drag acts at the center and varies with face area, speed and tilt. Contact and friction impulses are solved at 4,800 steps per second. The model omits lift, gusts and changes in the wake caused by the object.

The connecting flight and luminous streamlines illustrate the setup. The calculation uses separate hover readings. It does not reconstruct the unsteady flow of a moving aircraft. The source figure has finite color bands, and neighboring positions on one image are related. At 5°, expanding the check to a 5 mm radius already includes missing colors and a speed band spanning the tipping threshold. That wider test is unresolved even before allowing for image alignment. The nominal example is sensitive to that choice.

## Planned physical comparison

The [144-position worksheet](source/stand/stand-comparison.csv) covers 72 bearings on each of two rings, at 330 and 385 mm. It contains 114 predictions below threshold, 14 tipping onsets and 16 unresolved cases. The physical observation columns are blank. The [offline checker](source/stand/check_stand.py) scores later measurements only for a setup the experimenter identifies as comparable. A different aircraft, rotor arrangement, friction surface or cylinder may need new inputs. These are predictions awaiting stand tests.

## Reproduce the simulation

The page and homepage play the same [rendered clip](flight.mp4). The presentation requires no JavaScript libraries. To rebuild the animation in a clean copy, use Node.js, npm, Chromium with WebGL 2 and FFmpeg with libx264. From this directory run the following commands.

```sh
cd source
npm ci
npm install --no-save playwright
npx playwright install chromium
npm test
npm run build
node render.cjs 0 6.4 9.1 12
MOVIE=1 W=2000 node render.cjs
```

The last two commands produce still frames and the 13-second master. Set `CHROME_PATH` to use an installed Chrome executable. The site uses a smaller 1280 × 640 H.264 delivery copy at 48 frames per second. The camera, scene and airflow illustrations are under [preview](source/preview). The [aircraft and cylinder](source/art) are built in Three.js. The [earlier placement study](source/research/README.md) includes the image extraction, static screening and reconstruction comparison. That study used different friction and uncertainty settings. The [previous interface](https://github.com/KamronIlyosov/PHYS-S-12/tree/729ea0f18a3b84885ce5ace4eccf93482bea67ff/before-the-grasp) is archived in Git history.

## Credits

The velocity data adapt Figure 20b of [C. Christian Wolf, Daniel Schanz, Clemens Schwarz, Alexander Heintz, Johannes Bosbach, Tobias Strübing and Andreas Schröder (2024)](https://doi.org/10.1007/s00348-024-03880-3), © the authors, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The colors were converted to speed bands and sampled at the proposed locations. The test object, loads and animation are additions. The authors did not measure this object's response.

This computational preview of Kamron Ilyosov’s ongoing question used OpenAI Codex for research, modeling, graphics, software, testing and writing. The interaction draws inspiration from [Airfoil](https://ciechanow.ski/airfoil/) and [Explorable Explanations](https://worrydream.com/ExplorableExplanations/). [Three.js license](assets/three-license.txt).
