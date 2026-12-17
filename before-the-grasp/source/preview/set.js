import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
function texture(size,paint){
 const c=document.createElement('canvas');c.width=c.height=size;paint(c.getContext('2d'),size);
 const t=new T.CanvasTexture(c);t.anisotropy=8;t.colorSpace=T.SRGBColorSpace;return t;
}
export function buildSet(scene,renderer){
 const gen=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
 scene.environment=gen.fromScene(room,.04).texture;room.dispose();gen.dispose();
 scene.environmentIntensity=.53;
 scene.background=new T.Color(0x0a0b14);
 scene.fog=new T.FogExp2(0x0a0b14,.00042);
 scene.add(new T.HemisphereLight(0xf1edff,0x9784d1,.56));
 function direct(col,i,x,y,z){
   const l=new T.DirectionalLight(col,i);l.position.set(x,y,z);scene.add(l);return l;
 }
 const key=direct(0xfff4df,1.98,390,620,290);
 key.castShadow=true;key.shadow.mapSize.set(2048,2048);
 Object.assign(key.shadow.camera,{near:10,far:2200,left:-810,right:810,bottom:-640,top:640});
 key.shadow.normalBias=.35;key.shadow.bias=-.0001;key.shadow.radius=3;
 direct(0xd2dfff,3.1,-300,200,-430);
 direct(0xc4acff,1.38,180,55,-180);
 const lilac=new T.PointLight(0x9362ff,123000,1100,2);
 lilac.position.set(-480,260,0);scene.add(lilac);
 const warm=new T.PointLight(0xffcd85,6400,450,2);warm.position.set(120,170,60);scene.add(warm);
 const floorTex=texture(1024,(ctx,s)=>{
   const pixels=ctx.createImageData(s,s);let seed=344;
   for(let i=0;i<pixels.data.length;i+=4){
     const k=((seed=seed*16807%2147483647)/2147483647-.5)*7;
     pixels.data.set([22+k,23+k,31+k,255],i);
   }
   ctx.putImageData(pixels,0,0);
   for(let j=0;j<10;j++){
    const v=j*s/10;ctx.fillStyle=j%5?'#aaaae211':'#bbbff024';
    ctx.fillRect(v,0,1,s);ctx.fillRect(0,v,s,1);
    for(let k=0;k<10;k++){const u=k*s/10;ctx.fillStyle='#bec6ed44';ctx.fillRect(v-3,u-1,7,2);ctx.fillRect(v-1,u-3,2,7)}
   }
 });
 floorTex.wrapS=floorTex.wrapT=T.RepeatWrapping;floorTex.repeat.set(16,16);
 const floor=new T.Mesh(new T.PlaneGeometry(8000,8000),new T.MeshPhysicalMaterial({map:floorTex,roughness:.76,metalness:0,color:0xd4d4e0,specularIntensity:.07,envMapIntensity:.23}));
 floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
 function mark(tex,w,z,y,opacity){
   const plate=new T.Mesh(new T.PlaneGeometry(w,z),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity}));
   plate.rotation.x=-Math.PI/2;plate.position.y=y;scene.add(plate);plate.renderOrder=1;return plate;
 }
 const shade=texture(256,(g,w)=>{const r=g.createRadialGradient(128,128,0,128,128,128);
   r.addColorStop(0,'#000');r.addColorStop(.45,'#0009');r.addColorStop(1,'#0000');g.fillStyle=r;g.fillRect(0,0,w,w)});
 const ao=mark(shade,630,565,.15,.83),cshadow=mark(shade,84,78,.16,.9);
 const ground=mark(texture(2048,(g,w)=>{
   g.translate(1024,1024);g.scale(2,2);
   // 385 mm positioning arc and a fine calibration mark around the base.
   for(const [r,c,width] of [[31,'#eeeeff88',.85],[34,'#eeeeff33',.5],[385,'#beb1fa88',1.4],[404,'#e4dafa35',.65]]){
    g.strokeStyle=c;g.lineWidth=width;g.beginPath();g.arc(0,0,r,r>100?1.86:0,r>100?3.55:2*Math.PI);g.stroke()
   }
   for(let j=-14;j<=69;j++){
    g.save();g.rotate(-j*Math.PI/180);g.fillStyle=j===0?'#e8b1ff':'#cec6e786';g.fillRect(-385,-.55,j%5===0?11:4,1.1);
    if(j%10===0){g.font='500 12px monospace';g.textAlign='center';g.fillStyle='#dcddf6c9';g.fillText(j+'°',-350,4)}
    g.restore();
   }
   for(let i=0;i<4;i++){g.fillStyle='#efe9ffb0';g.fillRect(29,-.5,11,1);g.rotate(Math.PI/2)}
 }),1024,1024,.1,.84);
 const ruler=mark(texture(1024,(g,w)=>{
  g.translate(512,512);g.scale(1.2,1.2);g.fillStyle='#d4c5ff';
  for(let x=41;x<381;x+=12)g.fillRect(-x,0,6,1.28);
  g.beginPath();g.arc(-385,0,8,0,Math.PI*2);g.fill();
  g.beginPath();g.arc(-385,0,16,0,Math.PI*2);g.lineWidth=1.5;g.strokeStyle='#ddceff';g.stroke();
 }),1024/1.2,1024/1.2,.3,.8);
 return {update(x,z,beta,c,tight){
    ao.position.set(x,.15,z);cshadow.position.x=c.position.x;
    cshadow.scale.x=1+.95*Math.sin(-c.rotation.z);ruler.rotation.set(-Math.PI/2,0,beta);
    ruler.material.opacity=.85*(1-tight*.8);ground.material.opacity=.76-tight*.43;
    scene.fog.density=.00019+tight*.00033;
  }};
}
