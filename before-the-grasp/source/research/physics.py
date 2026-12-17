"""Screen static parcel stability on a digitized radial outwash map.

Run `python3 physics.py` after field.py. Run `python3 physics.py --test` to
run the analytical tests without the map. Standard library only. Rewrites only
physics-prefixed analysis outputs next to this script, or in --out.

Source of the measured airflow: Wolf et al. (2024), Fig. 20b, Table 1,
https://doi.org/10.1007/s00348-024-03880-3. The inversion, test cylinder,
error bounds and geometry are model assumptions. No gripping or parcel motion
was measured. One sampled height and the mean radial component are used as a
proxy for a spatially uniform steady horizontal load. A larger lookup disk
stress-tests this proxy. It does not integrate the pressure over the cylinder.
"""
import argparse
import csv
from functools import lru_cache
import itertools
import json
import math
from pathlib import Path
import unittest

HERE = Path(__file__).resolve().parent
RHO = 1.20                 # kg / m^3
G = 9.81                   # m / s^2
VH = 4.9                   # m / s
B, Z = 0.020, 0.044        # m, base radius and effective load height
AREA = 0.00352             # m², frontal silhouette of cylinder
MU, CD = 0.30, 1.0
MASSES = (5, 10, 15, 20, 30, 40, 60)
ERRORS = (0, 5, 10)
FOOTPRINTS = (0, 20)
ANGLES = (0, 1, 2)         # gripper build error in degrees
MU_GRID = (0.20, 0.30, 0.40)
CD_GRID = (0.70, 1.00, 1.30)
ALLOWANCE = 12             # mm, (64-40)/2
EPS = 1e-9
POLICIES = {"free": None, "straight": 0, "fixed45": 45}
CASES = [f"{e}-{p}" for p in FOOTPRINTS for e in ERRORS]
GRID = [(r, a) for r in range(330, 419, 11) for a in range(0, 360, 5)]


def q_bound(band, upper=True):
    """Conservative endpoints for max(0, mean radial velocity) / Vh."""
    if not (0 <= band <= 10 and int(band) == band):
        raise ValueError("Band must be an integer from 0 through 10")
    if upper:
        return math.inf if band == 10 else (band + 5) / 10
    return 0.0 if band == 0 else (band + 4) / 10


def drag_n(q, cd=CD):
    """Steady radial-load proxy in newtons. q is a normalized speed."""
    if q < 0 or cd <= 0:
        raise ValueError("Expected a nonnegative q and positive Cd")
    return 0.5 * RHO * cd * AREA * (VH * q) ** 2


def threshold_g(q, mu=MU, cd=CD, lift=0.0):
    """Boundary mass in grams. A pass requires mass strictly above this value.

    Centered lift is in N. Requiring positive contact rules out equality
    even for D = 0. Overturning is about the downwind edge of the base.
    """
    if mu <= 0 or lift < 0:
        raise ValueError("Expected positive friction and nonnegative lift")
    d = drag_n(q, cd)
    return 1000 * (lift + max(d / mu, d * Z / B)) / G


@lru_cache(maxsize=512)
def mass_g(band, upper=True, mu=MU, cd=CD, lift=0.0):
    """Convert a single palette bin to its lower or upper threshold mass."""
    return threshold_g(q_bound(band, upper), mu, cd, lift)


def miss_mm(r, error=5, angle_error=0):
    """Worst center offset from target, independent of map registration."""
    if r < 0 or error < 0 or abs(angle_error) > 180:
        raise ValueError("Invalid radius, center error or build angle")
    return error + 2 * r * math.sin(math.radians(abs(angle_error)) / 2)


def bounds(row, mu=MU, cd=CD, lift=0.0):
    """Bounds for the maximum threshold in the required neighborhood.

    A valid high reading can refute robustness even when coverage is partial.
    No finite upper bound is reportable for an incompletely covered disk.
    """
    low, high, missing = row
    lo = mass_g(low, False, mu, cd, lift) if low >= 0 else None
    hi = math.inf if missing or high < 0 else mass_g(high, True, mu, cd, lift)
    return lo, hi


