// Millimetres, +Y up. The origin is the centre of the bottom contact plane.
// The wall, rolled ends and curved printing are all indexed geometry.
export function createCylinder(THREE) {
  const group = new THREE.Group();
  group.name = '15 g test canister';
  const tau = 2 * Math.PI;
  const segments = 64;
  const paint = batch('Enamel', .08, .42);
  const metal = batch('Rolled aluminium', .61, .3);
  const ink = batch('Registration and mass', .02, .58);
  const ivory = 0xfff6dd, amber = 0xffb510, orange = 0xff710c;
  const graphite = 0x17191b, silver = 0xc5cbd0, bright = 0xe7e8e6, steel = 0x747b82;
  const palette = new Map();
  function batch(name, metalness, roughness) {
    return { name, metalness, roughness, p: [], n: [], c: [], i: [] };
  }
  function vertex(b,x,y,z,nx,ny,nz,hex) {
    let color=palette.get(hex);
    if (!color) { color=new THREE.Color(hex); palette.set(hex,color); }
    b.p.push(x,y,z); b.n.push(nx,ny,nz);
    b.c.push(color.r,color.g,color.b);
    return b.p.length/3-1;
  }

  // Trace the outside from bottom to top. Independently turned profiles
  // retain crisp creases between polished lips and satin pressed panels.
  function lathe(b, color, profile, smooth=false, ox=0, oz=0, count=segments) {
    const normals=[];
    for(let j=1;j<profile.length;j++) {
      const dy=profile[j][1]-profile[j-1][1];
      const dr=profile[j][0]-profile[j-1][0];
      const len=Math.hypot(dy,dr);
      normals.push([dy/len,-dr/len]);
    }
    function bisect(a,b) {
      const r=a[0]+b[0], y=a[1]+b[1], len=Math.hypot(r,y);
      return [r/len,y/len];
    }
    for(let j=0;j<normals.length;j++) {
      const [r0,y0]=profile[j], [r1,y1]=profile[j+1];
      const n=normals[j];
      const [a,b0]=smooth && j>0 ? bisect(n,normals[j-1]) : n;
      const [c,d]=smooth && j+1<normals.length ? bisect(n,normals[j+1]) : n;
      const start=b.p.length/3;
      for(let k=0;k<count;k++) {
        const u=Math.sin(tau*k/count), v=Math.cos(tau*k/count);
        vertex(b,ox+r0*u,y0,oz+r0*v,a*u,b0,a*v,color);
        vertex(b,ox+r1*u,y1,oz+r1*v,c*u,d,c*v,color);
        const i=start+k*2, t=start+((k+1)%count)*2;
        if (r0>0) b.i.push(i,t,i+1);
        if (r1>0) b.i.push(i+1,t,t+1);
      }
    }
  }
  // The double seam folds over a recessed circular lid. The underside is
  // mirrored, leaving a level, annular contact patch at the base.
  function end(top) {
    function turn(b, color, points, smooth=false) {
      const path=top ? points : points.map(([r,y])=>[r,88-y]).reverse();
      lathe(b,color,path,smooth);
    }
    turn(paint,orange,[[19.92,79.5],[20,80.3],[20,81.7],[19.86,82.1],[19.36,82.73],[19.23,83.16]],true);
    turn(paint,0xdf5908,[[19.23,83.16],[19.23,84.56],[19.49,85.11]]);
    turn(metal,0x4a4e52,[[19.49,85.11],[19.69,85.26],[19.69,85.48]]);
    turn(metal,silver,[[19.69,85.48],[19.91,85.73],[20,86.05],[20,87.05],[19.92,87.47],
      [19.69,87.77],[19.38,87.96],[19.15,88]],true);
    turn(metal,bright,[[19.15,88],[18.71,88]]);
    turn(metal,silver,[[18.71,88],[18.39,87.93],[18.12,87.68],[17.97,87.32],[17.94,86.62]],true);
    turn(metal,steel,[[17.94,86.62],[17.8,86.34],[17.54,86.23],[17.11,86.23]]);
    turn(metal,0x5a6066,[[17.11,86.23],[16.8,86.3],[16.38,86.81]]);
    turn(metal,bright,[[16.38,86.81],[16.14,86.98],[15.95,87.03],[15.52,87.03]],true);
    turn(metal,silver,[[15.52,87.03],[15.23,86.98],[14.72,86.52],[14.37,86.43]],true);
    if (!top) {
      turn(metal,silver,[[14.37,86.43],[11.62,86.43],[11.3,86.28],[10.91,85.92],[0,85.92]]);
      return;
    }
    turn(metal,silver,[[14.37,86.43],[10.58,86.43]]);
    turn(metal,steel,[[10.58,86.43],[10.21,86.27],[9.86,86.27]]);
    turn(paint,graphite,[[9.86,86.27],[9.45,86.72],[8.75,86.72],[8.45,86.59]]);
    turn(paint,amber,[[8.45,86.59],[8.19,86.84],[0,86.84]]);
    for(let k=0;k<3;k++) {
      const theta=tau*k/3+.37;
      const x=12.63*Math.sin(theta), z=12.63*Math.cos(theta);
      lathe(metal,steel,[[1.12,86.42],[1,86.58],[.63,86.72],[0,86.74]],true,x,z,16);
    }
  }
  end(false);
  end(true);

  // Warm hi-vis end panels frame a single unbroken ivory mass band.
  let y=8.5;
  for(const [upper,color] of [
    [11.4,orange],[12.1,ivory],[12.94,orange],[27.3,amber],[29.25,orange],
    [58.75,ivory],[60.7,orange],[75.06,amber],[75.9,orange],[76.6,ivory],[79.5,orange]
  ]) {
    lathe(paint,color,[[19.92,y],[19.92,upper]]);
    y=upper;
  }

  // Wrap filled vector paths directly onto the wall. Subdivision keeps the
  // chords of the wider glyphs in front of the curved ivory enamel.
  const V=(x,y)=>new THREE.Vector2(x,y);
  function wrap(a,b,c) {
    let long=a, mid=b, last=c;
    const ab=Math.abs(a.x-b.x), bc=Math.abs(b.x-c.x), ca=Math.abs(c.x-a.x);
    if(Math.max(ab,bc,ca)>2.25) {
      if(bc>ab && bc>=ca) {long=b;mid=c;last=a;}
      else if(ca>ab && ca>bc) {long=c;mid=a;last=b;}
      const half=V((long.x+mid.x)/2,(long.y+mid.y)/2);
      wrap(long,half,last); wrap(half,mid,last);
      return;
    }
    for(const p of [a,b,c]) {
      const t=p.x/20, u=Math.sin(t), v=Math.cos(t);
      ink.i.push(vertex(ink,19.995*u,p.y,19.995*v,u,0,v,graphite));
    }
  }
  function print(outline,holes=[],shift=0) {
    const paths=[outline,...holes].map(path=>path.getPoints(12));
    const faces=THREE.ShapeUtils.triangulateShape(paths[0],paths.slice(1));
    const points=paths.flat();
    for (const p of points) p.x+=shift;
    for(const [i,j,k] of faces) wrap(points[i],points[j],points[k]);
  }
  function polygon(points) {
    return new THREE.Path(points.map(([x,y])=>V(x,y)));
  }
  function bar(x0,x1,y0,y1) {
    wrap(V(x0,y0),V(x1,y0),V(x0,y1)); wrap(V(x0,y1),V(x1,y0),V(x1,y1));
  }
  // A continuous axial registration line and small scale ticks remain visible
  // on the uppermost side as the cylinder tips towards +X.
  bar(-22.65,-20,9,79);
  for(let i=0;i<=12;i++) {
    const y=14+i*5;
    bar(-22.65-(i%2 ? 1.65 : 3.5),-22.65,y-.29,y+.29);
  }
  print(polygon([[-15.6,49.35],[-11.66,52.25],[-9.12,52.25],[-9.12,40.78],
    [-6.91,40.78],[-6.91,38.28],[-15.25,38.28],[-15.25,40.78],[-12.02,40.78],
    [-12.02,48.78],[-14.34,47.17]]),[],-.74);
  const five=new THREE.Path();
  five.moveTo(-4.84,52.25); five.lineTo(3.68,52.25); five.lineTo(3.68,49.74);
  five.lineTo(-2.49,49.74); five.lineTo(-2.72,46.95);
  five.bezierCurveTo(-.1,48.41,4.49,47.12,4.49,42.98);
  five.bezierCurveTo(4.49,36.93,-3.19,36.65,-5.9,40.37);
  five.lineTo(-3.98,42.15);
  five.bezierCurveTo(-2.27,39.79,1.47,39.92,1.47,42.9);
  five.bezierCurveTo(1.47,45.39,-1.48,45.85,-3.02,44.39);
  five.lineTo(-5.45,44.9);
  print(five,[],-.38);
  const gram=new THREE.Path();
  gram.moveTo(13.85,48.6); gram.lineTo(16.47,48.6); gram.lineTo(16.47,39.2);
  gram.bezierCurveTo(16.47,33.33,10.39,32.9,7.28,35.31);
  gram.lineTo(8.36,37.43); gram.bezierCurveTo(10.51,35.79,13.75,36.03,13.75,39.12);
  gram.lineTo(13.75,39.68); gram.bezierCurveTo(10.95,36.95,6.63,38.94,6.63,43.55);
  gram.bezierCurveTo(6.63,48.36,11.23,50.22,13.85,47.35);
  const counter=new THREE.Path();
  counter.absellipse(11.59,43.61,2.29,2.76,0,tau,true);
  print(gram,[counter],.68);

  // Low-profile printed calibration cross on the pressed lid.
  function topBar(x0,x1,z0,z1) {
    const start=ink.p.length/3;
    for(const [x,z] of [[x0,z0],[x0,z1],[x1,z1],[x1,z0]])
      vertex(ink,x,86.9,z,0,1,0,graphite);
    ink.i.push(start,start+1,start+2,start,start+2,start+3);
  }
  lathe(ink,graphite,[[4.5,86.9],[3.67,86.9]],false,0,0,48);
  lathe(ink,graphite,[[1.19,86.9],[0,86.9]],false,0,0,24);
  for (const s of [-1,1]) {
    const p=5.54*s;
    topBar(-.52,.52,p-1.04,p+1.04);
    topBar(p-1.04,p+1.04,-.52,.52);
  }

  for(const b of [paint,metal,ink]) {
    const g=new THREE.BufferGeometry();
    for(const [key,values] of [['position',b.p],['normal',b.n],['color',b.c]])
      g.setAttribute(key,new THREE.Float32BufferAttribute(values,3));
    g.setIndex(b.i);
    const m=new THREE.MeshStandardMaterial({
      vertexColors:true, metalness:b.metalness, roughness:b.roughness,
      polygonOffset:b===ink, polygonOffsetFactor:b===ink ? -1 : 0, polygonOffsetUnits:b===ink ? -1 : 0
    });
    m.name=b.name;
    const mesh=new THREE.Mesh(g,m);
    mesh.name=b.name;
    mesh.castShadow=b!==ink;
    mesh.receiveShadow=true;
    group.add(mesh);
  }
  return group;
}
