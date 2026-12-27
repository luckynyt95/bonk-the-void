'use strict';
/* BONK THE VOID — EXPEDITION. Separate open-space version:
   travel sector to sector through dangerous space; each boss gate
   unlocks the next sector. Original arena version is untouched. */
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const W=1280,H=720,VIEW=0.55,WORLD_W=12400,WORLD_H=9800,TAU=Math.PI*2;
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),rr=(a,b)=>a+Math.random()*(b-a);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const START={x:1400,y:8400};
const SECTORS=[
 {name:'OBSIDIAN REACH',x:4200,y:8400,boss:'AGENT RAKA',kind:'beam',color:'#ff3b57',bg:'#141126',accent:'#a78bfa',hp:2600},
 {name:'DAWN HALO',x:4200,y:5800,boss:'AGENT SAKA',kind:'charger',color:'#f59e0b',bg:'#183644',accent:'#7dd3fc',hp:4200},
 {name:'VIOLET DEEP',x:7200,y:5800,boss:'AGENT TAKA',kind:'spiral',color:'#6366f1',bg:'#1e1145',accent:'#c4b5fd',hp:6200},
 {name:'CRIMSON ECLIPSE',x:7200,y:3200,boss:'MASTER ZAKA',kind:'slam',color:'#e11d48',bg:'#2a0a12',accent:'#fb7185',hp:9000},
 {name:'GILDED RUIN',x:10200,y:3200,boss:'SERAPH OF RUIN',kind:'summon',color:'#e7c873',bg:'#2b2110',accent:'#ffd166',hp:12500},
 {name:'ABYSSAL CHOIR',x:10200,y:6200,boss:'MOTHER OF THORNS',kind:'gravity',color:'#059669',bg:'#04231c',accent:'#34d399',hp:16500},
 {name:'EVENT HORIZON',x:7600,y:8600,boss:'VORATH THE UNSEEN',kind:'blink',color:'#22d3ee',bg:'#082f3a',accent:'#67e8f9',hp:21500},
 {name:'ETERNAL VOID',x:10800,y:9000,boss:'THE LAST ECLIPSE',kind:'eclipse',color:'#c084fc',bg:'#17082e',accent:'#e879f9',hp:30000},
];
const PATH=[START,...SECTORS];
let state='menu',globalT=0,shake=0,last=performance.now();
let player,run,enemies=[],bullets=[],ebullets=[],gems=[],particles=[],telegraphs=[],mines=[],storms=[],stars=[];
let keys={},touchMove=null;
for(let i=0;i<420;i++)stars.push({x:Math.random()*WORLD_W,y:Math.random()*WORLD_H,r:rr(1,3),tw:rr(0,TAU)});
// Hazards seeded along every road segment: the path is never a free walk.
function seedHazards(){
 mines=[];storms=[];
 for(let s=0;s<PATH.length-1;s++){
  const a=PATH[s],b=PATH[s+1],len=Math.hypot(b.x-a.x,b.y-a.y),n=Math.floor(len/260);
  for(let i=1;i<n;i++){const t=i/n,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
   if(i%3===0)mines.push({x:x+rr(-190,190),y:y+rr(-190,190),r:26,armed:true,seg:s});
   if(i%5===2)storms.push({x:x+rr(-260,260),y:y+rr(-260,260),r:rr(240,360),seg:s,phase:rr(0,TAU)});}
 }
}
seedHazards();
function saveProgress(){try{localStorage.setItem('bonk_expedition_v1',JSON.stringify({unlocked:run?run.unlocked:0,best:Math.max(run?run.unlocked:0,loadProgress().best||0)}));}catch(e){}}
function loadProgress(){try{return JSON.parse(localStorage.getItem('bonk_expedition_v1')||'{}');}catch(e){return{};}}
function newRun(fromSector){
 const startIdx=clamp(fromSector||0,0,SECTORS.length-1);
 const spawn=startIdx===0?START:{x:SECTORS[startIdx-1].x+260,y:SECTORS[startIdx-1].y};
 player={x:spawn.x,y:spawn.y,vx:0,vy:0,r:24,hp:260,maxHp:260,level:1,xp:0,xpNeed:40,
  dmg:34,fireRate:3.8,projectiles:1,pierce:0,speed:335,crit:.08,armor:0,regen:0,
  fireCd:0,dashCd:0,dashT:0,novaCd:0,hurtCd:0,face:1,dead:false};
 run={t:0,sector:startIdx,unlocked:startIdx,kills:0,coins:0,bosses:0,spawnCd:1,boss:null,sealed:false,stormTick:0,travelled:0,lastX:player.x,lastY:player.y};
 enemies=[];bullets=[];ebullets=[];gems=[];particles=[];telegraphs=[];seedHazards();
 state='playing';show('hud');toast('SECTOR '+(startIdx+1)+' — '+SECTORS[startIdx].name);
 updateRoute();updateHud();
}
function show(id){for(const x of['menu','levelup','pause','end']){$(x).classList.toggle('hidden',x!==id);}
 $('hud').classList.toggle('hidden',!(id===null||id==='hud'||state==='playing'||state==='levelup'));}
