// Longitudinal station profiles are in mm, measured down from the rotor plane.
export function addHull(T, assembly) {
  const root = new T.Group();
  root.name = 'Magnesium chassis';
  assembly.add(root);
  const finish = (color, metalness = .3, roughness = .49) =>
    new T.MeshStandardMaterial({ color, metalness, roughness });
  const shell = finish(0x424b54), pack = finish(0x343d47), edge = finish(0x626e7a, .47, .37),
    base = finish(0x272e37), rubber = finish(0x141920,.08,.69),
    black = finish(0x080d12,.08,.69), grille = finish(0x353d45,.47,.37),
    alloy = finish(0xa5afb6,.57,.31), print = finish(0xc9d2d8,.19,.51),
    amber = finish(0xffaf32,.19,.51), glass = finish(0x0d2230,.47,.16),
    led = new T.MeshBasicMaterial({color:0xa7ecce}), glint = new T.MeshBasicMaterial({color:0x80aaba});
  const PI = Math.PI;
  function mesh(g,m,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
    const o = new T.Mesh(g,m);
    o.position.set(x,y,z); o.rotation.set(rx,ry,rz); root.add(o); return o;
  }
  function box(m,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    return mesh(new T.BoxGeometry(w,h,d),m,x,y,z,rx,ry,rz);
  }
  function disc(m,x,y,z,r,h,axis='y',n=24){
    return mesh(new T.CylinderGeometry(r,r,h,n),m,x,y,z,axis==='z'?PI/2:0,0,axis==='x'?-PI/2:0);
  }
  function ring(m,x,y,z,r,t,axis='y',n=32){
    return mesh(new T.TorusGeometry(r,t,6,n),m,x,y,z,axis==='y'?PI/2:0,axis==='x'?PI/2:0);
  }
  function screw(x,y,z,axis,sign=1,r=1.45){
    const at=(mat,dy,radius,h,n) => disc(mat,x+(axis==='x'?dy*sign:0),
      y+(axis==='y'?dy*sign:0),z+(axis==='z'?dy*sign:0),radius,h,axis,n);
    at(black,.025,r+.32,.24,14); at(edge,.155,r,.2,14); at(black,.275,r*.47,.085,6);
  }
  // Sweep paired chamfers. Closely spaced profile points keep the long flats
  // planar while the transition onto each shoulder catches a narrow highlight.
  function skin(mat, stations, bevel=5) {
    const p=[], index=[];
    let n;
    for (const [x,w,t,b] of stations) {
      const a=Math.min(w*.4,(t-b)*.42,bevel);
      const q=[
        [w-a*1.14,t],[w-a,t],[w-.84*a,t-.048*a],
        [w-.13*a,t-.69*a],[w-.025*a,t-.85*a],[w,t-1.02*a],
        [w,b+.86*a],[w-.045*a,b+.68*a],[w-.61*a,b+.08*a],[w-.8*a,b],[w-.96*a,b]
      ];
      const profile=q.concat(q.slice().reverse().map(([z,y])=>[-z,y]));
      n=profile.length;
      for(const [z,y] of profile) p.push(x,y,z);
    }
    for(let i=0;i<stations.length-1;i++){
      for(let j=0;j<n;j++){
        const u=i*n+j,v=i*n+(j+1)%n;
        index.push(u,v,v+n,u,v+n,u+n);
      }
    }
    // Independent end caps with crisp normals for the electronics bulkheads.
    for (const end of [0,1]) {
      const offset=end*(stations.length-1)*n*3;
      const start=p.length/3;
      p.push(...p.slice(offset,offset+n*3));
      const [x,,t,b]=stations[end*(stations.length-1)];
      p.push(x,(t+b)/2,0);
      for(let j=0;j<n;j++){
        const u=start+j,v=start+(j+1)%n;
        if(end) index.push(start+n,u,v); else index.push(start+n,v,u);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3)); g.setIndex(index);
    g.computeVertexNormals();
    return mesh(g,mat);
  }
  // Lower tub, continuous gasket, and upper deck with separate frontal fairing.
  skin(base,[
    [-101,21,-27,-34],[-99,25,-25,-37],[-91,31,-23,-42],[-74,35,-22,-45],
    [-58,37,-22,-46],[35,38,-22,-46],[57,38,-22,-45],[69,36,-23,-43],
    [84,31,-24,-40],[91,26,-25,-37]
  ],7);
  skin(rubber,[[-102,22,-21,-29],[-93,31,-18,-26],[-68,36,-17,-25],[-51,37,-17,-25],
    [46,38,-17,-25],[71,36,-19,-26],[91,27,-21,-28]],2);
  skin(shell,[[-102,20,-15,-25],[-100,24,-12,-24],[-92,31,-9,-23],[-75,35,-8,-22],
    [-57,37,-8,-22],[19,38,-8,-22],[45,39,-8,-22],[66,37,-9,-23],
    [83,33,-12,-24],[92,27,-15,-25]],5.8);
  // Battery guide rails and a removable graphite smart battery with gasket.
  skin(rubber,[[-94,23,-9,-13],[-83,30,-7.65,-13],[-60,32,-6.65,-13],
    [18,32,-6.65,-13],[23,29,-7.65,-13]],3.5);
  skin(pack,[[-92,22,-8.85,-10.6],[-89,25.5,-7.45,-10.6],[-78,29,-4.65,-10.6],
    [-67,30,-3.65,-10.6],[11,30,-3.65,-10.6],[17,29.8,-4.05,-10.6],[21,27.3,-6.15,-10.6]],4.8);
  skin(shell,[[-74,21,-4.2,-5.65],[-68,24,-3.22,-5.65],[10,24,-3.22,-5.65],[14,21,-3.9,-5.65]],1.4);
  // Forward obstacle sensor brow and its thin surrounding joint.
  skin(rubber,[[21.7,26,-5,-11],[26,32,-5,-11],[65,31,-8.15,-13],[88,28,-13.7,-17]],2.5);
  skin(shell,[[22.8,26,-4.6,-10],[26,31.5,-3.4,-10],[34,33,-3.4,-10],
    [58,33,-5.8,-11],[78,31,-9.5,-15],[90,27.5,-13,-17],[94,24,-15,-18]],5);
  skin(rubber,[[83,29,-17,-34],[89,28,-16,-34],[92,26,-16,-33],[93,23,-17,-32]],3.1);
  skin(base,[[86,27,-32,-39],[91,25,-32,-38],[93.4,22.5,-32.5,-36.5]],2.2);
  for(const s of [-1,1]) {
    // Protected stereo front and rear vision windows, with retaining rings.
    const z=16.4*s;
    disc(black,93,-24.7,z,7.5,1.7,'x',32);
    disc(grille,93.92,-24.7,z,6.48,.82,'x',32);
    disc(black,94.4,-24.7,z,5.48,.56,'x',32);
    ring(edge,94.63,-24.7,z,5.05,.25,'x');
    disc(glass,94.77,-24.7,z,4.18,.48,'x',32);
    disc(black,95.04,-24.7,z,2.64,.2,'x',24);
    disc(glint,95.19,-23.1,z+.88,.66,.13,'x',10);
    disc(black,-102,-21,13*s,5,1.6,'x');
    disc(grille,-102.79,-21,13*s,4.05,.64,'x');
    disc(glass,-103.24,-21,13*s,3.2,.49,'x');
    // Side cooling galleries sit on cast-in lands just above the lower chassis.
    box(rubber,-7,-18.3,37.56*s,55,9.6,1.75);
    box(black,-7,-18.3,38.38*s,52,7.1,.7);
    for(let i=0;i<16;i++) box(grille,-30.4+i*3.08,-18.3,38.93*s,1.18,7.62,.8,0,0,-.37);
    box(edge,-7,-13.57,38.23*s,54,.55,.7);
    box(base,-7,-23,38.25*s,54,1.08,.7);
    box(rubber,-6,-34,37.4*s,38,12,1.64);
    box(pack,-6,-34,38.24*s,36,10,.88);
    box(black,2.2,-34,38.79*s,6.8,1.9,.36);
    box(edge,2.2,-34,38.99*s,4.4,.48,.12);
    for(const [i,k] of [2,1,1,3,1,2,1,1,2,3,1,2].entries())
      box(alloy,-15+i*.91,-34,38.73*s,k*.21,4.1,.15);
    for(const x of [-21,9]) screw(x,-34,38.68*s,'z',s,1.07);
    // Knurled battery release tabs and guide rails.
    box(rubber,-42,-9.3,31.7*s,21,7,2.48);
    box(edge,-42,-9.3,33*s,19,5.65,1.26);
    for(let i=0;i<7;i++) box(grille,-48+i*2,-9.3,33.75*s,.73,4,.49);
    box(grille,-6,-7.84,33*s,41,.82,1.85);
    for(const x of [-55,18]) screw(x,-7.97,32.9*s,'y',1,1.03);
    // Fin stack and recesses near the air intake.
    for(let i=0;i<7;i++) {
      const x=39+i*3.24;
      const y=-3.4-.1*(x-34);
      box(rubber,x,y,21.75*s,1.76,.56,8.24,0,.22*s,-.09967);
    }
    box(grille,-28,-3.25,21.3*s,70,.42,.45);
    box(amber,5.2,-2.95,21.3*s,5,.35,.61);
  }
  for(let j=-3;j<=3;j++) box(grille,93.25,-24.8,j*1.75,.81,9,.72);
  for(let j=-3;j<=3;j++) box(black,-102.18,-21,j*1.72,.5,8,1);
  // Flush, illuminated power button and a four-segment charge meter.
  disc(rubber,-45,-3.17,0,9.9,.66,'y',40);
  disc(edge,-45,-2.77,0,8.86,.38,'y',40);
  disc(base,-45,-2.41,0,8.2,.52,'y',40);
  mesh(new T.TorusGeometry(3.87,.42,5,24,PI*1.6),print,-45,-2.06,0,PI/2,0,PI*.2);
  box(print,-41.9,-2.09,0,4.4,.36,.85);
  for(let j=0;j<4;j++) {
    box(base,-30,-2.98,(j-1.5)*4.3,2.75,.57,3.83);
    box(led,-30,-2.61,(j-1.5)*4.3,1.46,.3,2.69);
  }
  // Matched graphic inlays, following the slope of the nose.
  for (const side of [-1,1]) {
    box(amber,29.7,-3.3,side*14.1,2.8,.36,21.2,0,0,0);
    box(print,33,-3.3,side*14.1,.82,.34,21.2);
    // Recessed rear grip scallops are parallel to the pack's end face.
    for (let j=0;j<4;j++) {
      const x=-86+j*2.32;
      box(grille,x,-4.65+(x+78)*.2545+.075,side*11.4,1.1,.37,10.6,0,0,.249);
    }
  }
  // An uninterrupted chevron on the sloping fairing, and an embossed
  // electrical caution symbol on the replaceable pack.
  function inlay(mat, coords, yAt) {
    const outline=coords.map(([x,z])=>new T.Vector2(z,x));
    const g=new T.ShapeGeometry(new T.Shape(outline));
    const a=g.getAttribute('position');
    for (let j=0;j<a.count;j++) {
      const x=a.getY(j), z=a.getX(j);
      a.setXYZ(j,x,yAt(x),z);
    }
    g.computeVertexNormals();
    mesh(g,mat);
  }
  inlay(print,[[54.5,0],[45.3,7.1],[44.1,5.6],[51.3,0],[44.1,-5.6],[45.3,-7.1]],
    x=>-3.23-.1*(x-34));
  inlay(grille,[[.7,2.1],[-6,-.68],[-6,2.8],[-13.5,-2.1],[-7.5,.58],[-7.5,-2.79]],()=>-3.04);
  // Recessed underside avionics plate, isolated from the payload hardpoint.
  skin(grille,[[-51,22,-44,-47],[-48,26,-44,-48.5],[33,26,-44,-48.5],[36,22,-44,-47]],2);
  for(const s of [-1,1]) for(const x of [-43,28]) screw(x,-48.5,19*s,'y',-1,1.7);
}
