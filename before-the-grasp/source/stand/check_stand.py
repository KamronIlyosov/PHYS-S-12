#!/usr/bin/env python3
"""Offline check for stand-comparison.csv. Python 3.9+, standard library only."""

import argparse
import csv
import math
from collections import Counter, defaultdict
from decimal import Decimal, InvalidOperation

# Frozen reads of Wolf et al. (2024), Fig. 20b, doi:10.1007/s00348-024-03880-3.
# Each ring starts at 0 degrees, in 5-degree steps. A = 10, - = unreadable.
# The reference is independent of the supplied file, even if it was overwritten.
RINGS = {
    330: "A9-54313444433334589-73212--44544457975455544-21013689842110111122-4443-",
    385: "9654221222322222357886310001223344478-44-44320000036886-10000000-0122346",
}
GEOMETRY = "position_id radius_mm bearing_deg x_mm y_mm".split()
MEASURED = ("setup_id run_id measured_mass_g measured_mean_vr_44mm_m_s "
            "observed_first_motion onset_frame video_ref notes").split()
REFERENCE = ("nominal_first_motion band_code outward_min_m_s outward_max_m_s "
             "slip_mass_min_g slip_mass_max_g tip_mass_min_g tip_mass_max_g reading_note").split()
TIP, BELOW, UNRESOLVED = "tip onset", "below threshold", "unresolved"
EVENTS = ("tip", "slide", "lift", "still", "unclear")
EXPECTED = {TIP: "tip", BELOW: "still"}


def frozen_rows():
    """Recover all frozen fields, including the same rounding as in the CSV."""
    def limits(u):
        if u is None:
            return None, None
        drag = 0.5 * 1.20 * 0.00352 * u**2
        return 1000 * drag / (0.80 * 9.81), 1000 * drag * 0.044 / (0.020 * 9.81)

    for radius, codes in RINGS.items():
        for i, code in enumerate(codes):
            angle = 5 * i
            theta = math.radians(angle)
            geom = [f"R{radius}-A{angle:03d}", radius, angle,
                    round(radius * math.cos(theta), 1), round(radius * math.sin(theta), 1)]
            band = -1 if code == "-" else int(code, 16)
            if band < 0:
                label, values, note = UNRESOLVED, [""] * 6, "no exact color match"
            else:
                low = 0 if band == 0 else 4.9 * ((band + 4) / 10)
                high = None if band == 10 else 4.9 * ((band + 5) / 10)
                s1, t1 = limits(low)
                s2, t2 = limits(high)
                values = ["" if v is None else f"{v:.2f}" for v in (low, high, s1, s2, t1, t2)]
                label = TIP if t1 > 15 else BELOW if t2 is not None and max(t2, s2) < 15 else UNRESOLVED
                note = {0: "outward part only", 7: "tip limit inside band", 10: "no finite maximum"}.get(band, "")
            yield geom[0], dict(zip(GEOMETRY + REFERENCE, map(str, geom + [label, band, *values, note])))


def number(raw):
    try:
        value = Decimal(raw)
        if value.is_finite():
            return value
    except InvalidOperation:
        pass
    raise ValueError(f"expected a finite number, got {raw!r}")


def unchanged(field, raw, frozen):
    if raw == frozen:
        return True
    if raw and frozen and field not in ("position_id", "nominal_first_motion", "reading_note"):
        try:
            return number(raw) == number(frozen)  # 6.40 and 6.4 are equivalent
        except ValueError:
            pass
    return False


def read_trials(path, frozen):
    seen, trials, repeats = set(), [], defaultdict(set)
    with open(path, encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream, strict=True)
        names = reader.fieldnames or []
        if sorted(names) != sorted(GEOMETRY + MEASURED + REFERENCE):
            raise ValueError("CSV headers changed or missing. Use a copy of stand-comparison.csv.")
        for row in reader:
            where = f"line {reader.line_num}"
            if None in row or None in row.values():
                raise ValueError(f"{where} has the wrong number of fields")
            pos = row["position_id"]
            if pos not in frozen:
                raise ValueError(f"{where} has an unknown position_id {pos!r}")
            where += f" ({pos})"
            seen.add(pos)
            changed = [k for k, v in frozen[pos].items() if not unchanged(k, row[k], v)]
            if changed:
                raise ValueError(f"{where} changed reference fields {', '.join(changed)}. No scores calculated.")
            row = {k: row[k].strip() for k in MEASURED}
            event = row["observed_first_motion"].lower()
            if event and event not in EVENTS:
                raise ValueError(f"{where} has unknown observed_first_motion {event!r}")
            try:
                mass = number(row["measured_mass_g"]) if row["measured_mass_g"] else None
                speed = number(row["measured_mean_vr_44mm_m_s"]) if row["measured_mean_vr_44mm_m_s"] else None
                if mass is not None and mass <= 0:
                    raise ValueError("mass must be positive")
            except ValueError as error:
                raise ValueError(f"{where} {error}") from error
            if not event and speed is None:
                continue
            setup, run = row["setup_id"], row["run_id"]
            runs = repeats[pos, setup]
            if runs and (not run or "" in runs or run in runs):
                raise ValueError(f"{where} repeats require distinct, nonempty run IDs per position and setup")
            runs.add(run)
            trials.append((pos, setup, mass, speed, event))
    return seen, trials


