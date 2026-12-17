import fs from 'node:fs';
import assert from 'node:assert/strict';
import {makeTip} from './preview/tip.js';
const rows=fs.readFileSync('stand/stand-comparison.csv','utf8').trim().split(/\r?\n/).slice(1).map(x=>x.split(','));
assert.equal(rows.length,144);
assert.equal(new Set(rows.map(row=>row[0])).size,144);
const totals={};
for(const row of rows){
 const [id,r,angle]=row;
 assert.equal(row.slice(5,13).join(''),'');
 const band=Number(row[14]),low=+row[15],high=row[16]===''?Infinity:+row[16];
 const drag=v=>.5*1.2*1.0*.00352*v*v;
 const limit=.015*9.81*20/44;
 const result=band<0?'unresolved':drag(low)>limit?'tip onset':drag(high)<limit?'below threshold':'unresolved';
 assert.equal(row[13],result,id);
 if(+r===385&&+angle<=55)assert.equal(result,+angle===0?'tip onset':'below threshold',id);
 totals[result]=(totals[result]||0)+1;
}
assert.deepEqual(totals,{'tip onset':14,'below threshold':114,unresolved:16});
for(const q of [1.3,1.35,1.4]){
 const run=makeTip(q),fine=makeTip(q,19200);
 assert(run.startForce>.015*9.81*20/44&&run.startForce<.8*.015*9.81);
 assert(run.overAt>0&&run.overAt<run.impactAt&&run.impactAt<=run.restAt);
 assert(Math.abs(run.impactAt-fine.impactAt)<.001);
 for(let j=0;j<2400;j++){
  const {x,y,angle}=run.state(j/4800);
  assert([x,y,angle].every(Number.isFinite));
  assert(y>=.044*Math.abs(Math.cos(angle))+.020*Math.abs(Math.sin(angle))-1e-6);
 }
 assert.equal(run.state(.5).angle,Math.PI/2);
 console.log(q,'contact at',run.impactAt,'s, stopped at',run.state(1).x,'m');
}
console.log('Verified 144 nominal cases, the 12 selected angles and three fall trajectories.');