let toastTimer=null;
function toast(msg){const el=$('toast');el.textContent=msg;el.classList.remove('hidden');
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.add('hidden'),2400);}
function updateRoute(){
 const unlocked=run?run.unlocked:(loadProgress().unlocked||0);
 $('route').innerHTML=SECTORS.map((s,i)=>'<span class="route-chip '+(i<unlocked?'done':i===unlocked?'next':'')+'">'+
  (i<unlocked?'✓ ':i===unlocked?'➤ ':'🔒 ')+(i+1)+'. '+s.name+'</span>').join('');
 const cont=loadProgress().unlocked||0;
 $('btn-continue').classList.toggle('hidden',!(cont>0&&cont<SECTORS.length));
 $('cont-sector').textContent=cont+1;
}
const ETYPES={
 chaser:{r:17,hp:55,speed:165,dmg:14,xp:3,color:'#a78bfa'},
 speeder:{r:13,hp:38,speed:275,dmg:12,xp:3,color:'#ffd23f'},
 shooter:{r:16,hp:95,speed:125,dmg:16,xp:5,color:'#22d3ee'},
 tank:{r:34,hp:520,speed:82,dmg:26,xp:9,color:'#f4842c'},
 splitter:{r:22,hp:130,speed:140,dmg:18,xp:5,color:'#e84393'},
 stinger:{r:12,hp:60,speed:330,dmg:20,xp:6,color:'#facc15'},
};
function spawnEnemy(type,x,y,opts){
 opts=opts||{};const d=ETYPES[type],scale=1+run.sector*0.55+run.t/420;
 const e={type,x,y,vx:0,vy:0,r:opts.r||d.r,hp:(opts.hp||d.hp)*scale,maxHp:(opts.hp||d.hp)*scale,
  speed:d.speed*rr(.9,1.1)*(1+run.sector*.05),dmg:Math.round(d.dmg*(1+run.sector*.22)),xp:d.xp,
  color:opts.color||d.color,shootCd:rr(1.2,2.6),atkCd:rr(2,4),flash:0,stunT:0,dead:false,
  boss:!!opts.boss,name:opts.name||null,kind:opts.kind||null,phaseT:0,chargeT:0,chargeX:0,chargeY:0,gate65:false,gate35:false,gateT:0};
 enemies.push(e);return e;
}
function spawnBoss(){
 const s=SECTORS[run.sector];
 run.boss=spawnEnemy('tank',s.x+340,s.y,{boss:true,name:s.boss,kind:s.kind,color:s.color,r:64,hp:s.hp/(1+run.sector*0.55+run.t/420)});
 run.sealed=true;ebullets=[];
 $('bossbar').classList.remove('hidden');$('bossname').textContent=s.boss;
 toast('⚠ '+s.boss+' ⚠');shake=12;burst(s.x+340,s.y,s.color,90,520);
}
function burst(x,y,color,n,speed){for(let i=0;i<n&&particles.length<420;i++){const a=rr(0,TAU),v=rr(.3,1.2)*speed;
 particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:rr(.3,.9),color,size:rr(2,6)});}}
function hurtPlayer(raw,cause){
 if(player.dead||player.dashT>0||player.hurtCd>0)return;
 const dmg=Math.max(1,Math.min(raw-player.armor,Math.round(player.maxHp*.22)));
 player.hp-=dmg;player.hurtCd=.55;shake=Math.max(shake,6);burst(player.x,player.y,'#fb7185',14,260);
 if(player.hp<=0){player.hp=0;player.dead=true;endRun(false,cause||'the void');}
}
function damageEnemy(e,dmg,kx,ky){
 if(e.dead)return;
 if(e.boss&&e.gateT>0){burst(e.x,e.y,'#ffd166',4,160);return;}
 const crit=Math.random()<player.crit;let final=crit?dmg*3:dmg;
 if(e.boss)final=Math.min(final,e.maxHp*.018+30); // duel, not melt — but HP moves from hit one
 e.hp-=final;e.flash=.09;e.vx+=(kx||0)*(e.boss?.12:1);e.vy+=(ky||0)*(e.boss?.12:1);
 burst(e.x,e.y,e.color,crit?9:3,180);
 if(e.boss&&e.hp>0)for(const th of[.65,.35]){const key=th===.65?'gate65':'gate35';
  if(!e[key]&&e.hp<e.maxHp*th){e[key]=true;e.hp=e.maxHp*th;e.gateT=.9;e.atkCd=0;
   toast(e.name+(th===.65?' — PHASE II':' — ENRAGED'));burst(e.x,e.y,e.color,70,460);shake=10;break;}}
 if(e.hp<=0)killEnemy(e);
}
function killEnemy(e){
 e.dead=true;run.kills++;burst(e.x,e.y,e.color,e.boss?160:18,e.boss?560:240);
 for(let i=0;i<Math.min(10,Math.ceil(e.xp/2));i++)gems.push({x:e.x+rr(-24,24),y:e.y+rr(-24,24),v:Math.ceil(e.xp/Math.min(10,Math.ceil(e.xp/2))),t:rr(0,TAU)});
 if(e.type==='splitter'&&!e.boss)for(let i=0;i<3;i++)spawnEnemy('speeder',e.x+rr(-40,40),e.y+rr(-40,40));
 if(e.boss)bossDown(e);
}
function bossDown(e){
 run.bosses++;run.sealed=false;run.boss=null;$('bossbar').classList.add('hidden');
 player.hp=Math.min(player.maxHp,player.hp+player.maxHp*.45);run.coins+=250+run.sector*150;
 run.unlocked=Math.max(run.unlocked,run.sector+1);saveProgress();updateRoute();
 if(run.sector>=SECTORS.length-1){endRun(true);return;}
 run.sector++;toast('SECTOR CLEARED — NEXT: '+SECTORS[run.sector].name);shake=14;
 gainXp(player.xpNeed); // guaranteed upgrade choice after every boss
}
function gainXp(v){player.xp+=v;while(player.xp>=player.xpNeed){player.xp-=player.xpNeed;player.level++;
 player.xpNeed=Math.round(40*Math.pow(player.level,1.45));openLevelUp();break;}}
