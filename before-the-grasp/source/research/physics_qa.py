"""Independent NumPy check of every row of physics_search.csv.

Run after physics.py. Recomputes force and moment inequalities in newtons
without invoking the mass-inversion code. Requires Python 3.10+ and NumPy.
"""
from pathlib import Path
import csv
import json
import math
import numpy as np

HERE = Path(__file__).resolve().parent


def main():
    field = json.loads((HERE / "field.json").read_text())
    r, a = np.asarray(field["poses"]).T
    cases = {src: {k: np.asarray(v).T for k, v in field[src].items()}
             for src in ["nominal", "cases"]}
    checked = set()
    with (HERE / "physics_search.csv").open(newline="") as source:
        for row in csv.DictReader(source):
            e, p = int(row["center_error_mm"]), int(row["footprint_mm"])
            mu, cd = float(row["mu"]), float(row["Cd"])
            delta, m = float(row["build_error_deg"]), float(row["mass_g"])
            src, kind = row["origins"], row["policy"]
            key = (src, e, p, mu, cd, delta, m, kind)
            if key in checked:
                raise ValueError(f"Duplicate scenario {key}")
            checked.add(key)
            low, hi, missing = cases[src][f"{e}-{p}"]
            q1 = np.where(low > 0, 0.1 * (low + 4), 0)
            q2 = np.where((hi < 10) & (missing == 0), 0.1 * (hi + 5), np.inf)
            weight = 9.81 * m / 1000
            factor = .6 * cd * (.040 * .088) * 4.9 ** 2
            d1, d2 = factor * q1 ** 2, factor * q2 ** 2
            miss = e + np.sqrt(2 * r ** 2 * (1 - math.cos(math.radians(delta))))
            passed = (miss < 12) & (d2 < weight * mu) & (d2 * .044 < weight * .02)
            failed = (miss > 12) | (d1 > weight * mu) | (d1 * .044 > weight * .02)
            mask = {"free": r > 0, "straight": a == 0, "fixed45": a == 45}[kind]
            ids = np.flatnonzero(mask & passed)
            expected = [len(ids), (mask & failed).sum(), (mask & ~(failed | passed)).sum()]
            observed = [int(row[k]) for k in ("n_pass", "n_fail", "n_unknown")]
            if observed != expected:
                raise ValueError(f"State counts differ for {key}")
            if len(ids):
                i = ids[np.lexsort((a[ids], hi[ids], r[ids]))[0]]
                ties = ids[(hi[ids] == hi[i]) & (r[ids] == r[i])]
                if (int(row["pose_id"]) != i or
                        row["tied_bearings_deg"] != "|".join(map(str, a[ties]))):
                    raise ValueError(f"Choice differs for {key}")
            elif row["pose_id"]:
                raise ValueError(f"Unexpected choice for {key}")
    if len(checked) != 2 * 3 * 2 * 3 * 3 * 3 * 7 * 3:
        raise ValueError("Unexpected number of rows")
    print(f"Verified {len(checked)} search rows against direct force and moment checks.")


if __name__ == "__main__":
    main()