def status(lo, hi, miss, mass):
    if mass <= 0:
        raise ValueError("Parcel mass must be positive")
    if miss > ALLOWANCE + EPS or (lo is not None and lo > mass + EPS):
        return "fail"
    if miss >= ALLOWANCE - EPS or lo is None or mass <= hi + EPS:
        return "unknown"
    return "pass"


def classify(row, mass, r, error=5, angle_error=0, mu=MU, cd=CD, lift=0.0):
    return status(*bounds(row, mu, cd, lift), miss_mm(r, error, angle_error), mass)


def reason(row, mass, r, error, angle_error=0):
    lo, hi = bounds(row)
    delta = miss_mm(r, error, angle_error)
    if delta > ALLOWANCE + EPS:
        return "geometry"
    if lo is not None and lo > mass + EPS:
        return "lower_bound"
    if delta >= ALLOWANCE - EPS:
        return "marginal_geometry"
    if row[2] or lo is None:
        return "incomplete"
    if not math.isfinite(hi):
        return "clipped"
    return "bounded_pass" if mass > hi + EPS else "marginal_or_interval"


def select(poses, rows, mass, error, bearing=None, angle_error=0,
           mu=MU, cd=CD, lift=0.0):
    """Shortest passing reach, then lowest upper threshold, then bearing.

    Search loop is independent of pose ordering. Ties are equal-reach poses
    with equal minimum upper threshold at the resolution of the source bins.
    """
    best = None
    ties = []
    for i, ((r, a), row) in enumerate(zip(poses, rows)):
        if bearing is not None and a != bearing:
            continue
        lo, hi = bounds(row, mu, cd, lift)
        if status(lo, hi, miss_mm(r, error, angle_error), mass) != "pass":
            continue
        key = (r, hi)
        if best is None or key < best:
            best = key
            ties = [(a, i)]
        elif key == best:
            ties.append((a, i))
    if best is None:
        return None
    a, i = min(ties)
    return dict(i=i, r=best[0], a=a, hi=best[1], ties=sorted(t[0] for t in ties))


def max_error(field, p, i, mass, delta=0, mu=MU, cd=CD):
    """Largest tested center error at which this exact candidate passes."""
    return max((e for e in ERRORS if classify(
        field[f"{e}-{p}"][i], mass, GRID[i][0], e, delta, mu, cd) == "pass"),
        default=None)


def optimize(field, key, mass, delta=0, mu=MU, cd=CD):
    e, p = map(int, key.split("-"))
    result = dict(mass=mass)
    for name, bearing in POLICIES.items():
        choice = select(GRID, field[key], mass, e, bearing, delta, mu, cd)
        if choice is not None:
            choice["maxError"] = max_error(field, p, choice["i"], mass, delta, mu, cd)
        result[name] = choice
    for other, metric in [("straight", "saved"), ("fixed45", "vs45")]:
        f, b = result["free"], result[other]
        result[metric] = b["r"] - f["r"] if b and f else None
        if b and (not f or result[metric] < 0):
            raise AssertionError("A subset cannot beat unrestricted search")
    return result


def num(value):
    return round(float(value), 9) if value is not None and math.isfinite(value) else None


def clean(value):
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [clean(v) for v in value]
    if isinstance(value, float):
        return num(value)
    return value


def csvfile(path, header, rows):
    with path.open("w", encoding="utf-8", newline="") as target:
        writer = csv.writer(target)
        writer.writerow(header)
        writer.writerows(rows)


def counts(poses, rows, mass, error, bearing=None, delta=0, mu=MU, cd=CD):
    tally = dict.fromkeys(["pass", "fail", "unknown"], 0)
    for (r, a), row in zip(poses, rows):
        if bearing is None or a == bearing:
            tally[classify(row, mass, r, error, delta, mu, cd)] += 1
    return tally


