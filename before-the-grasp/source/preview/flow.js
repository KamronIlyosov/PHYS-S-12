import * as T from 'three';

// Illustrative streamers. Four descending wakes turn outward above a floor.
// Their azimuthal emphasis follows the four strong jets in Wolf et al., Fig 20b.
// Only the separately tabulated hover samples enter the object calculation.
const TAU=Math.PI*2;
export function air(){
 let seed=4917;
 const rand=()=> (seed=(seed*16807)%2147483647)/2147483647;
 const uniforms={uTime:{value:0},uFade:{value:1},uBody:{value:new T.Vector3()},uAxis:{value:new T.Vector3(0,1,0)}};
 const group=new T.Group();
 function layer(n,soft,jet=false){
  const p=[],a=[],b=[],ix=[];
  // Each luminous path has its own phase and ground height. Wider ribbons
  // form a dim moving haze. The thin paths indicate direction.
  for(let i=0;i<n;i++){
   const num=jet?i%2:i%4,sx=num<2?1:-1,sz=num%2===0?1:-1,ax=sx*107,az=sz*(sx===1?148.5:129);
   const t0=rand()*TAU,r0=Math.sqrt(rand())*98;
   const x=jet?125+r0*.5:ax+r0*Math.cos(t0),z=jet?sz*(58+rand()*60):az+r0*Math.sin(t0);
   const towardX=(i%8)<4,drift=rand()-.5;
   let phi= towardX?(sx>0?0:Math.PI)+sz*sx*(-.13+drift*.61):sz*Math.PI/2-sz*sx*(-.13+drift*.61);
   if(jet)phi=0;
   const dx=Math.cos(phi),dz=Math.sin(phi);
   const hi=jet?17+rand()*37:5+rand()**1.6*59,spin=(rand()-.5)*25;
   const curve=12+rand()*23;
   const length=(towardX?630:530)+170*rand();
   const phase=rand(),speed=.76+.35*rand();
   const alpha=soft?.006+rand()*.012:.18+.6*rand();
   const width=jet?.34+rand()*.92:soft?10+17*rand():.33+rand()*.8;
   const destination=drift*62;
   const m=62,off=p.length/3;
   for(let j=0;j<=m;j++){
    const f=j/m,d=f*(length+165),drop=166-hi;
    // Smooth bend from vertical descent to a ground jet.
    const q=(d-drop)/curve,along=curve*Math.log1p(Math.exp(q)),down=d-along;
    const u=down/drop,l=along/length;
    const weave=Math.sin(phase*8+7*l)*l*21;
    const xp=x-u*.12*(x-ax)+dx*along+(z-az)*u*.08+spin*u-dz*weave;
    let zp=z-u*.12*(z-az)+dz*along-(x-ax)*u*.08+spin*u+dx*weave;
    if(jet){
     const f=1-Math.exp(-(along*along)/15400);
     zp=(1-f)*z+f*(destination + 9*Math.sin(phase*6+10*l));
    }
    const yp=166-down+Math.sin(7*l+phase*2)*hi*l*.24;
    const v=1/(1+Math.exp(-q));
    for(let k=-1;k<=1;k+=2){
      p.push(xp,yp,zp);
      a.push(f,phase,speed,alpha);
      b.push(v*dx,v-1,v*dz,k*width);
    }
    const o=off+2*j;
    if(j<m)ix.push(o,o+1,o+2,o+2,o+1,o+3);
   }
  }
  const g=new T.BufferGeometry();g.setIndex(ix);
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('stroke',new T.Float32BufferAttribute(a,4));
  g.setAttribute('tangent',new T.Float32BufferAttribute(b,4));
  const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,
   vertexShader:`
   attribute vec4 stroke,tangent;
   uniform float uTime;
   varying vec4 path;
   varying vec3 world;
   varying float side;
   void main(){
    path=stroke;side=sign(tangent.w);
    vec3 p=position;
    float wobble=sin(13.*stroke.x+stroke.y*11.-3.*uTime);
    p.z+=2.2*wobble; p.x+=2.*wobble;
    p.y+=smoothstep(.15,.62,stroke.x)*2.3*sin(28.*stroke.x+stroke.y*38.-uTime*5.);
    world=(modelMatrix*vec4(p,1.)).xyz;
    vec4 view=modelViewMatrix*vec4(p,1.);
    vec2 dir=normalize((modelViewMatrix*vec4(tangent.xyz,0.)).xy);
    view.xy+=tangent.w*vec2(-dir.y,dir.x);
    gl_Position=projectionMatrix*view;
   }`,
   fragmentShader:`
   uniform float uTime,uFade;
   uniform vec3 uBody,uAxis;
   varying vec4 path;
   varying vec3 world;
   varying float side;
   void main(){
    vec3 to=world-uBody;
    float hide=smoothstep(28.,83.,length(to-uAxis*clamp(dot(to,uAxis),-44.,44.)));
    hide*=.35+.65*smoothstep(65.,222.,abs(to.x)+abs(to.z)*.21);
    float f=path.x,pulse=fract(3.6*f-path.z*uTime*1.54+path.y);
    float dash=smoothstep(.4,.99,pulse)*(1.-smoothstep(.98,1.,pulse));
    float amount=smoothstep(.0,.065,f)*(1.-smoothstep(.42,.97,f));
    ${jet?'amount*=2.25*smoothstep(.18,.34,f)*(1.-smoothstep(.47,.64,f));hide=smoothstep(23.,40.,length(to-uAxis*clamp(dot(to,uAxis),-44.,44.)))*(.2+.8*smoothstep(45.,175.,abs(to.x)));':''}
    float alpha=path.w*(1.-side*side)*amount*hide*uFade;
    vec3 color=mix(vec3(.44,.19,.99),vec3(.38,.85,1.),clamp(path.y*.91+dash*.07,0.,1.));
    ${jet?'color=mix(vec3(.34,.78,1.),vec3(.9,.7,1.),path.y);':''}
    gl_FragColor=vec4(color,alpha*(${soft?'0.69+0.31*dash':'0.024+0.76*dash*dash'}));
   }`});
  const ribbons=new T.Mesh(g,mat);ribbons.frustumCulled=false;ribbons.renderOrder=soft?3:4;group.add(ribbons)
 }
 layer(298,true);layer(645,false);layer(82,false,true);
 return {group,update(time,body,axis,fade){uniforms.uTime.value=time;uniforms.uBody.value.copy(body);uniforms.uAxis.value.copy(axis);uniforms.uFade.value=fade}}
}
