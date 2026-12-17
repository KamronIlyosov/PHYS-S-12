import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {createDrone} from '../art/drone.js';
import {makeArm} from './arm.js';
import {canvas,diagram,dim,rad} from './field.js';

function texture(image){
 const t=new T.CanvasTexture(image);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
function plate(scene,image,w,h,altitude,opacity=1){
 const m=new T.MeshBasicMaterial({map:texture(image),transparent:true,opacity,depthWrite:false});
 const o=new T.Mesh(new T.PlaneGeometry(w,h),m);
 o.rotation.x=-Math.PI/2;o.position.y=altitude;o.renderOrder=altitude-100;scene.add(o);return o;
}
function grid(){
 const c=canvas(2048),g=c.getContext('2d');
 g.translate(1024,1024);g.scale(1.5,1.5);
 const circle=(r,color,width=1)=>{g.lineWidth=width;g.strokeStyle=color;g.beginPath();g.arc(0,0,r,0,2*Math.PI);g.stroke()};
 g.lineWidth=1;
 for(let i=-12;i<=12;i++){
   g.strokeStyle=i%2===0?'#92b1cf29':'#92b1cf14';
   g.beginPath();g.moveTo(i*55,-660);g.lineTo(i*55,660);g.moveTo(-660,i*55);g.lineTo(660,i*55);g.stroke();
 }
 for(let i=0;i<360;i++){
   g.rotate(rad);g.fillStyle=i%5===4?'#bbd4e4ab':'#bbd4e445';g.fillRect(470,-.5,i%30===29?21:i%5===4?11:5,i%5===4?1.6:1);
 }
 circle(460,'#c3e3ffbb',1.3);circle(469,'#c3e3ff77');circle(500,'#dceaff33');
 g.globalCompositeOperation='destination-in';
 const mask=g.createRadialGradient(0,0,500,0,0,661);mask.addColorStop(0,'white');mask.addColorStop(1,'transparent');
 g.fillStyle=mask;g.fillRect(-680,-680,1360,1360);
 return c;
}
function tracers(scene,map){
 // Short, illustrative outward traces, never advected across a missing cell.
 const count=1350,geo=new T.BufferGeometry(),points=new Float32Array(6*count);
 const attr=new T.BufferAttribute(points,3);attr.setUsage(T.DynamicDrawUsage);geo.setAttribute('position',attr);
 const lines=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xc6eefc,transparent:true,depthWrite:false,opacity:.42}));
 lines.frustumCulled=false;lines.renderOrder=-42;scene.add(lines);
 let seed=165;
 function random(){seed=seed*16807%2147483647;return seed/2147483647}
 const particles=Array.from({length:count},()=>{const a=random()*Math.PI*2;return [Math.cos(a),Math.sin(a),160+random()*299]});
 return dt=>{
   for(let i=0;i<count;i++){
     let p=particles[i],x=p[0],y=p[1],r=p[2],k=map.band(x*r,y*r);
     if(k>10||k===0||r>=459){points.fill(0,i*6,i*6+6);p[2]=r>=459?160+random()*120:r+dt*60;continue}
     const len=2+k*.92, end=Math.min(459,r+len);
     if(map.band(x*end,y*end)>10||map.band(x*(end+r)/2,y*(end+r)/2)>10)points.fill(0,i*6,i*6+6);
     else{attr.setXYZ(i*2,r*x,45,-r*y);attr.setXYZ(i*2+1,end*x,45,-end*y)}
     p[2]=r+(15+7*k)*dt;
   }
   attr.needsUpdate=true;
 };
}
function lighting(scene,renderer){
 const gen=new T.PMREMGenerator(renderer);
 const room=new RoomEnvironment();scene.environment=gen.fromScene(room,.04).texture;room.dispose();gen.dispose();
 scene.environmentIntensity=.68;
 scene.add(new T.HemisphereLight(0xf6faff,0xa5c5f8,1.1));
 function light(color,amount,x,y,z){
   const l=new T.DirectionalLight(color,amount);l.position.set(x,y,z);scene.add(l);return l;
 }
 const sun=light(0xfff5eb,2.45,250,480,270);
 sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
 Object.assign(sun.shadow.camera,{near:5,far:1400,left:-470,right:470,bottom:-470,top:470});sun.shadow.normalBias=.36;sun.shadow.bias=-.0004;
 light(0xc5ddff,3.8,-160,215,-290);light(0xbddcff,1,370,90,-200);
}
const get=id=>document.getElementById(id);
function placeNear(x,y,onPlace){
 const r=Math.hypot(x,y);
 if(r<260||r>496)return;
 const a=((Math.round(Math.atan2(y,x)/rad/5)*5)%360+360)%360;
 onPlace({a,r:Math.min(418,Math.max(330,Math.round((r-330)/11)*11+330))});
}
function fallback(map,s,onPlace){
 let view=get('viewport'),c=canvas(1320);view.replaceChildren(c);view.classList.add('flat');
 get('callout').hidden=true;get('load').firstChild.textContent='Load placement ';get('toggleFlow').hidden=true;get('orbit').hidden=true;get('hint').textContent='Tap to place · Top view';get('recenter').hidden=true;get('plan').hidden=true;
 view.setAttribute('aria-label','Top projection of the selected placement on the radial wind map');
 c.onclick=e=>{const b=c.getBoundingClientRect(),k=1045/Math.min(b.height,b.width);placeNear((e.clientX-b.x-b.width/2)*k,(b.y+b.height/2-e.clientY)*k,onPlace)};
 const draw=()=>diagram(c,map,s,true);draw();return {update:draw,home:draw,plan:draw,toggle:()=>{}};
}
export function createScene(map,s,onPlace){
 try{return startScene(map,s,onPlace)}
 catch(error){console.warn('Switching to the top projection',error);return fallback(map,s,onPlace)}
}
function startScene(map,s,onPlace){
 const view=get('viewport'),label=get('callout');
 const cv=document.createElement('canvas'),gl=cv.getContext('webgl2',{antialias:true,alpha:true});
 if(!gl)return fallback(map,s,onPlace);
 const renderer=new T.WebGLRenderer({canvas:cv,context:gl,antialias:true,alpha:true});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.setPixelRatio(Math.min(Math.max(1.25,devicePixelRatio),1.85));view.append(cv);
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-650,650,650,-650,1,4400);
 lighting(scene,renderer);
 const {group,rotors}=createDrone(T);group.position.y=176;scene.add(group);
 const {base,hand,rod}=makeArm();scene.add(base);
 plate(scene,grid(),2048/1.5,2048/1.5,43);
 plate(scene,map.image,643*dim,642*dim,44,.96);
 const traces=tracers(scene,map);
 const shade=new T.Mesh(new T.PlaneGeometry(940,940),new T.ShadowMaterial({opacity:.24,transparent:true,depthWrite:false}));
 shade.rotation.x=-Math.PI/2;shade.position.y=44.3;shade.receiveShadow=true;shade.renderOrder=-50;scene.add(shade);
 const glow=canvas(128),ctx=glow.getContext('2d'),halo=ctx.createRadialGradient(64,64,0,64,64,64);
 halo.addColorStop(0,'#000b');halo.addColorStop(1,'#0000');ctx.fillStyle=halo;ctx.fillRect(0,0,128,128);
 const contact=plate(scene,glow,99,99,44.5);
 const compass=[0,90,180,270].map(a=>{
  const tag=document.createElement('span');tag.className='bearing';tag.textContent=a+'°';tag.ariaHidden='true';view.append(tag);
  return {tag,pos:new T.Vector3(511*Math.cos(a*rad),44,-511*Math.sin(a*rad)),scr:new T.Vector3()};
 });
 const target=new T.Vector3(),pivot=new T.Vector3(0,60,0);
 let yaw=.88,el=.64,top=false,zoom=1,w,h,drag=null,active=false,dirty=true;
 let paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let angle=s.a*rad,reach=s.r;
 function adjust(){
  w=view.clientWidth;h=view.clientHeight;if(!w||!h)return;
  if(cv.width!==Math.floor(w*renderer.getPixelRatio())||cv.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
  const framing=Math.min(w/(top?1100:1080),(h-36)/(top?1040:Math.max(735,151+980*Math.sin(el))));
  const hw=w/2/framing/zoom,hh=h/2/framing/zoom;
  Object.assign(camera,{left:-hw,right:hw,top:hh,bottom:-hh});camera.updateProjectionMatrix();
  if(top) {camera.up.set(0,0,-1);camera.position.set(0,2200,0)}
  else {camera.up.set(0,1,0);camera.position.set(Math.sin(yaw)*Math.cos(el),Math.sin(el),Math.cos(yaw)*Math.cos(el)).multiplyScalar(2000).add(pivot)}
  camera.lookAt(pivot);camera.updateMatrixWorld();dirty=true;
 }
 new ResizeObserver(adjust).observe(view);adjust();
 const plan=val=>{
   top=val;for(const [id,on] of [['plan',top],['orbit',!top]]){
    get(id).classList.toggle('on',on);get(id).setAttribute('aria-pressed',on)
   }
   get('hint').textContent=top?'Click to place · Top view':'Click to place · Drag to orbit';cv.style.cursor=top?'default':'grab';zoom=1;adjust()
 };
 function home(){yaw=.88;el=.64;plan(false)}
 const ray=new T.Raycaster(),mapPlane=new T.Plane(new T.Vector3(0,1,0),-44);
 let press=null;
 cv.onpointerup=e=>{
   if(!press||Math.hypot(e.clientX-press[0],e.clientY-press[1])>6)return;
   const b=cv.getBoundingClientRect(),hit=new T.Vector3();
   ray.setFromCamera({x:2*(e.clientX-b.x)/b.width-1,y:1-2*(e.clientY-b.y)/b.height},camera);
   if(ray.ray.intersectPlane(mapPlane,hit))placeNear(hit.x,-hit.z,onPlace);
 };
 cv.onpointerdown=e=>{press=[e.clientX,e.clientY];if(top)return;drag=[e.clientX,e.clientY,yaw,el];cv.setPointerCapture(e.pointerId);cv.style.cursor='grabbing'};
 cv.onpointermove=e=>{if(!drag)return;yaw=drag[2]-(e.clientX-drag[0])*.008;el=T.MathUtils.clamp(drag[3]+(e.clientY-drag[1])*.005,.21,1.48);adjust()};
 cv.onlostpointercapture=()=>{drag=null;cv.style.cursor=top?'default':'grab'};
 function setPause(){
   get('toggleFlow').innerHTML='<svg><use href="#'+(paused?'play':'pause')+'"/></svg>';
   get('toggleFlow').title=paused?'Resume motion':'Pause motion';get('toggleFlow').setAttribute('aria-label',get('toggleFlow').title);
 }
 setPause();
 let last=0,raf;
 function draw(now){
   if(!active)return;
   const dt=Math.min(.06,(now-last)*.001);
   if(dt<1/40&&!dirty){raf=requestAnimationFrame(draw);return}
   last=now;
   const diff=Math.atan2(Math.sin(s.a*rad-angle),Math.cos(s.a*rad-angle));
   const f=paused?1:1-Math.exp(-dt*13);
   angle+=diff*f;reach+=(s.r-reach)*f;
   base.rotation.y=angle;rod.scale.x=reach-47;hand.position.x=reach;
   const x=reach*Math.cos(angle),z=-reach*Math.sin(angle);
   contact.position.x=x;contact.position.z=z;
   target.set(x,44,z).project(camera);
   const px=(1+target.x)*w*.5,py=(1-target.y)*h*.5;
   const need=w<621?76:118;const left=px>w-need||px<w*.5&&px>need;
   label.classList.toggle('left',left);label.classList.toggle('up',py>h*.67);
   label.style.transform='translate('+Math.round(px)+'px,'+Math.round(py)+'px)';
   for(const {pos,scr,tag} of compass){
     scr.copy(pos).project(camera);
     const tx=(1+scr.x)*w/2,ty=(1-scr.y)*h/2;
     tag.hidden=Math.abs(tx-px-(left?-1:1)*(need*.61))<need*.63&&Math.abs(ty-py-(py>h*.67?-1:1)*need*.48)<56||ty<10||ty>h-12;
     tag.style.left=tx+'px';tag.style.top=ty+'px';
   }
   if(!paused){for(const r of rotors)r.rotation.y+=r.userData.spin*dt*2.18}
   traces(paused?0:dt);renderer.render(scene,camera);dirty=false;
   if(!paused)raf=requestAnimationFrame(draw);
 }
 function update(){
   dirty=true;if(active){cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)}
 }
 new ResizeObserver(update).observe(view);
 new IntersectionObserver(([entry])=>{active=entry.isIntersecting;update()}).observe(view);
 const changed=fn=>(...a)=>{fn(...a);update()};
 cv.addEventListener('pointermove',()=>{if(drag&&paused)update()});
 cv.addEventListener('webglcontextrestored',update);
 return {update,home:changed(home),plan:changed(plan),toggle:changed(()=>{paused=!paused;setPause()})};
}