def check_data(data):
    if [tuple(p) for p in data["poses"]] != GRID:
        raise ValueError("Unexpected pose order, radii or bearings")
    for source in ("cases", "nominal"):
        field = data[source]
        for key in CASES:
            if len(field[key]) != len(GRID):
                raise ValueError("Incomplete pose array")
            for lo, hi, missing in field[key]:
                if not (-1 <= lo == hi <= 10) or (lo == -1 and not missing):
                    raise ValueError("Expected max known band for both endpoints, or -1 if unknown")
        # Expanding a disk must never decrease the known peak or restore coverage.
        keys = sorted(CASES, key=lambda k: sum(map(int, k.split("-"))))
        for small, large in zip(keys, keys[1:]):
            for a, b in zip(field[small], field[large]):
                if a[0] > b[0] or a[2] > b[2]:
                    raise AssertionError("Nested disk check failed")
    for key in CASES:
        for a, b in zip(data["nominal"][key], data["cases"][key]):
            if a[0] > b[0] or a[2] > b[2]:
                raise AssertionError("Registration expansion cannot lower the max or restore coverage")


def bands_csv():
    for b in range(11):
        lo, hi = q_bound(b, False), q_bound(b)
        yield [b, lo, num(hi), num(VH * lo), num(VH * hi), num(drag_n(lo)), num(drag_n(hi)),
               num(mass_g(b, False)), num(mass_g(b)), b == 10]


def candidate_csv(data):
    for source in ("nominal", "cases"):
        field = data[source]
        for key in CASES:
            e, p = map(int, key.split("-"))
            for i, ((r, a), row) in enumerate(zip(GRID, field[key])):
                lo, hi = bounds(row)
                witness = data.get("witness", {}).get(key)
                xy = witness[i] if source == "cases" and witness else None
                states = [classify(row, mass, r, e) for mass in MASSES]
                if states != sorted(states, key=["fail", "unknown", "pass"].index):
                    raise AssertionError("A heavier parcel cannot reduce static stability")
                yield [source, e, p, i, r, a, row[0], int(row[2]), num(lo), num(hi),
                       int(not math.isfinite(hi)), *(xy or (None,) * 4), *states,
                       *(max_error(field, p, i, m) for m in MASSES)]


def controls(data):
    result = []
    for r, a in itertools.product((330, 374), (0, 30)):
        i = GRID.index((r, a))
        for src in ("nominal", "cases"):
            for key in CASES:
                e, p = map(int, key.split("-"))
                row = data[src][key][i]
                lo, hi = bounds(row)
                result.append(dict(i=i, r=r, a=a, source=src, key=key, band=row[0], missing=bool(row[2]),
                                   lo=lo, hi=hi, states=[classify(row, m, r, e) for m in MASSES]))
    return result


def solution_csv(data, summary):
    for src in ("nominal", "cases"):
        for key in CASES:
            e, p = map(int, key.split("-"))
            for mu, cd, delta in itertools.product(MU_GRID, CD_GRID, ANGLES):
                for mass in MASSES:
                    sol = optimize(data[src], key, mass, delta, mu, cd)
                    for policy, direction in POLICIES.items():
                        choice = sol[policy] or {}
                        i = choice.get("i")
                        cnt = counts(GRID, data[src][key], mass, e, direction, delta, mu, cd)
                        margin = mass - choice["hi"] if choice else None
                        miss = miss_mm(choice["r"], e, delta) if choice else None
                        yield [src, e, p, mu, cd, delta, mass, policy, *cnt.values(), i, choice.get("r"),
                               choice.get("a"), num(choice.get("hi")), num(margin),
                               choice.get("maxError"), num(miss),
                               "|".join(map(str, choice.get("ties", []))), sol["saved"], sol["vs45"]]
                    if src == "cases" and key == "5-0" and delta == 0:
                        summary["coefficients"].append([mu, cd, mass, *[
                            (sol[k] or {}).get("i") for k in POLICIES], sol["saved"], sol["vs45"]])
                    if src == "cases" and mu == MU and cd == CD:
                        summary["geometry"].append([key, delta, mass, *[
                            (sol[k] or {}).get("i") for k in POLICIES], sol["saved"], sol["vs45"]])


def geometry_csv():
    for e, delta, r in itertools.product(ERRORS, ANGLES, range(330, 419, 11)):
        off = miss_mm(r, e, delta)
        decision = "fail" if off > ALLOWANCE + EPS else ("pass" if off < ALLOWANCE - EPS else "unknown")
        yield [e, delta, r, num(off), num(ALLOWANCE - off), decision]


