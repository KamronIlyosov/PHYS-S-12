import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
// Conceptual gripper. Mount angle and reach are design variables in the aircraft frame.
export function makeArm(){
 const base=new T.Group(),hand=new T.Group(),rod=new T.Group();
 base.add(hand,rod);
 const material=(color,metalness=.38,roughness=.4)=>new T.MeshStandardMaterial({color,metalness,roughness});
 const steel=material(0xbcc3cf,.78,.25),alloy=material(0x687486,.65,.3),rubber=material(0x171c20,.06,.68),orange=material(0xff570b,.17,.3),carbon=material(0x303942,.37,.42),white=material(0xfff7e7,.06,.41);
 function add(p,g,m,x,y,z){
   const object=new T.Mesh(g,m);
   object.position.set(x,y,z); object.castShadow=object.receiveShadow=true; p.add(object);
   return object;
 }
 const cyl=(p,m,x,y,z,r,h,n=28)=>add(p,new T.CylinderGeometry(r,r,h,n),m,x,y,z);
 const box=(p,m,x,y,z,w,h,d,l=1.5)=>add(p,new RoundedBoxGeometry(w,h,d,1,l),m,x,y,z);
 cyl(base,steel,0,123,0,25,9);cyl(base,rubber,0,115,0,22,8);
 cyl(base,orange,0,111,0,23,5);cyl(base,carbon,0,94,0,15,33);
 cyl(base,steel,0,80,0,18,5);cyl(base,alloy,0,69,0,23,17);
 // The distal bridge rises only after the underslung rails have cleared the landing feet.
 box(hand,alloy,-47,69,0,20,17,34,3);
 box(hand,carbon,-46,85,0,13,34,26,3);
 box(hand,alloy,-33,103,0,39,15,27,3);
 box(hand,orange,-50,88,0,6,8,26);
 for(const side of [-1,1])cyl(hand,steel,-47,69,17*side,4,3,8).rotation.x=Math.PI/2;
 for(const side of [-1,1]){
   cyl(rod,carbon,.5,69,side*9,5.6,1).rotation.z=Math.PI/2;
   cyl(rod,steel,.5,73,side*9,1,1).rotation.z=Math.PI/2;
   for(const [x,m,len] of [[23,alloy,17],[35,orange,6],[43,rubber,9]])cyl(base,m,x,69,side*9,7,len).rotation.z=Math.PI/2;
   for(const [x,m,len] of [[-65,steel,16],[-74,orange,6]])cyl(hand,m,x,69,side*9,7,len).rotation.z=Math.PI/2;
   const z=side*38;
   box(hand,alloy,0,102,z,20,21,13,3);box(hand,steel,0,73,z,12,49,9,2);
   box(hand,orange,0,60,z,17,25,10);box(hand,rubber,0,60,side*33,17,25,2,.5);
   cyl(hand,steel,0,102,z,5,23,12).rotation.z=Math.PI/2;
   cyl(hand,rubber,0,102,z,2.9,24,6).rotation.z=Math.PI/2;
 }
 box(hand,carbon,0,103,0,24,16,71,3);
 box(hand,orange,0,111,0,24,4,58,1);
 box(hand,alloy,-11,104,0,20,23,31,3);
 for(const z of [-10,10])cyl(hand,steel,-11,116,z,2,2,6);
 cyl(hand,white,0,42,0,20,84,56);
 cyl(hand,steel,0,2,0,20.1,3,56);
 cyl(hand,rubber,0,81,0,20.1,2,56);
 cyl(hand,orange,0,85,0,20,6,56);
 cyl(hand,orange,0,66,0,20.05,6,56);
 for(let i=0;i<16;i++){
   const a=i*.041-.3;
   box(hand,rubber,20*Math.cos(a),38,20*Math.sin(a),.6,16,i%3===0?.7:.31,.05).rotation.y=-a;
 }
 const ring=add(hand,new T.RingGeometry(48,50,96),new T.MeshBasicMaterial({color:0xfff8ea,side:T.DoubleSide}),0,44.8,0);
 ring.rotation.x=-Math.PI/2;
 return {base,hand,rod};
}
