// Millimetres. Arm local +X follows the line from the folding pivot to the spindle.
export function addArms(THREE, group) {
  const metal = (color, metalness = 0.46, roughness = 0.39) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const shell = metal(0x98a2a8);
  const satin = metal(0x78838c, 0.48, 0.43);
  const highlight = metal(0xc7cfd2, 0.62, 0.28);
  const graphite = metal(0x404950, 0.42, 0.41);
  const anodized = metal(0x272e34, 0.52, 0.32);
  const gasket = metal(0x12181d, 0.08, 0.67);
  const rubber = metal(0x1c2024, 0.02, 0.86);
  const amber = metal(0xf5a629, 0.24, 0.36);
  const light = color => new THREE.MeshBasicMaterial({ color });
  const green = light(0x4ce2a8), red = light(0xff5145), white = light(0xe0f5ff);

  function place(parent, geo, mat, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  function boss(parent, x, z, low, high, rb, rt, mat, segments = 32) {
    return place(parent, new THREE.CylinderGeometry(rt, rb, high - low, segments),
      mat, x, (high + low) / 2, z);
  }

  // Flat chamfers are separate faces so the milled edges catch the key light.
  // Adjacent rings have the same number of vertices, in positive axial order.
  function loft(parent, rings, mat, vertical = false, closed = true) {
    const vertices = [];
    const push = vertical ? ([x, y, z]) => vertices.push(-y, x, z)
                          : ([x, y, z]) => vertices.push(x, y, z);
    const n = rings[0].length;
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1], b = rings[i];
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        push(a[j]); push(a[k]); push(b[k]);
        push(a[j]); push(b[k]); push(b[j]);
      }
    }
    if (closed) {
      const a = rings[0], b = rings[rings.length - 1];
      for (let k = 2; k < n; k++) {
        push(a[0]); push(a[k]); push(a[k - 1]);
        push(b[0]); push(b[k - 1]); push(b[k]);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.computeVertexNormals();
    return place(parent, geo, mat);
  }

  function section(x, top, bottom, w, upperBevel, lowerBevel, z = 0) {
    const a = upperBevel, b = lowerBevel;
    return [
      [x, top, z - w + a], [x, top, z + w - a],
      [x, top - a * 0.7, z + w], [x, bottom + b * 0.7, z + w],
      [x, bottom, z + w - b], [x, bottom, z - w + b],
      [x, bottom + b * 0.7, z - w], [x, top - a * 0.7, z - w]
    ];
  }
  function screw(parent, x, y, z, r = 1.56) {
    boss(parent, x, z, y - 0.31, y + 0.08, r * 1.15, r * 1.15, gasket, 14);
    boss(parent, x, z, y + 0.06, y + 0.28, r, r * 0.87, highlight, 14);
    boss(parent, x, z, y + 0.26, y + 0.31, r * 0.5, r * 0.5, gasket, 6);
  }

  function hinge(arm, h, front) {
    // Split barrel, dark elastomer joint and turned end cap.
    const ring = (a, b, r, s, mat) => boss(arm, 0, 0, h + a, h + b, r, s, mat);
    ring(-14.1, -13, 11.7, 14.1, anodized);
    ring(-13, -9.6, 14.1, 14.1, graphite);
    ring(-9.6, -8.9, 14.1, 13.4, satin);
    ring(-8.9, -7.7, 13.2, 13.2, gasket);
    ring(-7.7, -6.7, 13.7, 14.8, satin);
    ring(-6.7, 8.7, 14.8, 14.8, graphite);
    ring(8.7, 10.3, 14.8, 13.4, satin);
    ring(10.3, 10.7, 12.3, 12.3, gasket);
    ring(10.7, 11.5, 11.4, 10.6, highlight);
    ring(11.5, 11.8, 9.9, 9.8, anodized);
    ring(11.8, 12.3, 6.3, 5.8, graphite);
    screw(arm, 0, h + 12.3, 0, 3.3);
    for (const side of [-1, 1]) {
      screw(arm, 5.4, h + 11.8, side * 6.3, 1.08);
    }
    place(arm, new THREE.BoxGeometry(2.8, 0.2, 1.4),
      front ? amber : highlight, 8.1, h + 11.83, 0);
  }

  function spar(arm, h, length, front) {
    // The broad root tapers into the main shaft, then flares into the motor cup.
    const top = x => h + 9.4 + (-18.85 - h - 9.4) * (x - 15) / (length - 39);
    const width = x => 12.25 - (x - 22) * 3.1 / (length - 46);
    const split = x => top(x) - (10.25 - 2.9 * (x - 15) / (length - 39));
    const base = x => h - 10.2 + (-32.15 - h + 10.2) * x / length;
    const main = x => [x, top(x), split(x), base(x), width(x)];
    const stations = [
      [4, h + 7.5, h - 1, h - 9.1, 13.25],
      [14, h + 9.4, h - 1, base(14), 14.0],
      main(22), main(length - 24),
      [length - 15, -20.95, -26.7, -32.1, 10.35],
      [length - 8, -22.15, -27.5, -32.4, 13.1],
      [length - 4, -22.7, -27.9, -32.5, 13.6]
    ];
    const lid = ([x, t, s, , w], offset = 0) =>
      section(x, t + offset, s - offset, w + offset, w * 0.27, 0.66);
    loft(arm, stations.map(p => lid(p)), shell);
    loft(arm, stations.map(([x, , s, , w]) =>
      section(x, s + 0.25, s - 1.0, w - 0.49, 0.26, 0.26)), gasket);
    loft(arm, stations.map(([x, , s, b, w]) =>
      section(x, s - 0.74, b, w - 0.18, 0.54, w * 0.24)), graphite);

    // Wrap the two identification bands around the bevels as well as the top.
    for (const [distance, size] of [[34, 3.3], [29.4, 1.25]]) {
      const x = length - distance;
      loft(arm, [
        lid(main(x - 0.1), -0.03), lid(main(x), 0.085),
        lid(main(x + size), 0.085), lid(main(x + size + 0.1), -0.03)
      ], front ? amber : highlight, false, false);
    }

    // Removable service plate with a narrow seal and two recessed socket screws.
    const a = 24, b = length - 43;
    function plate(extra, rise, mat) {
      const slices = [[a - extra, 4.4], [a + 3, 7.2], [b - 2.7, 5.65], [b + extra, 3.1]];
      loft(arm, slices.map(([x, w]) =>
        section(x, top(x) + rise, top(x) - 0.18, w + extra, 0.24, 0.14)), mat);
    }
    plate(0.48, 0.14, anodized);
    plate(0, 0.38, satin);
    for (const x of [a + 4.1, b - 3.8]) {
      const seat = new THREE.Group();
      seat.position.set(x, top(x) + 0.38, 0);
      seat.rotation.z = Math.atan(top(x + 1) - top(x));
      arm.add(seat);
      screw(seat, 0, 0, 0, 1.37);
    }
    // Index grooves on the release catch at the inner end of the plate.
    for (let i = 0; i < 3; i++) {
      const x = a + 9.1 + i * 2.1;
      place(arm, new THREE.BoxGeometry(0.78, 0.44, 8.6 - i * 0.53),
        graphite, x, top(x) + 0.36, 0);
    }
  }

  function socket(arm, x, led) {
    const ring = (a, b, r, s, mat) => boss(arm, x, 0, a, b, r, s, mat);
    ring(-35.25, -33.6, 12, 15.6, graphite);
    ring(-33.6, -32.6, 15.6, 15.6, anodized);
    ring(-32.6, -29.45, 15.17, 15.17, gasket);
    ring(-29.45, -28.85, 15.6, 16, graphite);
    ring(-28.85, -26.85, 16, 16, graphite);
    ring(-26.85, -26.2, 15.6, 15.6, gasket);
    ring(-26.2, -25.75, 15.7, 16, highlight);
    ring(-25.75, -21.25, 16, 16, satin);
    ring(-21.25, -20.55, 16, 15.6, highlight);
    ring(-20.55, -20, 15.6, 16, anodized);
    // A small recessed navigation light follows the outer arc of the socket.
    const arc = (radius, height, sweep, mat) => place(arm,
      new THREE.CylinderGeometry(radius, radius, height, 20, 1, true,
        Math.PI / 2 - sweep / 2, sweep), mat, x, -31.04, 0);
    arc(15.34, 2.62, 2.5, graphite);
    arc(15.44, 1.72, 2.33, led);
  }

  function gear(parent, x, z, front, side) {
    const leg = new THREE.Group();
    leg.position.set(x, 0, z);
    parent.add(leg);
    const dx = front ? -17 : 15, dz = side * (front ? -9 : -17);
    const depth = front ? 1 : 0.88;
    // Cross sections perpendicular to world Y keep the soles parallel to ground.
    function cross(y, cx, cz, length, w, bevel) {
      return section(y, -cx + length, -cx - length, w, bevel, bevel, cz);
    }
    const stations = [
      [-90.5, 1, 6.6, 4.7, 1.9],
      [-85, 0.96, 5.65, 4.05, 1.65],
      [-49.5, 0.16, 7.52, 5.15, 2.4],
      [-40.5, 0.02, 9, 6.55, 2.9],
      [-36, 0, 10.2, 7.45, 3.1]
    ];
    loft(leg, stations.map(([y, t, d, w, b]) =>
      cross(y, t * dx, t * dz, d * depth, w, b)), graphite, true);
    // Flush outer antenna cover.
    loft(leg, stations.slice(1, 4).map(([y, t, d, w, b]) =>
      cross(y, t * dx, t * dz + side * (w - 0.15), (d * depth - b) * 0.75,
        0.38, 0.22)), anodized, true);
    boss(leg, 0, 0, -37.9, -34.85, 9.9, 12.1, anodized);
    boss(leg, 0, 0, -38.9, -37.9, 9.1, 9.9, graphite);

    const shoe = (y, d, w, b) => cross(y, dx, dz, d * depth, w, b);
    loft(leg, [shoe(-90.45, 10.2, 5.9, 2.9), shoe(-89.35, 10.2, 5.9, 2.9),
      shoe(-87.15, 7.85, 5.22, 2.1)], anodized, true);
    loft(leg, [shoe(-94, 9.1, 5.2, 2.6), shoe(-93.18, 10.25, 6.05, 3),
      shoe(-90.37, 10.25, 6.05, 3)], rubber, true);
  }

  for (const front of [true, false]) {
    for (const side of [-1, 1]) {
      const x = front ? 49 : -69;
      const z = (front ? 43 : 40) * side;
      const h = front ? -22 : -26;
      const mx = front ? 107 : -107;
      const mz = (front ? 148.5 : 129) * side;
      const length = Math.hypot(mx - x, mz - z);
      const arm = new THREE.Group();
      arm.name = (front ? 'Forward ' : 'Aft ') + (side > 0 ? 'starboard' : 'port') + ' spar';
      arm.position.set(x, 0, z);
      arm.rotation.y = -Math.atan2(mz - z, mx - x);
      group.add(arm);
      hinge(arm, h, front);
      spar(arm, h, length, front);
      socket(arm, length, front ? (side > 0 ? green : red) : white);
      gear(group, mx, mz, front, side);
    }
  }
}
