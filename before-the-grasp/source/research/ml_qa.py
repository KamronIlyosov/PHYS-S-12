"""Independent checks for ml.py. Run 'python ml_qa.py' after 'python ml.py'."""
from collections import Counter
import csv
import json
import math
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

import numpy as np

ROOT = Path(__file__).resolve().parent


def read(name):
    with (ROOT/name).open(encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f))


def test_isolation():
    # No field values apart from sampled observations in this directory.
    with tempfile.TemporaryDirectory(dir=ROOT) as folder:
        tmp = Path(folder)
        for name in ('field.py', 'physics.py', 'ml.py', 'ml_samples.csv'):
            shutil.copyfile(ROOT/name, tmp/name)
        subprocess.run([sys.executable,'ml.py','predict'],cwd=tmp,check=True)
        assert (tmp/'ml_recommendations.csv').read_bytes()==(ROOT/'ml_recommendations.csv').read_bytes()
        assert not (tmp/'field.npz').exists()
        # A change after hashing must stop scoring before the full map is read.
        with (tmp/'ml_recommendations.csv').open('ab') as f:
            f.write(b'changed')
        p = subprocess.run([sys.executable,'ml.py','score'],cwd=tmp,
                           text=True,capture_output=True)
        assert p.returncode and 'File changed after prediction: ml_recommendations.csv' in p.stderr


def fit(tx, ty, q, name, k, penalty):
    """Independent CV curves, using augmented least squares for ridge."""
    if name=='mean':
        return np.full(len(q),ty.mean())
    if name=='nearest':
        diffs = np.abs(tx[:,None]-q)
        return ty[np.minimum(diffs,360-diffs).argmin(axis=0)]
    if name=='linear':
        return np.interp(q,np.r_[tx-360,tx,tx+360],np.tile(ty,3))
    def basis(t):
        a = np.deg2rad(t[:,None]*([4] if name=='fourfold' else np.arange(1,k+1)))
        return np.column_stack([np.ones(len(t)),np.sin(a),np.cos(a)])
    X = basis(tx)
    if name=='ridge':
        X = np.vstack((X, math.sqrt(penalty)*np.eye(X.shape[1])[1:]))
        ty = np.r_[ty,np.zeros(2*k)]
    return np.clip(basis(q)@np.linalg.lstsq(X,ty,rcond=None)[0],0,10)


def test_folds():
    groups = {}
    blocked = {}
    for s in read('ml_samples.csv'):
        if int(s['band'])>=0:
            key = (s['panel'],s['rays'],s['phase'],int(s['radius_mm']))
            groups.setdefault(key,[]).append((float(s['bearing_deg']),int(s['band'])))
        elif s['panel']=='low':
            angle = math.radians(float(s['bearing_deg']))
            length = int(s['radius_mm'])*74/110
            pt = round(round(413+length*math.cos(angle),10)), round(round(328.5-length*math.sin(angle),10))
            blocked.setdefault((s['rays'],s['phase']),set()).add(pt)
    fitted = np.load(ROOT/'ml_fitted.npy')
    frozen = read('ml_recommendations.csv')
    # Independent evaluation of spatial predictions at cell centers.
    from field import cells
    pos = [(r,a) for r in range(341,408,11) for a in range(0,360,5)]
    disks = [np.array(cells(r,a,5)).T for r,a in pos]
    starts = np.cumsum([0]+[len(z) for z in disks[:-1]])
    pts = np.concatenate(disks)
    radius = np.hypot(pts[:,0]-413,328.5-pts[:,1])*110/74
    bearing = np.degrees(np.arctan2(328.5-pts[:,1],pts[:,0]-413)) % 360
    w = np.maximum(1-np.abs(radius[None,:]-np.arange(330,419,11)[:,None])/11,0)
    assert np.allclose(w.sum(axis=0),1)
    allowed = {key:[j for j,d in enumerate(disks) if not any(tuple(px) in holes for px in d)]
               for key,holes in blocked.items()}
    for ix, row in enumerate(read('ml_tuning.csv')):
        model = row['method']
        k,p = int(row['order']),float(row['penalty'])
        errs = []
        nmin = 100
        value = np.zeros(len(pts))
        for ring, r in enumerate(range(330,419,11)):
            x,y = np.array(groups[row['panel'],row['rays'],row['phase'],r]).T
            refit = fit(x,y,np.arange(0,360,5),model,k,p)
            assert np.allclose(refit,fitted[ix,ring],rtol=0,atol=2e-9)
            if row['panel']=='low':
                idx=w[ring]>0
                value[idx]+=w[ring,idx]*fit(x,y,bearing[idx],model,k,p)
            for s in range(0,360,90):
                hold = (s<=x)&(x<s+90)
                nmin = min(nmin,len(x[~hold]))
                pred = fit(x[~hold],y[~hold],x[hold],model,k,p)
                errs.extend(np.abs(pred-y[hold]))
        if model=='ridge':
            assert k in [2,4,6,8,10] and p in [.1,1,10] and 2*k<nmin
        assert len(errs)==int(row['nValid'])
        assert math.isclose(np.mean(errs),float(row['cvMae']),abs_tol=1e-8)
        assert math.isclose(max(errs),float(row['maxError']),abs_tol=1e-8)
        assert math.ceil(round(max(errs),8))==int(row['cvPad'])
        if row['panel']=='low':
            worst=np.maximum.reduceat(value,starts)
            valid=allowed[row['rays'],row['phase']]
            entries=[s for s in frozen if s['rays']==row['rays'] and
                     s['phase']==row['phase'] and s['method']==model]
            assert len(entries)==14
            for s in entries:
                pad=math.ceil(round(max(errs),8))*int(s['stress'])
                codes=np.clip(np.floor(worst+0.5000000001)+pad,0,10)
                mass=int(s['mass_g'])
                limit=1000*.6*.00352*(4.9*(codes+5)/10)**2/(.30*9.81)
                options=[(pos[j][0],int(codes[j]),pos[j][1]) for j in valid
                         if int(codes[j])<10 and limit[j]<mass]
                if options:
                    assert min(options)==tuple(int(s[i]) for i in
                        ('reach_mm','predictedWorstBand','bearing_deg'))
                else:
                    assert int(s['index'])==-1


