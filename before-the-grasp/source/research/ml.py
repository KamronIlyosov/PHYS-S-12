"""Retrospective measurement-budget test for the fixed-mount study.

Run after field.py and physics.py. 'python ml.py' executes all stages. To inspect
the decisions before scoring, run 'python ml.py sample', 'python ml.py predict'
and then 'python ml.py score'. No plot pixels are independent experiments.
"""
import argparse
import csv
import hashlib
import json
import math
from pathlib import Path

import numpy as np
from field import cells, point
from physics import mass_g, classify

BASE = Path(__file__).resolve().parent
RADII = np.arange(330, 419, 11)
CANDIDATES = np.arange(0, 360, 5)
MASSES = (5, 10, 15, 20, 30, 40, 60)
BUDGETS = (12, 24, 48)
PHASES = (0, 0.25, 0.5, 0.75)
METHODS = ('mean', 'nearest', 'linear', 'fourfold', 'ridge')
PANELS = ('low', 'high')
OFFSETS = (0, 1)
ERROR = 5
# The two samples correspond to h/R=1.6, 44 mm above ground, and
# h/R=3.2, 88 mm above ground. Use the latter for reconstruction only.
FIELDS = dict(low='band', high='upper')


def write_csv(filename, records):
    with (BASE / filename).open('w', newline='', encoding='utf8') as f:
        writer = csv.DictWriter(f, list(records[0]))
        writer.writeheader()
        writer.writerows(records)


def read_csv(filename):
    with (BASE / filename).open(encoding='utf8') as f:
        return list(csv.DictReader(f))


def checksum(filename):
    return hashlib.sha256((BASE / filename).read_bytes()).hexdigest()


def design():
    for panel in PANELS:
        for n in BUDGETS:
            for phase in PHASES:
                yield panel, n, phase, (np.arange(n)+phase)*(360/n)


def observations(img, angles, high):
    pts = np.array([[point(int(r), float(t), upper=high) for t in angles]
                    for r in RADII])
    return img[pts[..., 1], pts[..., 0]].astype(int)


def sample():
    # Only this stage and score() can open the full observed field.
    rows = []
    with np.load(BASE/'field.npz') as data:
        for panel, n, phase, angles in design():
            labels = observations(data[FIELDS[panel]], angles, panel=='high')
            for r, row in zip(RADII, labels):
                for t, code in zip(angles, row):
                    rows.append(dict(panel=panel, rays=n, phase=phase,
                                     radius_mm=r, bearing_deg=t, band=code))
    write_csv('ml_samples.csv', rows)


def features(theta, order, simple):
    orders = [4] if simple else np.arange(1, order+1)
    a = np.deg2rad(theta[:, None]*orders)
    return np.column_stack((np.ones(len(theta)), np.cos(a), np.sin(a)))


def ring(x, y, q, method, order=0, penalty=0.):
    """One radius. Inputs must be sorted in increasing angle [0,360)."""
    if not len(y):
        raise ValueError('Cannot learn an empty ring')
    if method == 'mean':
        return np.full(len(q), y.mean())
    if method == 'nearest':
        # Circular distance. Smaller numeric angle wins an exact tie.
        left = (np.searchsorted(x, q)-1) % len(x)
        right = (left+1) % len(x)
        dl = (q-x[left]) % 360
        dr = (x[right]-q) % 360
        return y[np.where(dl==dr, np.minimum(left, right),
                          np.where(dl<dr, left, right))].astype(float)
    if method == 'linear':
        return np.interp(q, x, y, period=360)
    simple = method == 'fourfold'
    f = features(x, order, simple)
    if simple:
        beta = np.linalg.lstsq(f, y, rcond=None)[0]
    else:
        assert method == 'ridge' and order*2 < len(x)
        reg = np.eye(f.shape[1])*penalty
        reg[0, 0] = 0.
        beta = np.linalg.solve(f.T@f+reg, f.T@y)
    return np.clip(features(q, order, simple)@beta, 0., 10.)


def fit_rings(x, labels, q, method, order, penalty):
    predictions = []
    for y in labels:
        valid = y >= 0
        predictions.append(ring(x[valid], y[valid], q, method, order, penalty))
    return np.array(predictions)


