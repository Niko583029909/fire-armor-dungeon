'use strict';
// A depth-tested, articulated suit of lacquered armour. Geometry uses forward,
// lateral and vertical axes. The blade and its fire share the hand transform.
const FireArmor = (() => {
 const pal={black:[47,36,47],joint:[84,68,78],iron:[117,87,91],gunmetal:[113,108,120],deep:[112,39,53],red:[174,56,55],rim:[231,100,69],cord:[211,152,78],gold:[246,196,116],horn:[252,232,198],shadeHorn:[211,174,145],cloth:[81,38,53],silk:[206,60,55],eye:[255,141,59],blade:[232,77,44],edge:[255,193,91],flame:[255,108,29],hot:[255,230,137]};
 const stamp=new Uint32Array(W*H);let pass=0;
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const normal=a=>{const length=Math.hypot(...a)||1;return a.map(v=>v/length);};
 const sum=(a,b,t=1)=>[a[0]+b[0]*t,a[1]+b[1]*t,a[2]+b[2]*t];
 function rig(e,motion){
  const {stride:walk,breath,twist,lean,sink}=motion;
  const k=e.scale||1, yaw=e.face+(motion.name==='spin'?2*Math.PI*motion.p:0);
  const c=Math.cos(yaw),s=Math.sin(yaw),ct=Math.cos(twist),st=Math.sin(twist),cl=Math.cos(lean),sl=Math.sin(lean);
  const glance=motion.name==='idle'?Math.sin(e.anim*1.15)*.17:-twist*.55;
  const ch=Math.cos(glance),sh=Math.sin(glance);
  const shiftY=motion.name==='dodge'?.63*Math.sin(motion.p*Math.PI):walk*.042;
  const shiftZ=.023*breath+Math.abs(walk)*.075;
  return function place(joint,a,b,z){
   if(joint==='head'){const x=a*ch-b*sh;b=a*sh+b*ch;a=x;}
   if(joint!=='legs'){
    const dz=z-1.05, forward=a*cl+dz*sl;
    z=1.05+dz*cl-a*sl-sink+shiftZ;
    a=forward*ct-b*st;b=forward*st+b*ct;
   }
   b+=shiftY*Math.min(1,Math.max(0,z));
   return [e.x+k*(a*c-b*s),e.y+k*(a*s+b*c),e.z+k*Math.max(.024,z)];
  };
 }
 function weapon(m,ascended){
  const guard=[.55+m.reach,.72-.18*Math.abs(m.angle),1.05+m.lift+(ascended?.42:0)];
  const angle=.13+m.angle,tilt=(ascended?.64:-.075)+m.pitch*(ascended?.76:1);
  const lateral=[-Math.sin(angle),Math.cos(angle),0],direction=[Math.cos(angle)*Math.cos(tilt),Math.sin(angle)*Math.cos(tilt),Math.sin(tilt)],up=cross(direction,lateral);
  return {guard,point:(u,v,h)=>sum(sum(sum(guard,direction,u),lateral,v),up,h)};
 }
 function draw(e,view,ascended=false){
  const colorBuffer=view.target?.colors||pix,depthBuffer=view.target?.depths||zb;
  const motion=ArmorMotion.sample(e,view),{stride:walk,breath,twist,sink,force}=motion;
  const k=e.scale||1,shiftZ=.023*breath+Math.abs(walk)*.075;
  const place=rig(e,motion);let joint='torso';
  const world=(a,b,z)=>place(joint,a,b,z);
  let minX=W,maxX=-1,minY=H,maxY=-1;
  const id=++pass, camera=[COS/R2,COS/R2,SIN], key=normal([.0,-.60,.91]);
  function projected(q){
   const v=project(...q);return [v.sx,v.sy+(view.target?.offsetY||0),v.d,q];
  }
  const vertex=p=>projected(world(...p));
  function tri(a,b,c2,color,emission=0){
   const area=(b[0]-a[0])*(c2[1]-a[1])-(b[1]-a[1])*(c2[0]-a[0]);if(Math.abs(area)<.06)return;
   const lowX=Math.max(0,Math.floor(Math.min(a[0],b[0],c2[0]))),highX=Math.min(W-1,Math.ceil(Math.max(a[0],b[0],c2[0])));
   const lowY=Math.max(0,Math.floor(Math.min(a[1],b[1],c2[1]))),highY=Math.min(H-1,Math.ceil(Math.max(a[1],b[1],c2[1])));
   let n=normal(cross(sub(b[3],a[3]),sub(c2[3],a[3])));if(dot(n,camera)<0)n=n.map(v=>-v);
   const diffuse=Math.max(0,dot(n,key)),light=Math.max(emission,[.66,.80,.94,1.06,1.18][Math.min(4,Math.floor(diffuse*5))]);
   const hit=e.flash>0?Math.min(.48,e.flash*4):0, base=pal[color]||color;
   const col=rgb(...base.map((ch,i)=>Math.min(255,(ch*light+(i===2?7:1)*(1-diffuse))*(1-hit)+251*hit)));
   for(let y=lowY;y<=highY;y++)for(let x=lowX;x<=highX;x++){
    const px=x+.5-a[0],py=y+.5-a[1],u=(px*(c2[1]-a[1])-py*(c2[0]-a[0]))/area,v=((b[0]-a[0])*py-(b[1]-a[1])*px)/area;
    if(u<0||v<0||u+v>1)continue;
    const z=a[2]+u*(b[2]-a[2])+v*(c2[2]-a[2]),i=y*W+x;if(z<=depthBuffer[i])continue;
    depthBuffer[i]=z;colorBuffer[i]=col;stamp[i]=id;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   }
  }
  // Cross-section sweep. A shared tangent at each knot keeps sharply tapering horns smooth.
  function sweep(points,radii,color,sides=7,emission=0){
   const rings=points.map((p,i)=>{
    const t=normal(sub(points[Math.min(i+1,points.length-1)],points[Math.max(0,i-1)]));
    const axis=Math.abs(t[1])>.92?[1,0,0]:[0,1,0],u=normal(cross(t,axis)),v=cross(t,u);
    return Array.from({length:sides},(_,j)=>{const ang=j*2*Math.PI/sides;return vertex(sum(sum(p,u,Math.cos(ang)*radii[i]),v,Math.sin(ang)*radii[i]));});
   });
   for(let i=0;i<rings.length-1;i++)for(let j=0;j<sides;j++){const h=(j+1)%sides;tri(rings[i][j],rings[i][h],rings[i+1][h],color,emission);tri(rings[i][j],rings[i+1][h],rings[i+1][j],color,emission);}
   for(const end of [0,rings.length-1]){const center=vertex(points[end]);for(let j=0;j<sides;j++)tri(center,rings[end][j],rings[end][(j+1)%sides],color,emission);}
  }
  function shell(p,rx,ry,layers,color){
   const count=8;let last=null;
   for(const [z,r] of layers){
    const ring=Array.from({length:count},(_,i)=>{const t=(i+.5)*Math.PI*2/count;return vertex([p[0]+rx*r*Math.cos(t),p[1]+ry*r*Math.sin(t),p[2]+z]);});
    if(last)for(let j=0;j<count;j++){const n=(j+1)%count;tri(last[j],last[n],ring[n],color);tri(last[j],ring[n],ring[j],color);}
    last=ring;
   }
   const top=vertex([p[0],p[1],p[2]+layers.at(-1)[0]]);for(let j=0;j<count;j++)tri(top,last[j],last[(j+1)%count],color);
  }
  // A convex stamped plate with a raised central ridge and a rolled lower lip.
  function plate(outline,crest,color,lip){
   const ring=outline.map(vertex),mid=vertex(crest);
   for(let i=0;i<ring.length;i++)tri(mid,ring[i],ring[(i+1)%ring.length],color);
   if(lip)sweep([outline[outline.length-2],outline[outline.length-1],outline[0]],[.026,.029,.018],lip,4);
  }
  // A narrow raised strip keeps lacquer rims and braid readable at battle scale.
  function strip(a,b,width,color){
   const p=vertex(a),q=vertex(b),r=vertex([b[0],b[1],b[2]-width]),s=vertex([a[0],a[1],a[2]-width]);
   tri(p,q,r,color);tri(p,r,s,color);
  }
  function stud(a,r,color){
   const [x,y,z]=a;
   plate([[x,y-r,z],[x,y,z+r],[x,y+r,z],[x,y,z-r]],[x+r*.65,y,z],color);
  }
  function pauldron(side){
   const extra=ascended?.17:0,turn=side>0?motion.reach*.27:-motion.reach*.12;
   for(let layer=2;layer>=0;layer--){
    const y=(.55+layer*.115+extra)*side,z=2.02-layer*.172+(side>0?motion.lift*.23:0),a=turn-.04*layer;
    const pts=[[a+.28,y-side*.21,z+.10],[a+.18,y+side*.22,z+.025],[a-.30,y+side*(.34+extra),z-.04],[a-.53,y+side*(.37+extra),z-.14],[a-.31,y-side*.13,z-.16],[a+.28,y-side*.18,z-.08]];
    plate(pts,[a-.035,y+side*.035,z+.14],layer===1?'deep':'red','iron');
    strip([a+.29,y-side*.17,z+.088],[a+.185,y+side*.21,z+.023],.047,'rim');
    for(const d of [-.06,.075])stud([a+.245,y+side*d,z+.047],.030,'gold');
   }
   const y=side*(.69+extra),z=2.04+(side>0?motion.lift*.23:0);
   plate([[.05,y,z+.05],[-.14,y+side*.09,z+.10],[-.50,y+side*.37,z+.23],[-.31,y+side*.23,z+.01]],[-.18,y+side*.16,z+.12],'iron');
  }
  // Forked, ragged cloak tails spread behind the shell and bend independently in motion.
  for(const side of [-1,0,1]){
   const flap=Math.sin(e.anim*4+side)*(.070+force*.22),sy=side*.24;
   const tail=force*.47,drift=-twist*.52+.06*Math.sin(e.anim*2+side);
   const a=[-.29,sy,1.96],b=[-.34,sy+.20,1.91],l=[-.78-tail*.4,sy+side*.22+drift*.6,.98+flap];
   const hem=[-1.18-tail,sy+side*.26+drift,.40+flap+tail*.8];
   plate([a,b,[-1.04-tail,sy+side*.41+drift,.63+flap+tail],[-.87-tail*.7,sy+side*.18+drift,.69+flap],hem,l],[-.68,sy+.04,1.18+flap],side?'black':'cloth',null);
   plate([a,l,hem,[-.88-tail*.3,sy+drift*.55,.98+flap]],[-.74,sy+.018,1.22],side?'cloth':'deep');
   if(ascended)plate([b,[-.68,sy+.40,1.46],[-1.30,sy+.47,.91+flap],[-1.07,sy+.24,1.0+flap]],[-.75,sy+.27,1.23],'red',null);
  }
  joint='legs';
  for(const side of [-1,1]){
   const step=side*(walk*.48+force*.15),toeUp=motion.name==='run'?Math.max(0,side*Math.cos(e.anim*8.8))*.27:0;
   const foot=[.04+step,side*(.57+sink*.20),.15+toeUp],knee=[.13+step*.45+sink*.29,side*.46,.65-sink*.48+toeUp*.55],hip=[-.015,side*.27,1.1-sink+shiftZ];
   sweep([hip,knee,foot],[.20,.18,.145],'joint');
   for(let j=0;j<3;j++){const at=sum(foot,sub(knee,foot),.22+j*.26);shell(at,.19,.17,[[-.085,.85],[.040,1],[.067,.88]],j===2?'iron':'black');}
   const [kx,ky,kz]=knee;
   plate([[kx+.13,ky-.15,kz+.10],[kx+.16,ky+.14,kz+.10],[kx+.18,ky+.14,kz-.10],[kx+.18,ky,kz-.22],[kx+.19,ky-.15,kz-.10]],[kx+.26,ky,kz+.02],'red');
   shell(foot,.26,.19,[[-.10,1],[.07,.96],[.12,.54]],'black');
   for(const toe of [-1,1])sweep([[foot[0]+.105,foot[1]+toe*.071,foot[2]],[foot[0]+.27,foot[1]+toe*.092,foot[2]-.02],[foot[0]+.39,foot[1]+toe*.115,foot[2]-.095]],[.083,.067,.009],'horn',5);
  }
  joint='torso';
  // Laced chest, waist and overlapping thigh guards.
  shell([0,0,1.37],.36,.46,[[-.35,.74],[-.08,1],[.29,1.08],[.52,.82]],'black');
  for(let j=0;j<3;j++){
   const z=1.26+j*.163;shell([.02,0,z],.385,.48,[[-.08,.91],[-.065,1.03],[.065,1],[.1,.92]],j===1?'red':'deep');
   for(const side of [-1,1]){
    strip([.399,side*.04,z+.047],[.353,side*.24,z+.067],.035,'rim');
    strip([.398,side*.14,z+.078],[.399,side*.20,z-.005],.057,'cord');
    strip([-.375,side*.08,z+.057],[-.37,side*.18,z-.025],.050,'iron');
   }
  }
  shell([0,0,1.11],.38,.48,[[-.07,1],[.052,1]],'cord');
  for(const side of [-1,1]){
   plate([[.245,side*.05,1.91],[.18,side*.30,1.99],[.15,side*.44,1.81],[.35,side*.31,1.66],[.409,side*.035,1.63]],[.409,side*.19,1.82],'red');
   strip([.412,side*.025,1.68],[.37,side*.30,1.74],.038,'cord');
   plate([[-.31,0,1.91],[-.27,side*.35,1.86],[-.348,side*.31,1.48],[-.407,0,1.40]],[-.435,side*.12,1.69],'deep');
   strip([-.437,0,1.62],[-.382,side*.23,1.80],.044,'cord');
  }
  stud([.392,0,1.11],.123,'black');stud([.459,0,1.11],.077,'gold');
  // A tied sash with two rigid ends reads clearly on the back view.
  for(const side of [-1,1]){
   plate([[-.398,0,1.12],[-.43,side*.23,1.22],[-.48,side*.30,1.07],[-.45,side*.07,1.02]],[-.53,side*.15,1.11],'silk');
  }
  for(const side of [-1,1]){
   for(let row=0;row<2;row++){
    const y=side*(.35+row*.105),z=1.16-row*.245;
    plate([[.30,y-side*.20,z],[.23,y+side*.13,z+.035],[-.20,y+side*.24,z+.015],[-.38,y+side*.34,z-.28],[.0,y+side*.36,z-.34],[.34,y+side*.10,z-.27]],[.06,y+side*.14,z-.06],row?'deep':'red','iron');
   }
   const sw=.085*Math.sin(e.anim*4+side)-force*.16;plate([[.37,side*.025,1.09],[.34,side*.17,1.10],[.38,side*.22,.68],[.36+sw,side*.31,.43],[.42+sw,side*.08,.52]],[.425,side*.12,.83],'silk',null);
  }
  // Helm above a narrow, glowing eye slit. One huge crescent and one broken ivory horn.
  joint='head';
  const hz=2.14;
  shell([.02,0,hz],.36,.36,[[-.30,.74],[-.10,.97],[.18,1],[.37,.70],[.42,.32]],'black');
  shell([-.035,0,hz+.16],.4,.43,[[-.025,1.18],[.045,1.12],[.17,.80],[.24,.18]],'deep');
  for(const side of [-1,1]){
   plate([[.40,side*.02,hz+.17],[.29,side*.32,hz+.20],[-.23,side*.40,hz+.11],[-.37,side*.45,hz-.10],[.22,side*.30,hz+.025]],[.05,side*.26,hz+.21],'red',null);
   plate([[.32,side*.19,hz+.025],[.24,side*.31,hz+.045],[.19,side*.33,hz-.13],[.29,side*.18,hz-.27]],[.33,side*.25,hz-.06],'shadeHorn',null);
   plate([[.438,side*.02,hz+.09],[.36,side*.30,hz+.135],[.31,side*.31,hz+.068],[.408,side*.045,hz+.012]],[.437,side*.14,hz+.084],'black');
   strip([.445,side*.058,hz+.069],[.38,side*.258,hz+.104],.044,'hot');
   plate([[.411,side*.05,hz-.025],[.367,side*.20,hz+.011],[.33,side*.235,hz-.064],[.395,side*.12,hz-.187]],[.455,side*.12,hz-.063],'gunmetal');
   sweep([[.361,side*.24,hz-.111],[.411,side*.216,hz-.043],[.428,side*.201,hz+.005]],[.055,.043,.010],'horn',5);
   for(let row=0;row<3;row++){
    const z=hz+.02-row*.12,y=side*(.32+row*.041);
    plate([[.15,y,z+.06],[-.16,y+side*.035,z+.09],[-.37,y+side*.06,z-.02],[-.32,y+side*.11,z-.13],[.16,y+side*.06,z-.075]],[.014,y+side*.10,z],'deep');
    strip([.145,y+side*.06,z-.066],[-.25,y+side*.12,z-.089],.030,'iron');
   }
  }
  stud([.379,0,hz+.239],.104,'cord');
  plate([[.401,-.065,hz+.085],[.401,.065,hz+.085],[.443,.045,hz-.037],[.47,0,hz-.083],[.443,-.045,hz-.037]],[.506,0,hz+.005],'iron');
  for(const side of [-1,1])sweep([[.12,side*.26,hz+.29],[.13,side*.33,hz+.35]],[.178,.164],'cord',8);
  sweep([[.13,.235,hz+.29],[.19,.47,hz+.50],[.22,.61,hz+.77],[.16,.58,hz+1.04],[-.02,.44,hz+1.29],[-.115,.30,hz+1.37]],[.155,.150,.122,.083,.044,.006],'horn',8);
  sweep([[.075,-.24,hz+.28],[.075,-.40,hz+.46],[.0,-.43,hz+.66],[-.13,-.31,hz+.80]],[.13,.14,.11,.05],'shadeHorn',7);
  sweep([[.0,-.43,hz+.64],[.11,-.49,hz+.70]],[.073,.018],'horn',6);
  // Right hand holds the long sword, left arm reaches back in counterbalance.
  joint='torso';
  const raised=ascended?.42:0;
  const {guard,point:sword}=weapon(motion,ascended);
  const elbow=[.04+motion.reach*.47,.71+Math.abs(motion.lift)*.16,1.48+motion.lift*.63+raised*.46];
  sweep([[0,.4,1.84],elbow,guard],[.215,.18,.13],'joint');
  const arm=sub(guard,elbow);
  for(let j=0;j<3;j++){
   const u=j*.28;sweep([sum(elbow,arm,u),sum(elbow,arm,u+.11),sum(elbow,arm,u+.28)],[.207-j*.015,.211-j*.016,.181-j*.016],j===1?'iron':'deep',6);
  }
  const left=[-.20-motion.reach*.55,-.76,1.47+force*.20+walk*.16];
  sweep([[0,-.38,1.8],[-.27,-.61,1.34],left],[.20,.16,.14],'joint');
  shell(left,.17,.12,[[-.08,.78],[.04,1],[.11,.72]],'black');
  for(const y of [-.08,.035,.13])sweep([[left[0]+.07,left[1]+y,left[2]],[left[0]+.17,left[1]+y,left[2]+.16],[left[0]+.095,left[1]+y,left[2]+.245]],[.055,.048,.012],'iron',5);
  pauldron(-1);pauldron(1);
  sweep([sword(-.25,0,0),sword(.14,0,0)],[.068,.075],'black');
  for(const u of [-.22,-.12,.055])sweep([sword(u,0,0),sword(u+.043,0,0)],[.08,.076],'cord',6);
  sweep([sword(.14,0,0),sword(.20,0,0),sword(.236,0,0)],[.16,.195,.127],'cord',8);
  for(const u of [-.07,.026])sweep([sword(u,-.08,.025),sword(u,.029,.095),sword(u,.097,-.012)],[.054,.060,.044],'iron',5);
  const len=ascended?2.30:2.14;
  const stations=[[.23,-.075,.125],[len*.49,-.058,.139],[len*.77,-.008,.184],[len*.90,.045,.218],[len,.234,.238]];
  for(const side of [-1,1]){
   let prior=null;
   for(const [u,lo,hi] of stations){
    const edge=vertex(sword(u,0,lo)),ridge=vertex(sword(u,side*.042,lo+(hi-lo)*.37)),back=vertex(sword(u,0,hi));
    if(prior){tri(prior[0],edge,ridge,'hot',1.15);tri(prior[0],ridge,prior[1],'edge',1.13);tri(prior[1],ridge,back,'blade',1.02);tri(prior[1],back,prior[2],'deep');}
    prior=[edge,ridge,back];
   }
  }
  const t=view.t||0;
  for(const [i,u] of [.42,.79,1.02,1.52,1.86].entries()){
   const phase=t*(7+i*.42)+i*1.91, wave=.5+.5*Math.sin(phase);
   const height=[.19,.44,.22,.51,.29][i]*(.57+wave*.76)*(ascended?1.29:1);
   const base=sword(u,0,.10+u*.042),curl=.10*Math.sin(phase+.8)-force*.23;
   const mid=sum(sword(u+.06+curl*.36,-twist*.08,.14),[0,0,1],height*.62);
   const top=sum(sword(u+curl-.075,-twist*.18,.14),[0,0,1],height);
   const root=sword(u-.14,0,.10+u*.045);
   plate([root,sword(u+.13,0,.13+u*.045),sum(mid,[.045,0,0]),top,sum(mid,[-.042,0,0])],sum(mid,[0,.045,-height*.19]),'flame');
   tri(vertex(root),vertex(sum(base,[0,.04,0])),vertex(sum(mid,[0,.03,0])),'hot',1.15);
   if(wave>.72&&i%2){
    const spark=sum(top,[-.065,.015,.07+.085*wave]);
    tri(vertex(spark),vertex(sum(spark,[.034,0,.02])),vertex(sum(spark,[-.026,0,.064])),'edge',1.15);
   }
  }
  // Sample the previous blade poses along the same cut. Depth-testing each thin
  // strip keeps it behind the armour or a wall when it crosses either one.
  if(['slash','rise','chop','spin'].includes(motion.name)&&motion.p>.26&&motion.p<.64){
   let last=null;
   for(let j=0;j<=5;j++){
    const p=motion.p-(5-j)*.023, earlier=ArmorMotion.sample(e,{demo:[motion.name,p]});
    const then=rig(e,earlier),blade=weapon(earlier,ascended).point;
    const thickness=.007+.045*j/5;
    const outer=projected(then('torso',...blade(len-.035,0,.21)));
    const inner=projected(then('torso',...blade(len-.035-thickness,0,.205)));
    if(last){tri(last[0],outer,inner,j<3?'blade':'edge',1.05);tri(last[0],inner,last[1],j<3?'blade':'edge',1.05);}
    last=[outer,inner];
   }
  }
  e.tip=world(...sword(len,0,.234));
  // A one-pixel silhouette respects room depth, even when a wall crosses the blade.
  const border=rgb(48,34,45),adj=[-W,-1,1,W];
  for(let y=Math.max(1,minY);y<=Math.min(H-2,maxY);y++)for(let x=Math.max(1,minX);x<=Math.min(W-2,maxX);x++){
   const i=y*W+x;if(stamp[i]!==id)continue;
   for(const d of adj){const j=i+d;if(stamp[j]!==id&&depthBuffer[j]<depthBuffer[i]-.08){colorBuffer[j]=border;depthBuffer[j]=depthBuffer[i]-.08;}}
  }
  if(view.target)return;
  castShadow(e.x,e.y,1.18*k,.45*k,1,.36);
  const middle=sword(len*.57,0,0),wp=world(...middle);castShadow(wp[0],wp[1],wp[2],.13*k);
 }
 return {draw};
})();
