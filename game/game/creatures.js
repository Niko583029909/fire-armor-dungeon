'use strict';
const Creatures = (() => {
  const fur={grain:.8}, coat={grain:.65}, scaleFor=e=>e.kind==='hero'?1.17:e.kind==='campbud'?1.20:1.1;
  function one(e,view) {
    Body.clock=view.t;
    const hero=e.kind==='hero'||e.kind==='hero_moon', species=fieldEntry(e.kind==='campbud'?Field.party:e.kind);
    PAINT=e.flash>0?rampOf(Body.WHITE):e.freeze>0?rampOf(Body.ICE):null;
    STIPPLE=!!e.phased;
    if(hero)FireArmor.draw(e,view,e.kind==='hero_moon'||(view.armor??Field.replayArmor??Field.armor)==='moon');
    else if(species){skinBegin(fur,view.t,clamp(e.scale,.8,2));FieldModels.creature(e,species,view.t);skinEnd();Body.paintMarks();}
    PAINT=null;STIPPLE=false;
  }
  function draw(e,view) {
    const scale=e.scale;e.scale*=scaleFor(e);
    one(e,view);
    if(e.kind==='hero' && Sim.run && Game.mode==='run' && !e.dead){
      const pose=e.face, stride=e.moving?Math.sin(e.anim*8)*.09:0;
      const leap=Math.max(0,Math.sin(Math.min(1,(e.swing||0)/.25)*Math.PI));
      const forward=.54+stride+leap*.43, side=-.46;
      const ally={kind:Field.replayParty||Field.party,scale:.91,face:pose,anim:e.anim,swing:e.swing,moving:e.moving,
        x:e.x+.60+Math.cos(pose)*forward-Math.sin(pose)*side,y:e.y-.60+Math.sin(pose)*forward+Math.cos(pose)*side,z:e.z+leap*.22,flash:e.flash,freeze:e.freeze};
      one(ally,view);
      for(let n=0;n<view.H.blades;n++){
        const a=view.bladeA+n*2*Math.PI/view.H.blades, x=e.x+Math.cos(a)*view.bladeR,y=e.y+Math.sin(a)*view.bladeR;
        capsule([x,y,1],[x+.5*Math.sin(a),y-.5*Math.cos(a),1.15],.12,.025,()=>C(145,238,244),'gloss');
      }
    }
    e.scale=scale;
  }
  const heightOf=e=>(e.kind==='hero'?3.51:FieldModels.tall[fieldEntry(e.kind==='campbud'?Field.party:e.kind)?.form]||1.5)*(e.scale||1)*scaleFor(e);
  return {draw,one,heightOf};
})();
