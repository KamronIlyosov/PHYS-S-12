import field from '../research/field.json';
import ml from '../research/ml.json';
import edge from '../research/edge_check.csv';
import {check,params,poseID,search,force} from './physics.mjs';
import {mapImage,canvas,diagram,colors} from './field.js';
import {createScene} from './scene.js';

const $=id=>document.getElementById(id),s={...params};
let scene,scan,pick=poseID(s.r,s.a),showTimer=null,expanded=false;
const unit={r:' mm',a:'°',mass:' g'}, names={pass:'Pass',fail:'Fail',unknown:'Unresolved'};
const poses=[[374,0],[330,0],[374,30],[330,30]];
const settings=['mu','cd','error','mis','foot','shifts'];
const range=p=>p.lo===null?'No reading':(isFinite(p.hi)?p.lo.toFixed(2)+'–'+p.hi.toFixed(2):'≥ '+p.lo.toFixed(2))+' g';
const desc=p=>p.r+' mm · '+p.a+'°';
function verdict(p){
 $('result').className=p.state;
 const d=q=>(1000*force(q,s.cd)).toFixed(1);
 $('loadN').textContent=p.u===null?'Unknown':(isFinite(p.v)?d(p.u)+'–'+d(p.v):'≥ '+d(p.u))+' mN';
 $('friction').textContent=(s.mu*s.mass*9.81).toFixed(1)+' mN';
 $('verdict').textContent=names[p.state]+'  /  '+(p.alignment?'Jaw clearance':'Stability threshold');
 $('threshold').textContent=p.alignment?p.off.toFixed(1)+' mm offset':range(p);
 $('explain').textContent=p.alignment?'The jaw opening allows 12 mm of error. This mount can miss the object.':
 p.load?'At '+s.mass+' g, the model predicts sliding somewhere within the tested region.':
 p.state==='pass'?'The '+s.mass+' g object clears the full range for sliding and tipping at this position.':
 p.missing?'Some pixels have no exact color match. There’s no reliable upper limit here.':
 p.h===10?'The fastest band has no upper limit. A pass can’t be confirmed.':
 p.off>=12-1e-9?'The object touches the jaw at the error limit. There’s no margin left.':
 'The '+s.mass+' g mass lies within the threshold range. This band can’t settle the result.';
}
function update(bestNote=false){
 const i=poseID(s.r,s.a);pick=i;
 scan=search(field,s);
 for(const k of [...Object.keys(unit),...settings]){
   const el=$(k);if(el.type==='range'){
     el.value=s[k];$(k+'v').textContent=s[k]+unit[k];
     el.style.setProperty('--progress',100*(s[k]-el.min)/(el.max-el.min)+'%');
     el.setAttribute('aria-valuetext',s[k]+unit[k])
   }else el.value=[...el.options].find(o=>+o.value===+s[k]).value;
 }
 $('modified').textContent=settings.some(k=>s[k]!==params[k])?'Edited':'';
 document.querySelectorAll('[data-preset]').forEach((el,j)=>{
   const on=j===0?s.a===0&&s.r===374:s.a===30&&s.r===330;
   el.classList.toggle('on',on);el.setAttribute('aria-pressed',on);
 });
 $('callMass').textContent=s.mass+' g';
 $('callStatus').className=scan.all[i].state;
 $('callStatus').textContent=names[scan.all[i].state];
 verdict(scan.all[i]);scene?.update();
 $('optNote').textContent=bestNote&&scan.best?'Shortest · '+desc(scan.best)+(scan.ties.length>1?' · '+scan.ties.length+' tied':''):
 !scan.best?'No passing position in this grid.':scan.counts.pass+' of 648 placements pass';
 paintGrid();
}
function edit(patch,go=false){
 end();Object.assign(s,patch);update();
 if(go){scene?.home();goUp()}
}
function goUp(){window.scrollTo({top:0,behavior:'instant'})}
function initGrid(){
 for(let k=1;k<=60;k++)$('gridMass').add(new Option(k+' g',k));
 const grid=$('grid');
 grid.append(document.createElement('span'));
 for(let k=0;k<72;k++){
   const label=document.createElement('span');if(k%6===0)label.textContent=k*5+'°';grid.append(label);
 }
 field.poses.forEach(([r,a],i)=>{
   if(!a){const lab=document.createElement('span');lab.textContent=r;grid.append(lab)}
   const b=document.createElement('button');b.dataset.i=i;
   b.onclick=()=>select(i);b.onkeydown=e=>{
     const delta={ArrowRight:1,ArrowLeft:-1,ArrowUp:-72,ArrowDown:72}[e.key];if(!delta)return;
     e.preventDefault();const next=Math.min(647,Math.max(0,i+delta));select(next);cells[next].focus();
   };grid.append(b);
 });
}
initGrid();
const cells=[...document.querySelectorAll('#grid button')];
function select(i){
 cells[pick].classList.remove('selectedCell');cells[pick].tabIndex=-1;
 pick=i;cells[pick].classList.add('selectedCell');cells[pick].tabIndex=0;
 const p=scan.all[i];$('picked').textContent=desc(p)+'  /  '+names[p.state]+'  /  '+(p.alignment?'Jaw clearance exceeded':range(p));
}
function changeGrid(key,value){const {r,a}=scan.all[pick];edit({r,a,[key]:value})}
let lastScan='';
function paintGrid(){
 const sig=[s.mass,...settings.map(k=>s[k])].join(',');
 if(lastScan!==sig){
  lastScan=sig;$('gridMass').value=s.mass;$('gridErr').value=s.error;
  scan.all.forEach((p,i)=>{
   const b=cells[i];b.className=p.state;b.dataset.state=p.state;b.tabIndex=-1;
   b.title=desc(p)+' · '+names[p.state]+' · '+range(p);b.setAttribute('aria-label',b.title);
  });
  $('counts').innerHTML=Object.entries(scan.counts).map(([k,n])=>'<span class="'+k+'">'+n+' '+names[k].toLowerCase()+'</span>').join('');
  $('gridNote').textContent='Current search uses μ '+s.mu.toFixed(2)+', drag coefficient '+s.cd.toFixed(1)+', '+s.mis+'° mount error, '+(s.foot?'full radius':'center sampling')+' and '+(s.shifts?'±2 px shifts':'nominal alignment')+'. Shortest passing reach by bearing — '+[["any",scan.best],["0°",scan.straight],["45°",scan.diag]].map(([a,p])=>a+' '+(p?p.r+' mm':'none')).join(' · ')+'.';
 }
 const old=$('grid').querySelector('.selectedCell');if(old){old.classList.remove('selectedCell');old.tabIndex=-1}select(pick);
}
$('load').onclick=()=>{let {r,a}=scan.all[pick];edit({r,a},true)};
$('gridMass').onchange=e=>changeGrid('mass',+e.target.value);
$('gridErr').onchange=e=>changeGrid('error',+e.target.value);
$('export').onclick=()=>{
 const rows=[['reach_mm','angle_deg','status','mass_g','threshold_low_g','threshold_high_g','center_error_mm','footprint_radius_mm','mount_error_deg','mu','drag_coefficient','map_shift_px','missing','jaw_offset_mm','max_known_band']];
 for(const p of scan.all)rows.push([p.r,p.a,p.state,s.mass,p.lo??'',isFinite(p.hi)?p.hi:'',s.error,s.foot,s.mis,s.mu,s.cd,s.shifts?2:0,+p.missing,p.off,p.h]);
 const url=URL.createObjectURL(new Blob([rows.map(a=>a.join(',')).join('\r\n')+'\r\n'],{type:'text/csv'}));
 const a=document.createElement('a');a.href=url;a.download='placements-'+s.mass+'g-'+s.error+'mm.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)
};
for(const k of Object.keys(unit))$(k).oninput=e=>edit({[k]:+e.target.value});
for(const k of settings)$(k).onchange=e=>edit({[k]:k==='shifts'?!!+e.target.value:+e.target.value});
document.querySelectorAll('[data-preset]').forEach((el,j)=>el.onclick=()=>edit(j?{r:330,a:30}:{r:374,a:0}));
$('resetAll').onclick=()=>{edit(params);scene?.home();$('advanced').open=false};
$('optimize').onclick=()=>{
 end();if(scan.best){const {r,a}=scan.best;Object.assign(s,{r,a})}update(true);
 if(innerWidth<=820)$('stage').scrollIntoView();
};
$('orbit').onclick=()=>scene?.plan(false);$('plan').onclick=()=>scene?.plan(true);
$('recenter').onclick=()=>scene?.home();
$('toggleFlow').onclick=()=>scene?.toggle();
$('expand').onclick=()=>{
 expanded=!expanded;document.body.classList.toggle('big',expanded);
 const t=expanded?'Exit expanded view':'Expand view';$('expand').setAttribute('aria-label',t);$('expand').title=t;
 $('expand').innerHTML='<svg><use href="#'+(expanded?'close':'fit')+'"/></svg>';
 for(const el of document.querySelectorAll('header,aside,.strip,.paper,footer'))el.inert=expanded;
};
function end(){
 if(showTimer!==null){clearInterval(showTimer);showTimer=null}
 $('show').hidden=true;$('watch').disabled=false;$('stage').classList.remove('showing');
}
$('skip').onclick=end;window.addEventListener('keydown',e=>{if(e.key==='Escape'){end();if(expanded)$('expand').click()}});
$('watch').onclick=()=>{
 end();scene?.home();Object.assign(s,params);$('watch').disabled=true;
 $('show').hidden=false;$('stage').classList.add('showing');
 const lines=['At 374 mm straight ahead, the model predicts the 15 g target could slide.','Shortening the arm to 330 mm still fails.','Move the long arm 30° sideways. Now it passes.','Keep that angle and shorten it by 44 mm. It still passes.'];
 const begin=performance.now();let current=-1;
 function play(){
   const time=performance.now()-begin,j=Math.floor(time/5000);if(j>=4){end();return}
   if(current!==j){
     current=j;[s.r,s.a]=poses[j];update();
     $('step').textContent='0'+(j+1)+' / 04   ·   '+s.r+' mm   ·   '+s.a+'°   ·   '+names[scan.all[pick].state];
     $('line').textContent=lines[j];
   }
   $('elapsed').style.width=time/200+'%';
 }
 play();showTimer=setInterval(play,90);
};
function pairs(map){
 for(const [r,a] of poses){
  let p=check(field,params,poseID(r,a)),b=document.createElement('button'),c=canvas(496);
  diagram(c,map,p);b.className=p.state;
  b.innerHTML='<span>'+desc(p)+'<svg><use href="#ext"/></svg></span><small>'+names[p.state]+' &nbsp; / &nbsp; '+range(p)+'</small>';
  b.insertBefore(c,b.lastChild);$('pairs').append(b);
  b.onclick=()=>edit({...params,r,a},true)
 }
}
const edges=edge.trim().split(/\r?\n/).slice(1).map(row=>row.split(','));
function learn(){
 const rays=+$('rays').value,pad=!!+$('pad').value,bracket=!!+$('edges').value;
 const methods={mean:'Ring average',nearest:'Nearest neighbor',linear:'Linear interpolation',fourfold:'Fourfold pattern',ridge:'Ridge regression'};
 const keys=['pass','fail','unknown','abstain'];
 const rows=ml.rows.filter(p=>p.rays===rays&&p.stress===pad);
 let out='<div class="headRow"><span>Method</span><span>28 decisions</span><span>Pass</span><span>Error</span></div>';
 for(const row of rows){
  const choices=edges.filter(x=>+x[1]===rays&&x[3]===row.method&&+x[4]===+pad);
  const counts=keys.map(k=>choices.filter(x=>x[bracket?18:17]===k).length);
  row.nPass=counts[0];row.nUnknown=counts[2];row.nSkipped=counts[3];
  const summary=counts.map((n,i)=>n+' '+keys[i]).join(', ');
  const bars=counts.map((n,i)=>n?'<i class="'+keys[i]+'" style="width:'+n/28*100+'%">'+n+'</i>':'').join('');
  out+='<div><span>'+methods[row.method]+'</span><div class="bar" role="img" title="'+summary+'" aria-label="'+summary+'">'+bars+'</div><span>'+counts[0]+'/28</span><span>'+row.maeLow.toFixed(2)+'</span></div>';
 }
 $('mlTable').innerHTML=out;
 $('mlLegend').innerHTML=keys.map(k=>'<span class="'+k+'">'+(names[k]||'Abstained')+'</span>').join('');
 const ridge=rows.find(x=>x.method==='ridge'),linear=rows.find(x=>x.method==='linear');
 $('mlStory').textContent='At '+rays+' directions, ridge regression cleared '+ridge.nPass+' of 28 decisions. '+ridge.nUnknown+' were unresolved and '+ridge.nSkipped+' were skipped. Linear interpolation cleared '+linear.nPass+'. '+(bracket?'Bracketing retains both neighboring bands at eligible blended edges.':'Exact matching leaves off-palette pixels unknown.');
}
for(const k of ['rays','pad','edges'])$(k).onchange=learn;
document.querySelector('.ramp').style.background='linear-gradient(90deg,'+colors.join(',')+')';
// Setup links only accept exact values allowed by the visible controls.
const query=new URLSearchParams(location.search);
for(const k of Object.keys(s)){
 const el=$(k),raw=query.get(k);if(raw===null||!/^[0-9]+(\.[0-9]+)?$/.test(raw))continue;
 const val=+raw;
 const ok=el.type==='range'?val>=+el.min&&val<=+el.max&&(val-el.min)%(+el.step||1)===0:[...el.options].some(o=>+o.value===val);
 if(ok)s[k]=k==='shifts'?!!val:val;
}
let linkReset;
$('share').onclick=async()=>{
 const link=new URL(location.href);link.search='';link.hash='';
 for(const [k,v] of Object.entries(s))link.searchParams.set(k,+v);
 try{
   await navigator.clipboard.writeText(link.href);
   const caption=$('share').querySelector('span');caption.textContent='Link copied';clearTimeout(linkReset);linkReset=setTimeout(()=>caption.textContent='Copy setup link',2300);
 }catch{window.prompt('Copy this setup link',link.href)}
};
learn();update();
mapImage().then(map=>{pairs(map);scene=createScene(map,s,patch=>edit(patch));scene.update();if(query.get('demo')==='1')$('watch').click()});
$("fullRadius").onclick=()=>{edit({...params,foot:20},true);$("advanced").open=true};