const UPGRADES=[
 {icon:'⚔',name:'VOID EDGE',desc:'+22% damage',apply:()=>player.dmg*=1.22},
 {icon:'»',name:'RAPID CORE',desc:'+16% fire rate',apply:()=>player.fireRate*=1.16},
 {icon:'✦',name:'SPLIT BOLT',desc:'+1 projectile',apply:()=>player.projectiles=Math.min(9,player.projectiles+1)},
 {icon:'➤',name:'STAR PIERCE',desc:'+2 pierce',apply:()=>player.pierce+=2},
 {icon:'♥',name:'VOID VITALITY',desc:'+18% max HP, heal 35%',apply:()=>{player.maxHp=Math.round(player.maxHp*1.18);player.hp=Math.min(player.maxHp,player.hp+player.maxHp*.35);}},
 {icon:'♞',name:'PHASE BOOTS',desc:'+12% speed, dash faster',apply:()=>player.speed*=1.12},
 {icon:'⛨',name:'VOID PLATE',desc:'+4 armor',apply:()=>player.armor+=4},
 {icon:'✚',name:'REGEN FIELD',desc:'+1.2 HP/s regeneration',apply:()=>player.regen+=1.2},
 {icon:'◎',name:'EXECUTIONER',desc:'+7% crit chance',apply:()=>player.crit=Math.min(.8,player.crit+.07)},
 {icon:'◉',name:'NOVA HEART',desc:'Void Nova recharges 25% faster',apply:()=>player.novaMul=(player.novaMul||1)*.75},
];
let currentCards=[];
function openLevelUp(){
 state='levelup';const pool=[...UPGRADES].sort(()=>Math.random()-.5);currentCards=pool.slice(0,3);
 $('cards').innerHTML='';
 currentCards.forEach((u,i)=>{const b=document.createElement('button');b.className='card';
  b.innerHTML='<div class="icon">'+u.icon+'</div><h3>'+u.name+'</h3><p>'+u.desc+'</p><p>'+(i+1)+'</p>';
  b.onclick=()=>chooseCard(i);$('cards').appendChild(b);});
 show('levelup');
}
function chooseCard(i){if(state!=='levelup'||!currentCards[i])return;currentCards[i].apply();currentCards=[];
 state='playing';show(null);burst(player.x,player.y,'#ffd166',40,300);
 if(player.xp>=player.xpNeed)gainXp(0);}
