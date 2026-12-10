'use strict';
// Parametric models in forward / lateral / vertical coordinates, turned by the simulation.
const FieldModels = (() => {
  const {ball,limb,frame,shade} = Body;
  const ink=C(45,43,62), ivory=C(255,230,171), white=C(255,251,224);
  const dye=hex=>C(parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16));
  const tall={sprout:1.42,fox:1.9,frog:1.52,owl:1.94,wing:1.42,ram:1.92,bear:2.14,turtle:1.52,beetle:1.35,ray:1.13,dragon:2.0};
  function creature(e,spec,clock) {
    const k=e.scale||1, fly=spec.form==='wing'||spec.form==='ray';
    const stride=Math.sin(e.anim*(fly?10:8)), idle=Math.sin(e.anim*3.2);
    const leap=e.moving?Math.abs(stride)*.15:.025*(idle+1);
    const reach=Math.max(0,Math.sin(Math.min(1,(e.swing||0)/.35)*Math.PI))*.27;
    const P=frame(e,(fly?.18+.13*idle:leap)*k);
    const coat=dye(spec.coat), accent=dye(spec.accent), dark=shade(coat,.63), light=shade(coat,1.14);
    const body=(x,y,z,r,c=coat)=>ball(P(x+reach,y,z),r*k,c);
    const rod=(a,b,r,q,c=coat)=>limb(P(a[0]+reach,a[1],a[2]),P(b[0]+reach,b[1],b[2]),r*k,q*k,c);
    const petal=(a,b,wide,c)=>{const mid=a.map((v,i)=>v*.45+b[i]*.55);rod(a,mid,wide*.44,wide,c);rod(mid,b,wide,wide*.06,c);};
    const foot=(x,y,sz=.18)=>{const f=e.moving?stride*(y>0?1:-1)*.16:0;rod([x,y,.39],[x+.08+f,y,.13],sz*.8,sz,dark);body(x+.12+f,y,.13,sz,coat);};
    function face(x,z,w,r=.09){
      for(const side of [-1,1]){
        body(x,w*side,z,r*1.27,white);
        body(x+.048,(w+.02)*side,z+.005,r,ink);
        body(x+.088,(w+.033)*side,z+.046,r*.38,white);
        body(x-.046,(w+.08)*side,z-.15,r*.80,shade(accent,.94));
      }
    }
    const ears=(x,z,w,high,round=false)=>{
      for(const side of [-1,1]){
        const a=[x,w*side,z], end=[x-.16,(w+.18)*side,z+high];
        if(round){body(x,w*side,z+high*.4,.20);body(x+.1,(w+.02)*side,z+high*.42,.11,accent);}
        else {petal(a,end,.18,coat);petal([x+.09,(w+.035)*side,z+.12],[end[0]+.035,end[1]*.99,end[2]-.10],.08,accent);}
      }
    };
    const leaves=(base,count=3)=>{
      for(let j=0;j<count;j++){
        const ang=j*6.283/count+.25, dx=Math.cos(ang),dy=Math.sin(ang);
        petal(base,[base[0]+dx*.54,base[1]+dy*.54,base[2]+.45+.07*idle],.19,j%2?shade(coat,.72):C(76,158,79));
      }
    };
    const flare=(a,h)=>{
      petal(a,[a[0]-.13,a[1]+.06*Math.sin(clock*8),a[2]+h],.22,accent);
      petal([a[0]+.09,a[1]-.02,a[2]],[a[0]+.02,a[1],a[2]+h*.70],.12,ivory);
    };
    switch(spec.form){
      case 'sprout':
        foot(.04,-.29);foot(.04,.29);
        body(-.04,0,.62,.55);body(.13,0,.69,.49,light);body(.39,0,.56,.275,ivory);
        face(.48,.83,.245);ears(-.06,.91,.32,.39,true);
        body(-.43,0,.69,.35,dark);
        if(['bell','berry','flower','thorn'].includes(spec.detail)){
          leaves([-.17,0,1.03],spec.detail==='flower'?5:3);
          rod([.02,0,1.03],[-.03,0,1.42],.056,.047,dark);body(-.03,0,1.44,.15,accent);
          if(spec.detail==='berry') for(const y of [-.24,.24])body(-.39,y,1.01,.20,accent);
        }else if(spec.detail==='ember')flare([-.34,0,1],.58);
        else petal([-.19,0,1],[-.23,0,1.54],.21,accent);
        break;
      case 'fox': case 'ram': case 'dragon':{
        const ram=spec.form==='ram', dragon=spec.form==='dragon';
        for(const x of [-.40,.29])for(const y of [-.23,.23])foot(x,y,ram?.17:.145);
        rod([-.44,0,.57],[.25,0,.74],.31,.36);
        body(.36,0,1.08,.43);body(.64,0,.97,.23,ivory);body(.83,0,1,.087,ink);face(.64,1.16,.24,.085);
        if(ram){
          for(const side of [-1,1]){
            rod([.31,.27*side,1.30],[.02,.55*side,1.61],.18,.14,accent);
            rod([.02,.55*side,1.61],[-.21,.55*side,1.39],.14,.06,ivory);
          }
          body(.07,0,.94,.36,accent);
        }else ears(.27,1.30,.25,.52);
        const tail=[-.91,.13*Math.sin(clock*5),1.18];
        rod([-.49,0,.61],[-.77,.045,.77],.15,.20);petal([-.77,.045,.77],tail,.26,accent);
        if(spec.detail==='flame')flare(tail,.36);
        if(dragon)for(const side of [-1,1])petal([-.04,.17*side,.91],[-.48,.95*side,1.68+.13*stride],.25,accent);
        if(spec.detail==='bone'||spec.detail==='frost')for(const side of [-1,1])petal([.14,side*.28,.95],[-.15,side*.48,1.2],.14,ivory);
        break;
      }
      case 'frog':{
        for(const y of [-.4,.4]){body(-.25,y,.34,.31,dark);foot(.17,y,.16);}
        body(-.01,0,.63,.54);body(.27,0,.60,.39,ivory);
        for(const y of [-.28,.28])body(.17,y,.97,.22,light);
        face(.33,1.02,.32,.093);
        if(spec.detail==='mushroom'){body(-.27,0,1.12,.40,accent);for(const y of [-.18,.18])body(-.18,y,1.38,.10,ivory);}
        else if(spec.detail==='flower'){for(let j=0;j<6;j++){const a=j*Math.PI/3;petal([-.22,0,.98],[-.25+.55*Math.cos(a),.55*Math.sin(a),1.30],.22,accent);}body(-.22,0,1.23,.17,ivory);}
        else for(const y of [-.24,.24])petal([-.21,y,.89],[-.48,1.7*y,1.46],.12,accent);
        break;
      }
      case 'wing': case 'ray': case 'owl': {
        const owl=spec.form==='owl', ray=spec.form==='ray';
        if(owl){foot(.06,-.20,.14);foot(.06,.20,.14);}
        body(-.05,0,owl?.71:.54,owl?.50:.37);body(.16,0,owl?1.11:.63,owl?.46:.36);
        body(.34,0,owl?.79:.48,.23,ivory);face(owl?.46:.40,owl?1.21:.69,owl?.24:.19,.09);
        const flap=(e.moving||fly)?.31*stride:.055*idle;
        for(const side of [-1,1]){
          const base=[-.06,.29*side,owl?.92:.63],lead=[-.06,(owl?.65:1.06)*side,owl?.65:1.01+flap],tip=[-.57,(owl?.70:1.29)*side,owl?.45:1.16+flap];
          rod(base,lead,.16,.10,accent);petal(base,tip,owl?.21:.24,coat);
          if(fly)petal([-.22,.41*side,.60],[-.67,.89*side,.74+flap],.16,accent);
        }
        if(owl){rod([.45,0,1.04],[.67,0,1.01],.115,.012,accent);ears(.08,1.39,.22,.41);}
        else if(ray){rod([-.22,0,.48],[-.95,.15*stride,.57],.16,.04,accent);}
        else ears(.14,.83,.18,spec.detail==='bat'?.48:.33);
        break;
      }
      case 'bear':
        foot(0,-.29,.23);foot(0,.29,.23);
        body(-.03,0,.86,.56);body(.16,0,.78,.38,ivory);body(.06,0,1.50,.45);
        body(.39,0,1.40,.235,ivory);body(.57,0,1.45,.082,ink);face(.38,1.58,.225);
        ears(-.085,1.63,.29,.43,true);
        for(const y of [-.44,.44]){body(-.045,y,1.13,.245,accent);rod([.0,y,1.04],[.24+reach,y,.70],.18,.19);}
        break;
      case 'turtle': case 'beetle':{
        const bug=spec.form==='beetle';
        for(const x of (bug?[-.40,.0,.33]:[-.36,.28]))for(const y of [-.34,.34])foot(x,y,bug?.12:.17);
        body(-.12,0,.55,.51,dark);body(-.17,0,.77,.48,accent);body(.43,0,.62,.29);face(.63,.70,.16,.064);
        for(const y of [-.21,.21])rod([-.35,y,1.02],[.01,y,1.07],.067,.052,ivory);
        if(bug){rod([.45,0,.76],[.69,0,1.27],.13,.065,accent);for(const y of [-.13,.13])rod([.69,0,1.22],[.71,y,1.42],.064,.012,ivory);}
        else if(spec.detail==='coral'||spec.detail==='spire'){for(const y of [-.18,.18])petal([-.25,y,1.05],[-.37,1.6*y,1.58],.14,accent);}
        else for(const y of [-.17,.17])body(-.21,y,1.13,.17,coat);
        break;
      }
    }
    if(e.def?.boss){const h=tall[spec.form];for(const side of [-1,1])petal([-.20,side*.21,h*.72],[-.34,side*.46,h+.16],.14,ivory);}
    if(e.elite){for(const side of [-1,1])body(-.22,side*.28,tall[spec.form]-.13,.095,accent);}
  }
  return {creature,tall};
})();