def comparison_rows(data, summary):
    """Exploratory robustness test of the two preselected sites.

    The compact array records the cross-coefficient interval of masses for
    which 330 mm/30° passes and every forward reach is refuted by a known
    violating point. No missing forward site counts as a violation by itself.
    The interval is open at both ends. Geometry is checked with no build error.
    """
    i = GRID.index((330, 30))
    j = GRID.index((374, 0))
    forward = [k for k, (_, a) in enumerate(GRID) if a == 0]
    for key in CASES:
        field = data["cases"][key]
        e = int(key.split("-")[0])
        all_limits = []
        for mu, cd in itertools.product(MU_GRID, CD_GRID):
            lo, hi = bounds(field[i], mu, cd)
            base_lo, base_hi = bounds(field[j], mu, cd)
            lower = [bounds(field[k], mu, cd)[0] for k in forward]
            best_lower = min(lower) if None not in lower else None
            all_limits.append((hi, best_lower))
            for m in MASSES:
                states = [classify(field[k], m, GRID[k][0], e, 0, mu, cd) for k in forward]
                resp = classify(field[i], m, 330, e, 0, mu, cd)
                # At this centered lift (newtons), strict upper-bound pass is lost.
                lift_gap = (m - hi) * G / 1000 if resp == "pass" else None
                yield [key, mu, cd, m, num(lo), num(hi), resp, num(lift_gap),
                       num(base_lo), num(base_hi), classify(field[j], m, 374, e, 0, mu, cd),
                       num(best_lower), states.count("pass"), states.count("fail"), states.count("unknown"),
                       int(resp == "pass" and states.count("fail") == len(forward))]
        all_upper = max(u for u, _ in all_limits)
        all_lower = min((l if l is not None else -math.inf) for _, l in all_limits)
        summary["openMassWindows"][key] = dict(
            angledMaxUpper_g=num(all_upper), forwardMinLower_g=num(all_lower),
            masses_g=[m for m in MASSES if all_upper + EPS < m < all_lower - EPS])


def generate(data, out):
    check_data(data)
    out.mkdir(exist_ok=True, parents=True)
    band_values = [[q_bound(b, False), q_bound(b), mass_g(b, False), mass_g(b)] for b in range(11)]
    cfg = dict(rho=RHO, g=G, vh=VH, b=B, z=Z, area=AREA, mu=MU, cd=CD, lift_N=0,
               allowance_mm=ALLOWANCE, masses=MASSES, muGrid=MU_GRID, cdGrid=CD_GRID,
               angleErrors=ANGLES, errors=ERRORS, footprints=FOOTPRINTS, epsilon=EPS)
    summary = {"coefficientColumns": ["mu", "cd", "mass", "free_i", "straight_i", "fixed45_i", "saved", "vs45"],
               "geometryColumns": ["key", "delta", "mass", "free_i", "straight_i", "fixed45_i", "saved", "vs45"],
               "coefficients": [], "geometry": []}
    summary["openMassWindows"] = {}
    csvfile(out / "physics_comparison.csv",
            ["case", "mu", "Cd", "mass_g", "330_30_lower_g", "330_30_upper_g", "330_30_decision",
             "330_30_centered_lift_gap_N", "374_0_lower_g", "374_0_upper_g", "374_0_decision",
             "forward_min_known_lower_g", "forward_pass", "forward_fail", "forward_unknown",
             "angled_pass_and_all_forward_fail"], comparison_rows(data, summary))
    result = dict(constants=cfg, bands=band_values, controls=controls(data), stress=summary)
    for key, src in (("nominal", "nominal"), ("scenarios", "cases")):
        result[key] = {k: [optimize(data[src], k, m) for m in MASSES] for k in CASES}
    result["base"] = result["scenarios"]["5-0"]
    csvfile(out / "physics_bands.csv", ["band", "q_lower", "q_upper", "speed_lower_m_s", "speed_upper_m_s",
                                       "drag_lower_N", "drag_upper_N", "threshold_lower_g", "threshold_upper_g",
                                       "upper_unbounded"], bands_csv())
    csvfile(out / "physics_candidates.csv",
            ["origins", "center_error_mm", "footprint_mm", "pose_id", "reach_mm", "bearing_deg", "max_known_band",
             "incomplete", "lower_known_g", "upper_g", "upper_unbounded", "witness_x_px", "witness_y_px",
             "shift_x_px", "shift_y_px", *[f"decision_{m}g" for m in MASSES],
             *[f"max_center_error_mm_{m}g" for m in MASSES]], candidate_csv(data))
    csvfile(out / "physics_controls.csv",
            ["origins", "case", "pose_id", "reach_mm", "bearing_deg", "max_known_band", "incomplete", "lower_known_g",
             "upper_g", *[f"decision_{m}g" for m in MASSES]],
            ([d["source"], d["key"], d["i"], d["r"], d["a"], d["band"], int(d["missing"]),
              num(d["lo"]), num(d["hi"]), *d["states"]] for d in result["controls"]))
    csvfile(out / "physics_geometry.csv",
            ["center_error_mm", "angle_error_deg", "reach_mm", "max_offset_mm", "gap_mm", "alignment"], geometry_csv())
    csvfile(out / "physics_search.csv",
            ["origins", "center_error_mm", "footprint_mm", "mu", "Cd", "build_error_deg", "mass_g", "policy",
             "n_pass", "n_fail", "n_unknown", "pose_id", "reach_mm", "bearing_deg", "threshold_upper_g", "margin_g",
             "max_center_error_mm", "offset_mm", "tied_bearings_deg", "straight_minus_free_mm", "fixed45_minus_free_mm"],
            solution_csv(data, summary))
    (out / "physics.json").write_text(json.dumps(clean(result), allow_nan=False, separators=(",", ":")) + "\n")
    return result