function endRun(won,cause){
 state='end';show('end');
 $('end-title').textContent=won?'👑 THE VOID IS BONKED':'EXPEDITION ENDED';
 $('end-sub').textContent=won?'All 8 sectors cleared. Every boss bonked.':
  'Fell to '+(cause||'the void')+' on the road to Sector '+(run.sector+1)+' — '+SECTORS[run.sector].name+'.';
 $('end-stats').innerHTML='Sectors cleared: '+run.bosses+'/8<br>Kills: '+run.kills+
  '<br>Level: '+player.level+'<br>Distance travelled: '+Math.round(run.travelled/100)+' m<br>Time: '+fmt(run.t);
 if(won){run.unlocked=SECTORS.length;saveProgress();}
 updateRoute();
}
function fmt(t){return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');}
function compassDir(dx,dy){const dirs=['EAST','SOUTH-EAST','SOUTH','SOUTH-WEST','WEST','NORTH-WEST','NORTH','NORTH-EAST'];
 return dirs[Math.round(((Math.atan2(dy,dx)+TAU)%TAU)/(TAU/8))%8];}

function update(dt){
 if(state!=='playing')return;
 run.t+=dt;
 // Movement
 let mx=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0);
 let my=(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0);
 if(touchMove){mx=touchMove.x;my=touchMove.y;}
 const ml=Math.hypot(mx,my);if(ml>1){mx/=ml;my/=ml;}
 if(mx)player.face=mx>0?1:-1;
 const sp=player.speed*(player.dashT>0?2.7:1);
 player.vx+= (mx*sp-player.vx)*Math.min(1,dt*10);
 player.vy+= (my*sp-player.vy)*Math.min(1,dt*10);
 player.x=clamp(player.x+player.vx*dt,50,WORLD_W-50);
 player.y=clamp(player.y+player.vy*dt,50,WORLD_H-50);
 run.travelled+=Math.hypot(player.x-run.lastX,player.y-run.lastY);run.lastX=player.x;run.lastY=player.y;
 player.dashCd=Math.max(0,player.dashCd-dt);player.dashT=Math.max(0,player.dashT-dt);
 player.novaCd=Math.max(0,player.novaCd-dt);player.hurtCd=Math.max(0,player.hurtCd-dt);
 if(player.regen)player.hp=Math.min(player.maxHp,player.hp+player.regen*dt);
 const target=SECTORS[run.sector];
 // Locked future sectors: dome keeps you out until unlocked in order.
 for(let i=run.sector+1;i<SECTORS.length;i++){const s=SECTORS[i],d=Math.hypot(player.x-s.x,player.y-s.y);
  if(d<560&&d>1){player.x=s.x+(player.x-s.x)/d*560;player.y=s.y+(player.y-s.y)/d*560;}}
 // Enter current sector -> ring seals, boss spawns.
 if(!run.boss&&Math.hypot(player.x-target.x,player.y-target.y)<520)spawnBoss();
 if(run.sealed){const d=Math.hypot(player.x-target.x,player.y-target.y);
  if(d>860){player.x=target.x+(player.x-target.x)/d*860;player.y=target.y+(player.y-target.y)/d*860;}}
 // Road danger: patrols scale with sector; denser near the road/sector.
 run.spawnCd-=dt;
 const cap=run.sealed?26:44+run.sector*7;
 if(run.spawnCd<=0&&enemies.filter(e=>!e.dead).length<cap){
  run.spawnCd=Math.max(.32,1.05-run.sector*.09);
  const batch=2+Math.floor(run.sector/2);
  for(let i=0;i<batch;i++){const a=rr(0,TAU),d=rr(950,1250);
   const types=['chaser','speeder','chaser','shooter','splitter','stinger','tank'];
   const type=types[Math.min(types.length-1,Math.floor(Math.random()*(3+run.sector)))];
   spawnEnemy(type,clamp(player.x+Math.cos(a)*d,60,WORLD_W-60),clamp(player.y+Math.sin(a)*d,60,WORLD_H-60));}
 }
 // Mines + void storms on the road
 for(const m of mines){if(m.armed&&m.seg<=run.sector&&Math.hypot(player.x-m.x,player.y-m.y)<78){
  m.armed=false;burst(m.x,m.y,'#fb923c',50,460);shake=10;hurtPlayer(34+run.sector*7,'a void mine');}}
 run.stormTick-=dt;
 for(const st of storms){if(st.seg===run.sector&&Math.hypot(player.x-st.x,player.y-st.y)<st.r){
  player.vx+=Math.cos(globalT*2+st.phase)*260*dt;player.vy+=Math.sin(globalT*1.7+st.phase)*260*dt;
  if(run.stormTick<=0){run.stormTick=.8;hurtPlayer(9+run.sector*2,'a void storm');}}}
 // Auto-fire nearest
 player.fireCd-=dt;
 let nearest=null,nd=1e12;
 for(const e of enemies){if(e.dead)continue;const d=(e.x-player.x)**2+(e.y-player.y)**2;if(d<nd){nd=d;nearest=e;}}
 if(nearest&&nd<980*980&&player.fireCd<=0){
  player.fireCd=1/player.fireRate;const base=Math.atan2(nearest.y-player.y,nearest.x-player.x);
  for(let i=0;i<player.projectiles;i++){const a=base+(i-(player.projectiles-1)/2)*.09;
   bullets.push({x:player.x,y:player.y,vx:Math.cos(a)*880,vy:Math.sin(a)*880,life:1.25,pierce:player.pierce,hit:new Set()});}
 }
 // Bullets
 for(const b of bullets){b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;
  for(const e of enemies){if(e.dead||b.hit.has(e))continue;
   if(Math.hypot(b.x-e.x,b.y-e.y)<e.r+9){b.hit.add(e);
    damageEnemy(e,player.dmg,b.vx*.16,b.vy*.16);
    if(b.pierce>0)b.pierce--;else{b.life=0;break;}}}}
 bullets=bullets.filter(b=>b.life>0);
 // Enemies
 for(const e of enemies){if(e.dead)continue;
  e.flash=Math.max(0,e.flash-dt);e.stunT=Math.max(0,e.stunT-dt);
  const dx=player.x-e.x,dy=player.y-e.y,d=Math.hypot(dx,dy)||1;
  let wx=dx/d,wy=dy/d;
  if(e.type==='shooter'&&!e.boss){if(d<430){wx*=-1;wy*=-1;}else if(d<620){wx=-wy*.6;wy=wx*.6;}
   e.shootCd-=dt;if(e.shootCd<=0&&d<780){e.shootCd=2.4;
    ebullets.push({x:e.x,y:e.y,vx:dx/d*330,vy:dy/d*330,life:3,dmg:e.dmg});}}
  if(e.boss)bossAI(e,dt,dx,dy,d);
  if(e.chargeT>0){e.chargeT-=dt;wx=0;wy=0;
   if(e.chargeT<=0){e.vx=e.chargeX*(e.boss?820:620);e.vy=e.chargeY*(e.boss?820:620);}}
  else if(e.stunT<=0){e.vx+=(wx*e.speed-e.vx)*Math.min(1,dt*3.2);e.vy+=(wy*e.speed-e.vy)*Math.min(1,dt*3.2);}
  e.x=clamp(e.x+e.vx*dt,40,WORLD_W-40);e.y=clamp(e.y+e.vy*dt,40,WORLD_H-40);
  if(run.sealed&&e.boss){const s=SECTORS[run.sector],bd=Math.hypot(e.x-s.x,e.y-s.y);
   if(bd>800){e.x=s.x+(e.x-s.x)/bd*800;e.y=s.y+(e.y-s.y)/bd*800;}}
  if(d<e.r+player.r)hurtPlayer(e.dmg,e.boss?e.name:'the horde');
 }
 enemies=enemies.filter(e=>!e.dead);
 // Enemy bullets / telegraphs / gems / particles
 for(const b of ebullets){b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;
  if(Math.hypot(b.x-player.x,b.y-player.y)<player.r+8){b.life=0;hurtPlayer(b.dmg,'enemy fire');}}
 ebullets=ebullets.filter(b=>b.life>0);
 for(const t of telegraphs){t.t-=dt;if(t.t<=0&&!t.done){t.done=true;burst(t.x,t.y,'#ff2d40',36,420);shake=8;
  if(Math.hypot(player.x-t.x,player.y-t.y)<t.r)hurtPlayer(t.dmg,'a boss slam');}}
 telegraphs=telegraphs.filter(t=>!t.done);
 for(const g of gems){const d=Math.hypot(player.x-g.x,player.y-g.y);
  if(d<300){g.x+=(player.x-g.x)*dt*7;g.y+=(player.y-g.y)*dt*7;}
  if(d<44){g.done=true;gainXp(g.v);}}
 gems=gems.filter(g=>!g.done);
 for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;}
 particles=particles.filter(p=>p.life>0);
 updateHud();
}
function bossAI(e,dt,dx,dy,d){
 e.phaseT+=dt;e.gateT=Math.max(0,e.gateT-dt);e.atkCd-=dt;
 const frac=e.hp/e.maxHp,enraged=frac<.35;
 e.speed=150*(enraged?1.45:frac<.65?1.22:1)*(e.kind==='charger'?1.15:e.kind==='slam'?.78:1);
 if(e.atkCd>0||player.dead)return;
 e.atkCd=(enraged?1.15:1.7);
 const shoot=(a,sp,dmg)=>ebullets.push({x:e.x,y:e.y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:4,dmg:dmg||e.dmg*.55});
 const ring=(n,sp,gap)=>{const a0=rr(0,TAU),ga=Math.atan2(dy,dx);
  for(let i=0;i<n;i++){const a=a0+i/n*TAU;let da=Math.abs(((a-ga+Math.PI*3)%TAU)-Math.PI);
   if(gap&&da<.34)continue;shoot(a,sp);}};
 if(e.kind==='beam')ring(enraged?34:24,245,true);
 else if(e.kind==='charger'){e.chargeT=.55;e.chargeX=dx/d;e.chargeY=dy/d;
  telegraphs.push({x:e.x+dx/d*330,y:e.y+dy/d*330,r:150,t:.75,dmg:e.dmg,color:'#fb7185'});}
 else if(e.kind==='spiral'){for(let i=0;i<(enraged?7:5);i++)shoot(e.phaseT*2.2+i/(enraged?7:5)*TAU,235);}
 else if(e.kind==='slam'){for(let i=0;i<(enraged?5:3);i++)
  telegraphs.push({x:player.x+rr(-280,280),y:player.y+rr(-220,220),r:rr(145,205),t:.95,dmg:e.dmg*.8,color:'#e11d48'});}
 else if(e.kind==='summon'){for(let i=0;i<4;i++)spawnEnemy(i%2?'stinger':'chaser',e.x+rr(-260,260),e.y+rr(-260,260));ring(18,220,true);}
 else if(e.kind==='gravity'){player.vx-=dx/d*520;player.vy-=dy/d*520;ring(22,215,true);
  telegraphs.push({x:player.x,y:player.y,r:190,t:1,dmg:e.dmg*.8,color:'#059669'});}
 else if(e.kind==='blink'){burst(e.x,e.y,e.color,50,420);
  const a=rr(0,TAU);e.x=clamp(player.x+Math.cos(a)*460,60,WORLD_W-60);e.y=clamp(player.y+Math.sin(a)*460,60,WORLD_H-60);
  for(let i=-2;i<=2;i++)shoot(Math.atan2(player.y-e.y,player.x-e.x)+i*.22,360);}
 else{ring(enraged?40:30,255,true); // eclipse: everything
  telegraphs.push({x:player.x,y:player.y,r:210,t:.95,dmg:e.dmg*.85,color:'#c084fc'});
  if(enraged){e.chargeT=.5;e.chargeX=dx/d;e.chargeY=dy/d;}}
}
function dash(){if(state==='playing'&&player.dashCd<=0){player.dashT=.32;player.dashCd=2;burst(player.x,player.y,'#7ef0d4',22,320);}}
function nova(){if(state!=='playing'||player.novaCd>0)return;player.novaCd=9*(player.novaMul||1);shake=12;
 burst(player.x,player.y,'#ffd166',90,620);
 for(const e of[...enemies]){const d=Math.hypot(e.x-player.x,e.y-player.y);
  if(d<560)damageEnemy(e,player.dmg*4.5,(e.x-player.x)*1.4,(e.y-player.y)*1.4);}}
