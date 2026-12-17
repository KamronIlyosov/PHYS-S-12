import png from './bands.mjs';
export const colors=['#101e39','#172f5c','#194986','#1964b9','#138add','#1eb7ef','#56e1e2','#e8f5ad','#ffd26d','#ff8944','#ff4a25'];
export const rad=Math.PI/180;
export const dim=110/74;
export function canvas(w,h=w){
 const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
export async function mapImage(){
 const img=new Image();img.src=png;await img.decode();
 const c=canvas(img.width,img.height),g=c.getContext('2d');g.drawImage(img,0,0);
 const pixels=g.getImageData(0,0,c.width,c.height),p=pixels.data;
 const bands=new Uint8Array(p.length/4);
 for(let i=0;i<p.length;i+=4){
   let k=bands[i/4]=p[i];
   if(k>10){p[i]=p[i+1]=p[i+2]=p[i+3]=0;continue}
   const color=parseInt(colors[k].slice(1),16);
   p[i]=color>>16;p[i+1]=(color>>8)&255;p[i+2]=color&255;p[i+3]=255;
 }
 g.putImageData(pixels,0,0);
 return {image:c,band:(x,y)=>bands[Math.round(320.5-y/dim)*643+Math.round(321+x/dim)]};
}
// Top projection for comparison figures and the non-WebGL view.
export function diagram(c,map,s,large=false){
 const g=c.getContext('2d'),w=c.width,scale=w/1045;
 g.clearRect(0,0,w,w);g.save();g.translate(w/2,w/2);g.scale(scale,scale);
 const circle=(x,y,r,fill,edge,t=2)=>{
   g.beginPath();g.arc(x,y,r,0,Math.PI*2);
   if(fill){g.fillStyle=fill;g.fill()}
   if(edge){g.lineWidth=t;g.strokeStyle=edge;g.stroke()}
 };
 g.fillStyle='#121925';circle(0,0,459,'#111a2c');g.drawImage(map.image,-321.5*dim,-321*dim,643*dim,642*dim);
 circle(0,0,459,null,'#a5bdd799');
 for(let i=0;i<72;i++){g.rotate(5*rad);g.fillStyle='#a3b1bf';g.fillRect(470,0,i%6===5?17:6,2)}
 if(large){
   g.fillStyle='white';g.font='500 20px monospace';g.textAlign='center';g.fillText('0°',505,6);g.fillText('90°',0,-492);g.fillText('180°',-496,6);g.fillText('270°',0,508)
 }
 for(const x of [-107,107])for(const y of [-1,1]){
  const yy=y*(x>0?148.5:129);
  circle(x,yy,110,'#89a5cc1c','#c1cbd2aa');
  g.save();g.rotate(Math.atan2(yy,x));g.fillStyle='#737b83';g.fillRect(0,-8,Math.hypot(yy,x),16);g.restore();
  circle(x,yy,16,'#acb6c2');
 }
 g.fillStyle='#8e99a5';g.fillRect(-96,-35,192,70);
 g.fillStyle='#ff763c';g.fillRect(78,-35,10,70);
 g.rotate(-s.a*rad);circle(0,0,s.r,null,'#ffffff55',3);
 g.fillStyle='#0c1016';g.fillRect(0,-10,s.r,20);g.fillStyle='#fff6dc';g.fillRect(0,-5,s.r,10);
 circle(0,0,13,'#f4f3ed');
 circle(s.r,0,35,'#ff5a20','#111820',10);circle(s.r,0,35,null,'white',6);
 if(large){g.fillStyle='#f7f7f7';for(const y of [-1,1])g.fillRect(s.r-22,y*48-4,44,8)}
 g.restore();
}