class PhysicsTests(unittest.TestCase):
    """Analytical checks independent of the measured map."""

    def test_units(self):
        self.assertAlmostEqual(4 * B * Z, AREA)
        self.assertAlmostEqual(drag_n(1), 0.05070912)
        self.assertAlmostEqual(mass_g(1), 6.202950458715597)
        self.assertAlmostEqual(mass_g(9, False), 29.119406320081563)
        self.assertEqual(threshold_g(0), 0)
        self.assertAlmostEqual(threshold_g(0.8) / threshold_g(0.4), 4)
        self.assertAlmostEqual(threshold_g(0.4, 0.2) / threshold_g(0.4, 0.4), 2)

    def test_contact_and_moment(self):
        # L=0.0981 N would exactly support 10 g, eliminating positive contact.
        self.assertAlmostEqual(threshold_g(0, lift=0.0981), 10)
        self.assertAlmostEqual(threshold_g(1, lift=0.0981) - threshold_g(1), 10)
        self.assertEqual(classify((0, 0, False), 9, 330, lift=0.0981), "fail")
        self.assertNotEqual(classify((0, 0, False), 10, 330, lift=0.0981), "pass")
        self.assertAlmostEqual(threshold_g(1, mu=0.6), drag_n(1) * Z / B * 1000 / G)
        self.assertAlmostEqual(threshold_g(1, mu=B / Z), threshold_g(1, mu=0.6))
        self.assertLess(max(MU_GRID), B / Z)
        self.assertAlmostEqual(threshold_g(1, mu=MU), drag_n(1) / MU * 1000 / G)

    def test_mask_and_clipping(self):
        self.assertEqual(classify((-1, -1, True), 1, 374), "unknown")
        self.assertEqual(classify((1, 1, True), 10, 374), "unknown")
        self.assertEqual(classify((9, 9, True), 10, 374), "fail")
        self.assertEqual(classify((10, 10, False), 10, 374), "fail")
        self.assertEqual(classify((10, 10, False), 10000, 374), "unknown")
        self.assertTrue(math.isinf(mass_g(10)))
        self.assertEqual(q_bound(0, False), 0)
        for b in range(10):
            self.assertEqual(mass_g(b, True), mass_g(b + 1, False))

    def test_geometry_and_equality(self):
        self.assertEqual(miss_mm(330, 5), 5)
        self.assertAlmostEqual(miss_mm(374, 5, 1), miss_mm(374, 5, -1))
        self.assertAlmostEqual(miss_mm(330, 0, 60), 330)
        self.assertEqual(classify((1, 1, False), 10, 330, error=12), "unknown")
        self.assertEqual(classify((1, 1, False), 10, 330, angle_error=2), "fail")
        self.assertEqual(classify((1, 1, False), 10, 330, angle_error=1), "pass")
        self.assertEqual(classify((1, 1, False), 10, 418, angle_error=1), "fail")
        for upper in (False, True):
            self.assertEqual(classify((1, 1, False), mass_g(1, upper), 374), "unknown")

    def test_angular_symmetry_and_rotation(self):
        poses = [(330, 0), (330, 90), (330, 180), (330, 270)]
        rows = [(1, 1, False)] * 4
        self.assertEqual(select(poses, rows, 10, 5)["ties"], [0, 90, 180, 270])
        rows[2] = (0, 0, False)
        rot = [(r, (a + 90) % 360) for r, a in poses]
        self.assertEqual(select(poses, rows, 10, 5)["a"], 180)
        self.assertEqual(select(rot, rows, 10, 5)["a"], 270)

    def test_tiny_grid_against_enumeration(self):
        poses = [(374, 0), (330, 90), (330, 0), (330, 30), (330, 50), (341, 45)]
        rows = [(0, 0, False), (1, 1, False), (10, 10, False),
                (1, 1, False), (0, 0, True), (1, 1, False)]
        self.assertEqual(select(poses, rows, 10, 5)["ties"], [30, 90])
        self.assertEqual(select(poses, rows, 10, 5)["a"], 30)
        self.assertEqual(select(poses, rows, 10, 5, 0)["r"], 374)
        for m in MASSES:
            exhaustive = sorted((r, mass_g(row[1]), a, i)
                                for i, ((r, a), row) in enumerate(zip(poses, rows))
                                if not row[2] and mass_g(row[1]) < m)
            choice = select(poses, rows, m, 5)
            self.assertEqual(choice["i"], exhaustive[0][-1])