def test_scoring():
    # Independent square/disk intersection, then direct friction formula.
    # Sliding governs since 0.3 < 20/44, with centered force, no vertical load.
    field = np.load(ROOT/'field.npz')
    z = field['band']
    truth = {}
    for index,(r,t) in enumerate(field['poses']):
        if not 341<=r<=407:
            continue
        c = 413 + r*74/110*math.cos(math.radians(t))
        d = 328.5 - r*74/110*math.sin(math.radians(t))
        Y,X = np.mgrid[round(d)-8:round(d)+9,round(c)-8:round(c)+9]
        on = np.zeros_like(X,dtype=bool)
        for dx,dy in [(0,0),(0,2),(0,-2),(-2,0),(2,0)]:
            u = np.maximum(0,np.abs(X-c-dx)-.5)
            v = np.maximum(0,np.abs(Y-d-dy)-.5)
            on |= np.hypot(u,v)<=5*74/110+1e-9
        pixels = z[Y[on],X[on]]
        k = int(pixels.max())
        assert tuple(field['5-0'][index])==(k,k,int(pixels.min()<0))
        coeff = 1000*(1.20/2)*0.04*0.088*4.9**2/(.30*9.81)
        lo = 0 if k<=0 else coeff*((k+4)/10)**2
        hi = math.inf if k==10 or pixels.min()<0 else coeff*((k+5)/10)**2
        truth[index] = r,t,lo,hi
    assert len(truth)==504
    cases = {}
    simple = {}
    for row in read('ml_decisions.csv'):
        mass = int(row['mass_g'])
        i = int(row['index'])
        group = int(row['rays']), row['method'], bool(int(row['stress']))
        key = group[:2]+(row['phase'],mass)
        if group[2]:
            if i>=0:
                assert simple[key]>=0 and truth[i][0]>=truth[simple[key]][0]
        else:
            simple[key] = i
        r0,_,a0 = min((r,hi,a) for r,a,lo,hi in truth.values() if mass>hi)
        assert (r0,a0)==(int(row['fullMapReach_mm']),int(row['fullMapBearing_deg']))
        if i<0:
            state = 'abstain'
        else:
            r,a,lo,hi = truth[i]
            assert (r,a)==(int(row['reach_mm']),int(row['bearing_deg']))
            state = 'pass' if mass>hi else 'fail' if mass<lo else 'unknown'
            if state=='pass':
                assert int(row['addedReach_mm'])==r-r0
        assert row['result']==state
        cases.setdefault(group,Counter())[state]+=1
    summary=json.loads((ROOT/'ml.json').read_text())
    assert len(cases)==len(summary['rows'])==30
    for row in summary['rows']:
        cnt = cases[row['rays'],row['method'],row['stress']]
        assert sum(cnt.values())==row['n']==28
        assert cnt['pass']==row['verified'] and cnt['abstain']==row['abstained']
        assert cnt['fail']==row['falsePass'] and cnt['unknown']==row['unresolved']
        assert row['missed']==28-cnt['pass'] and row['attempts']==28-cnt['abstain']


if __name__=='__main__':
    if not __debug__:
        raise SystemExit('Enable Python assertions for this check')
    for test in (test_isolation,test_folds,test_scoring):
        test()
        print(test.__name__, 'passed')
