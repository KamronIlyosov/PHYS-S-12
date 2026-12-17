# Before the grasp

[Open the placement simulator](https://kamronilyosov.github.io/PHYS-S-12/before-the-grasp/) · [Play the 20-second comparison](https://kamronilyosov.github.io/PHYS-S-12/before-the-grasp/?demo=1) · [Download the calculations](https://kamronilyosov.github.io/PHYS-S-12/before-the-grasp/research.zip)

A computational extension of Kamron Ilyosov’s study of how a drone disturbs objects before contact. Select an angle and horizontal reach, then compare the required mass against the cylinder’s mass. All decisions are static screening estimates. There are no new flights, parcel tests, dynamic CFD calculations, or experimentally verified pickups here.

## Try three cases

- [15 g, straight ahead at 374 mm](https://kamronilyosov.github.io/PHYS-S-12/before-the-grasp/?mass=15&r=374&a=0). The model flags possible sliding.
- [15 g, at 330 mm and 30°](https://kamronilyosov.github.io/PHYS-S-12/before-the-grasp/?mass=15&r=330&a=30). The mass clears the interval.
- [The same design with a wider sample](https://kamronilyosov.github.io/PHYS-S-12/before-the-grasp/?mass=15&r=330&a=30&foot=20). Missing colors prevent a decision.

Drag to orbit, click or tap the outer airflow map to snap to a position, or use the sliders. Top view holds the forward axis to the right. The optimizer enumerates 648 placements, then breaks ties by mass margin and bearing. The four controls, search grid, CSV export and sparse comparison are interactive. The model runs locally in the browser. No external AI service or telemetry is required.

## Run and reproduce

The deployable page is already built. Serve this directory with `python3 -m http.server 8000` and open `http://localhost:8000/`. The research archive includes the derived data, Python scripts, tests, notebook and instructions. The readable JavaScript modules and an uncompressed copy of the study are under `source/`.

To rebuild the browser bundle from here with Node.js and npm, use the following commands in a clean copy.

```sh
cd source
unzip -oq ../research.zip -d research
npm ci
npm run build
```

The visual field is packaged as `source/src/bands.mjs`. To re-extract it, use the Python environment described in the research README and run `python src/extract.py /path/to/wolf.pdf` from the source directory using the hash-verified DLR copy. Rerun the bundle command after any data or source change. The 3D illustration is assembled from geometry in `source/art` and `source/src/arm.js`. Blade rotation is slowed, and the outward streaks are visual cues. Neither blade phase nor the streaks are measured trajectories.

### Browser checks

Serve the page locally. Inside `source`, run `npm install --no-save playwright` and `npx playwright install chromium`. Run `node check.cjs http://localhost:8000/` for the interaction tests, or set `CHECK_FULL=1` to include the full comparison. The optional `CHROME_PATH` environment variable selects a locally installed browser.

## Credits

The velocity map adapts Fig. 20 of [Wolf, Schanz, Schwarz, Heintz, Bosbach, Strübing and Schröder (2024)](https://doi.org/10.1007/s00348-024-03880-3), © the authors, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Colors were digitized and changed for display. Masks and registration tests are described in the archive. The model and presentation build on Kamron Ilyosov’s previous research question. OpenAI Codex assisted with research, analysis, code, geometry, testing and writing. Three.js, Geist and IBM Plex Mono license files are included in `assets`.
