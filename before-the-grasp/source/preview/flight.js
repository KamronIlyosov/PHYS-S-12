import table from '../stand/stand-comparison.csv';
import {makeTip} from './tip.js';

// Nominal center-point test. Samples are separate hover conditions.
// The camera and flight linking the stops are explanatory animation.
const drag=v=>.5*1.2*1.0*.040*.088*v*v;
const weight=.015*9.81;
const tip=weight*.020/.044,slip=.80*weight;
const rows=table.trim().split(/\r?\n/).map(r=>r.split(','));
const header=rows.shift();
function solve(a){
 const row=rows.find(x=>x[0]==='R385-A'+String(a).padStart(3,'0'));
 const value=key=>row[header.indexOf(key)];
 const low=drag(+value('outward_min_m_s')),high=drag(+value('outward_max_m_s'));
 const outcome=(!value('outward_max_m_s')||!value('outward_min_m_s'))?'unresolved':
   low>tip&&tip<slip?'tip onset':high<Math.min(tip,slip)?'below threshold':'unresolved';
 if(outcome!==value('nominal_first_motion'))throw Error('Recheck hover at '+a+' degrees');
 return {a,low,high,outcome,band:+value('band_code')};
}
const checks=Array.from({length:12},(_,i)=>solve(55-5*i));
const first=checks.find(test=>test.outcome==='tip onset');
if(!first||first.a!==0||checks.some(test=>test.outcome==='unresolved'))throw Error('Revisit flight path');
const hoverSeconds={55:0,30:3.12,5:5.92,0:8.0};
export const onset=hoverSeconds[first.a];
export const dynamics=makeTip((first.band+4.5)/10);
export const flightState=t=>dynamics.state((t-onset)/6);
