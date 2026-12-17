"""Digitize Wolf et al., Fig. 20, and bound the largest known outward band
over position errors. Python 3.10+, numpy, Pillow, pypdf. Usage
    python field.py [file.pdf] [--out folder]
Outputs contain derived spatial readings, never independent flight trials.
"""
from pathlib import Path
import argparse, csv, hashlib, json, math
from urllib.request import urlopen
import numpy as np
from pypdf import PdfReader

URL='https://elib.dlr.de/223206/1/ELIB-Eintrag-2024-WolfCh-223206-PaperPublished.pdf'
SHA='87935f8025a96545b20d57bffea664f81ec0710cad86148228262382717a1904'
SCALE=74/110  # px/mm
SHIFTS=((0,0),(-2,0),(2,0),(0,-2),(0,2))
POSES=[(r,a) for r in range(330,419,11) for a in range(0,360,5)]
CASES=[(err,width) for width in (0,20) for err in (0,5,10)]
AUDIT=[(r,a) for r in (330,374) for a in (0,30)]+[(r,a) for r in (341,396) for a in (15,105,195,285)]
CENTER_X=413.0
def center(r,angle,upper=False):
    t=math.radians(angle)
    return (CENTER_X+SCALE*r*math.cos(t),(469.5 if upper else 328.5)-SCALE*r*math.sin(t))
def point(r,angle,upper=False):
    """Nearest integer pixel, ties to even. For sparse observations only."""
    return tuple(round(round(float(v),10)) for v in center(r,angle,upper))
def _disk(x,y,radius):
    """Pixel cells (closed unit squares) intersecting a closed disk. Include ties."""
    r=radius*SCALE
    coords=lambda a:np.arange(math.ceil(a-r-.500000001),math.floor(a+r+.500000001)+1)
    xx,yy=coords(x),coords(y)
    d2=np.maximum(abs(xx-x)-.5,0)**2+np.maximum(abs(yy[:,None]-y)-.5,0)**2
    j,i=np.nonzero(d2<=r*r+1e-9)
    return xx[i],yy[j]
def cells(r,angle,radius,upper=False,shifts=None):
    """Deduplicated x,y integer arrays of cells under all registrations."""
    if shifts is None: shifts=SHIFTS
    x,y=_disk(*center(r,angle,upper),radius)
    p=np.unique(np.concatenate([np.column_stack((x+dx,y+dy)) for dx,dy in shifts]),axis=0)
    return p[:,0],p[:,1]
def readmaps(source):
    if hashlib.sha256(source).hexdigest()!=SHA:
        raise ValueError('Different document edition. Recheck image dimensions, ticks and legend.')
    from io import BytesIO
    imgs=[im.image.convert('RGB') for im in PdfReader(BytesIO(source)).pages[12].images]
    assert [i.size for i in imgs]==[(743,876),(743,735)]
    pal=np.array([imgs[0].getpixel((x,34)) for x in (312,336,370,400,436,468,501,534,566,599,624)])
    assert len(set(map(tuple,pal)))==11
    maps=[]
    for im,cy in zip(imgs,(469.5,328.5)):
        a=np.asarray(im)
        z=np.full(a.shape[:2],-1,dtype=np.int8)
        for j,c in enumerate(pal): z[np.all(a==c,axis=2)]=j
        # Keep the plot outside the vehicle overlay only. Colors in the
        # legend and other marks must not masquerade as valid samples.
        y,x=np.ogrid[:z.shape[0],:z.shape[1]]
        z[(np.abs(y-cy)>=321)|(abs(x-413)>=321)|((x-413)**2+(y-cy)**2<(2.67*74)**2)]=-1
        maps.append(z)
    return maps[1],maps[0],pal,imgs
def case(z,r,a,radius):
    x,y=_disk(*center(r,a),radius)
    dx,dy=np.array(SHIFTS).T
    X,Y=x+dx[:,None],y+dy[:,None]
    assert X.min()>=0 and Y.min()>=0 and X.max()<z.shape[1] and Y.max()<z.shape[0]
    bins=z[Y,X]
    maximum=int(bins.max())
    imax=int(bins[0].max())
    k,i=np.unravel_index(bins.argmax(),bins.shape)
    witness=[int(X[k,i]),int(Y[k,i]),*SHIFTS[k]] if maximum>=0 else None
    return ([maximum,maximum,bool(np.any(bins<0))],[imax,imax,bool(np.any(bins[0]<0))],
            witness,bins.max(1), (bins<0).sum(1), len(x))
