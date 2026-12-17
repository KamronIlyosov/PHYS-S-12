"""Rescore each frozen sparse decision against two encodings of Fig. 20b.
Usage after ml.py: python edge_check.py [wolf.pdf] [--out folder]
Only edge_check.csv is written. Reuse and adaptation credit in field_meta.json.
"""
from collections import Counter
from functools import lru_cache
from hashlib import sha256
from itertools import product
from pathlib import Path
import csv
import json

import numpy as np

from field import POSES, cells, readmaps, source_and_output
from field_sensitivity import edge_intervals
from physics import classify

ROOT = Path(__file__).resolve().parent
NAMES = ('mean', 'nearest', 'linear', 'fourfold', 'ridge')
OUTCOMES = ('pass', 'fail', 'unknown', 'abstain')


def records(path):
    with path.open(encoding='utf-8', newline='') as stream:
        return list(csv.DictReader(stream))


def frozen():
    lock = json.loads((ROOT / 'ml_freeze.json').read_text())
    if sha256((ROOT / 'ml_recommendations.csv').read_bytes()).hexdigest() != lock['ml_recommendations.csv']:
        raise ValueError('Recommendations differ from the run recorded in ml_freeze.json')
    recommendations = records(ROOT / 'ml_recommendations.csv')
    previous = records(ROOT / 'ml_decisions.csv')
    expected = set(product((12, 24, 48), NAMES, (0, 1), (0, .25, .5, .75), (5, 10, 15, 20, 30, 40, 60)))
    assert len(recommendations) == len(previous) == len(expected) == 840
    for r, prev in zip(recommendations, previous):
        assert r['panel'] == 'low' and all(prev[k] == v for k, v in r.items())
        expected.remove((int(r['rays']), r['method'], int(r['stress']), float(r['phase']), int(r['mass_g'])))
    assert not expected
    return recommendations, previous


def compare(raw, lower, upper, recommendations, previous):
    @lru_cache(maxsize=None)
    def evaluate(i):
        r, angle = POSES[i]
        assert 341 <= r <= 407
        x, y = cells(r, angle, 5)
        strict, lo, hi = raw[y, x], lower[y, x], upper[y, x]
        missing = int(np.count_nonzero(strict < 0))
        remaining = int(np.count_nonzero(lo < 0))
        assert 0 <= remaining <= missing
        return dict(cells=len(x), strict_unknown_cells=missing,
                    edge_bracketed_cells=missing-remaining, remaining_unknown_cells=remaining,
                    strict_max_known=int(strict.max()), edge_max_lower=int(lo.max()), edge_max_upper=int(hi.max()))

    result = []
    for r, prev in zip(recommendations, previous):
        i, mass = int(r['index']), int(r['mass_g'])
        if i == -1:
            extra = {}
            strict = bracketed = 'abstain'
        else:
            assert 0 <= i < len(POSES)
            reach, angle = POSES[i]
            assert (reach, angle) == (int(r['reach_mm']), int(r['bearing_deg']))
            extra = evaluate(i)
            peak = extra['strict_max_known']
            assert peak == int(prev['highestKnownBand'])
            strict = classify((peak, peak, extra['strict_unknown_cells'] > 0), mass, reach)
            bracketed = classify((extra['edge_max_lower'], extra['edge_max_upper'],
                                  extra['remaining_unknown_cells'] > 0), mass, reach)
        assert strict == prev['result']
        assert strict == 'unknown' or strict == bracketed
        result.append(dict(**r, **extra, strict=strict, bracketed=bracketed, changed=int(strict != bracketed)))
    return result


def summarize(data):
    print('rays method    pad   unique  strict P/F/U/A   bracketed P/F/U/A')
    for rays, pad, method in product((12, 24, 48), (0, 1), NAMES):
        group = [r for r in data if int(r['rays']) == rays and int(r['stress']) == pad and r['method'] == method]
        assert len(group) == 28
        unique = {(r['reach_mm'], r['bearing_deg']) for r in group if int(r['index']) >= 0}
        tallies = []
        for k in ('strict', 'bracketed'):
            c = Counter(r[k] for r in group)
            assert set(c) <= set(OUTCOMES)
            tallies.append('/'.join(str(c[v]) for v in OUTCOMES))
        print(f'{rays:4} {method:9} {pad} {len(unique):8}  {tallies[0]:16} {tallies[1]}')
    print('Strict to bracketed across all settings', Counter((r['strict'], r['bracketed']) for r in data))


def main():
    recommendations, previous = frozen()
    pdf, out = source_and_output(__doc__)
    raw, _, palette, imgs = readmaps(pdf)
    lower, upper, _ = edge_intervals(raw, imgs[1], palette)
    data = compare(raw, lower, upper, recommendations, previous)
    summarize(data)
    columns = list(dict.fromkeys(k for r in data for k in r))
    columns = [k for k in columns if k not in ('strict', 'bracketed', 'changed')] + ['strict', 'bracketed', 'changed']
    with (out / 'edge_check.csv').open('w', newline='', encoding='utf-8') as stream:
        writer = csv.DictWriter(stream, fieldnames=columns)
        writer.writeheader()
        writer.writerows(data)


if __name__ == '__main__':
    main()
