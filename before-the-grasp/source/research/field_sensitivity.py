"""Counterfactual edge sensitivity only. Primary digitization is unchanged.
Run python field_sensitivity.py [wolf.pdf] [--out folder] next to field.py.
"""
import math, json
from itertools import product
import numpy as np
import field

MASSES=(5,10,15,20,30,40,60)
def edge_intervals(z,im,palette):
    """Bracket likely antialiasing using only consecutive exact neighbors."""
    lo,hi=z.copy(),z.copy()
    y,x=np.indices(z.shape)
    # A conservative interior of the colored map (one border pixel excluded).
    radius=np.hypot(x-413,y-328.5)
    inside=(x>=98)&(x<=725)&(y>=14)&(y<=627)&(radius>=2.67*74)
    yy,xx=np.where(inside&(z<0))
    neighbors=np.stack([z[yy+i,xx+j] for i,j in product((-1,0,1),repeat=2)],axis=1)
    low=np.where(neighbors<0,11,neighbors).min(1)
    high=neighbors.max(1)
    pair=high-low==1
    yy,xx,low,high=[a[pair] for a in (yy,xx,low,high)]
    colors=np.asarray(im,dtype=float)[yy,xx]
    left=palette[low].astype(float)
    slope=palette[high].astype(float)-left
    fraction=np.clip(((colors-left)*slope).sum(1)/(slope*slope).sum(1),0,1)
    residual=np.abs(colors-(left+fraction[:,None]*slope)).max(1)
    ok=residual<=2.0
    lo[yy[ok],xx[ok]]=low[ok]
    hi[yy[ok],xx[ok]]=high[ok]
    assert np.all(lo[z>=0]==z[z>=0]) and np.all(hi[z>=0]==z[z>=0])
    assert np.all((hi==lo)|(hi==lo+1))
    assert np.all(inside[hi>=0])
    return lo,hi,inside

def mass(i,upper):
    if i<0: return math.inf if upper else 0.
    if upper and i==10: return math.inf
    v=0. if (not upper and i==0) else (int(i)+4+int(upper))/10
    drag=.5*1.2*.00352*(4.9*v)**2
    return 1000*max(drag/.30,drag*44/20)/9.81

def score(rows):
    """Known lower violation wins even under incomplete coverage."""
    counts={'pass':0,'fail':0,'unresolved':0}
    first={}; bymass={}; fixed={str(angle):{} for angle in (0,30,45)}
    for m in MASSES:
        per={'pass':0,'fail':0,'unresolved':0}
        passes=[]
        for (r,a),(l,h,miss) in zip(field.POSES,rows):
            status=('fail' if mass(l,False)>m else
                    'pass' if (not miss and mass(h,True)<m) else 'unresolved')
            counts[status]+=1
            per[status]+=1
            if status=='pass': passes.append((r,h,a))
        first[str(m)]=list(min(passes)[::2]) if passes else None
        bymass[str(m)]=per
        for angle,choices in fixed.items():
            choices[str(m)]=min((r for r,h,a in passes if a==int(angle)),default=None)
    return dict(counts=counts,by_mass_g=bymass,preferred_pose_mm_deg=first,fixed_angle_reach_mm=fixed)

def analysis(z,lo,hi,inside,rad,shifts):
    raw=[]; alt=[]
    masks=np.zeros(z.shape,dtype=bool)
    missing=edge=outside=interior=0
    for r,a in field.POSES:
        x0,y0=field._disk(*field.center(r,a),rad)
        x=(x0+np.array(shifts)[:,0,None]).ravel()
        y=(y0+np.array(shifts)[:,1,None]).ravel()
        masks[y,x]=True
        v=z[y,x]
        raw_miss=bool((v<0).any())
        new_miss=bool((lo[y,x]<0).any())
        assert not new_miss or raw_miss
        raw.append((int(v.max()),int(v.max()),raw_miss))
        alt.append((int(lo[y,x].max()),int(hi[y,x].max()),new_miss))
        if raw_miss:
            missing+=1
            if not new_miss: edge+=1
            elif not inside[y,x].all(): outside+=1
            else: interior+=1
    assert missing==edge+outside+interior
    a=score(raw); b=score(alt)
    assert a['counts']['pass']<=b['counts']['pass'] and a['counts']['fail']<=b['counts']['fail']
    union=int(masks.sum())
    unknown=int(np.sum(masks&(z<0)))
    edges=int(np.sum(masks&(z<0)&(lo>=0)))
    outer=int(np.sum(masks&~inside))
    return dict(pose_count=len(raw),partial_strict=missing,only_edge_like=edge,
                touches_map_limit=outside,other_unknown_interior_only=interior,
                partial_bracketed=missing-edge,unique_cells=union,unknown_cells_strict=unknown,
                bracketed_edge_cells=edges,map_limit_cells=outer,
                other_unknown_cells=unknown-edges-outer,strict=a,bracketed=b)

def main():
    source,out=field.source_and_output(__doc__)
    z,_,palette,imgs=field.readmaps(source)
    lo,hi,inside=edge_intervals(z,imgs[1],palette)
    res=dict(method='Sensitivity exercise only. When exact neighbors in a 3x3 patch span precisely two adjacent bands and the unknown color is within 2 RGB levels per channel of a convex blend of those colors, retain both bands as an interval. No recursion or extrapolation. This cannot establish the true cause of an off-palette pixel.',
             domain='Interior of lower plot, inclusive x=98..725, y=14..627, radius >=2.67R. Any out-of-domain hit takes precedence over residual unknown interior hits. Counts refer to unique cells in a union of disks or whole poses, as labeled.',
             object='Seven masses at zero clocking error. All error radii <12 mm. Unit drag coefficient, air density 1.20, 4.9 m/s, coefficient of friction 0.30, frontal area 0.00352 m², height of action 44 mm, base radius 20 mm, gravity 9.81 m/s². Unknown includes equality and unresolved intervals.',
             nominal={},cases={})
    for key,shifts in [('nominal',field.SHIFTS[:1]),('cases',field.SHIFTS)]:
        for e,w in field.CASES:
            d=analysis(z,lo,hi,inside,e+w,shifts)
            res[key][f'{e}-{w}']=d
            print(key,e,w,'incomplete',d['partial_strict'],'edge only',d['only_edge_like'],
                  'geometric',d['touches_map_limit'],'other',d['other_unknown_interior_only'],
                  d['strict']['counts'],d['bracketed']['counts'])
    (out/'field_sensitivity.json').write_text(json.dumps(res,indent=2,ensure_ascii=False)+'\n')
if __name__=='__main__': main()