def fraction(k, n):
    return f"{k}/{n}" if n else "n/a (N=0)"


def summarize(args):
    frozen = dict(frozen_rows())
    seen, trials = read_trials(args.csv, frozen)
    recorded = {pos for pos, _, _, _, event in trials if event}
    total = len(frozen)
    print(f"Positions with a recorded outcome (including unclear)  {len(recorded)}/{total}")
    print(f"Positions without an outcome  {total - len(recorded)}/{total}")
    if len(seen) < total:
        print(f"WARNING  {total - len(seen)} missing positions retained in the denominator.")
    print(f"Recorded outcomes across all setups  N={sum(bool(t[-1]) for t in trials)}")
    if not args.matched_setup:
        print("Setup unverified. No comparisons scored. Supply --matched-setup only after checking the setup.")
        return
    print(f"User-confirmed setup {args.matched_setup!r}   Reference mass 15 g ± {args.mass_tolerance_g} g")
    exclusions, air, counts = Counter(), Counter(), Counter()
    grouped = defaultdict(set)
    matched = set()
    for pos, setup, mass, speed, event in trials:
        ref = frozen[pos]
        if setup != args.matched_setup:
            if event:
                exclusions["different setup" if setup else "missing setup"] += 1
            continue
        if speed is not None:
            lo, hi = ref["outward_min_m_s"], ref["outward_max_m_s"]
            if not lo:
                air["unreadable"] += 1
            elif max(0, speed) < number(lo) or (hi and max(0, speed) > number(hi)):
                air["outside"] += 1
            else:
                air["inside"] += 1
        if not event:
            continue
        if mass is None or abs(mass - 15) > args.mass_tolerance_g:
            exclusions["missing mass" if mass is None else "mass mismatch"] += 1
            continue
        matched.add(pos)
        label = ref["nominal_first_motion"]
        counts[label, event] += 1
        if label in EXPECTED and event != "unclear":
            grouped[pos].add(event)

    print("Excluded outcomes  " + "  ".join(f"{k}={exclusions[k]}" for k in
          ("different setup", "missing setup", "mass mismatch", "missing mass")))
    print(f"Positions with a matched outcome    {len(matched)}/{total}")
    print(f"Matched trial outcomes              N={sum(counts.values())}")
    print("\nMatched trials by first event (repeats included)")
    print(f"{'Prediction':<17}" + "".join(f"{e:>9}" for e in (*EVENTS, "N")))
    for label in (TIP, BELOW, UNRESOLVED):
        row = [counts[label, e] for e in EVENTS]
        print(f"{label:<17}" + "".join(f"{n:>9}" for n in (*row, sum(row))))
    nt, nb = (sum(counts[label, e] for e in EVENTS if e != "unclear") for label in (TIP, BELOW))
    hits = counts[TIP, "tip"] + counts[BELOW, "still"]
    print("\nResolved predictions with clear observations")
    resolved_total = sum(ref["nominal_first_motion"] in EXPECTED for ref in frozen.values())
    print(f"Positions with usable outcomes      {len(grouped)}/{resolved_total} resolved positions")
    print("Exact first-event agreement, trials ", fraction(hits, nt + nb))
    print("Observed tip given predicted tip   ", fraction(counts[TIP, "tip"], nt))
    print("Motion despite below threshold     ", fraction(nb - counts[BELOW, "still"], nb))
    print("Slide or lift counts as motion and never as a tip.")
    consistent = sum(events == {EXPECTED[frozen[pos]["nominal_first_motion"]]} for pos, events in grouped.items())
    print("Every clear trial agrees, positions", fraction(consistent, len(grouped)))
    print("Mixed clear outcomes, positions    ", fraction(sum(len(e) > 1 for e in grouped.values()), len(grouped)))
    print("\nMatched-setup speed readings (including air-only rows)")
    print("Outside published outward interval ", fraction(air["outside"], air["outside"] + air["inside"]))
    print(f"Unreadable reference speed         {air['unreadable']}/{sum(air.values())}" if air else "No speed readings.")
    print("Speed disagreements remain in the motion comparison.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", help="filled copy of stand-comparison.csv")
    parser.add_argument("--matched-setup", type=str.strip, metavar="ID",
                        help="affirm a setup matches the reference conditions and score only that ID")
    parser.add_argument("--mass-tolerance-g", default="0", help="predeclared absolute mass tolerance in grams")
    args = parser.parse_args()
    try:
        args.mass_tolerance_g = number(args.mass_tolerance_g)
        if not 0 <= args.mass_tolerance_g < 15:
            raise ValueError("mass tolerance must be nonnegative and smaller than the target mass")
        summarize(args)
    except (ValueError, OSError, csv.Error) as error:
        parser.error(str(error))
