import { addArms } from './arms.js';
import { addCamera } from './camera.js';
import { addHull } from './hull.js';
import { addPropulsion } from './propulsion.js';

/**
 * Build a compact articulated quadrotor in millimetres. The nose points
 * along +X, up is +Y and the motor shafts intersect the propeller plane at Y=0.
 * The caller owns placement, lighting and animation. To maintain phase:
 *   for (const r of rotors) r.rotation.y += r.userData.spin * radians;
 */
export function createDrone(THREE) {
  const group = new THREE.Group();
  group.name = 'Survey quadrotor';
  addHull(THREE, group);
  addCamera(THREE, group);
  addArms(THREE, group);
  const rotors = addPropulsion(THREE, group);
  group.remove(...rotors);
  consolidate(THREE, group);
  // Diagonally opposed propellers have identical pitch and share GPU buffers.
  const bySpin = new Map();
  for (const rotor of rotors) {
    const twin = bySpin.get(rotor.userData.spin);
    if (twin) {
      rotor.clear();
      for (const part of twin.children) rotor.add(part.clone());
    } else {
      consolidate(THREE, rotor);
      bySpin.set(rotor.userData.spin, rotor);
    }
    group.add(rotor);
  }
  return {group, rotors};
}

// Subtle contact shading under the suspended camera mount, inside the
// hinge seats and beneath the motor bells. Applied once, in model space.
function contactShade({x,y,z}) {
  const lateral=Math.abs(z);
  if (lateral < 31 && x>42 && y < -43 && y > -66) {
    const overhang=Math.max(0,Math.min(1,(98-x)/24));
    return 1-.47*overhang*(y+66)/23;
  }
  if (lateral>24 && lateral<66 && y < -7) {
    const dx=Math.min(Math.abs(x-49),Math.abs(x+69));
    const taper=Math.max(0,1-dx/22)*Math.max(0,1-Math.abs(lateral-35)/28);
    return 1-.4*taper;
  }
  if (lateral>97 && y < -7) {
    const dx=Math.abs(x)-107, dz=lateral-(x>0 ? 148.5 : 129);
    const r2=dx*dx+dz*dz;
    return 1-.35*Math.max(0,1-r2/550)*Math.max(0,1-Math.abs(y+17)/31);
  }
  return 1;
}

// Bake each rigid assembly into a handful of indexed surfaces. Store paint
// colours per vertex, keeping optical coatings, LEDs and translucent swept
// discs separate from the opaque machined, painted and elastomeric finishes.
function consolidate(T, parent) {
  const batches = new Map();
  const classify = (m) => {
    if (m.transparent) return 'Swept area';
    if (m.isMeshBasicMaterial) return 'Indicators';
    if (m.emissive.getHex()) return 'Optics ' + m.emissive.getHexString();
    if (m.roughness < .2) return 'Glass';
    if (m.metalness > .56) return 'Bright alloy';
    if (m.metalness >= .4) return 'Satin metal';
    if (m.roughness > .6) return 'Elastomer';
    if (m.metalness < .2) return 'Carbon composite';
    return 'Paint';
  };
  parent.matrixWorld.identity();
  for (const subtree of parent.children) {
    // Treat each child as the root so the propeller's initial phase and hub
    // offset remain solely on its animated parent.
    subtree.updateMatrixWorld(true);
    subtree.traverse(part => {
      if (!part.isMesh) return;
      const m=part.material, key=classify(m);
      if (!batches.has(key)) batches.set(key, {parts:[], vertices:0, indices:0});
      const b=batches.get(key), g=part.geometry;
      b.parts.push(part);
      b.vertices+=g.attributes.position.count;
      b.indices+=g.index ? g.index.count : g.attributes.position.count;
    });
  }
  parent.clear();
  const pos=new T.Vector3(), normal=new T.Vector3(), basis=new T.Matrix3();
  for (const [key,b] of batches) {
    const g=new T.BufferGeometry();
    const positions=new Float32Array(3*b.vertices);
    const normals=new Float32Array(3*b.vertices);
    const colors=new Float32Array(3*b.vertices);
    const indices=b.vertices>65535 ? new Uint32Array(b.indices) : new Uint16Array(b.indices);
    const material=b.parts[0].material.clone();
    material.color.set(0xffffff);
    material.vertexColors=true;
    material.name=key;
    let v=0, f=0, roughness=0, metalness=0;
    for (const part of b.parts) {
      const {index,attributes}=part.geometry;
      const {position,normal:sourceNormal}=attributes;
      const m=part.material;
      basis.getNormalMatrix(part.matrixWorld);
      for(let i=0; i<position.count; i++) {
        const offset=3*(v+i);
        pos.fromBufferAttribute(position,i).applyMatrix4(part.matrixWorld).toArray(positions,offset);
        normal.fromBufferAttribute(sourceNormal,i).applyNormalMatrix(basis).toArray(normals,offset);
        const k=m.isMeshStandardMaterial && !parent.userData.spin ? contactShade(pos) : 1;
        colors[offset]=k*m.color.r;
        colors[offset+1]=k*m.color.g;
        colors[offset+2]=k*m.color.b;
      }
      const count=index ? index.count : position.count;
      for(let i=0; i<count; i++) indices[f++]=v+(index ? index.getX(i) : i);
      v+=position.count;
      if (m.isMeshStandardMaterial) {
        roughness+=m.roughness*position.count;
        metalness+=m.metalness*position.count;
      }
    }
    if(material.isMeshStandardMaterial) {
      material.roughness=roughness/v;
      material.metalness=metalness/v;
    }
    g.setIndex(new T.BufferAttribute(indices,1));
    g.setAttribute('position',new T.BufferAttribute(positions,3));
    g.setAttribute('normal',new T.BufferAttribute(normals,3));
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    const surface=new T.Mesh(g,material);
    surface.name=key;
    surface.castShadow=surface.receiveShadow=!material.transparent;
    parent.add(surface);
  }
}
