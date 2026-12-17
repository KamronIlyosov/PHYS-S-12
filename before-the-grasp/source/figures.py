"""Regenerate the portfolio plots from the published research bundle.

Run python figures.py from source/ with the research dependencies installed.
Use --check to verify the plots without writing. All coordinates are in the
aircraft frame. Annular chart spacing is for reading discrete categories.
"""
import argparse
import base64
from collections import Counter
import csv
import io
import math
from pathlib import Path

import numpy as np
from PIL import Image

from research import field

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent / 'assets'
DATA = ROOT / 'research'
BG, GRID, WHITE, DIM = '#0c0c10', '#383844', '#ededf0', '#b5b5c1'
PURPLE, MINT, ORANGE, GRAY = '#be93ff', '#6bdebf', '#ffa073', '#666779'
INK = {'pass': MINT, 'fail': ORANGE, 'unknown': GRAY}
BANDS = ['#2a2546', '#3d3270', '#54429e', '#6c54c4', '#9267e4', '#bc83ec',
         '#e99bd3', '#ff9889', '#ffad66', '#ffcf78', '#fff7b1']


def rows(name):
    with (DATA / name).open(encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f))


def label(x, y, text, size=15, fill=DIM, anchor='middle', weight=500):
    return (f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" '
            f'fill="{fill}" text-anchor="{anchor}">{text}</text>')


def save(name, width, height, title, parts):
    body = '\n'.join(parts)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
           f'viewBox="0 0 {width} {height}" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Arial, sans-serif">'
           f'\n<title>{title}</title>\n{body}\n</svg>\n')
    path = OUT / (name + '.svg')
    if CHECK:
        assert path.read_text() == svg, name
    else:
        path.write_text(svg)


def point(distance, degrees):
    a = math.radians(degrees)
    return distance * math.cos(a), -distance * math.sin(a)


def drone(cx, cy, scale=1):
    """Small original plan-view symbol. Heading is always to the right."""
    p = [f'<g transform="translate({cx} {cy}) scale({scale})" stroke-linejoin="round">']
    for x, y in ((44, -46), (44, 46), (-49, -41), (-49, 41)):
        p += [f'<path d="M0 0 L{x} {y}" stroke="#9998af" stroke-width="9"/>',
              f'<circle cx="{x}" cy="{y}" r="28" fill="#c2bded" fill-opacity=".055" stroke="#716d89"/>',
              f'<circle cx="{x}" cy="{y}" r="6" fill="#c2bfd4" stroke="#2a2a38" stroke-width="3"/>',
              f'<path d="M-25 -1 Q-23 -6 0 -2 L25 1 Q23 6 0 2Z" transform="translate({x} {y}) rotate({x+y})" fill="#b1afc4"/>']
    return ''.join(p) + '''
<rect x="23" y="-10" width="17" height="20" rx="5" fill="#9995ad"/>
<path d="M-40 -10L-26 -17H22L32 -11V11L22 17H-26L-40 10Z" fill="#565469" stroke="#bbbacc" stroke-width="1.5"/>
<rect x="-29" y="-12" width="43" height="24" rx="6" fill="#292a38"/>
<path d="M22 -7L28 0L22 7" stroke="#f6f4ff" stroke-width="3" fill="none"/>
<circle r="2.5" fill="#efeaff"/></g>'''


def outwash(z):
    # Plot the 11 measured categories. Transparent gaps are unreadable cells.
    # A 600-cell crop maps to 480 SVG units. Labels follow field.center.
    colors = np.array([list(bytes.fromhex(c[1:]))+[255] for c in BANDS]+[[0,0,0,0]], dtype='uint8')
    tile = z[29:629, 113:713]
    buf = io.BytesIO()
    Image.fromarray(colors[tile]).save(buf, format='PNG', optimize=True)
    data = base64.b64encode(buf.getvalue()).decode('ascii')
    p = ['<defs><clipPath id="area"><circle cx="240" cy="240" r="238"/></clipPath></defs>',
         f'<image clip-path="url(#area)" x="-.4" y="0" width="480" height="480" xlink:href="data:image/png;base64,{data}"/>',
         '<circle cx="240" cy="240" r="158" stroke="#434355" fill="#101017"/>']
    for a in range(0, 360, 5):
        major = a % 30 == 0
        p.append(f'<path d="M{240+(146 if major else 151)} 240H396" stroke="#626175" transform="rotate({a} 240 240)"/>')
    p.append(drone(240, 240, 1.08))
    p.append(label(240, 362, 'Top view', 16))
    for a in (0, 30):
        p.append(f'<g transform="translate(240 240) rotate({-a})">'
                 '<path d="M82 0H210" stroke="#f8f6ff" stroke-width="1.5" stroke-dasharray="5 4"/>')
        for r in (330, 374):
            x = r * field.SCALE * .8
            p.append(f'<circle cx="{x:.2f}" cy="0" r="6.2" fill="{INK["pass" if a else "fail"]}" stroke="{BG}" stroke-width="3"/>')
        p.append('</g>')
    p += [label(352, 231, '0°', 19, WHITE, weight=600), label(332, 170, '30°', 19, WHITE, weight=600)]
    for i, c in enumerate(BANDS):
        p.append(f'<rect x="{19+i*40.3:.1f}" y="500" width="39" height="10" rx="2" fill="{c}"/>')
    p += [label(19,535,'0–2.45 m/s',16,DIM,'start'),label(240,535,'Outward airflow',16),
          label(461,535,'≥6.86 m/s',16,DIM,'end')]
    save('outwash',480,542,'Mean radial flow at 44 mm, after Wolf et al. (2024), Fig. 20b, CC BY 4.0',p)