def tune(x, labels, method):
    """Pool held-out absolute band errors over radii and nonmissing labels."""
    folds = [(x//90)==k for k in range(4)]
    assert np.all(np.sum(folds, axis=0)==1)
    least = min(np.sum(labels[:, ~test]>=0, axis=1).min() for test in folds)
    params = ([(k, p) for k in (2, 4, 6, 8, 10) if 2*k < least
               for p in (.1, 1., 10.)] if method == 'ridge' else [(0, 0.)])
    if not params:
        raise ValueError('No eligible ridge order')
    choices = []
    for k, p in params:
        pred = np.empty_like(labels, dtype=float)
        for test in folds:
            pred[:, test] = fit_rings(x[~test], labels[:, ~test], x[test], method, k, p)
        err = np.abs(pred-labels)[labels >= 0]
        # Remove floating-point dust at exact integer thresholds.
        choices.append((round(float(err.mean()), 12), k, p,
                        int(math.ceil(round(float(err.max()), 10))), float(err.max())))
    return min(choices)


def geometry():
    """Get the exact scoring pixel coordinates without consulting any pixel values."""
    poses, xs, ys, starts = [], [], [], []
    for index, (r, a) in enumerate((r, a) for r in RADII for a in CANDIDATES):
        x, y = cells(int(r), int(a), ERROR)
        rr = np.hypot(x-413, 328.5-y)*110/74
        if rr.min()<RADII[0] or rr.max()>RADII[-1]:
            continue
        poses.append((index, int(r), int(a)))
        starts.append(len(xs))
        xs.extend(x)
        ys.extend(y)
    assert len(poses) == 7*72
    x = np.array(xs)
    y = np.array(ys)
    polar_r = np.hypot(x-413, 328.5-y)*110/74
    polar_t = np.degrees(np.arctan2(328.5-y, x-413)) % 360
    # Between adjacent rings, interpolate ordinal estimates before rounding.
    left = np.minimum(np.floor((polar_r-330)/11).astype(int), len(RADII)-2)
    weight = (polar_r-RADII[left])/11
    assert (weight>=0).all() and (weight<=1).all()
    return poses, np.array(starts), x, y, polar_t, left, weight


def project(g, x, labels, method, order, penalty):
    """Predict each footprint's worst band using only the permitted samples."""
    poses, starts, xx, yy, t, left, w = g
    scores = np.zeros(len(t))
    for i, r in enumerate(RADII):
        idx = (left==i) | (left+1==i)
        good = labels[i] >= 0
        vals = ring(x[good], labels[i, good], t[idx], method, order, penalty)
        scores[idx] += vals*np.where(left[idx]==i, 1-w[idx], w[idx])
    # A missing sample at a required pixel cannot be repaired by fitting.
    missing = [point(int(RADII[i]), float(x[j])) for i, j in zip(*np.where(labels<0))]
    bad = np.isin(yy*1000+xx, [y0*1000+x0 for x0,y0 in missing])
    return np.maximum.reduceat(scores, starts), np.logical_or.reduceat(bad, starts)


def discretize(z):
    return np.clip(np.floor(z+0.5+1e-10), 0, 10).astype(int)


def predict():
    """Freeze all choices before calling score(). Never reads field.npz or field.json."""
    by_group = {}
    for row in read_csv('ml_samples.csv'):
        key = row['panel'], int(row['rays']), float(row['phase'])
        by_group.setdefault(key, []).append(row)
    g = geometry()
    poses = g[0]
    choices, diagnostics, fitted = [], [], []
    g_upper = np.array([mass_g(k, upper=True) for k in range(11)])
    for panel, n, phase, x in design():
        samples = by_group[panel, n, phase]
        check = [(int(s['radius_mm']),float(s['bearing_deg'])) for s in samples]
        assert check == [(r,a) for r in RADII for a in x]
        labels = np.array([int(s['band']) for s in samples]).reshape(len(RADII), n)
        for method in METHODS:
            mae, order, penalty, pad, peak = tune(x, labels, method)
            row = dict(panel=panel, rays=n, phase=phase, method=method)
            diagnostics.append(dict(**row, nValid=int((labels>=0).sum()),
                                   nMissing=int((labels<0).sum()), order=order,
                                   penalty=penalty, cvMae=mae, maxError=round(peak,10),
                                   cvPad=pad))
            fitted.append(fit_rings(x, labels, CANDIDATES, method, order, penalty))
            if panel != 'low':
                continue
            scores, bad = project(g, x, labels, method, order, penalty)
            for stress in OFFSETS:
                codes = discretize(scores + stress*pad)
                limits = g_upper[codes]
                for mass in MASSES:
                    possible = np.flatnonzero((mass>limits)&~bad)
                    if len(possible):
                        i = min(possible, key=lambda j: (poses[j][1],limits[j],poses[j][2]))
                        k, r, a = poses[i]
                        band = int(codes[i])
                    else:
                        k, r, a, band = -1, '', '', ''
                    choices.append(dict(**row,stress=stress,mass_g=mass,index=k,
                                        reach_mm=r,bearing_deg=a,predictedWorstBand=band))
    write_csv('ml_tuning.csv', diagnostics)
    np.save(BASE/'ml_fitted.npy', np.round(fitted, 12))
    write_csv('ml_recommendations.csv', choices)
    files = ['ml_samples.csv','ml_tuning.csv','ml_fitted.npy','ml_recommendations.csv']
    (BASE/'ml_freeze.json').write_text(json.dumps({f:checksum(f) for f in files}, indent=2)+'\n')


def score():
    freeze = json.loads((BASE/'ml_freeze.json').read_text())
    for f, expected in freeze.items():
        if checksum(f)!=expected:
            raise ValueError(f'File changed after prediction: {f}')
    records = read_csv('ml_recommendations.csv')
    tuning = read_csv('ml_tuning.csv')
    fitted = np.load(BASE/'ml_fitted.npy')
    assert len(records)==len(BUDGETS)*len(PHASES)*len(METHODS)*len(OFFSETS)*len(MASSES)
    poses = geometry()[0]
    with np.load(BASE/'field.npz') as data:
        reference = data['5-0']
        for i,r,a in poses:
            assert tuple(data['poses'][i])==(r,a)
        gold = {p:observations(data[FIELDS[p]], CANDIDATES, p=='high') for p in PANELS}
        # Confirm the frozen training inputs came from this version of the source.
        sources = iter(read_csv('ml_samples.csv'))
        for p,n,phase,x in design():
            actual = observations(data[FIELDS[p]],x,p=='high').ravel()
            assert np.array_equal(actual,[int(next(sources)['band']) for _ in actual])
    mae = {}
    for info, pred in zip(tuning, fitted):
        p = info['panel']
        n = int(info['rays'])
        phase = float(info['phase'])
        x = (np.arange(n)+phase)*(360/n)
        held = ~np.isin(CANDIDATES,x)
        good = (gold[p]>=0)&held[None,:]
        err = np.abs(pred-gold[p])[good]
        info.update(nTest=len(err), nExcluded=int((~good & held[None,:]).sum()),
                    testMae=round(float(err.mean()), 6))
        mae[p,n,phase,info['method']] = float(err.mean()), int(info['cvPad'])
    assert len(mae)==len(tuning)==len(fitted)
    write_csv('ml_reconstruction.csv', tuning)
    reference_decisions = {}
    for m in MASSES:
        valid = [(r, mass_g(int(reference[i,1])), a) for i,r,a in poses
                 if classify(reference[i],m,r)=='pass']
        reference_decisions[m] = min(valid) if valid else None
    for rec in records:
        i, m = int(rec['index']), int(rec['mass_g'])
        optimum = reference_decisions[m]
        r0, _, a0 = optimum if optimum else ('','','')
        result, extra, actual, missing = 'abstain','','',''
        if i>=0:
            r,a = int(rec['reach_mm']), int(rec['bearing_deg'])
            assert (i,r,a) in poses
            assert m>mass_g(int(rec['predictedWorstBand']))
            result = classify(reference[i],m,r)
            actual, missing = int(reference[i,1]), int(reference[i,2])
            if result=='pass':
                assert optimum and r>=r0
                extra = r-r0
        rec.update(fullMapReach_mm=r0,fullMapBearing_deg=a0,
                   highestKnownBand=actual,anyMissing=missing,result=result,
                   addedReach_mm=extra,missed=int(bool(optimum) and result!='pass'))
    write_csv('ml_decisions.csv', records)
    rows = []
    for n in BUDGETS:
        for s in OFFSETS:
            for method in METHODS:
                group = [rec for rec in records if int(rec['rays'])==n and
                         int(rec['stress'])==s and rec['method']==method]
                assert len(group)==28
                counts = [sum(rec['result']==status for rec in group)
                          for status in ('pass','fail','unknown','abstain')]
                assert sum(counts)==len(group)
                ok,fail,unknown,abstain = counts
                extra = [rec['addedReach_mm'] for rec in group if rec['result']=='pass']
                def avg(panel,field=0):
                    return round(float(np.mean([mae[panel,n,f,method][field]
                                                for f in PHASES])),4)
                opportunities = sum(bool(rec['fullMapReach_mm']) for rec in group)
                rows.append(dict(rays=n, method=method, stress=bool(s),
                                 n=len(group), attempts=len(group)-abstain, verified=ok,
                                 falsePass=fail, unresolved=unknown,
                                 opportunities=opportunities, missed=opportunities-ok,
                                 abstained=abstain, regretMm=round(float(np.mean(extra)),3) if ok else None,
                                 maeLow=avg('low'),maeHigh=avg('high'),cvPad=avg('low',1)))
    settings = dict(massesG=MASSES,phases=PHASES,eligibleRadiiMm=RADII[1:-1].tolist(),
                    centerErrorMm=ERROR,fitRadiiMm=RADII.tolist(),fitSectors=4,
                    lowPlaneMm=44,highPlaneMm=88,
                    referenceMm=[v[0] if v else None for v in reference_decisions.values()],
                    recommendationSHA256=freeze['ml_recommendations.csv'])
    (BASE/'ml.json').write_text(json.dumps(dict(settings=settings,rows=rows),
                                          separators=(',',':'),allow_nan=False)+'\n')
    print('rays  model      stress  recommended verified false unknown missed  extra-mm  MAE44 MAE88 pad')
    for row in rows:
        print('{rays:>4}  {method:<10} {stress!s:<7} {attempts:>6}/{n:<3} {verified:>6} {falsePass:>6}'
              ' {unresolved:>6} {missed:>6} {regretMm!s:>8} {maeLow:>7.3f} {maeHigh:>5.3f} {cvPad:>4.2f}'.format(**row))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', nargs='?', choices=('all','sample','predict','score'), default='all')
    stage = parser.parse_args().stage
    for fn in (sample,predict,score):
        if stage in ('all',fn.__name__):
            fn()