def verify(data, result):
    """Regression checks on the versioned map and primary assumptions."""
    field = data["cases"]
    for key in CASES:
        e, p = map(int, key.split("-"))
        for m in MASSES:
            for i, (r, _) in enumerate(GRID):
                if classify(field[key][i], m, r, e) == "pass":
                    for e2 in ERRORS:
                        if e2 <= e and classify(field[f"{e2}-{p}"][i], m, r, e2) != "pass":
                            raise AssertionError("A pass was lost when reducing placement uncertainty")
                    if classify(field[f"{e}-0"][i], m, r, e) != "pass":
                        raise AssertionError("A pass was lost when reducing the footprint")
                    if classify(data["nominal"][key][i], m, r, e) != "pass":
                        raise AssertionError("A pass was lost when reducing registration error")
    for mass in MASSES:
        for p in POLICIES.values():
            if select(GRID, field["5-0"], mass, 5, p, 2) is not None:
                raise AssertionError("Two-degree alignment miss should exclude all 5 mm candidates")
    # Independently derive the upper threshold for the motivating 330/30 case.
    row = field["5-0"][GRID.index((330, 30))]
    expected = 1.2 * (0.040 * 0.088) * (0.6 * 4.9) ** 2 / (2 * 0.30 * 9.81) * 1000
    if row[2] or not math.isclose(bounds(row)[1], expected):
        raise AssertionError("Recheck the motivating location and its limiting pixel")
    if not all(row["free"]["r"] == 330 for row in result["base"]):
        raise AssertionError("Base-case result changed. Review source map and model before publishing.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--field", type=Path, default=HERE / "field.json")
    parser.add_argument("--out", type=Path, default=HERE)
    parser.add_argument("--test", action="store_true", help="Run analytical tests only")
    args = parser.parse_args()
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(PhysicsTests)
    if not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful():
        raise SystemExit(1)
    if args.test:
        return
    data = json.loads(args.field.read_text(encoding="utf-8"))
    result = generate(data, args.out)
    verify(data, result)
    print("All map consistency, monotonicity, alignment and regression checks passed.")
    print("Mass g | shortest confirmed reach mm (free, straight, +45 deg) | straight minus free mm")
    for row in result["base"]:
        print(row["mass"], *[(row[k] or {}).get("r", "-") for k in POLICIES],
              row["saved"] if row["saved"] is not None else "-")
    print("A dash means no confirmed pass or undefined comparison. See physics_search.csv.")


if __name__ == "__main__":
    main()
