# From the experiment plan to the reported results

## Scope and source

The study design followed inspection of both panels of [Wolf et al., Figure 20](https://doi.org/10.1007/s00348-024-03880-3) and the four example placements. This was a retrospective analysis. The implementation replaced the earlier three-ring sampling with a two-dimensional search. The [coordinate audit](field_audit.csv) records the four examples and eight additional positions from the plan. It checks image readings only.

The model uses mean outward radial airflow 44 mm above the floor, with the rotor plane at 176 mm. The separate 88 mm measurement plane serves only to check airflow reconstruction. The calculation assumes a rigid upright cylinder, steady horizontal drag and zero lift. It screens sliding, tipping and jaw alignment before contact. No new flights, object motion or successful grasps were measured.

## Placement search and example selection

The [search](physics_search.csv) covers 648 placements from 330 to 418 mm in 11 mm steps, with bearings every 5°. The 6,804 policy rows compare unrestricted, forward and fixed 45° mounts across the planned parameter combinations. The search prioritizes shortest passing reach, then lowest upper mass threshold, then smallest bearing.

The **15 g example was selected after the sweep**. At 5 mm positioning error with all five image registrations, it was the only tested mass for which 330 mm at 30° passed and all nine forward reaches failed across all nine friction and drag combinations. The forward comparison therefore gives no numerical reach saving. At default settings the shortest reach was 330 mm, with 240° and 295° tied for best margin. The 45° mount first passed at 341 mm.

## Sparse predictions and follow-up checks

The [sparse replay](ml_notes.md) excluded both boundary radii to avoid extrapolation, leaving 504 placements for every method and its reference. Predictions were saved before scoring.

Widening the search disk by the 20 mm base radius left only 35 fully covered placements. The shortest confirmed 15 g reach became 363 mm. A subsequent [contour-edge check](edge_check.md) bounded likely blended pixels by their two neighboring bands. With that assumption, 330 mm at 30° passed again.

Rescoring all 840 frozen sparse decisions changed 203 unresolved outcomes to passes. At 48 rays without an allowance, ridge regression rose from 1 to 25 passes in 28 related scenarios. Linear interpolation stayed at 28. The primary results retain exact colors. The difference shows how strongly the comparison depends on reading a published image.
