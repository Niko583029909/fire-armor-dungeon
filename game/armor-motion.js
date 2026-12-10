'use strict';
// These clocks belong to the renderer. Replays and live battles get the same
// poses from simulation events, independent of how many frames get drawn.
const ArmorMotion = (() => {
 const events=new WeakMap();
 const cuts=['slash','rise','chop'];
 const clips={
  idle:['待机',2.6],run:['奔跑',.72],slash:['横斩',.38],rise:['逆袈裟上挑',.38],
  chop:['举刀下劈',.38],dash:['突刺',.42],spin:['回旋斩',.45],hurt:['受击',.30],
  block:['格挡',.36],dodge:['闪身',.38],salute:['清层收刀',1.35],fall:['力竭',1.0]
 };
 const length=name=>clips[name][1];
 function event(type,hero,t){
  if(hero?.kind!=='hero'||!['swing','hit','block','dodge'].includes(type))return;
  let state=events.get(hero);
  if(!state){state={count:0,attackAt:-10,reactAt:-10};events.set(hero,state);}
  if(type==='swing'){state.cut=cuts[state.count++%cuts.length];state.attackAt=t;}
  else{state.react=type==='hit'?'hurt':type;state.reactAt=t;}
 }
 function current(e,v){
  if(v.demo)return v.demo;
  const log=events.get(e),t=v.t;
  if(e.dead)return ['fall',Math.min(1,(v.fallAge??1)/length('fall'))];
  if(e.spin>0)return ['spin',1-e.spin/.45];
  if(e.dash)return ['dash',Math.min(.8,(.7-e.dash.left)/.24)];
  if(log?.react && t-log.reactAt<length(log.react))return [log.react,(t-log.reactAt)/length(log.react)];
  if(log?.cut && t-log.attackAt<length(log.cut))return [log.cut,(t-log.attackAt)/length(log.cut)];
  if(e.swing>0)return ['slash',1-e.swing/.24];
  if(v.clearAge>=0&&v.clearAge<length('salute'))return ['salute',v.clearAge/length('salute')];
  return [e.moving?'run':'idle',0];
 }
 function demo(name,t){
  const seconds=length(name);
  if(name==='run'||name==='idle')return [name,0];
  const age=t%(seconds+(name==='fall'?.95:.7));
  if(name==='fall')return [name,Math.min(1,age/seconds)];
  return age<seconds?[name,age/seconds]:['idle',0];
 }
 const smooth=t=>t*t*(3-2*t);
 // Interpolate the anticipation, contact and recovery keys. Each column is a
 // local joint channel: spine twist, torso lean, hip drop, reach, hand lift,
 // sword azimuth, sword elevation. Contact lands at the existing damage tick.
 const keys={
  slash:[[0,0,0,0,0,0,0,0],[.20,-.48,-.09,.12,-.24,.26,1.35,.42],[.46,.54,.23,.20,.42,.19,-.91,-.08],[.68,.66,.17,.13,.24,.10,-1.45,-.21],[1,0,0,0,0,0,0,0]],
  rise:[[0,0,0,0,0,0,0,0],[.20,.34,.17,.27,-.13,-.31,-.83,-.45],[.49,-.38,.14,.04,.36,.47,.22,.95],[.69,-.53,-.09,0,.19,.58,.70,1.21],[1,0,0,0,0,0,0,0]],
  chop:[[0,0,0,0,0,0,0,0],[.22,-.25,-.17,.04,-.16,.84,.72,1.63],[.48,.29,.34,.31,.48,-.18,-.20,-.57],[.69,.36,.28,.29,.29,-.25,-.27,-.63],[1,0,0,0,0,0,0,0]],
  dash:[[0,-.22,.11,.25,-.19,.03,.32,.10],[.26,.12,.41,.29,.67,.13,-.28,.09],[.82,.16,.44,.29,.75,.14,-.29,.08],[1,0,0,0,0,0,0,0]],
  spin:[[0,-.34,.04,.20,-.05,.19,.75,.28],[.32,-.14,.11,.25,.40,.32,.60,.19],[.8,.25,.16,.24,.47,.25,.82,.16],[1,0,0,0,0,0,0,0]],
  hurt:[[0,-.12,-.31,.24,-.24,.22,.74,.41],[.32,-.35,-.40,.33,-.27,.27,1.03,.63],[.64,-.13,-.17,.17,-.11,.17,.5,.25],[1,0,0,0,0,0,0,0]],
  block:[[0,-.23,-.08,.14,.10,.36,-.60,.82],[.24,-.42,-.21,.23,.17,.55,-1.46,1.12],[.63,-.35,-.18,.20,.15,.53,-1.28,.92],[1,0,0,0,0,0,0,0]],
  dodge:[[0,.14,.04,.10,-.08,.05,.22,.1],[.32,.71,-.16,.47,-.30,.27,.92,.42],[.62,.54,.04,.30,-.17,.13,.55,.25],[1,0,0,0,0,0,0,0]],
  salute:[[0,0,0,0,0,0,0,0],[.21,-.30,-.04,.05,.23,.52,.25,1.08],[.55,-.28,-.04,.04,.20,.55,.22,1.20],[.79,.36,.11,.16,-.16,.05,-1.32,.26],[1,0,0,0,0,0,0,0]],
  fall:[[0,-.11,-.20,.09,-.12,.20,.35,.30],[.24,-.36,-.14,.39,-.24,.32,.82,.40],[.60,-.30,.45,.75,.12,-.17,-.45,-.24],[1,-.18,.96,.94,.25,-.21,-.71,-.14]]
 };
 function sample(e,v){
  const [name,progress]=current(e,v),p=Math.max(0,Math.min(progress,1));
  const stride=name==='run'?Math.sin(e.anim*8.8):0,breath=Math.sin(e.anim*2.7);
  const rows=keys[name];
  let values=[stride*.18,.025*breath+(name==='run'?.15:0),0,-stride*.17,.035*breath-stride*.08,stride*.18,.035*breath];
  if(rows){
   const end=rows.findIndex((row,i)=>i>0&&row[0]>=p);
   const b=rows[end],a=rows[end-1],f=smooth((p-a[0])/(b[0]-a[0]));
   values=a.slice(1).map((v,i)=>v+(b[i+1]-v)*f);
  }
  const [twist,lean,sink,reach,lift,angle,pitch]=values;
  const force=name==='run'?.43:name==='dash'?.85:name==='spin'?Math.sin(p*Math.PI):Math.min(1,Math.abs(twist)+Math.abs(lean)*.45);
  return {name,p,stride,breath,twist,lean,sink,reach,lift,angle,pitch,force};
 }
 return {clips,event,demo,sample};
})();
