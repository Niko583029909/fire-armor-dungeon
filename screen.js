'use strict';
(() => {
 const el=id=>document.getElementById(id);
 const pageNames=['field','guide','log'];
 const sheet=el('sheet'), sheetBody=el('sheet-body');
 const revival=el('revival');
 const study=el('study'), studyTrigger=document.querySelector('[data-tab="skills"]');
 const stage=el('viewport'), smallCanvas=el('raster'), ctx=smallCanvas.getContext('2d',{alpha:false});
 const overview={camp:false,run:false};
 let stageWidth=360,stageHeight=244;
 new ResizeObserver(([entry])=>{
   const {width,height}=entry.contentRect;
   if(!width||!height)return;
   stageWidth=width;stageHeight=height;
   const scale=Math.min(width/W,height/H);
   stage.style.setProperty('--overview-width',W*scale+'px');
   stage.style.setProperty('--overview-height',H*scale+'px');
   zoomInitialized=false;
 }).observe(stage);
 const buffer=document.createElement('canvas');buffer.width=W;buffer.height=H;
 const source=buffer.getContext('2d'), rgba=new Uint8ClampedArray(W*H*4), words=new Uint32Array(rgba.buffer);
 const pixels=new ImageData(rgba,W,H);
 
 const typeColor={草:'#cbdcbc',火:'#f1ccaf',水:'#c0dfde',雷:'#efdfa5',岩:'#dbcfb8',冰:'#cce2ed',幽:'#d7cbe6',风:'#cce4d8'};
 let tab='field', filter='全部', lastTime=0, lastUI=0, lastPhase='', liveGodot=false, lastMode='', focusAction='', toast='', toastUntil=0;
 let seenDirty=false, zoomInitialized=false, camX=0,camY=0, camW=360, camH=244, cameraKey='', listSignature='', renderedVersion=-1;
 const paper=new Uint32Array(W*H);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const v=Math.sin(x*.024+Math.sin(y*.035)*1.3)+Math.cos(y*.029+Math.sin(x*.024))+.37*Math.sin((x+y)*.035);
   const contour=Math.abs(v*3.2-Math.round(v*3.2))<.026;
   const grain=(x*67+y*43+x*y)%11===0?1:0;
   paper[y*W+x]=contour?rgb(31,30,36):rgb(23+grain,22+grain,28+grain);
 }
 const num=n=> n>=1e8?(n/1e8).toFixed(2)+' 亿':n>=1e4?(n/1e4).toFixed(2)+' 万':Math.round(n).toLocaleString('zh-CN');
 const clampN=(v,a,b)=>Math.min(b,Math.max(a,v));
 const state=()=>Game.state;
 const run=()=>Game.mode==='run'?Sim.run:null;
 const clock=t=>{const s=Math.floor(t/60);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
 const speciesName=id=>fieldEntry(id)?.name||'未知精灵';
 const actorNames=t=>t.replaceAll('剑伤害','合击伤害').replaceAll('剑击','合击').replaceAll('挥剑','攻击').replaceAll('目标身边','目标周围').replaceAll('猎狼','巡风狐').replaceAll('骷髅','瓷卫貂').replaceAll('喜鹊','拾金雀').replaceAll('雏龙','绯翎幼龙').replaceAll('骑士','大铠');
 function notice(s){toast=s;toastUntil=performance.now()+3800;paint();}
 function mk(tag,className,text){const a=document.createElement(tag);if(className)a.className=className;if(text!==undefined)a.textContent=text;return a;}
 function btn(title,cls,fn){const a=mk('button',cls,title);a.type='button';a.addEventListener('click',fn);return a;}
 function plate(id){const a=mk('span','plate');a.style.backgroundImage='url("assets/plates/'+id+'.png")';a.setAttribute('aria-hidden','true');return a;}
 function setText(id,text){const a=el(id),s=String(text);if(a.textContent!==s)a.textContent=s;}
 function showSheet(title){if(sheet.open)sheet.close();setText('sheet-title',title);sheetBody.replaceChildren();sheet.showModal();}
 el('close').onclick=()=>sheet.close();
 sheet.addEventListener('click',e=>{if(e.target===sheet){const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close();}});
 function setTab(next){
   if(sheet.open)sheet.close();
   tab=next;Field.tab=next;
   for(const id of pageNames){el(id+'-page').hidden=id!==tab;const b=document.querySelector('[data-tab="'+id+'"]');if(id===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
   for(const page of document.querySelectorAll('.pause-note'))page.remove();
   if(run()&&next!=='field'){const msg=mk('p','pause-note','战斗已暂停，返回探险后继续。');el(next+'-page').prepend(msg);}
   window.scrollTo(0,0);listSignature='';paint();
 }
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=b===studyTrigger?openStudy:()=>setTab(b.dataset.tab));
 function partyCards(){
   const host=el('lineup');host.replaceChildren();
   for(const id of STARTERS){
     const s=fieldEntry(id),b=btn('','spec-card',()=>{
       if(Game.mode!=='camp'||Game.changingRoom)return;
       Field.party=id;Vault.write('floor-atlas.party',id);Sfx.wake();Sfx.play('point');partyCards();paint();
     });
     b.setAttribute('aria-label','选择'+s.name+'，'+s.type+'系');b.setAttribute('aria-pressed',String(id===Field.party));
     b.append(plate(id),mk('b','',s.name),mk('small','',s.type+'系'));host.append(b);
   }
   setText('chosen','首发 · '+speciesName(Field.party));
 }
 function panelSettings(){
   showSheet('探险设置');
   const row=(name,control)=>{const r=mk('div','settings-row');r.append(mk('b','',name),control);sheetBody.append(r);};
   const sound=btn(state().muted?'已静音':'声音开','minor-btn',()=>{UI.actions.mute();sound.textContent=state().muted?'已静音':'声音开';});row('音乐与音效',sound);
   const auto=btn(state().auto?'生命 ≥ '+state().auto+'%':'关闭','minor-btn',()=>{UI.actions.auto();auto.textContent=state().auto?'生命 ≥ '+state().auto+'%':'关闭';});
   auto.disabled=Game.watching;row('自动下楼',auto);
   if(run()&&!Game.watching){const mark=btn('标记这一刻','sheet-action',()=>{UI.actions.flag();sheet.close();notice('已标记第 '+run().floor+' 层。');});sheetBody.append(mark);}
   if(Recordings.all.length)sheetBody.append(btn('导出探险记录','minor-btn',()=>Recordings.download()));
   if(Game.mode==='camp'&&state().runs)sheetBody.append(btn('重置角色进度','minor-btn',()=>confirmReset()));
 }
 function confirmReset(){showSheet('重置角色进度？');sheetBody.append(mk('p','','金币、技能和起始楼层都会重置，已有回放会保留。'),btn('保留进度','sheet-action',()=>sheet.close()),btn('确认重置','minor-btn',()=>{UI.actions.reset();nativeFrame.home=null;Field.lastTrip=null;Field.seen.clear();Vault.write('floor-atlas.seen',[]);sheet.close();paint();}));}
 el('settings').onclick=panelSettings;
 el('rate').onclick=()=>{if(Game.changingRoom)return;Sfx.wake();UI.actions.speed();paint();};
 el('zoom').onclick=()=>{overview[Game.mode]=!overview[Game.mode];zoomInitialized=false;paint();};
 el('start-floor').onclick=()=>{
   if(Game.mode!=='camp')return;
   showSheet('选择起始楼层');sheetBody.append(mk('p','small','到达第 6、11、16 层等新据点后，下次可以直接从那里出发。'));
   const sel=mk('select');sel.setAttribute('aria-label','起始楼层');
   for(let f=1;f<=state().best;f+=5){const o=mk('option','','第 '+f+' 层　'+ZH.REGIONS[biomeOf(f).feature]);o.value=f;sel.append(o);}
   sel.value=state().start;sheetBody.append(sel,btn('从这一层出发','sheet-action',()=>{UI.actions.start(Number(sel.value));sheet.close();paint();}));
 };
 function act(what){
   if(Game.changingRoom)return;
   Sfx.wake();
   if(what==='enter'){toast='';nativeFrame.home=null;Field.lastTrip=null;UI.actions.enter();}
   else if(what==='next')UI.actions.descend();
   else if(what==='leave')UI.actions.leave();
   else if(what==='stop')UI.actions.back();
   else if(what==='auto'){UI.actions.auto();notice(state().auto?'生命达到 '+state().auto+'% 时自动下楼。':'已关闭自动下楼。');}
   else if(what==='flag'){UI.actions.flag();notice('已记录本次探险的时间点。');}
   paint();
 }
 el('primary').onclick=()=>act(focusAction);el('minor').onclick=()=>act('leave');
 function finishReviveChoice(action){
   if(Game.watching||run()?.phase!=='reviveChoice')return;
   Sfx.wake();UI.actions[action]();paint();
 }
 el('revival-accept').onclick=()=>finishReviveChoice('revive');
 el('revival-end').onclick=()=>finishReviveChoice('endRun');
 revival.addEventListener('cancel',event=>event.preventDefault());
 function chips(host,items,current,onchoose){host.replaceChildren();for(const [id,text] of items){const b=btn(text,id===current?'on':'',()=>onchoose(id));b.setAttribute('aria-pressed',String(id===current));host.append(b);}}
 const skillName=id=>({edge:'合击训练',leech:'汲能一击',wolf:'巡风狐',bone:'瓷角',hide:'耐力训练'}[id]||actorNames(ZH.SKILLS[id][0]));
 function desc(id,n){
   const v={n,mul:(1.5**n).toFixed(2),haste:Math.round((1-.8**n)*100),crit:5+15*n,surge:20*n,echo:15*n,sunder:25*n,leech:5*n,purse:25+25*n,greed:50*n,aegis:2*n,dodge:10*n,thorns:200*n,tempo:Math.round((1-.82**n)*100),pack:1+n};
   return actorNames(ZH.SKILLS[id][1].replace(/\{(\w+)\}/g,(_,k)=>v[k]));
 }
 let branch='Might', studySignature='', lessonLearned=false;
 const selectedSkills={Might:'edge',Body:'hide',Arts:'whirl',Pack:'wolf'};
 const tree=el('tree-canvas'), treeWindow=el('tree-window');
 const treeNodes=new Map(), treeLines=new Map();
 const studyPanel=study.querySelector('.study-panel');
 function openStudy(){
   if(study.open)return;
   if(tab!=='field')setTab('field');
   lessonLearned=false;
   if(Game.mode==='camp'&&state().studyIntro==='ready'){
     branch='Might';selectedSkills.Might='edge';
   }
   study.showModal();
   document.body.classList.add('study-open');
   studyTrigger.setAttribute('aria-expanded','true');
   buildTree();
   study.classList.add('entering');
 }
 async function closeStudy(){
   if(!study.open||study.classList.contains('closing'))return;
   study.classList.add('closing');
   await Promise.allSettled(studyPanel.getAnimations().map(animation=>animation.finished));
   study.close();
 }
 el('study-close').onclick=closeStudy;
 study.addEventListener('cancel',event=>{event.preventDefault();closeStudy();});
 study.addEventListener('click',event=>{if(event.target===study)closeStudy();});
 study.addEventListener('close',()=>{
   study.classList.remove('entering','closing');
   document.body.classList.remove('study-open');
   studyTrigger.setAttribute('aria-expanded','false');
   studyTrigger.focus({preventScroll:true});
 });
 for(const [id,name] of Object.entries(ZH.BRANCHES)){
   const button=btn(name,'',()=>{if(branch!==id){branch=id;buildTree();}});
   button.dataset.branch=id;el('branches').append(button);
 }
 // Turn every branch toward the top of the portrait chart while retaining its grid and prerequisites.
 function treePosition([x,y]){
   if(branch==='Body')return [-y,x];
   if(branch==='Arts')return [y,-x];
   if(branch==='Pack')return [x,-y];
   return [x,y];
 }
 function buildTree(){
   for(const button of el('branches').children)button.setAttribute('aria-pressed',String(button.dataset.branch===branch));
   const items=UPGRADES.filter(u=>u.branch===branch);
   const coords=new Map([['hero',[0,0]],...items.map(u=>[u.id,treePosition(u.at)])]);
   const points=[...coords.values()],xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
   const left=Math.min(...xs),top=Math.min(...ys),cols=Math.max(...xs)-left+1,rows=Math.max(...ys)-top+1;
   tree.replaceChildren();treeNodes.clear();treeLines.clear();
   tree.style.setProperty('--cols',cols);tree.style.setProperty('--rows',rows);
   const svgNS='http://www.w3.org/2000/svg', svg=document.createElementNS(svgNS,'svg');
   svg.setAttribute('viewBox','0 0 '+cols*100+' '+rows*100);
   svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');tree.append(svg);
   function position(element,[x,y]){
     element.style.gridColumn=String(x-left+1);element.style.gridRow=String(y-top+1);
   }
   const hero=mk('span','tree-root');hero.setAttribute('role','img');hero.setAttribute('aria-label','主角 · 技能树起点');
   position(hero,coords.get('hero'));tree.append(hero);
   for(const u of items){
     const to=coords.get(u.id),from=coords.get(u.needs||'hero');
     const line=document.createElementNS(svgNS,'line');
     line.setAttribute('x1',(from[0]-left+.5)*100);line.setAttribute('y1',(from[1]-top+.5)*100);
     line.setAttribute('x2',(to[0]-left+.5)*100);line.setAttribute('y2',(to[1]-top+.5)*100);
     svg.append(line);treeLines.set(u.id,line);
     const node=btn('','tree-node',()=>{selectedSkills[branch]=u.id;refreshStudy();});
     node.dataset.skill=u.id;node.style.setProperty('--glyph','url("assets/glyphs/'+u.icon+'.png")');
     node.append(mk('span','node-face'));position(node,to);tree.append(node);treeNodes.set(u.id,node);
   }
   studySignature='';refreshStudy();
   const node=treeNodes.get(selectedSkills[branch]);
   treeWindow.scrollLeft=node.offsetLeft+node.offsetWidth/2-treeWindow.clientWidth/2;
   treeWindow.scrollTop=tree.offsetTop+node.offsetTop+node.offsetHeight/2-treeWindow.clientHeight/2;
 }
 function refreshStudy(){
   const s=state(),u=upgradeById[selectedSkills[branch]],rank=s.levels[u.id]||0;
   const signature=[u.id,s.gold,Field.version,Game.mode,Game.changingRoom,Game.watching,rank,s.studyIntro,lessonLearned].join('/');
   if(signature===studySignature)return;
   studySignature=signature;
   setText('learned','已研习 '+UPGRADES.filter(item=>s.levels[item.id]>0).length+' / '+UPGRADES.length+' 项');
   setText('study-gold',num(s.gold));
   for(const [id,node] of treeNodes){
     const level=s.levels[id]||0, available=unlocked(s.levels,upgradeById[id]);
     const status=level?'owned':available?'available':'locked';
     node.dataset.status=status;treeLines.get(id).dataset.status=status;
     node.setAttribute('aria-pressed',String(u.id===id));
     node.setAttribute('aria-label',skillName(id)+'，'+(level?'已研习，等级 '+level:available?'已解锁':'未解锁'));
     node.title=skillName(id);
   }
   setText('skill-name',skillName(u.id));setText('skill-rank','等级 '+rank+' / '+u.max);
   const effects=el('skill-effects');effects.replaceChildren();
   function effect(label,n){
     const row=mk('p');if(label)row.append(mk('b','',label+' '));
     row.append(document.createTextNode(desc(u.id,n)));effects.append(row);
   }
   if(rank)effect(rank<u.max?'当前':'',rank);
   if(rank<u.max)effect(rank?'下一级':'',rank+1);
   const cost=Game.studyPrice(u),open=unlocked(s.levels,u),inCamp=Game.mode==='camp';
   const starter=inCamp&&s.studyIntro==='ready'&&u.id==='edge',completed=lessonLearned&&u.id==='edge';
   let condition='';
   if(!inCamp)condition=(Game.watching?'回放':'战斗')+'已暂停，归营后可研习';
   else if(completed)condition='已学会合击训练，合击伤害提升至 '+num(heroStats(s.levels).dmg)+'。';
   else if(starter)condition='点下方按钮，学习第一招。';
   else if(!open)condition='前置 · '+skillName(u.needs)+' '+(u.rank||1)+' 级';
   else if(rank<u.max&&s.gold<cost)condition='还差 '+num(cost-s.gold)+' 金币';
   setText('skill-condition',condition);
   setText('study-buy',completed?'完成 · 返回营地':starter?'免费研习 · 合击训练':rank===u.max?'已精通':'研习 · '+num(cost)+' 金币');
   el('study-buy').disabled=!completed&&(!inCamp||Game.changingRoom||rank>=u.max||!open||s.gold<cost);
 }
 el('study-buy').onclick=()=>{
   const id=selectedSkills[branch];
   if(lessonLearned&&id==='edge'){closeStudy();return;}
   const firstLesson=state().studyIntro==='ready'&&id==='edge';
   UI.actions.buy(id);
   if(firstLesson&&state().levels.edge===1)lessonLearned=true;
   paint();
 };
 function turntable(id,label){
   const board=mk('div','turntable'),model=plate(id);let frame=0;
   function turn(n){frame=(n+8000)%8;model.style.backgroundPositionX=(frame/7*100)+'%';}
   let origin,initial,moved=false;board.onpointerdown=e=>{origin=e.clientX;initial=frame;moved=false;board.setPointerCapture(e.pointerId);};
   board.onpointermove=e=>{if(origin==null)return;const dx=e.clientX-origin;if(Math.abs(dx)>7)moved=true;turn(initial+Math.round(dx/15));};
   board.onpointerup=()=>{if(!moved)turn(frame+1);origin=null;};board.onpointercancel=()=>{origin=null;};
   board.tabIndex=0;board.setAttribute('role','button');board.setAttribute('aria-label',label+'，轻点或按左右键转身');
   board.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Enter',' '].includes(e.key)){e.preventDefault();turn(frame+(e.key==='ArrowLeft'?-1:1));}};
   board.append(model,mk('small','','轻点或左右拖动转身'));return board;
 }
 function liveArmor(look){
   const viewer=mk('div','armor-viewer'),board=mk('div','turntable armor-model'),canvas=mk('canvas');canvas.width=332;canvas.height=246;
   const c=canvas.getContext('2d'),raw=new Uint8ClampedArray(W*H*4),preview=new ImageData(raw,W,H);
   const target={colors:new Uint32Array(raw.buffer),depths:new Float32Array(W*H),offsetY:40};
   const frame=document.createElement('canvas');frame.width=W;frame.height=H;const f=frame.getContext('2d');
   const control=mk('label','armor-action','预演动作'),actions=mk('select');
   for(const [key,[label]] of Object.entries(ArmorMotion.clips)){
     const option=mk('option','',label);option.value=key;actions.append(option);
   }
   control.append(actions);
   let angle=1.31,dragX=null,startAngle=angle,dragged=false,last=-100,clock=0;
   // Projected half-width, rise and drop for a full turn of each motion.
   // Frame per clip so the camera stays still through anticipation and impact.
   const bounds={idle:[39,52,8],run:[40,51,12],dash:[50,53,24],fall:[41,56,21],chop:[46,56,19],spin:[46,56,12],dodge:[46,56,12]};
   let scale,groundY;
   function frameAction(){
     const [side,above,below]=bounds[actions.value]||[42,57,15];
     scale=Math.min(4.1,(canvas.width/2-7)/side,(canvas.height-14)/(above+below));
     groundY=(canvas.height+(above-below)*scale)/2;target.offsetY=groundY-OY;
     clock=0;
   }
   actions.onchange=frameAction;frameAction();
   function draw(now){
     if(!board.isConnected||!sheet.open)return;
     requestAnimationFrame(draw);
     if(now-last<32||document.hidden)return;
     clock+=Math.min(.10,(now-last)/1000);last=now;
     target.colors.fill(0);target.depths.fill(-1e9);
     const demo=ArmorMotion.demo(actions.value,clock);
     FireArmor.draw({x:0,y:0,z:0,scale,face:angle,anim:clock},{t:clock,target,demo},look==='moon');
     f.putImageData(preview,0,0);c.clearRect(0,0,canvas.width,canvas.height);
     c.fillStyle='#100f1590';c.beginPath();c.ellipse(canvas.width/2,groundY,13*scale,2.5*scale,0,0,Math.PI*2);c.fill();
     c.imageSmoothingEnabled=false;c.drawImage(frame,(W-canvas.width)/2,0,canvas.width,canvas.height,0,0,canvas.width,canvas.height);
   }
   board.tabIndex=0;board.setAttribute('role','button');board.setAttribute('aria-label','查看立体铠甲，拖动或按方向键转身');
   board.onpointerdown=e=>{dragX=e.clientX;startAngle=angle;dragged=false;board.setPointerCapture(e.pointerId);};
   board.onpointermove=e=>{if(dragX==null)return;const dx=e.clientX-dragX;if(Math.abs(dx)>4)dragged=true;angle=startAngle+dx*.023;};
   board.onpointerup=()=>{if(!dragged)angle+=Math.PI/4;dragX=null;};board.onpointercancel=()=>{dragX=null;};
   board.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Enter',' '].includes(e.key))return;e.preventDefault();angle+=(e.key==='ArrowLeft'?-1:1)*Math.PI/8;};
   board.append(canvas,mk('small','','左右拖动旋转'));viewer.append(board,control);requestAnimationFrame(draw);return viewer;
 }
 function armorDetail(look=Field.replayArmor||Field.armor){
   const moon=look==='moon',name=moon?'灼月大铠':'火刀大铠';
   showSheet('主角 · '+name);
   const choices=mk('div','segmented');chips(choices,[['fire','火刀大铠'],['moon','灼月大铠']],look,k=>armorDetail(k));
   sheetBody.append(choices,liveArmor(look));
   const button=btn(Game.mode!=='camp'?'回到营地后可切换':Field.armor===look?'当前外观':'穿戴此外观','sheet-action',()=>{
     Field.armor=look;Vault.write('floor-atlas.armor',look);sheet.close();paint();
   });
   button.disabled=Game.mode!=='camp'||Field.armor===look;sheetBody.append(button);
 }
 el('armor-reader').onclick=()=>armorDetail();
 el('armor-reader').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();armorDetail();}};
 function guideDetail(id){
   const s=fieldEntry(id),def=MONSTERS[id]||BOSSES.find(b=>b.id===id)||(id==='keeper'?KEEPER:null);
   showSheet(s.name);sheetBody.append(turntable(id,s.name));
   const info=mk('div','flex-between');info.append(mk('span','type-tag',s.type+'系'),mk('span','small',def?.boss?'地下城首领':def?'第 '+def.min+' 层起出现':'可研习的伙伴'));sheetBody.append(info);
   const tip=ZH.TIPS[id]||(def?.boss?'击败这只首领即可打通本层。':'研习伙伴分支后，可以在战斗中同行。');sheetBody.append(mk('p','',actorNames(tip)));
 }
 function guidePage(){
   const wild=[...Object.keys(MONSTERS),...BOSSES.map(b=>b.id),'keeper'];
   setText('discovered','已遇见 '+wild.filter(id=>Field.seen.has(id)).length+' / '+wild.length);
   chips(el('filters'),['全部','首发','已遇见'].map(x=>[x,x]),filter,k=>{filter=k;guidePage();});
   const ids=filter==='首发'?STARTERS:filter==='已遇见'?wild.filter(id=>Field.seen.has(id)):Object.keys(FIELD_SPECIES);
   const g=el('gallery');g.replaceChildren();
   for(const id of ids){const s=fieldEntry(id),b=btn('','entry',()=>guideDetail(id));b.append(plate(id),mk('b','',s.name),mk('small','',s.type+'系'));g.append(b);}
   if(!ids.length){const p=mk('p','empty','进入地下城，遇见的精灵会记在这里。');p.style.gridColumn='1 / -1';g.append(p);}
 }
 function logsPage(){
   const host=el('history-list');host.replaceChildren();
   if(!Recordings.all.length){host.append(mk('p','empty','首次归营后，可以在这里重看整场探险。'));return;}
   for(const rec of Recordings.all){const b=btn('','list-row',()=>{if(Game.mode!=='camp'||Game.changingRoom)return;setTab('field');UI.actions.watch(rec);});
    const c=mk('span');c.append(mk('b','','第 '+rec.run+' 次 · '+ZH.OUTCOMES[rec.result.kind]),mk('small','','第 '+rec.result.floor+' 层　带回 '+num(rec.result.kept)+' 金币　'+clock(rec.result.ticks)));
    b.append(c,mk('span','right',Game.mode==='camp'?'回放':'归营后回放'));b.disabled=Game.mode!=='camp';host.append(b);
   }
 }
 function paint(){
   const s=state(),r=run(),o=Field.options, replay=Game.watching;
   const invite=Game.mode==='camp'&&tab==='field'&&!study.open&&!Game.changingRoom&&s.studyIntro==='ready';
   el('study-invitation').hidden=!invite;
   if(invite)studyTrigger.setAttribute('aria-describedby','study-invitation');
   else studyTrigger.removeAttribute('aria-describedby');
   if(r?.phase==='reviveChoice'&&!replay&&!revival.open){
     setText('revival-floor','地下 '+r.floor+' 层');
     el('revival-portrait').style.backgroundImage='url(assets/plates/'+(Field.armor==='moon'?'hero_moon':'hero')+'.png)';
     revival.showModal();
   }else if(revival.open&&r?.phase!=='reviveChoice')revival.close();
   if(nativeFrame.home){Field.lastTrip=nativeFrame.home;nativeFrame.home=null;}
   setText('bank',num(s.gold));setText('journey',r?(replay?'回放 · ':'探险中 · ')+'第 '+r.floor+' 层':'精灵探险 · 第 '+(s.runs+1)+' 次出征');
   document.body.classList.toggle('fighting',tab==='field'&&!!r);
   if(tab!=='field'){
    const signature=[tab,s.gold,s.runs,Object.keys(s.levels).length,Field.seen.size,Field.version,Recordings.all.length].join('/');
    if(signature!==listSignature){listSignature=signature;({guide:guidePage,log:logsPage})[tab]();}
    return;
   }
   if(study.open)refreshStudy();
   const mapView=overview[Game.mode];
   stage.classList.toggle('overview',mapView);
   const zoom=el('zoom'),zoomLabel=mapView?'切换近景':'切换全景';
   zoom.setAttribute('aria-pressed',String(mapView));zoom.setAttribute('aria-label',zoomLabel);zoom.title=zoomLabel;
   el('party').hidden=!!r;el('start-floor').hidden=!!r;
   setText('start-floor','起始层 · '+s.start);setText('rate',o.speed+' 倍速');
   setText('zone-code',r?'地下 '+String(r.floor).padStart(2,'0'):'地表');
   setText('zone',r?ZH.REGIONS[biomeOf(r.floor).feature]:'林间营地');
   const h=r?r.hero:heroStats(s.levels),max=r?h.maxHp:h.hp,hp=Math.max(0,Math.ceil(h.hp));
   setText('health-count',num(hp)+' / '+num(max));el('hp').style.width=clampN(100*hp/max,0,100)+'%';el('hp').style.background=hp/max<.3?'#ce614b':hp/max<.55?'#c49743':'#559b6c';
   const look=Field.replayArmor||Field.armor,heroName=look==='moon'?'灼月大铠':'火刀大铠';
   const avatar=el('armor-reader').querySelector('.portrait');avatar.style.backgroundImage='url(assets/plates/'+(look==='moon'?'hero_moon':'hero')+'.png)';avatar.setAttribute('aria-label',heroName);
   setText('trainer',heroName);
   setText('vital-detail',r?'同行 '+speciesName(Field.replayParty||Field.party)+'　·　随身 '+num(r.carried)+' 金币':'同行 '+speciesName(Field.party)+'　·　合击 '+num(h.dmg));
   setText('field-meta',r?'波次 '+r.wave+' / '+r.plan.waves.length+'　'+clock(r.tick):'最深记录　'+s.best+' 层');
   setText('field-state',r?({fight:'自动战斗',cleared:'本层已肃清',descending:'前往阶梯',transition:'正在下楼',over:'探险结束',dying:'力竭倒下',reviveChoice:'等待复活'}[r.phase]||'探索中'):'营地整备');
   const clear=r?.phase==='cleared',fight=r?.phase==='fight',busy=Game.changingRoom;
   const a=el('primary'),minor=el('minor');
   focusAction=!r?'enter':replay?'stop':clear?'next':'auto';
   a.querySelector('span').textContent=!r?'进入地下城':replay?'结束回放':clear?'再下一层':(o.auto?'自动 ≥ '+o.auto+'%':'自动下楼：关');
   a.querySelector('img').src=(!r||clear)?'assets/ui/door.png':'assets/ui/compass.png';
   a.classList.toggle('utility',!!r&&!clear&&!replay);a.disabled=busy||!!(r&&!replay&&!clear&&!fight);minor.hidden=!r||replay;
   minor.disabled=busy||(!clear&&!fight);minor.textContent=clear?'归营 · '+num(r.carried)+' 金币':'撤离 · '+num(Math.floor((r?.carried||0)*.6))+' 金币';
   const inf=el('intel');inf.hidden=!r;
   if(r){let str='';const boss=r.ents.find(e=>e.def?.boss&&!e.dead);
     if(replay)str=Field.recordEnd||'正在按原记录进行战斗与选择。';
     else if(clear){const n=r.floor+1;str='下一层 · '+(n%5===0?speciesName(bossOf(n).id):ZH.REGIONS[biomeOf(n).feature])+'　奖励倍率 ×'+goldMul(n).toFixed(2);}
     else if(boss)str='首领 '+speciesName(boss.kind)+'　生命 '+Math.ceil(100*Math.max(0,boss.hp)/boss.maxHp)+'%';
     else {const m=r.plan.fresh;str=m?'本层精灵 · '+speciesName(m.id)+'　'+(ZH.TIPS[m.id]||''):'战斗中撤离可带走 60% 金币。';}
     if(inf.textContent!==str)inf.textContent=str;
   }
   let message='';
   if(performance.now()<toastUntil)message=toast;
   else if(!r&&Field.lastTrip){const x=Field.lastTrip;message=ZH.OUTCOMES[x.kind]+' · 第 '+x.floor+' 层，带回 '+num(x.kept)+' 金币。';}
   else if(r&&clear)message=o.auto?'自动下楼阈值 · 生命 '+o.auto+'%':'现在归营可保留全部随身金币。';
   else if(!r&&s.runs===0)message='清层后可带走金币，也可以冒险再下一层。';
   if(Vault.failed)message='浏览器存储空间不足，本次进度可能无法保留。';
   setText('message',message);
 }
 function advance(dt){
   const frozen=!!(run()&&(tab!=='field'||sheet.open||study.open||revival.open))||document.hidden;
   if(frozen&&!Game.changingRoom)return;
   Game.advance(Math.min(.075,Math.max(0,dt)));
   const r=run();
   if(r&&!Game.watching){for(const e of r.ents)if(e.team===1&&fieldEntry(e.kind)&&!Field.seen.has(e.kind)){Field.seen.add(e.kind);seenDirty=true;}}
   if(seenDirty){Vault.write('floor-atlas.seen',[...Field.seen]);seenDirty=false;}
   const mapView=overview[Game.mode],cameraID=Game.mode+'-'+(r?.floor||0)+'-'+mapView;
   let w=mapView?W:297,h=r&&mapView?H:w*244/360;
   let cx=W/2,cy=H/2+3;
   if(r&&!mapView){
     // Use the visible portrait aspect for both rendering backends.
     const aspect=stageWidth/stageHeight;
     w=Math.min(clampN(80+.15*stageWidth,128,158),H*aspect);
     h=w/aspect;
     const hero=r.hero,p=project(hero.x,hero.y,hero.z+1.65);
     cx=p.sx;cy=p.sy;
     const foe=hero.foe;
     if(foe&&!foe.dead&&r.phase==='fight'){
       const target=project(foe.x,foe.y,foe.z+.8);
       cx+=clampN((target.sx-cx)*.32,-w*.15,w*.15);
       cy+=clampN((target.sy-cy)*.32,-h*.12,h*.12);
     }
   }
   const tx=clampN(cx-w/2,0,W-w),ty=clampN(cy-h/2,0,H-h);
   if(cameraID!==cameraKey||!zoomInitialized){camX=tx;camY=ty;zoomInitialized=true;cameraKey=cameraID;}
   else{const gain=1-Math.exp(-dt*8);camX+=(tx-camX)*gain;camY+=(ty-camY)*gain;}
   camW=w;camH=h;
   for(let i=0;i<pix.length;i++)words[i]=pix[i]===PAPER?paper[i]:pix[i];
   const time=performance.now();
   if(time-lastUI>110||lastMode!==Game.mode||lastPhase!==(r?.phase||'')||renderedVersion!==Field.version){paint();lastUI=time;lastMode=Game.mode;lastPhase=r?.phase||'';renderedVersion=Field.version;}
 }
 function camera(){return [Math.round(camX-(nativeFrame.shift[0]||0)),Math.round(camY-(nativeFrame.shift[1]||0)),Math.round(camW),Math.round(camH)];}
 function jsFrame(time){
   requestAnimationFrame(jsFrame);
   if(liveGodot||document.hidden||time-lastTime<32)return;
   const dt=(time-lastTime)/1000;lastTime=time;advance(dt);
   if(tab!=='field')return;
   source.putImageData(pixels,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(buffer,...camera(),0,0,360,244);
 }
 window.FieldCartridge={
   cameraX:0,cameraY:0,cameraW:360,cameraH:244,
   drawGodot(delta){
     if(document.hidden)return null;
     if(tab!=='field'||((sheet.open||study.open||revival.open)&&run())){if(Game.changingRoom)advance(delta);return null;}
     if(!liveGodot){liveGodot=true;stage.classList.add('engine-on');}
     advance(delta);
     [this.cameraX,this.cameraY,this.cameraW,this.cameraH]=camera();
     return rgba;
   }
 };
 function fallback(){liveGodot=false;stage.classList.remove('engine-on');lastTime=performance.now();}
 function bootGodot(){
   if(location.protocol==='file:'||!window.WebAssembly||!window.WebGL2RenderingContext)return;
   const js=document.createElement('script');js.src='engine/field.js';js.onerror=fallback;
   js.onload=()=>{
     if(!Engine.isWebGLAvailable(2))return;
     const game=new Engine({args:['--audio-driver','Dummy'],executable:'engine/field',mainPack:'engine/field.pck',canvas:el('godot'),canvasResizePolicy:0,focusCanvas:false,ensureCrossOriginIsolationHeaders:false,
       onExit:fallback,onPrintError:line=>console.warn(line)});
     el('godot').addEventListener('webglcontextlost',fallback);
     game.startGame().catch(err=>{console.warn('Godot Web',err);fallback();});
   };
   document.head.append(js);
 }
 document.addEventListener('visibilitychange',()=>{lastTime=performance.now();if(document.hidden)Sfx.context?.suspend();else if(Sfx.context?.state==='suspended')Sfx.context.resume().catch(()=>{});});
 document.addEventListener('keydown',e=>{if(e.repeat||sheet.open||study.open||revival.open||tab!=='field'||['BUTTON','SELECT','INPUT'].includes(e.target.tagName))return;
   if(e.code==='Space'&&(!run()||run().phase==='cleared')){e.preventDefault();act(focusAction);}
   if(e.code==='Escape'&&run()?.phase==='cleared')act('leave');
 });
 partyCards();advance(0);paint();requestAnimationFrame(jsFrame);setTimeout(bootGodot,80);
})();
