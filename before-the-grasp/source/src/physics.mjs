export const params = {r:330, a:30, mass:15, error:5, foot:0, mis:0, mu:.30, cd:1, shifts:true};
const eps = 1e-9;
export const poseID = (r,a) => (r-330)/11*72+a/5;
export function force(q,cd){return .5*1.2*cd*.00352*(4.9*q)**2}
export function critical(q,mu,cd){
  const d = force(q, cd);
  return 1000*Math.max(d/mu,d*.044/.020)/9.81;
}
export function check(field, s, i=poseID(s.r,s.a)){
  const [r,a]=field.poses[i],key=s.error+'-'+s.foot;
  const [b,h,missing]=(s.shifts?field.cases:field.nominal)[key][i];
  const u=b<0?null:b===0?0:(b+4)/10;
  const v=missing||h===10||h<0?Infinity:(h+5)/10;
  const lo=u===null?null:critical(u,s.mu,s.cd),hi=critical(v,s.mu,s.cd);
  const off=s.error+2*r*Math.sin(s.mis*Math.PI/360);
  const alignment=off>12+eps,load=lo!==null&&lo>s.mass+eps;
  const state=alignment||load?'fail':off>=12-eps||lo===null||s.mass<=hi+eps?'unknown':'pass';
  return {i,r,a,lo,hi,u,v,off,state,alignment,load,missing,b,h};
}
export function search(field,s){
  const all=field.poses.map((_,i)=>check(field,s,i));
  const ok=all.filter(p=>p.state==='pass').sort((p,q)=>p.r-q.r||p.hi-q.hi||p.a-q.a);
  const best=ok[0], ties=ok.filter(p=>p.r===best.r&&p.hi===best.hi);
  const counts={fail:0,pass:0,unknown:0};
  all.forEach(p=>counts[p.state]++);
  return {all,best,counts,ties,straight:ok.find(p=>p.a===0),diag:ok.find(p=>p.a===45)};
}
