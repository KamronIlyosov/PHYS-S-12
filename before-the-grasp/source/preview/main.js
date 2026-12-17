import * as T from 'three';
import {createDrone} from '../art/drone.js';
import {createCylinder} from '../art/cylinder.js';
import {buildSet} from './set.js';
import {air} from './flow.js';
import {flightState,dynamics as tipRun} from "./flight.js";

const d=Math.PI/180;
const ease=(t,a,b)=>{const x=T.MathUtils.clamp((t-a)/(b-a),0,1);return x*x*x*(10+x*(-15+6*x))};
const mix=T.MathUtils.lerp;
const width=+(new URLSearchParams(location.search).get('w')||1600),height=Math.round(width/2);
const scene=new T.Scene(),camera=new T.PerspectiveCamera(15,2,2,6000);
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
renderer.setSize(width,height);document.body.append(renderer.domElement);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
const set=buildSet(scene,renderer),plane=createDrone(T);
scene.add(plane.group);
const can=new T.Group(),shell=createCylinder(T);
shell.position.y=-44;shell.rotation.y=.25;can.add(shell);scene.add(can);
const plume=air();scene.add(plume.group);
const focus=new T.Vector3(),ax=new T.Vector3(0,1,0);
const title=document.createElement('div');
Object.assign(title.style,{position:'absolute',right:'4.2%',top:'7%',textAlign:'right',color:'#f4f2fc',fontFamily:'-apple-system, BlinkMacSystemFont, Arial, sans-serif',fontWeight:590,letterSpacing:'-.08vw',fontSize:'3vw',lineHeight:1.2,textShadow:'0 .2vw 1.15vw #090912'});
const fine=document.createElement('div');
Object.assign(fine.style,{fontSize:'1.95vw',fontWeight:500,letterSpacing:'.005vw',color:'#d6c2ff',marginTop:'.5vw'});
const heading=document.createElement('div');title.append(heading,fine);document.body.append(title);
const initial=plane.rotors.map(o=>o.rotation.y);
function diskTexture(){
 const c=document.createElement('canvas');c.width=c.height=512;
 const g=c.getContext('2d');g.translate(256,256);
 let seed=210;
 const random=()=>(seed=seed*16807%2147483647)/2147483647;
 for(let i=0;i<430;i++){
  const start=random()*Math.PI*2,r=45+207*random();
  g.lineWidth=1+2*random();g.strokeStyle='rgba(205,220,255,'+(r>224?.09:.026)+')';
  g.beginPath();g.arc(0,0,r,start,start+.05+.68*random());g.stroke();
 }
 g.beginPath();g.arc(0,0,253,0,Math.PI*2);g.lineWidth=1.6;g.strokeStyle='#b9d9ff94';g.stroke();
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
const blur=diskTexture();
for(const rotor of plane.rotors){
 for(const m of rotor.children){
  if(!m.isMesh)continue;
  m.material=m.material.clone();
  if(!m.material.transparent){m.material.transparent=true;m.material.opacity=.36;m.castShadow=false;m.material.depthWrite=false}
  else m.material.opacity=.05;
 }
 const disk=new T.Mesh(new T.PlaneGeometry(222,222),new T.MeshBasicMaterial({map:blur,transparent:true,opacity:.91,side:T.DoubleSide,depthWrite:false}));
 disk.rotation.x=-Math.PI/2;disk.position.y=2;rotor.add(disk);
}
const state=t=>{
 const move1=ease(t,.42,3.12),move2=ease(t,3.58,5.92),move3=ease(t,6.89,7.95);
 const beta=(55-25*move1-25*move2-5*move3)*d;
 const x=-385*Math.cos(beta),z=385*Math.sin(beta);
 const flight=move1*(1-move1)+move2*(1-move2)+move3*(1-move3)*.25;
 const zoom=ease(t,7.5,8.84)-ease(t,10.33,12.75);
 const pm=flightState(t);
 const speedClock=t-(5/6)*Math.max(0,Math.min(t,10.45)-8);
 can.position.set(pm.x*1000,pm.y*1000,0);can.rotation.z=-pm.angle;
 // No yaw: translation changes which part of the wake reaches the cylinder.
 plane.group.position.set(x,176+flight*(6+4*Math.sin(4*t)),z);
 plane.group.rotation.set(-.049*flight*Math.sin(3*t),0,.093*flight*Math.sin(t*2.5));
 for(const [i,r] of plane.rotors.entries())r.rotation.y=initial[i]+r.userData.spin*speedClock*10.7;
 plume.group.position.set(x,0,z);ax.set(Math.sin(pm.angle),Math.cos(pm.angle),0);
 plume.update(speedClock,can.position,ax,.71-zoom*.24);
 set.update(x,z,beta,can,zoom);

 // Move from three-quarter view to an overhead arc, then drop to follow
 // the load at the cylinder's center. Return to the full test geometry.
 const orbit=ease(t,.15,3.25),lower=ease(t,3.2,6.6),out=ease(t,10.33,12.75);
 const az=(41-18*orbit-9*lower-7*zoom+10*out)*d;
 const elevation=(19+27*orbit-30*lower-6*zoom+4*out)*d;
 const span=mix(940+122*orbit-174*lower+49*out,352,zoom);
 const range=span*1.52;
 const fraction=.648-out*.114;
 focus.set(mix(x*fraction,24,zoom),mix(105-23*orbit+14*lower,43,zoom),mix(z*fraction,0,zoom));
 camera.position.set(Math.sin(az)*Math.cos(elevation),Math.sin(elevation),Math.cos(az)*Math.cos(elevation)).multiplyScalar(range).add(focus);
 camera.lookAt(focus);camera.fov=Math.atan(.25/1.52)*360/Math.PI;camera.updateProjectionMatrix();
 renderer.render(scene,camera);
 const card=(a,b,h,k)=>{
   if(t>=a&&t<=b){
    const v=ease(t,a,a+.29)*(1-ease(t,b-.29,b));
    heading.textContent=h;fine.textContent=k;
    title.style.opacity=v;title.style.transform='translateY('+((1-v)*.6)+'vw)';
   }
 };
 title.style.opacity=0;
 card(.15,4.63,'38.5 cm','Fixed distance');
 card(5.68,7.28,'5° off center','Stays upright');
 card(7.89,10.43,'Straight ahead','6× slow motion');
 card(10.77,13.5,'0°','Cylinder tips');
 return {angle:Math.round(beta/d*10)/10,tilt:Math.round(pm.angle/d),x:Math.round(can.position.x),impact:tipRun.impactAt};
};
window.draw=state;
window.draw(0);