def force(data):
    # Each interval is an independent center reading from a stationary hover.
    p = [label(2,17,'Horizontal force (mN)',16,WHITE,'start',600)]
    y = lambda f: 220 - 1.73*f
    limit = .015*9.81*20/44*1000
    for f in (0, 25, 50, 100):
        p += [label(32,round(y(f)+5,1),str(f),14,DIM,'end'),
              f'<path d="M42 {y(f)}H473" stroke="{GRID}"/>']
    p.append(f'<path d="M42 {y(limit):.2f}H473" stroke="{PURPLE}" stroke-width="1.6" stroke-dasharray="6 4"/>')
    p.append(label(48,round(y(limit)-9,1),f'Tipping limit  {limit:.1f} mN',16,PURPLE,'start',600))
    checks = sorted((d for d in data if int(d['radius_mm'])==385 and int(d['bearing_deg'])<=55),
                    key=lambda d:-int(d['bearing_deg']))
    assert len(checks)==12
    for i,d in enumerate(checks):
        x=60+i*36
        lo,hi = [1000*.5*1.2*.00352*float(d[f'outward_{k}_m_s'])**2 for k in ('min','max')]
        assert (lo>limit)==(i==11) and (lo>limit or hi<limit)
        color = ORANGE if lo>limit else MINT
        p += [f'<path d="M{x} {y(hi):.2f}V{y(lo):.2f}" stroke="{color}" stroke-width="11"/>',
              label(x,244,d['bearing_deg']+'°',15,WHITE if i>=10 else DIM)]
    save('force',480,253,'Estimated drag ranges for the 12 hover positions, 55 to 0 degrees',p)


def polar():
    poses = [d for d in rows('physics_candidates.csv') if (d['origins'],d['center_error_mm'],d['footprint_mm'])==('cases','5','0')]
    assert len({(d['reach_mm'],d['bearing_deg']) for d in poses})==648
    assert Counter(d['decision_15g'] for d in poses)=={'pass':221,'fail':133,'unknown':294}
    p = ['<g transform="translate(250 250)">']
    for outcome,color in INK.items():
        arcs = []
        for d in poses:
            if d['decision_15g']!=outcome:
                continue
            a=int(d['bearing_deg'])
            r=103+12*(int(d['reach_mm'])-330)//11
            x,y=point(r,a-2.2)
            x1,y1=point(r,a+2.2)
            arcs.append(f'M{x:.1f} {y:.1f}A{r} {r} 0 0 0 {x1:.1f} {y1:.1f}')
        p.append(f'<path stroke="{color}" stroke-width="10.5" fill="none" d="{"".join(arcs)}"/>')
    p.append('</g>')
    for a in range(0,360,30):
        x,y=point(229,a)
        p.append(label(round(250+x,1),round(256+y,1),str(a)+'°',16,WHITE if a in (0,30,240) else DIM))
    p += [drone(250,250,.85)]
    save('placements',500,500,'15 g placement search, 330 mm inside to 418 mm outside',p)


def stand(data):
    key = {'tip onset': ORANGE, 'below threshold': MINT, 'unresolved': GRAY}
    p = []
    for d in data:
        a=int(d['bearing_deg'])
        r=int(d['radius_mm'])*.49
        x,y=point(r,a)
        color=key[d['nominal_first_motion']]
        shape = 'M-6 0L0 -6L6 0L0 6Z' if color==ORANGE else 'M-4 -4H4V4H-4Z' if color==GRAY else 'M-4.4 0A4.4 4.4 0 1 1 4.4 0A4.4 4.4 0 1 1 -4.4 0'
        p.append(f'<path transform="translate({230+x:.2f} {230+y:.2f})" d="{shape}" fill="{color}"/>')
    for a in (0,90,180,270):
        x,y=point(215,a)
        p.append(label(round(230+x),round(236+y),str(a)+'°',16))
    p += [drone(230,230,1.12),label(230,344,'144 predictions',18,WHITE,weight=600)]
    save('stand',460,460,'Predicted onset of motion at 330 and 385 mm for planned stand comparison',p)


def pixel_zoom(z):
    x,y=field.cells(341,235,5)
    assert len(x)==104 and sum(z[y,x]<0)==13
    p = []
    for a,b in zip(x,y):
        i = z[b,a]
        xp,yp=12+(a-min(x))*20,12+(b-min(y))*20
        if i<0:
            p.append(f'<path transform="translate({xp} {yp})" d="M3 3L14 14M3 14L14 3" stroke="{ORANGE}" stroke-width="2.75"/>')
        else:
            p.append(f'<rect x="{xp}" y="{yp}" width="17" height="17" rx="2" fill="{[ "#5a498c", "#bb90ff" ][i]}"/>')
    save('pixels',int(22+20*np.ptp(x)+20),int(22+20*np.ptp(y)+20),'341 mm at 235 degrees. Crosses mark 13 cells with missing legend colors.',p)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    CHECK = parser.parse_args().check
    z = np.load(DATA/'field.npz')['band']
    data = rows('../stand/stand-comparison.csv')
    assert Counter(d['nominal_first_motion'] for d in data)=={'tip onset':14,'below threshold':114,'unresolved':16}
    assert all(not d['observed_first_motion'] for d in data)
    outwash(z)
    force(data)
    polar()
    pixel_zoom(z)
    stand(data)
