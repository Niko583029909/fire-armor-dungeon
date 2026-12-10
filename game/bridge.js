'use strict';
const STARTERS=['slime','ember','caller','gazer','skeleton'];
const Vault = {
  errors:new Set(),
  get failed(){return this.errors.size>0;},
  read(key, fallback){try{return JSON.parse(window.localStorage.getItem(key))??fallback;}catch{return fallback;}},
  write(key,data){try{window.localStorage.setItem(key,JSON.stringify(data));this.errors.delete(key);return true;}catch{this.errors.add(key);return false;}}
};
const storedParty=Vault.read('floor-atlas.party','slime');
const Field={
  party:STARTERS.includes(storedParty)?storedParty:'slime',replayParty:null,
  armor:Vault.read('floor-atlas.armor','fire')==='moon'?'moon':'fire',replayArmor:null,
  seen:new Set(Vault.read('floor-atlas.seen',[])),options:{speed:1,auto:0,muted:false},
  recordEnd:'',lastTrip:null,version:0, tab:'field'
};
const nativeFrame={shift:[0,0],home:null};
const Recordings={
  all:Vault.read('floor-atlas.log',[]), disk:false,
  add(rec){this.all.unshift(rec);this.all.splice(40);this.persist();},
  persist(){while(!Vault.write('floor-atlas.log',this.all)&&this.all.length>1)this.all.pop();},
  clear(){this.all=[];this.persist();Field.version++;},
  download(){
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(this.all)],{type:'application/json'}));
    a.href=url;a.download='再下一层-探险记录.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
};
const UI={
 init(actions){this.actions=actions;}, shop(){Field.version++;},
 tools(speed,muted,auto){Field.options={speed,muted,auto};Field.version++;},
 mode(){Field.recordEnd='';Field.version++;}, replayDone(rec,diff){Field.recordEnd=diff?'回放校验有差异':'回放结束';Field.version++;},
 tally(){}, banner(){}, bought(){}, status(){}, hud(){}, choice(){}, tapes(){}, clock(t){return Math.floor(t/60).toString();}
};
