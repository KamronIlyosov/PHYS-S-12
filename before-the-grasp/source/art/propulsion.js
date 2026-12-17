// Millimetres. Local +Y is the motor axis. Opposing motors share blade geometry.
export function addPropulsion(THREE, group) {
  const tau = 2 * Math.PI;
  const standard = (color, metalness, roughness) =>
    new THREE.MeshStandardMaterial({color, metalness, roughness});
  const housing = standard(0x393f46, .54, .37);
  const black = standard(0x12171d, .25, .54);
  const aluminium = standard(0xadb4bb, .69, .32);
  const winding = standard(0xae5a2f, .58, .4);
  const composite = standard(0x242932, .16, .46);
  const marker = standard(0xf2f2e9, .12, .4);
  const wake = new THREE.MeshBasicMaterial({
    color: 0x96a4b5, side: THREE.DoubleSide,
    transparent: true, opacity: .067, depthWrite: false, forceSinglePass: true,
  });

  function mesh(parent, geometry, material, x=0, z=0) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, 0, z);
    m.castShadow = m.receiveShadow = material !== wake;
    parent.add(m);
    return m;
  }

  function geometry(positions, indices, normals) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    if (normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    else g.computeVertexNormals();
    return g;
  }

  // The profile runs up the outer wall, then inward across the crown.
  // Each bevel has its own normals, like a turned surface.
  function turned(parent, material, profile, n=36, x=0, z=0) {
    const p=[], normals=[], indices=[];
    for (let j=1; j<profile.length; j++) {
      const [r0,y0]=profile[j-1], [r1,y1]=profile[j];
      const len=Math.hypot(y1-y0,r1-r0);
      const nr=(y1-y0)/len, ny=(r0-r1)/len;
      const start=p.length/3;
      for (let i=0; i<n; i++) {
        const c=Math.cos(tau*i/n), s=Math.sin(tau*i/n);
        p.push(r0*c,y0,r0*s,r1*c,y1,r1*s);
        normals.push(nr*c,ny,nr*s,nr*c,ny,nr*s);
        const a=start+2*i, b=start+2*((i+1)%n);
        if (r0) indices.push(a,a+1,b);
        if (r1) indices.push(a+1,b+1,b);
      }
    }
    return mesh(parent, geometry(p, indices, normals), material, x, z);
  }

  // A ring of curved vanes. Inner and outer arcs can differ in sweep and height.
  function vanes(parent, material, count, steps, inner, outer, floor, offset=0) {
    const p=[], indices=[];
    function corner(r,y,a) { return [r*Math.cos(a),y,r*Math.sin(a)]; }
    function face(a,b,c,d) {
      const i=p.length/3;
      p.push(...a,...b,...c,...d);
      indices.push(i,i+1,i+2, i,i+2,i+3);
    }
    for (let i=0; i<count; i++) {
      let last;
      for (let j=0; j<=steps; j++) {
        const theta=tau*i/count+offset;
        const sample=([r,h,a,width]) => {
          const angle=theta+a+width*(j/steps-.5);
          return [corner(r,h,angle),corner(r,floor,angle)];
        };
        const [a,b]=sample(inner), [c,d]=sample(outer);
        if (!j) face(a,c,d,b);
        if (last) {
          const [e,f,g,h]=last;
          face(e,a,c,g);
          face(f,h,d,b);
          face(g,c,d,h);
          face(e,f,b,a);
        }
        if (j===steps) face(a,b,d,c);
        last=[a,b,c,d];
      }
    }
    mesh(parent, geometry(p,indices), material);
  }

  function buildMotor() {
    const motor = new THREE.Group();
    motor.name='Vented outrunner';
    // Rubber isolation ring and black backing behind the copper windings.
    turned(motor, black, [
      [14.45,-20],[14.9,-19.65],[14.9,-18.95],[14.4,-18.5],
      [13,-18.5],[13,-9.4],[6,-9.4]
    ]);
    turned(motor, aluminium, [[14.93,-19.53],[14.93,-19.18]]);
    // Pairs of windings show through the bell windows and lower air gap.
    vanes(motor, winding, 12, 3, [7.35,-8.4,0,.39], [13.78,-8.42,0,.414], -18.6, .25);
    vanes(motor, winding, 12, 1, [7.4,-8.45,0,.055], [13.65,-8.45,0,.061], -18.6, .504);
    turned(motor, housing, [
      [13.3,-17.55],[14.48,-17.55],[14.94,-17.03],[14.94,-8.02],
      [14.66,-7.44],[13.83,-6.77],[12.5,-6.55],[12.5,-8.48]
    ]);
    turned(motor, black, [[14.99,-16.24],[14.99,-15.87]]);
    turned(motor, aluminium, [
      [14.98,-8.81],[15,-8.72],[15,-8.2],[14.98,-8.11]
    ]);
    // Sloping spoke webs frame six open cooling windows.
    vanes(motor, housing, 6, 4, [7.24,-5.24,-.1,.521], [13.24,-6.67,.12,.299], -8.55);
    turned(motor, housing, [
      [8,-9.63],[8,-5.61],[7.4,-5.04],[6.5,-5.04],[6.5,-4.38],[0,-4.38]
    ]);
    turned(motor, aluminium, [[7.45,-5.18],[7.45,-4.85],[7.05,-4.45],[5.2,-4.45]]);
    for (let i=0;i<3;i++) {
      const a=tau*i/3+.025;
      const x=10.57*Math.cos(a), z=10.57*Math.sin(a);
      turned(motor, black, [[1.28,-6.5],[1.28,-5.66],[0,-5.66]], 12, x,z);
      turned(motor, aluminium, [[1,-5.69],[1,-5.56],[.86,-5.44],[0,-5.44]], 10, x,z);
      turned(motor, black, [[.51,-5.42],[0,-5.42]], 6,x,z);
    }
    return motor;
  }

  // Measured along radius: leading edge, trailing edge, pitch, section
  // thickness and vertical offset. The outer stations form a swept tip.
  const stations = [
    [6.5,-3.55,3.55,0,3.4,0],
    [10,-4.65,4.65,1,3.3,0],
    [14,-4.35,4.95,8,2.85,.1],
    [18,-4.45,5.95,14,2.5,.18],
    [22,-5.35,7.28,18,2.29,.2],
    [29,-7.75,9.25,19,2.1,.23],
    [38,-9.86,10.5,17,1.94,.16],
    [47,-10.75,11,15.6,1.8,.13],
    [56,-10.8,11.29,14.25,1.69,.08],
    [65,-10.24,11.26,12.85,1.58,.05],
    [74,-9.21,11.1,11.5,1.46,.03],
    [82,-8.29,10.91,10.5,1.35,0],
    [89,-7,10.82,9.6,1.24,-.05],
    [94,-5.57,10.98,9,1.14,-.17],
    [96.2,-4.61,11.15,8.7,1.08,-.22],
    [97.45,-3.95,11.3,8.52,1.04,-.26],
    [100.7,-1.92,11.78,8,.96,-.43],
    [103,.11,12.28,7.42,.88,-.58],
    [105.6,3.12,12.96,6.7,.82,-.84],
    [107.4,5.84,13.39,6,.72,-1.07],
    [108.9,8.72,13.49,5.35,.61,-1.29],
    [109.68,10.59,13.22,4.6,.51,-1.4],
    [110,11.91,12.74,4.3,.43,-1.46]
  ];
  const foil = [
    [0,0],[.035,.29],[.165,.49],[.34,.52],[.64,.37],[.865,.19],
    [1,.061],[1,-.061],[.75,-.21],[.39,-.44],[.17,-.4],[.035,-.23]
  ];

  function blade(hand) {
    const p=[], shell=[], tips=[];
    const n=foil.length, stride=n+2;
    for (let i=0;i<stations.length;i++) {
      const [r,lead,trail,pitch,t,cy]=stations[i];
      const rise=Math.tan(pitch*Math.PI/180)*(trail-lead);
      for (const [u,v] of foil) {
        const z=lead+u*(trail-lead);
        const y=cy+rise*(.5-u)+t*(v+.37*u*(1-u));
        p.push(Math.sqrt(r*r-z*z),y,hand*z);
      }
      // The thin vertical trailing edge has its own vertices and sharp normals.
      const edge=3*(i*stride+6);
      p.push(...p.slice(edge,edge+6));
      if (!i) continue;
      const start=stations[i-1][0];
      const list=start>=100.7 || start===96.2 ? tips : shell;
      for (let j=0;j<n;j++) {
        const k=(i-1)*stride;
        const a=k+(j===6?n:j), b=k+(j===6?n+1:(j+1)%n);
        if (hand>0) list.push(a,b,a+stride,b,b+stride,a+stride);
        else list.push(a,a+stride,b,b,a+stride,b+stride);
      }
    }
    for (const [station,faces,sign] of [[0,shell,-hand],[stations.length-1,tips,hand]]) {
      const start=station*stride*3, end=p.length/3;
      p.push(...p.slice(start,start+n*3));
      for (let j=1;j<n-1;j++) {
        if (sign>0) faces.push(end,end+j,end+j+1);
        else faces.push(end,end+j+1,end+j);
      }
    }
    // Compute on the full skin first so painted sections shade continuously.
    const skin=geometry(p, shell.concat(tips));
    const result=new THREE.Group();
    for (const [faces,mat] of [[shell,composite],[tips,marker]]) {
      const part=new THREE.BufferGeometry();
      part.setAttribute('position', skin.attributes.position);
      part.setAttribute('normal', skin.attributes.normal);
      part.setIndex(faces);
      mesh(result,part,mat);
    }
    return result;
  }

  function buildRotor(hand) {
    const rotor=new THREE.Group();
    rotor.userData.spin=hand;
    const one=blade(hand), other=one.clone();
    other.rotation.y=Math.PI;
    rotor.add(one,other);
    turned(rotor,composite,[
      [0,-4.58],[7.2,-4.58],[8.08,-3.72],[8.08,2.22],[7.47,3.21],
      [6.27,3.61],[3.75,3.61],[3.4,3.23],[0,3.23]
    ],32);
    if (hand>0) turned(rotor,marker,[[6.12,3.64],[5.24,3.64]],32);
    turned(rotor,composite,[[2.68,3.2],[2.68,3.7],[2.44,4.02],[0,4.02]],16);
    for (const x of [-9.54,9.54]) {
      turned(rotor,composite,[
        [0,-2.65],[4.1,-2.65],[4.72,-2.12],[4.72,1.98],[4.15,2.52],[0,2.52]
      ],20,x);
      turned(rotor,marker,[[1.93,2.55],[1.19,2.55]],16,x);
      turned(rotor,composite,[[1.12,2.49],[1.12,2.93],[0,2.93]],6,x);
    }
    // A subtle extra band at the swept tips echoes the brighter paint.
    mesh(rotor,new THREE.CircleGeometry(110,96).rotateX(-Math.PI/2),wake);
    mesh(rotor,new THREE.RingGeometry(101,110,96).rotateX(-Math.PI/2).translate(0,-.04,0),wake);
    return rotor;
  }

  const motor=buildMotor(), cw=buildRotor(1), ccw=buildRotor(-1);
  return [
    [107,148.5,1,-.115],[107,-148.5,-1,1.925],
    [-107,129,-1,1.775],[-107,-129,1,-.275]
  ].map(([x,z,hand,angle],i) => {
    const body=motor.clone();
    body.position.set(x,0,z);
    const rotor=(hand===1?cw:ccw).clone();
    rotor.name='Propeller '+(i+1);
    rotor.position.set(x,0,z);
    rotor.rotation.y=angle;
    group.add(body,rotor);
    return rotor;
  });
}
