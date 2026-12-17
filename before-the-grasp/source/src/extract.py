"""Prepare the visible map from exact Fig 20b legend matches. Full analysis uses field.py."""
from pathlib import Path
from json import dumps
import base64
import numpy as np
from io import BytesIO
from PIL import Image
import sys
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'research'))
from field import readmaps
source=Path(sys.argv[1]).read_bytes()
_,_,pal,ims=readmaps(source)
a=np.asarray(ims[1])[8:650,92:735,:]
z=np.full(a.shape[:2],255,dtype=np.uint8)
for j,c in enumerate(pal):z[np.all(a==c,axis=2)]=j
# Axis labels and airframe overlay have no calibration. Limit visible field to radius 4.18R.
y,x=np.ogrid[:z.shape[0],:z.shape[1]]
z[(x-321)**2+(y-320.5)**2 > (4.18*74)**2]=255
out=BytesIO()
Image.fromarray(z).save(out,format='PNG')
(root/'src'/'bands.mjs').write_text('export default "data:image/png;base64,'+base64.b64encode(out.getvalue()).decode()+'";\n')
