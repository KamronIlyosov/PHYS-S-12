// All turned parts run along their local X axis. Camera pitch is independent
// of the roll yoke so the trunnions and sensor share an exact pivot.
export function addCamera(THREE, group) {
  const pi = Math.PI;
  const metal = (color, roughness, metalness) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const black = metal(0x101419, .44, .28);
  const graphite = metal(0x31373e, .36, .48);
  const alloy = metal(0x626c75, .32, .58);
  const edge = metal(0xb6c1c8, .26, .6);
  const rubber = metal(0x191e24, .62, .05);
  const bore = metal(0x05070b, .58, .12);
  const amber = metal(0xffad37, .36, .25);

  function node(parent, name, x = 0, y = 0, z = 0) {
    const part = new THREE.Group();
    part.name = name;
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }
  function mesh(parent, geo, material, x = 0, y = 0, z = 0) {
    geo.clearGroups();
    geo.deleteAttribute('uv');
    const part = new THREE.Mesh(geo, material);
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }
  function box(parent, material, x, y, z, d, h, w) {
    return mesh(parent, new THREE.BoxGeometry(d, h, w), material, x, y, z);
  }

  // Sweep an axial profile. Offsetting the four quadrants produces filleted
  // rectangular sections with the same machined shoulder as the round ones.
  function turn(parent, material, profile, n = 32, sealed = false, hy = 0, hz = 0) {
    const positions = [], normals = [], indices = [], points = [];
    const vertex = (x, y, z, nx, ny, nz) => {
      positions.push(x, y, z);
      normals.push(nx, ny, nz);
    };
    const quadrants = hy || hz ? 4 : 1;
    for (let q = 0; q < quadrants; q++) {
      const span = 2 * pi / quadrants;
      for (let i = 0; i < n + (quadrants === 4 ? 1 : 0); i++) {
        const a = (q + i / n) * span;
        points.push([Math.cos(a), Math.sin(a), q === 1 || q === 2 ? -hy : hy, q < 2 ? hz : -hz]);
      }
    }
    const count = points.length;
    for (let j = 1; j < profile.length; j++) {
      const [x0, r0] = profile[j - 1], [x1, r1] = profile[j];
      const l = Math.hypot(x1 - x0, r1 - r0);
      const nx = (r0 - r1) / l, nr = (x1 - x0) / l;
      const base = positions.length / 3;
      points.forEach(([c,s,y,z], k) => {
        vertex(x0, y + r0*c, z + r0*s, nx, nr*c, nr*s);
        vertex(x1, y + r1*c, z + r1*s, nx, nr*c, nr*s);
        const a = base + k*2, b = base + ((k + 1) % count)*2;
        indices.push(a, b, a+1, b, b+1, a+1);
      });
    }
    if (sealed) {
      for (const sign of [-1, 1]) {
        const [x,r] = profile[sign < 0 ? 0 : profile.length - 1];
        const base = positions.length / 3;
        vertex(x, 0, 0, sign, 0, 0);
        points.forEach(([c,s,y,z], k) => {
          vertex(x, y + r*c, z + r*s, sign, 0, 0);
          const a = base + 1 + k, b = base + 1 + ((k + 1) % count);
          indices.push(base, sign < 0 ? b : a, sign < 0 ? a : b);
        });
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setIndex(indices);
    return mesh(parent, geo, material);
  }
  function disk(parent, material, start, stop, radius, n = 24) {
    return turn(parent, material, [[start,radius],[stop,radius]], n, true);
  }
  function billet(parent, material, x0, x1, h, w, r, bevel, n = 4) {
    const b = bevel;
    return turn(parent, material, [[x0,r-b], [x0+b*.27,r-b*.27], [x0+b,r],
      [x1-b,r], [x1-b*.27,r-b*.27], [x1,r-b]], n, true, h*.5-r, w*.5-r);
  }
  function fastener(parent, x, y, z, r = 1.18) {
    disk(parent, black, x-.18, x+.08, r, 12).position.set(0,y,z);
    disk(parent, alloy, x+.04, x+.18, r*.76, 12).position.set(0,y,z);
    disk(parent, bore, x+.16, x+.21, r*.4, 6).position.set(0,y,z);
  }

  const root = node(group, 'Stabilised optical assembly', 86, -61);
  const yaw = node(root, 'Isolation collar and yaw bearing', -25, 18);
  yaw.rotation.z = pi/2;
  disk(yaw, rubber, -1.1, 5.8, 9.5, 32);
  turn(yaw, alloy, [[-3,7.85],[-2.45,8.45],[-.9,8.45]], 32, true);
  disk(yaw, black, -4.1, -2.9, 7.65);
  turn(yaw, graphite, [[-7.8,6.5],[-6.4,7.4],[-4.05,7.4]], 32, true);
  billet(root, graphite, -33, -22, 13, 14.4, 4, 1.6).position.y = 6.2;

  const roll = node(root, 'Roll drive');
  roll.rotation.y = pi;
  disk(roll, black, 22, 30, 7.7);
  turn(roll, alloy, [[26,8.5],[26.8,9.1],[34.8,9.1],[35.6,8.3]], 28, true);
  disk(roll, graphite, 35.5, 36.5, 7.6);
  disk(roll, black, 36.4, 36.8, 5.6);

  const yoke = node(root, 'Milled pitch fork');
  billet(yoke, graphite, -26.5, -20.8, 11, 52, 4.1, 1.25);
  for (const side of [-1,1]) {
    const arm = node(yoke, 'Trunnion', 0, 0, side * 25);
    billet(arm, alloy, -25.5, .8, 10.9, 5.2, 2.45, 1.55);
    billet(arm, graphite, -22.3, -7.5, 5.3, .94, .45, .36, 2).position.z = side*2.34;
    const joint = node(arm, 'Pitch bearing');
    joint.rotation.y = -side*pi/2;
    disk(joint, black, -4.6, -2.2, 8.1);
    turn(joint, alloy, [[-2.45,8.45],[-1.9,9.05],[2.55,9.05],[3.55,8.05]], 32, true);
    disk(joint, edge, 3.45, 3.82, 7.25, 32);
    turn(joint, graphite, [[3.78,6.95],[4.25,6.58],[4.25,4.45],[4.05,4.1]], 32, true);
    disk(joint, black, 4.03, 4.13, 3.97);
    disk(joint, alloy, 4.09, 4.32, 2.26);
    for (let i = 0; i < 3; i++) {
      const a = 2*pi*i/3;
      fastener(joint, 4.27, 5.42*Math.cos(a), 5.42*Math.sin(a), .74);
    }
  }

  const sensor = node(root, 'Imaging head');
  sensor.rotation.z = -7 * pi/180;
  billet(sensor, graphite, -17.8, -12.7, 30.8, 40.4, 6.4, 2.3);
  billet(sensor, rubber, -13.2, -11.5, 30.9, 40.2, 5.9, .5);
  billet(sensor, alloy, -12.1, 10.7, 32, 42, 6.1, 1.7, 6);
  billet(sensor, black, 10.1, 12.4, 31.1, 41.3, 5.7, .6);
  billet(sensor, graphite, 11.1, 15.95, 32.1, 42.2, 6.2, 1.65, 6);
  billet(sensor, black, 15.75, 16.25, 29.8, 39.8, 5.15, .22, 5);
  for (const side of [-1,1]) {
    for (const level of [-1,1]) fastener(sensor, 16.27, level*10.75, side*16.03);
    for (let k = 0; k < 5; k++) {
      box(sensor, black, -7.5+k*3, 16.02, side*7.7, 1.28, .08, 5.7);
    }
  }

  const lens = node(sensor, 'Objective');
  turn(lens, alloy, [[15.84,15.35],[17.35,15.35],[18,14.73],[18,13.7]], 48);
  disk(lens, black, 17.82, 20.55, 14.25, 48);
  turn(lens, edge, [[18.65,14.27],[18.8,14.49],[19.5,14.49],[19.65,14.26]], 48);
  turn(lens, graphite, [[20.3,14.28],[20.91,14.92],[25.88,14.92],[26.3,14.44]], 56);
  for (let i = 0; i < 64; i++) {
    const a = 2*pi*i/64;
    box(lens, rubber, 23.38, Math.cos(a)*14.94, Math.sin(a)*14.94, 4.34, .22, .53).rotation.x = a;
  }
  box(lens, amber, 23.3, 15.14, 0, 4.75, .19, 1.34);
  turn(lens, black, [[26.2,14.45],[27.24,14.45],[27.69,14],[27.69,11.46],
                     [27.24,11.05],[25.8,11.05],[25.28,10.4]], 56);
  turn(lens, alloy, [[27.69,13.99],[27.74,13.8],[27.74,13.58]], 56);
  turn(lens, graphite, [[27.69,11.8],[27.74,11.61],[27.74,11.34]], 56);
  for (let i = 0; i < 11; i++) {
    const a = (i-5)*.085;
    box(lens, i === 5 ? amber : alloy, 27.74, 12.63*Math.cos(a), 12.63*Math.sin(a),
        .13, i%5 === 0 ? .96 : .54, .24).rotation.x = a;
  }
  // Built-up annular coatings and two off-axis highlights keep the lens
  // readable under diffuse light without requiring an environment texture.
  const coating = (color, glow) => new THREE.MeshStandardMaterial({
    color, emissive: glow, roughness:.13, metalness:.34
  });
  const glass = coating(0x142b42, 0x061122);
  const teal = coating(0x275565, 0x09252c);
  turn(lens, glass, [[25.25,10.62],[25.79,9.32],[26.18,7.4]], 48);
  turn(lens, teal, [[26.18,7.4],[26.33,6.67]], 48);
  turn(lens, glass, [[26.33,6.67],[26.49,5.25]], 48);
  disk(lens, bore, 26.22, 26.48, 5.31, 48);
  const shine = new THREE.MeshBasicMaterial({color:0xbce0f4});
  const reflection = new THREE.MeshBasicMaterial({color:0x5388a4});
  function glint(material, r, angle, span, w, x) {
    const arc = new THREE.RingGeometry(r-w,r+w,18,1,angle,span);
    const glow = mesh(lens, arc, material, x);
    glow.rotation.y = pi/2;
  }
  glint(reflection, 9.28, 1.04, 1.15, .35, 26.1);
  glint(shine, 8.37, 1.22, .45, .22, 26.2);
  glint(reflection, 6.9, 3.97, .85, .18, 26.39);
  const highlight = mesh(lens, new THREE.CircleGeometry(1, 16), shine, 26.52, 4.22, 2.2);
  highlight.rotation.y = pi/2;
  highlight.scale.set(1.24, .72, 1);
}