function updateHud(){
 if(!player||!run)return;
 $('hpfill').style.width=clamp(player.hp/player.maxHp*100,0,100)+'%';
 $('hptext').textContent=Math.ceil(player.hp)+' / '+player.maxHp;
 $('xpfill').style.width=clamp(player.xp/player.xpNeed*100,0,100)+'%';
 $('stats').innerHTML='LV '+player.level+' • ☠ '+run.kills+' • 🪙 '+run.coins+
  '<br>E NOVA '+(player.novaCd>0?Math.ceil(player.novaCd)+'s':'READY')+' • DASH '+(player.dashCd>0?player.dashCd.toFixed(1)+'s':'READY');
 const s=SECTORS[run.sector],dx=s.x-player.x,dy=s.y-player.y,d=Math.hypot(dx,dy);
 $('objective').textContent=run.boss?('⚔ '+s.boss):('SECTOR '+(run.sector+1)+' — '+s.name);
 $('compass').style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
 $('distance').textContent=run.boss?'RING SEALED — DEFEAT THE BOSS':
  compassDir(dx,dy)+' • '+Math.round(d/10)+' m • road danger '+'◆'.repeat(run.sector+1);
 $('sector-line').textContent='SECTORS '+run.bosses+'/8 • '+fmt(run.t);
 if(run.boss)$('bossfill').style.width=clamp(run.boss.hp/run.boss.maxHp*100,0,100)+'%';
 drawMinimap();
}
function drawMinimap(){
 const c=$('minimap'),g=c.getContext('2d');g.fillStyle='#0a0618';g.fillRect(0,0,c.width,c.height);
 const X=x=>x/WORLD_W*c.width,Y=y=>y/WORLD_H*c.height;
 g.strokeStyle='#45455c';g.lineWidth=2;g.beginPath();
 PATH.forEach((p,i)=>i?g.lineTo(X(p.x),Y(p.y)):g.moveTo(X(p.x),Y(p.y)));g.stroke();
 SECTORS.forEach((s,i)=>{g.fillStyle=i<run.unlocked?'#2dd4bf':i===run.sector?'#ffd166':'#5b21b6';
  g.beginPath();g.arc(X(s.x),Y(s.y),i===run.sector?6:4,0,TAU);g.fill();
  g.fillStyle='#fff';g.font='bold 9px monospace';g.textAlign='center';g.fillText(i+1,X(s.x),Y(s.y)+3);});
 g.fillStyle='#fff';g.beginPath();g.arc(X(player.x),Y(player.y),4,0,TAU);g.fill();
 g.strokeStyle='#2dd4bf';g.strokeRect(X(player.x)-7,Y(player.y)-7,14,14);
}

