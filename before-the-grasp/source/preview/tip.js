/**
 * Illustrative toppling after an assumed step in a stationary hover.
 * Coordinates in meters. X points downwind, Y up, floor y=0.
 * Place the cylinder's geometric center at (x,y,0), rotation.z = -angle.
 * Input time is physical seconds after the final hover starts, before
 * applying any display slowdown. Earlier times keep the body upright.
 *
 * Wolf et al. (2024), Fig. 20b, doi:10.1007/s00348-024-03880-3.
 * At 385 mm / 0° the outward mean speed at height 44 mm is in band 9.
 * Only that initial mean velocity range comes from the published data.
 * Treating the flow as uniform as the object rotates and moves is an
 * illustrative assumption. This is not a measurement of parcel dynamics.
 */
const mass = 0.015, radius = 0.020, halfHeight = 0.044, gravity = 9.81;
const rho = 1.20, cd = 1.0, muStatic = 0.80, muSliding = 0.60;
const k2 = (3*radius**2 + 4*halfHeight**2)/12; // solid cylinder, I_center/m
const halfPi = Math.PI/2;
const corners = [[radius,-halfHeight],[-radius,-halfHeight],
                 [radius,halfHeight],[-radius,halfHeight]];
const area = (a) => 4*radius*halfHeight*Math.abs(Math.cos(a))
                 + Math.PI*radius**2*Math.abs(Math.sin(a));

/**
 * Approximate a solid cylinder in its vertical symmetry plane. Four
 * silhouette corners represent the top and bottom rims. Contact is
 * unilateral and inelastic. Friction can release the pivot. An impulse
 * divided by mass is a change in velocity. Positive angle is clockwise.
 */
export function makeTip(q=1.35, hz=4800) {
  if (!(q >= 1.3 && q <= 1.4) || !Number.isInteger(hz) || hz < 1200 || hz > 24000)
    throw new RangeError('This replay is limited to band 9 and 1200–24000 steps/s.');
  const U = 4.9*q, dt = 1/hz;
  let x=0, y=halfHeight, angle=0, vx=0, vy=0, omega=0;
  let overAt=null, impactAt=null, restAt=null;
  const frames = [[0,halfHeight,0]];
  const sliding = [false,false,false,false];
  const startForce = 0.5*rho*cd*area(0)*U**2;
  for (let step=1; step<=hz; step++) {
    // Uniform horizontal wind, fixed Cd and load through center of mass.
    // The face visible to the wind changes with inclination.
    const rel = U-vx;
    vx += dt * 0.5*rho*cd*area(angle)*rel*Math.abs(rel)/mass;
    vy -= dt * gravity;
    const s=Math.sin(angle), c=Math.cos(angle);
    const active=[];
    for (let j=0; j<corners.length; j++) {
      const [a,b]=corners[j];
      const rx=a*c+b*s, ry=-a*s+b*c, gap=y+ry;
      if (gap + dt*(vy-omega*rx) > 1e-9 && gap > 1e-9) {
        sliding[j]=false;
        continue;
      }
      active.push({j,rx,ry,n:0,t:0,slip:sliding[j],target:-Math.max(0,gap)/dt});
    }
    // Projected Gauss-Seidel contact impulses. Never apply a tensile
    // floor reaction. Slip begins outside the static Coulomb cone.
    const iterations = active.length > 1 ? 32 : 16;
    for (let k=0; k<iterations; k++) for (const p of active) {
      const {rx,ry}=p;
      const normal = Math.max(0,p.n+(p.target-vy+omega*rx)/(1+rx*rx/k2));
      const dn = normal-p.n;
      p.n=normal;
      vy += dn;
      omega -= dn*rx/k2;
      const want = p.t-(vx+omega*ry)/(1+ry*ry/k2);
      const max = (p.slip ? muSliding : muStatic)*normal;
      const t = Math.abs(want) <= max ? want : Math.sign(want)*muSliding*normal;
      const d = t-p.t;
      p.t=t;
      vx += d;
      omega += d*ry/k2;
    }
    for (const p of active)
      sliding[p.j] = p.n > 0 && Math.abs(vx+omega*p.ry) > 1e-5;
    angle += dt*omega;
    x += dt*vx;
    y += dt*vy;
    const t=step*dt;
    const clearance=halfHeight*Math.abs(Math.cos(angle))+radius*Math.abs(Math.sin(angle));
    y=Math.max(y,clearance); // remove sub-step penetration
    if (overAt===null && angle>=Math.atan(radius/halfHeight)) overAt=t;
    if (impactAt===null && angle>=halfPi-1e-5 && y<radius+1e-5) impactAt=t;
    if (impactAt!==null && Math.abs(angle-halfPi)<1e-4 && y<=radius+1e-5 &&
        Math.abs(vx)+Math.abs(vy)+Math.abs(omega)*halfHeight < 1e-4) {
      // Plastic impact and side friction arrest the object. The assumed
      // end-on load is below the static friction and overturning limits.
      angle=halfPi;
      y=radius;
      restAt=t;
    }
    frames.push([x,y,angle]);
    if (restAt!==null) break;
  }
  if (restAt===null) throw new Error('Tip simulation did not settle.');
  function state(seconds) {
    const n=Math.max(0,Math.min(frames.length-1,seconds*hz));
    const i=Math.floor(n), k=Math.min(i+1,frames.length-1), f=n-i;
    const [x,y,angle]=frames[i].map((v,j)=>v*(1-f)+frames[k][j]*f);
    return {angle,x,y,z:0};
  }
  return {state,overAt,impactAt,restAt,startForce};
}

export const tipRun=makeTip();
export const tipState=tipRun.state;
export const tipAngle=seconds=>tipState(seconds).angle;