def build(z,up,out):
    data={'poses':POSES,'cases':{},'nominal':{},'witness':{}}
    arrays={'poses':np.array(POSES),'band':z,'upper':up,'center':np.array([z[point(*p)[::-1]] for p in POSES])}
    for e,w in CASES:
        key=f'{e}-{w}'
        results=[case(z,r,a,e+w) for r,a in POSES]
        for name,res in zip(('cases','nominal','witness'),zip(*results)):
            data[name][key]=list(res)
        arrays[key]=np.array(data['cases'][key],dtype=np.int8)
        for i,label in enumerate(('shift_max','shift_missing','count'),start=3):
            arrays[f'{key}_{label}']=np.array([row[i] for row in results])
    np.savez_compressed(out/'field.npz',**arrays)
    (out/'field.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
    return data,arrays
def audit(out,data,arr,images,palette):
    """Check calibration against the five major ticks and a separate legend row."""
    lower=np.asarray(images[1])
    key=np.asarray(images[0])[48]
    def ticks(line):
        ix=np.flatnonzero((line==0).all(1))
        marks=[float(g.mean()) for g in np.split(ix,np.where(np.diff(ix)>1)[0]+1) if len(g)>=3]
        return marks[1:-1]  # exclude the outer frame
    xs,ys=ticks(lower[8]),ticks(lower[:,94])
    assert xs==[117.,265.,413.,561.,709.]
    assert ys==[32.5,180.5,328.5,476.5,624.5]
    # Independent legend readout: all long constant-color segments, in order.
    edges=np.r_[305,np.flatnonzero(np.any(np.diff(key[305:632].astype(int),axis=0),axis=1))+306,632]
    runs=[(int(i),int(j)-1) for i,j in zip(edges,edges[1:]) if j-i>=12]
    assert len(runs)==11 and all(np.array_equal(key[l],c) for (l,_),c in zip(runs,palette))
    with (out/'field_audit.csv').open('w',newline='',encoding='utf-8') as f:
        w=csv.writer(f)
        w.writerow('reach_mm angle_deg origin x_px y_px red green blue center_band legend_start_column legend_end_column central_3x3_match_count shift_max_nominal shift_left shift_right shift_up shift_down robust_0mm_incomplete robust_5mm_max_known robust_5mm_incomplete'.split())
        for j,(r,a) in enumerate(AUDIT):
            # Reconstruct physical coordinates from opposite tick endpoints.
            b=math.radians(a)
            x=round(round(xs[0]+(xs[-1]-xs[0])*(4+r*math.cos(b)/110)/8,10))
            y=round(round(ys[-1]-(ys[-1]-ys[0])*(4+r*math.sin(b)/110)/8,10))
            assert (x,y)==point(r,a)
            rgb=lower[y,x]
            found=[m for m,(l,_) in enumerate(runs) if np.array_equal(key[l],rgb)]
            i=POSES.index((r,a))
            assert found==[int(arr['center'][i])],(r,a,found)
            k=found[0]
            size=int((lower[y-1:y+2,x-1:x+2]==rgb).all(2).sum())
            assert size==9
            w.writerow([r,a,'prior' if j<4 else 'sheet',x,y,*rgb,k,*runs[k],size,
                        *arr['0-0_shift_max'][i],int(data['cases']['0-0'][i][2]),
                        arr['5-0'][i,0],arr['5-0'][i,2]])
    summary={}
    with (out/'field_cases.csv').open('w',newline='',encoding='utf-8') as f:
        w=csv.writer(f)
        w.writerow('reach_mm angle_deg center_error_mm footprint_radius_mm cells_per_registration nominal_max_known_band nominal_unknown_count robust_max_known_band robust_incomplete witness_x_px witness_y_px witness_dx_px witness_dy_px max_nominal max_left max_right max_up max_down unknown_nominal unknown_left unknown_right unknown_up unknown_down'.split())
        for e,extent in CASES:
            k=f'{e}-{extent}'
            limit=arr[k+'_shift_max']; miss=arr[k+'_shift_missing']
            assert np.array_equal(limit.max(1),arr[k][:,0])
            assert np.array_equal(limit.max(1),arr[k][:,1])
            assert np.array_equal(miss.max(1)>0,arr[k][:,2])
            for i,(r,a) in enumerate(POSES):
                witness=data['witness'][k][i]
                if witness is not None:
                    x,y,dx,dy=witness
                    assert arr['band'][y,x]==arr[k][i,0]
                    cx,cy=center(r,a)
                    d=math.hypot(max(0,abs(x-dx-cx)-.5),max(0,abs(y-dy-cy)-.5))
                    assert d<=(e+extent)*SCALE+1e-8
                w.writerow([r,a,e,extent,arr[k+'_count'][i],limit[i,0],miss[i,0],arr[k][i,0],
                            int(arr[k][i,2]),*(witness or [None]*4),*limit[i],*miss[i]])
            summary[k]=dict(incomplete=int(arr[k][:,2].sum()),
                incomplete_nominal=int(np.sum(miss[:,0]>0)),
                all_unknown=int(np.sum(limit.max(1)<0)),
                higher_known_max_with_shifts=int(np.sum(limit.max(1)>limit[:,0])))
    assert len(POSES)==648 and len(set(POSES))==648
    # Increasing the radius must include every old cell for each registration.
    for prev,nxt in zip(CASES,CASES[1:]):
        left,right=[f'{e}-{f}' for e,f in (prev,nxt)]
        for suffix in ('_count','_shift_max','_shift_missing'):
            assert np.all(arr[left+suffix]<=arr[right+suffix])
    assert len(_disk(10,10,0)[0])==1 and len(_disk(10.5,10.5,0)[0])==4
    assert np.array_equal(arr['center'][:8:6],[10,1])
    assert np.array_equal(arr['center'][288:296:6],[9,1])
    meta=dict(
        attribution='C. Wolf, D. Schanz, C. Schwarz, A. Heintz, J. Bosbach, T. Strübing and A. Schröder (2024), Experiments in Fluids 65, 152, Fig. 20. Digitized and masked for this analysis.',
        license='https://creativecommons.org/licenses/by/4.0/',doi='https://doi.org/10.1007/s00348-024-03880-3',
        source_pdf=URL,sha256=SHA,page=13,nominal_center_px=[413,328.5],
        upper_center_px=[413,469.5],x_ticks_px=xs,y_ticks_px=ys,
        legend_rgb=palette.tolist(),legend_runs_row_48=runs,
        units='Pixel centers have integer coordinates from top left. Forward is +x. Bearings increase toward +y, up in the plot. Scale is 74 pixels per 110 mm. This does not create physical resolution beyond the published approximately 5 mm grid.',
        source_checks='Section 2.1 gives 0.22 m rotor diameter. Table 1 lists 915 g and 4.9 m/s reference hover speed. The Fig. 20b plane at a quarter of h is 44 mm above the surface, h/R = 1.6. Fig. 20a samples 88 mm, h/R = 3.2. No interpolation between planes.',
        bands='Exact legend colors only. For nonnegative outward flow, band 0 spans 0 to 0.5. Bands i=1..9 span (i+4)/10 to (i+5)/10. Band 10 starts at 1.4 with no finite upper bound. All bounds are conservative. The values are normalized time-mean radial velocity, not gusts.',
        coverage='Mask the central region inside 2.67R to avoid the vehicle overlay and exclude non-plot regions. Nonmatching colors including contour edges are unknown. Only the annulus swept by the specified poses and errors is intended for analysis.',
        cases='Keys are error radius in mm, a hyphen, and footprint radius in mm. Their sum gives the radius of the closed disk. Include every touched unit pixel square. At a shared edge count both pixels, even for a disk of radius zero. Point samples used in sparse fitting alone use nearest with ties to even.',
        case_tuple='Both first entries give the largest known band over touched cells, or -1 if none. Bin endpoints provide lower and upper speed limits only if coverage is complete. A true third entry marks missing data and precludes a finite upper bound. The known lower bound can still disprove a pass.',
        registration_px=SHIFTS,
        witness='Pixel x, pixel y, horizontal shift, vertical shift for the first known worst pixel. Nominal origin wins ties, followed by left, right, up and down, then row order. The nominal table uses only the nominal origin.',
        npz='poses and case arrays follow the JSON order. band and upper are masked lower and upper rasters. center is the nominal nearest pixel. Suffixes _shift_max and _shift_missing give per-registration results and _count is the disk cell count per registration.',
        audit='Four prior readings and eight positions from the experiment sheet were checked by recomputing positions from extreme ticks and matching the center RGB against a second legend row. All 12 agree. This is a technical cross-check, not independent human review. The 396 mm, 15 degree location includes one unmatched registration in the zero-radius stress test.',
        summary=summary)
    (out/'field_meta.json').write_text(json.dumps(meta,indent=2,ensure_ascii=False)+'\n')

def source_and_output(description):
    ap=argparse.ArgumentParser(description=description)
    ap.add_argument('pdf',type=Path,nargs='?')
    ap.add_argument('--out',type=Path,default=Path(__file__).resolve().parent)
    args=ap.parse_args()
    out=args.out; out.mkdir(parents=True,exist_ok=True)
    if args.pdf: source=args.pdf.read_bytes()
    elif (out/'wolf.pdf').exists(): source=(out/'wolf.pdf').read_bytes()
    else:
        with urlopen(URL,timeout=60) as resp: source=resp.read()
    return source,out
def main():
    source,out=source_and_output(__doc__)
    z,up,palette,images=readmaps(source)
    data,arr=build(z,up,out)
    audit(out,data,arr,images,palette)
    for k,c in data['cases'].items():
        print(k,'missing',sum(row[2] for row in c),'all unknown',sum(row[0]<0 for row in c))
    for p in AUDIT:
        i=POSES.index(p)
        print(p,point(*p),arr['center'][i],arr['0-0_shift_max'][i],arr['5-0'][i])
if __name__=='__main__':main()