function hash2(x,y){let h=(x*374761393+y*668265263)|0;h=Math.imul(h^(h>>13),1274126177);return((h^(h>>16))>>>0)/4294967296;}
function render(){
 const sx=canvas.width/W,sy=canvas.height/H;ctx.setTransform(sx,0,0,sy,0,0);ctx.imageSmoothingEnabled=false;
 const cx=player?player.x:START.x+Math.sin(globalT*.1)*500,cy=player?player.y:START.y+Math.cos(globalT*.08)*400;
 const sector=run?SECTORS[run.sector]:SECTORS[0];
 ctx.fillStyle=sector.bg;ctx.fillRect(0,0,W,H); // void fills every pixel, bottom included
 const shX=shake?rr(-shake,shake)*.6:0,shY=shake?rr(-shake,shake)*.6:0;
 ctx.save();ctx.translate(W/2+shX,H/2+shY);ctx.scale(VIEW,VIEW);ctx.translate(-cx,-cy);
 const vL=cx-W/VIEW/2-100,vR=cx+W/VIEW/2+100,vT=cy-H/VIEW/2-100,vB=cy+H/VIEW/2+100;
 // Pixel ground tiles across the entire view (never a sky strip).
 const TILE=128;
 for(let ty=Math.floor(vT/TILE);ty<=Math.floor(vB/TILE);ty++)
  for(let tx=Math.floor(vL/TILE);tx<=Math.floor(vR/TILE);tx++){
   const h=hash2(tx,ty);ctx.fillStyle=h<.72?sector.bg:h<.88?'rgba(255,255,255,0.045)':h<.96?'rgba(0,0,0,0.30)':sector.accent;
   ctx.fillRect(tx*TILE,ty*TILE,TILE,TILE);
   if(h>.90){ctx.fillStyle=sector.accent;ctx.globalAlpha=.35;ctx.fillRect(tx*TILE+30+h*50,ty*TILE+40,5,5);ctx.globalAlpha=1;}}
 for(const s of stars){if(s.x<vL||s.x>vR||s.y<vT||s.y>vB)continue;
  ctx.globalAlpha=.35+.65*Math.abs(Math.sin(globalT*2+s.tw));ctx.fillStyle='#e8f6ff';
  ctx.fillRect(s.x,s.y,s.r*2,s.r*2);}
 ctx.globalAlpha=1;
 // The road: dashed golden route through every sector.
 ctx.save();ctx.strokeStyle='rgba(255,209,102,0.5)';ctx.lineWidth=10;ctx.setLineDash([46,34]);
 ctx.lineDashOffset=-globalT*70;ctx.beginPath();
 PATH.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();ctx.restore();
 // Storms + mines
 for(const st of storms){if(st.x<vL-st.r||st.x>vR+st.r||st.y<vT-st.r||st.y>vB+st.r)continue;
  ctx.save();ctx.globalAlpha=st.seg===(run?run.sector:0)?.13:.05;ctx.fillStyle='#c084fc';
  ctx.beginPath();ctx.arc(st.x,st.y,st.r,0,TAU);ctx.fill();
  ctx.globalAlpha=.8;ctx.strokeStyle='#c084fc';ctx.lineWidth=4;
  for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(st.x,st.y,st.r*(.35+i*.25),globalT*(1+i*.4)+st.phase,globalT*(1+i*.4)+st.phase+4.2);ctx.stroke();}
  ctx.restore();}
 for(const m of mines){if(!m.armed||m.x<vL||m.x>vR||m.y<vT||m.y>vB)continue;
  const pulse=.6+.4*Math.sin(globalT*7+m.x);
  ctx.fillStyle='#1f2937';ctx.beginPath();ctx.arc(m.x,m.y,20,0,TAU);ctx.fill();
  ctx.fillStyle='rgba(255,45,64,'+pulse+')';ctx.beginPath();ctx.arc(m.x,m.y,8,0,TAU);ctx.fill();
  ctx.strokeStyle='#fb923c';ctx.lineWidth=3;ctx.beginPath();ctx.arc(m.x,m.y,27,0,TAU);ctx.stroke();}
 // Sector rings / gates
 SECTORS.forEach((s,i)=>{
  if(s.x<vL-950||s.x>vR+950||s.y<vT-950||s.y>vB+950)return;
  const isNext=run&&i===run.sector,done=run&&i<run.unlocked,locked=run&&i>run.sector;
  ctx.save();ctx.strokeStyle=done?'#2dd4bf':isNext?'#ffd166':'#5b21b6';ctx.lineWidth=isNext?9:5;
  ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=18;ctx.setLineDash(isNext?[34,20]:[]);
  ctx.lineDashOffset=-globalT*60;ctx.beginPath();ctx.arc(s.x,s.y,860,0,TAU);ctx.stroke();ctx.setLineDash([]);
  if(locked){ctx.globalAlpha=.16;ctx.fillStyle='#5b21b6';ctx.beginPath();ctx.arc(s.x,s.y,560,0,TAU);ctx.fill();ctx.globalAlpha=1;}
  // Gate pillars + name plate
  for(let k=0;k<8;k++){const a=k/8*TAU+globalT*.05;
   ctx.fillStyle=done?'#134e4a':isNext?'#713f12':'#2e1065';
   ctx.fillRect(s.x+Math.cos(a)*860-18,s.y+Math.sin(a)*860-44,36,88);
   ctx.fillStyle=s.accent;ctx.fillRect(s.x+Math.cos(a)*860-7,s.y+Math.sin(a)*860-58,14,14);}
  ctx.font='bold 44px monospace';ctx.textAlign='center';
  ctx.fillStyle='rgba(8,5,18,.85)';const label=(done?'✓ ':locked?'🔒 ':'')+(i+1)+'. '+s.name;
  ctx.fillRect(s.x-ctx.measureText(label).width/2-22,s.y-980,ctx.measureText(label).width+44,64);
  ctx.fillStyle=done?'#7ef0d4':isNext?'#ffd166':'#a78bfa';ctx.fillText(label,s.x,s.y-934);
  ctx.font='bold 30px monospace';ctx.fillStyle=s.color;ctx.fillText(s.boss,s.x,s.y-884);
  ctx.restore();});
 // Direction arrow at screen edge toward next sector (world-space, near hero)
 if(player&&run&&!run.boss){const s=SECTORS[run.sector],a=Math.atan2(s.y-player.y,s.x-player.x);
  ctx.save();ctx.translate(player.x+Math.cos(a)*230,player.y+Math.sin(a)*230);ctx.rotate(a);
  ctx.fillStyle='#ffd166';ctx.shadowColor='#ffd166';ctx.shadowBlur=16;
  ctx.beginPath();ctx.moveTo(44,0);ctx.lineTo(-26,-26);ctx.lineTo(-10,0);ctx.lineTo(-26,26);ctx.closePath();ctx.fill();ctx.restore();}
 // Telegraphs, gems, bullets
 for(const t of telegraphs){ctx.save();ctx.globalAlpha=.28;ctx.fillStyle='#e11d48';
  ctx.beginPath();ctx.arc(t.x,t.y,t.r,0,TAU);ctx.fill();ctx.globalAlpha=1;
  ctx.strokeStyle='#ff2d40';ctx.lineWidth=5;ctx.stroke();ctx.restore();}
 for(const g of gems){ctx.save();ctx.translate(g.x,g.y+Math.sin(globalT*5+g.t)*5);ctx.rotate(Math.PI/4);
  ctx.fillStyle='#2dd4bf';ctx.shadowColor='#2dd4bf';ctx.shadowBlur=12;ctx.fillRect(-10,-10,20,20);ctx.restore();}
 for(const b of bullets){ctx.fillStyle='#fff7d6';ctx.shadowColor='#ffd166';ctx.shadowBlur=12;
  ctx.beginPath();ctx.arc(b.x,b.y,8,0,TAU);ctx.fill();}
 ctx.shadowBlur=0;
 for(const b of ebullets){ctx.fillStyle='#ff2d40';ctx.shadowColor='#ff2d40';ctx.shadowBlur=12;
  ctx.beginPath();ctx.arc(b.x,b.y,10,0,TAU);ctx.fill();}
 ctx.shadowBlur=0;
 for(const e of enemies)drawEnemy(e);
 if(player&&!player.dead)drawPlayer();
 for(const p of particles){ctx.globalAlpha=clamp(p.life*2,0,1);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,p.size,p.size);}
 ctx.globalAlpha=1;ctx.restore();
 // Vignette
 const vg=ctx.createRadialGradient(W/2,H/2,H*.42,W/2,H/2,H*.95);
 vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(0,0,0,.5)');
 ctx.fillStyle=vg;ctx.fillRect(0,0,W,H);
}
function drawPlayer(){
 const bob=Math.sin(globalT*9)*4;
 ctx.save();ctx.translate(player.x,player.y+bob*.3);ctx.scale(player.face*1.35,1.35);
 if(player.dashT>0||player.hurtCd>0&&Math.floor(globalT*16)%2===0)ctx.globalAlpha=.55;
 ctx.fillStyle='rgba(0,0,0,.4)';ctx.beginPath();ctx.ellipse(0,34,30,9,0,0,TAU);ctx.fill();
 ctx.fillStyle='#5b21b6';ctx.fillRect(-24,-6,48,42); // cape/body
 ctx.fillStyle='#ffd166';ctx.fillRect(-24,-6,48,9);
 ctx.fillStyle='#f3efff';ctx.fillRect(-17,-42,34,34); // helm
 ctx.fillStyle='#a78bfa';ctx.fillRect(-4,-62,9,22); // plume
 ctx.fillStyle='#14101f';ctx.fillRect(3,-28,9,7);
 ctx.fillStyle='#2dd4bf';ctx.fillRect(20,2,34,10); // bonk hammer arm
 ctx.fillStyle='#ffd166';ctx.fillRect(48,-12,20,30);
 ctx.restore();
 if(player.novaCd<=0){ctx.save();ctx.strokeStyle='rgba(255,209,102,.75)';ctx.lineWidth=4;
  ctx.beginPath();ctx.arc(player.x,player.y,58+Math.sin(globalT*6)*6,0,TAU);ctx.stroke();ctx.restore();}
}
function drawEnemy(e){
 const bob=Math.sin(globalT*7+e.x*.01)*4;
 ctx.save();ctx.translate(e.x,e.y+bob*.35);
 ctx.fillStyle='rgba(0,0,0,.4)';ctx.beginPath();ctx.ellipse(0,e.r*.95,e.r*.9,e.r*.28,0,0,TAU);ctx.fill();
 ctx.fillStyle=e.flash>0?'#ffffff':e.color;
 const r=e.r;
 ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.fill();
 ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.arc(0,r*.35,r*.72,0,TAU);ctx.fill();
 // spikes / horns scale with type
 const spikes=e.boss?10:e.type==='tank'?6:5;
 ctx.fillStyle=e.flash>0?'#fff':e.color;
 for(let i=0;i<spikes;i++){const a=i/spikes*TAU+globalT*(e.boss?.35:.8);
  ctx.beginPath();ctx.moveTo(Math.cos(a)*r*.82,Math.sin(a)*r*.82);
  ctx.lineTo(Math.cos(a+.22)*r*.82,Math.sin(a+.22)*r*.82);
  ctx.lineTo(Math.cos(a+.11)*r*1.32,Math.sin(a+.11)*r*1.32);ctx.closePath();ctx.fill();}
 ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-r*.32,-r*.18,r*.17,0,TAU);ctx.arc(r*.32,-r*.18,r*.17,0,TAU);ctx.fill();
 ctx.fillStyle='#14101f';ctx.beginPath();ctx.arc(-r*.32,-r*.18,r*.08,0,TAU);ctx.arc(r*.32,-r*.18,r*.08,0,TAU);ctx.fill();
 ctx.fillStyle='#14101f';ctx.fillRect(-r*.34,r*.3,r*.68,Math.max(4,r*.12));
 ctx.fillStyle='#fff';for(let i=0;i<4;i++)ctx.fillRect(-r*.3+i*r*.18,r*.3,r*.09,r*.2);
 ctx.restore();
 if(e.hp<e.maxHp){const w=e.boss?190:64;
  ctx.fillStyle='rgba(8,5,18,.85)';ctx.fillRect(e.x-w/2,e.y-e.r-34,w,e.boss?14:8);
  ctx.fillStyle=e.boss?'#ff2d40':'#2dd4bf';ctx.fillRect(e.x-w/2,e.y-e.r-34,w*clamp(e.hp/e.maxHp,0,1),e.boss?14:8);}
 if(e.boss){ctx.font='bold 34px monospace';ctx.textAlign='center';ctx.fillStyle='#ffd166';
  ctx.shadowColor='#000';ctx.shadowBlur=6;ctx.fillText(e.name,e.x,e.y-e.r-52);ctx.shadowBlur=0;}
}
function loop(now){
 requestAnimationFrame(loop);
 const dt=Math.min(.05,(now-last)/1000);last=now;globalT+=dt;shake=Math.max(0,shake-dt*28);
 update(dt);render();
}
addEventListener('keydown',e=>{const k=e.key.toLowerCase();keys[k]=true;
 if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();
 if(k===' ')dash();if(k==='e')nova();
 if(k==='p'||k==='escape'){if(state==='playing'){state='pause';show('pause');}
  else if(state==='pause'){state='playing';show(null);}}
 if(state==='levelup'&&['1','2','3'].includes(k))chooseCard(+k-1);});
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
addEventListener('blur',()=>{keys={};touchMove=null;});
let touchId=null,touchStart=null;
canvas.addEventListener('touchstart',e=>{const t=e.changedTouches[0];touchId=t.identifier;touchStart={x:t.clientX,y:t.clientY};},{passive:true});
canvas.addEventListener('touchmove',e=>{for(const t of e.changedTouches)if(t.identifier===touchId&&touchStart){
 const dx=t.clientX-touchStart.x,dy=t.clientY-touchStart.y,d=Math.hypot(dx,dy);
 touchMove=d>12?{x:dx/Math.max(d,60),y:dy/Math.max(d,60)}:null;}},{passive:true});
const endTouch=e=>{for(const t of e.changedTouches)if(t.identifier===touchId){touchId=null;touchMove=null;}};
canvas.addEventListener('touchend',endTouch);canvas.addEventListener('touchcancel',endTouch);
$('btn-play').onclick=()=>newRun(0);
$('btn-continue').onclick=()=>newRun(loadProgress().unlocked||0);
$('btn-again').onclick=()=>newRun(0);
$('btn-checkpoint').onclick=()=>newRun(run?run.sector:0);
$('btn-resume').onclick=()=>{state='playing';show(null);};
$('btn-restart').onclick=()=>newRun(0);
$('btn-dash').onclick=dash;$('btn-nova').onclick=nova;
updateRoute();requestAnimationFrame(loop);
// Test hooks (harmless in play): lets automated checks drive the real game.
window.__expedition={SECTORS,newRun,damageEnemy,spawnBoss,
 get state(){return state;},get player(){return player;},get run(){return run;},
 get enemies(){return enemies;},setPlayerPos:(x,y)=>{player.x=x;player.y=y;}};
