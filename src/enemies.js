// Ink shades: hostile ink-black copies of the wanderer (same Kachujin rig, cloned with
// SkeletonUtils) with a dark kasa, a katana and glowing eyes. They notice the player,
// close in, circle while waiting their turn, and attack with the first half of the Thrust
// Slash clip (wind-up = telegraph, then thrust and cut). The clip's forward lunge is
// applied as real root motion. Hits from the player stagger them (except mid-swing, where
// only skill hits interrupt). At 0 HP they melt into ink and re-form later at a spawn point.
import * as THREE from 'three';
import * as SU from 'three/examples/jsm/utils/SkeletonUtils.js';
import { dressOni } from './oni.js';
import { dressSamurai } from './samurai.js';
import { dressTurtle } from './turtle.js';
import { dressKage } from './kage.js';
import { dressRaijin } from './raijin.js';
import { dressYuki } from './yuki.js';
import { dressCrystal } from './crystal.js';
import { dressKageboshi } from './kageboshi.js';
import { createDeath, DEATH_LAND } from './death.js';
import { charMaterial } from './realism.js';
import { sfx } from './audio.js';
import { RINNE, diff } from './rinne.js';

const skClone=SU.clone||SU.SkeletonUtils.clone;
const rnd=(a,b)=>a+Math.random()*(b-a);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

// Attack = Thrust Slash clip time 0..1.32 at 1.1x: wind-up until ~0.55 (eyes flare), thrust
// 0.6-0.86, horizontal cut 0.96-1.2 (same windows as the player's skill). Hyper armour from
// `armor`: normal slashes no longer interrupt a committed swing.
export const FOE={hp:90,aggro:12,leash:24,reach:2.0,walk:2.0,run:4.4,maxAttackers:2,
  atk:{to:1.32,rate:1.1,hits:[[.6,.86],[.96,1.2]],dmg:[9,13],armor:.55,in:.1,out:.22,track:.5},
  respawn:9};
// ELITE shades (精鋭): one named shade per area, marked by its spawn's `elite` key. Not a boss
// (no `name`: no boss bar, intro or scroll), but a titled gold-rimmed HP bar, its own eye colour, a
// faint emissive aura and an affix: swift 疾 (fast feet, fast swings), iron 鉄 (big, tough: only
// skills stagger it, heavy blows), ink 墨 (leaves pools of ink as it moves; standing in one hurts).
// main.js rewards the kill (combat onKill: Ki, HP, card).
export const ELITES={
  swift:{elite:{k:'疾',name:'Hayate',id:'swift'},hp:200,scale:1.1,walk:2.7,run:6.6,aggro:14,atk:{rate:1.5,dmg:[10,14]},eye:0x7fe0ff,aura:0x062433},
  iron: {elite:{k:'鉄',name:'Kurogane',id:'iron'},hp:340,scale:1.32,tough:true,walk:1.8,run:3.9,reach:2.3,atk:{rate:.95,dmg:[17,23]},eye:0xffb040,aura:0x2e1c04,color:0x3a3430},
  ink:  {elite:{k:'墨',name:'Sumizome',id:'ink'},hp:230,scale:1.15,ink:{every:.8,r:1.1,life:5,dmg:6},eye:0xc070ff,aura:0x1e0628},
};
function inkPoolTexture(){
  const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
  g.translate(64,64);g.beginPath();
  for(let i=0;i<=40;i++){const a=i/40*Math.PI*2,r=50+Math.sin(a*5)*4+Math.sin(a*11+1)*3+(Math.random()-.5)*5;g.lineTo(Math.cos(a)*r,Math.sin(a)*r);}
  const gr=g.createRadialGradient(0,0,0,0,0,58);gr.addColorStop(0,'rgba(10,4,14,.95)');gr.addColorStop(.75,'rgba(24,6,34,.9)');gr.addColorStop(.92,'rgba(120,50,170,.8)');gr.addColorStop(1,'rgba(120,50,170,0)');
  g.fillStyle=gr;g.fill();
  for(let i=0;i<14;i++){const a=Math.random()*7,r=54+Math.random()*8;g.beginPath();g.arc(Math.cos(a)*r,Math.sin(a)*r,2+Math.random()*4,0,7);g.fillStyle='rgba(20,6,28,.9)';g.fill();}
  return new THREE.CanvasTexture(c);
}
// 体幹 POSTURE (Taikan): every foe has a posture bar (`pstMax` from POSTURE by rank); hits and the
// player's 見切り deflects fill it (main.js calls addPosture), it drains after `regenDelay` s calm. Full: the
// foe is BROKEN (death.js 'kneel' held for `dur` s, no attacks); the next hit is a DEATHBLOW: a shade or
// elite dies, a boss loses `boss` of its max HP. main.js onDeathblow plays the 斬.
export const POSTURE={shade:70,elite:110,boss:160,hit:.3,big:.5,regenDelay:2.5,regen:12,dur:2.4,hold:.95,bossCut:.25,after:.5};
const SCD0={leap:2.5,dash:3.5,jade:3,crescent:2,split:6,drum:2,chain:5,echo:3}; // boss skill cooldowns at the start of a fight

function eyeTexture(){
  const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
  const gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'#fff');gr.addColorStop(.25,'#ffd0b0');gr.addColorStop(.5,'rgba(255,80,30,.5)');gr.addColorStop(1,'rgba(255,40,0,0)');
  g.fillStyle=gr;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);
}

// 雪 Frost Veil (scroll, main.js): the player's hits build posture faster
let pstMul=1;// 結界 Kekkai (the Onmyōji): a field that slows foes standing in it. fn(x,z) -> time factor (1 = none)
let slowField=null;export function setSlowField(fn){slowField=fn;}
export function setPostureMul(k){pstMul=k;}
export function createEnemies({scene,noInk,combat,model,clips,attachKatana,addHat,ok,groundH,solids,player,spawns,bossFx:rawFx=null,bodies={},decoys=()=>[],onDeathblow=null,net=null}){
  // ---- 共闘 co-op (src/coop.js) -----------------------------------------------------------------
  // In a friends room one player per area LEADS: its update() below is the real simulation, with the
  // others as extra targets (net.players()). Everyone else FOLLOWS (api.follow): the same bodies, posed
  // from the leader's snapshots (snapshot/apply/follow), their hits sent to the leader (net.send).
  // Telegraphs travel as state (live: what is on the ground now), one-shot effects and sounds as events.
  const api={follow:false,held:false};
  const STATES=['idle','chase','attack','leap','dash','jade','crescent','split','echo','drum','chain','recover','broken','stagger','spawn'];
  const FXN=['bolt','ice','inkStep','chain','crescent','slam','jade','skill'],SNDN=['splat','clang','roar','charge','whoosh','drum','chime'];
  const r2=x=>Math.round(x*100)/100,leading=()=>!!net&&!api.follow&&net.leading();
  const live=new Map();let teleId=0,postsNow=null;
  const others=()=>net?[...decoys(),...net.players()]:decoys();
  const bossFx=rawFx&&(()=>{
    const tele=kind=>(...a)=>{const h=rawFx[kind](...a),id=++teleId,r={id,kind,a,t:performance.now(),m:null};live.set(id,r);
      const o={end(){live.delete(id);h.end();},move(x,z){r.m=['move',x,z];h.move(x,z);},set(x,z,g,l){r.m=['set',x,z,g,l];h.set(x,z,g,l);}};
      if(h.aim)o.aim=(x,z,g)=>{r.m=['aim',x,z,g];h.aim(x,z,g);};return o;};
    const f={...rawFx,circle:tele('circle'),line:tele('line'),cone:tele('cone'),
      posts(p,k){postsNow=p&&k>0?[p[0],p[1],r2(k)]:null;rawFx.posts&&rawFx.posts(p,k);}};
    for(const n of FXN)if(rawFx[n])f[n]=(...a)=>{rawFx[n](...a);
      if(leading())net.send('x',n,a.map(v=>v&&typeof v==='object'?['e',list.indexOf(v)]:typeof v==='number'?r2(v):v));};
    return f;})();
  const snd=(n,o)=>{sfx.play(n,o);if(leading())net.send('s',n,r2(o.at.x),r2(o.at.y||0),r2(o.at.z),o.pitch||1,o.vol||1);};

  // Who a foe goes after: the player or a decoy (the Shinobi's Ninja Clones: {pos, alive(), hurt()}),
  // whichever is nearest, decoys counted DECOY_PULL closer (they draw the attention). Re-picked
  // every RETARGET s, but never mid-swing or mid-skill; every hit goes to the current target.
  const DECOY_PULL=.8,RETARGET=.5,PROVOKE=4;
  function pickTarget(e){
    let best=player.alive()?player:null,bd=best?Math.hypot(player.pos.x-e.pos.x,player.pos.z-e.pos.z):Infinity;
    for(const d of decoys()){if(!d.alive())continue;const dd=Math.hypot(d.pos.x-e.pos.x,d.pos.z-e.pos.z)*DECOY_PULL;if(dd<bd){bd=dd;best=d;}}
    if(net)for(const d of net.players()){if(!d.alive())continue;const dd=Math.hypot(d.pos.x-e.pos.x,d.pos.z-e.pos.z);if(dd<bd){bd=dd;best=d;}}
    return best||player;
  }
  // Clone the base now, before the player's hat/katana get attached to its bones.
  const base=skClone(model);
  base.updateMatrixWorld(true);
  // Root motion for the attack: hips Z of the original clip (rig units -> metres), then the
  // clip itself is pinned in place like the locomotion clips.
  let hips=null;base.traverse(o=>{if(o.isBone&&/Hips$/.test(o.name))hips=o;});
  const ws=new THREE.Vector3();hips.parent.getWorldScale(ws);
  const atkClip=clips.attack.clone(),hipsTr=atkClip.tracks.find(t=>/Hips\.position$/.test(t.name));
  const hipsI=hipsTr.clone().createInterpolant(),z0=hipsI.evaluate(0)[2];
  const lunge=t=>(hipsI.evaluate(t)[2]-z0)*ws.z;
  {const v=hipsTr.values;for(let i=3;i<v.length;i+=3){v[i]=v[0];v[i+2]=v[2];}}
  // Boss leap (Jump_Attack clip): keep its hips' forward travel as root motion (metres along
  // the facing, unscaled rig), then pin the clip in place; the leap is steered onto a target.
  let leapClip=null,leapRoot=null;
  if(clips.leap){leapClip=clips.leap.clone();const tr=leapClip.tracks.find(t=>/Hips\.position$/.test(t.name));
    const I=tr.clone().createInterpolant(),q0=I.evaluate(0)[2];leapRoot=t=>(I.evaluate(t)[2]-q0)*ws.z;
    const v=tr.values;for(let i=3;i<v.length;i+=3){v[i]=v[0];v[i+2]=v[2];}}
  const eyeTex=eyeTexture(),list=[];

  // per-enemy config: FOE, overridden by the spawn's kind (e.g. the Shrine Guardian: bigger,
  // tougher, only skill hits stagger it, always re-forms at its own post)
  const cfgOf=k=>k?{...FOE,...k,atk:{...FOE.atk,...(k.atk||{})}}:FOE;
  function make(sp){
    let F=cfgOf(sp.elite?{...ELITES[sp.elite],...(sp.kind||{})}:sp.kind);const S=F.scale||1;
    if(RINNE.cycle){const D=diff();F={...F,hp:Math.round(F.hp*D.hp),walk:F.walk*D.speed,run:F.run*D.speed};} // 輪廻: stronger every cycle
    const m=skClone(base),root=new THREE.Group();root.add(m);root.scale.setScalar(S);scene.add(root);
    root.rotation.order='YXZ'; // facing, then the death fall's pitch
    const mats=[];
    m.traverse(o=>{if(!o.isMesh)return;o.castShadow=o.receiveShadow=true;o.frustumCulled=false;
      const conv=s=>{const c=charMaterial(Object.assign(s.clone(),{shininess:0}),{rough:.5,envI:.7});c.map=null;c.color.setHex(F.color||0x2b2624);if(F.aura)c.emissive.setHex(F.aura);c.needsUpdate=true;mats.push(c);return c;};
      o.material=Array.isArray(o.material)?o.material.map(conv):conv(o.material);});
    const mixer=new THREE.AnimationMixer(m),A={
      walk:mixer.clipAction(clips.walk),run:mixer.clipAction(clips.run),idle:mixer.clipAction(clips.idle),atk:mixer.clipAction(atkClip)};
    if(F.skills&&leapClip)A.leap=mixer.clipAction(leapClip);
    for(const a of Object.values(A)){a.play();a.setEffectiveWeight(0);}
    let head,hand,spine;m.traverse(o=>{if(o.isBone){if(/Head$/.test(o.name))head=o;if(/RightHand$/.test(o.name))hand=o;if(/Spine1$/.test(o.name))spine=o;}});
    if(!F.oni&&!F.body)addHat(head,0x2a231b,0x0f0c0a);
    const katana=attachKatana(hand);
    // hat + katana get their own material copies (they may be shared with the player's), so
    // they fade away with the body when it dies
    m.traverse(o=>{if(!o.isMesh)return;const own=s=>{if(mats.includes(s))return s;const c=charMaterial(s.clone());mats.push(c);return c;};
      o.material=Array.isArray(o.material)?o.material.map(own):own(o.material);});
    // the oni samurai: armour + mask, dressed in the rest pose with the root unscaled
    // bosses: a static model skinned onto this skeleton (samurai.js / turtle.js), dressed in the
    // rest pose with the root unscaled; dressOni (code armour) is the fallback
    let oni=null;if(F.oni||F.body&&(F.body!=='kagebo'||bodies.kagebo)){ // (Kagebōshi without his model: a black shade)
      root.scale.setScalar(1);root.updateMatrixWorld(true);
      oni=F.body==='kagebo'?dressKageboshi(m,bodies.kagebo,katana,{fake:!!F.fake}):F.body==='raijin'?dressRaijin(m):F.body==='yuki'?bodies.beast?dressCrystal(m,bodies.beast,katana):dressYuki(m,katana):F.body==='turtle'&&bodies.turtle?dressTurtle(m,bodies.turtle,katana):F.body==='kage'&&bodies.kage?dressKage(m,bodies.kage,{fake:!!F.fake}):bodies.samurai?dressSamurai(m,bodies.samurai):dressOni(m);
      mats.push(...oni.mats);if(oni.noInk)noInk.push(...oni.noInk);root.scale.setScalar(S);}
    const weapon=oni&&oni.weapon||katana;
    const eyes=[0,1].map(()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:eyeTex,color:F.eye||0xff5a2a,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}));s.scale.setScalar(.07);scene.add(s);noInk.push(s);return s;});
    const solid={x:sp.x,z:sp.z,r:F.solidR||.25,foe:true};solids.push(solid);
    const e={enemy:true,root,model:m,mixer,A,head,spine,katana:weapon,eyes,mats,solid,tracker:combat.bladeTracker(),
      death:createDeath(m),dG:new THREE.Vector3(),_kw:0,_kl:0,landed:false,melt:false,
      pos:root.position,r:F.r||.3*S,h:F.h||[.2,1.85*S],hp:F.hp,max:F.hp,barH:2.1*S,F,S,home:sp,name:F.name,
      state:'idle',st:0,at:0,cd:rnd(.3,1),face:Math.random()*7,mv:0,rb:0,phase:Math.random(),
      knock:new THREE.Vector2(),lean:0,leanV:0,leanAx:new THREE.Vector3(1,0,0),strafe:Math.random()<.5?1:-1,
      spawn:sp,hits:[],sdur:0,_lq:null,poise:0,F0:F,oni,scd:{...SCD0},jhit:false,p2:false,tele:null,dd:0,dl:0,dhit:false,lt:new THREE.Vector2(),
      chit:false,second:false,splitOn:false,splitT:0,realHits:0,pools:null,poolTele:[],eyeLag:0,
      bolts:[],dn:0,pul:0,huntT:0,inkT:0,tvx:0,tvz:0,lpx:sp.x,lpz:sp.z,cpair:null,
      pst:0,pstT:0,pstMax:F.posture||(F.skills||F.name?POSTURE.boss:F.elite?POSTURE.elite:POSTURE.shade),
      addPosture(n){if(api.follow){net.send('a',list.indexOf(this),r2(n));this.show=Math.max(this.show||0,3);return;}if(!this.alive()||this.state==='broken'||this.F0.fake)return;this.pst=Math.min(this.pstMax,this.pst+n);this.pstT=0;this.show=Math.max(this.show||0,3);if(this.pst>=this.pstMax)breakPosture(this);},
      alive(){return this.state!=='dead'&&this.state!=='spawn'&&this.state!=='hidden'&&this.state!=='split';},
      // the player parried this one's blow (main.js passive): dir = from the player toward it.
      // Rocks back; a blade hit (blade=true) from a normal shade also staggers it (knocked away)
      // and cancels the rest of its swing; bosses (tough) and skills only rock.
      parried(dir,blade){
        if(!this.alive()||this.state==='broken')return;
        this.leanAx.set(dir.z,0,-dir.x).normalize();this.leanV+=6;
        if(api.follow){net.send('p',list.indexOf(this),r2(dir.x),r2(dir.z),blade?1:0);return;}
        const busy=this.state==='leap'||this.state==='dash'||this.state==='jade'||this.state==='crescent'||this.state==='drum'||this.state==='chain'||this.state==='echo';
        if(blade&&!busy&&!this.F.tough){this.poise=1.4;this.state='stagger';this.st=0;this.sdur=.55;this.knock.set(dir.x,dir.z).multiplyScalar(2.6/this.S);}
      },
      hurt(amt,p,dir,big,att){
        const bk=net&&this.name&&!this.F0.fake?net.bossK():1; // a boss is sturdier the more of you there are
        if(api.follow){ // the leader decides; the bar moves at once, the next snapshot corrects it
          net.send('h',list.indexOf(this),r2(amt),big?1:0,r2(dir.x),r2(dir.z),att&&att.auto?1:0,r2(att&&att.pst||pstMul));
          this.leanAx.set(dir.z,0,-dir.x).normalize();this.leanV+=big?7:4;this.hp=Math.max(1,this.hp-amt*bk);return;}
        amt=Math.round(amt*bk);
        const who=att&&att.by||player;
        if(this.state==='broken'){if(att&&att.auto)return;deathblow(this,dir,att);return;} // 体幹 broken: this blow ends it
        this.hp=Math.max(this.F.tutor?1:0,this.hp-amt); // 手習い: the practice shade only falls to a deathblow
        // provoked: a hit tells it where you are, from any distance (shuriken from afar, or while
        // it was busy with a clone): it locks onto the player for PROVOKE s and comes for you
        if(who.alive()){this.provoked=PROVOKE;this.prBy=this.tg=who;this.tgT=PROVOKE;
          if(this.state==='idle'){this.state='chase';this.st=0;}}
        this.leanAx.set(dir.z,0,-dir.x).normalize();this.leanV+=big?7:4; // rock back, away from the blade
        if(this.hp<=0){die(this,dir);return;}
        this.addPosture(amt*(big?POSTURE.big:POSTURE.hit)*(att&&att.pst||pstMul));if(this.state==='broken')return;
        // poise: after a stagger, normal hits can't stagger again for a moment (no stun-lock)
        // phase 2: below half health the oni awakens (faster, shorter cooldowns, bigger waves)
        if(this.F.skills&&!this.p2&&this.hp<=this.max*this.F.skills.phase2)awaken(this);
        if(this.splitOn&&++this.realHits>=SPLIT_BREAK)dismissFakes(this); // found the real one: the copies melt
        const F=this.F,busy=this.state==='leap'||this.state==='dash'||this.state==='jade'||this.state==='crescent'||this.state==='drum'||this.state==='chain'||this.state==='echo'; // skills have full hyper armour
        const stag=!busy&&(F.tough?big&&this.poise<=0:big||(this.poise<=0&&(this.state!=='attack'||this.at<F.atk.armor)));
        if(stag){
          this.poise=F.tough?3:1.4;this.state='stagger';this.st=0;this.sdur=big?.65:.32;this.knock.set(dir.x,dir.z).multiplyScalar((big?4.5:1.6)/this.S);
        }
      },
    };
    if(oni&&oni.undo){const u=e.death.undo;e.death.undo=()=>{oni.undo();u();};} // his crouch comes off with the death pose, before the mixer runs
    place(e,sp);combat.addTarget(e);if(F.elite){e.bar.classList.add('elite');e.bar.dataset.n=F.elite.k+' '+F.elite.name;}list.push(e);return e;
  }
  // solid look (fakes stay translucent)
  function solidMats(e){const fk=!!e.F0.fake;for(const mt of e.mats){mt.opacity=fk?.85:1;mt.transparent=fk;mt.needsUpdate=true;}}
  function place(e,sp){
    e.pos.set(sp.x,groundH(sp.x,sp.z),sp.z);e.solid.x=sp.x;e.solid.z=sp.z;e.solid.r=e.F0?.solidR||sp.kind?.solidR||.25;
    e.face=Math.atan2(player.pos.x-sp.x,player.pos.z-sp.z);e.hp=e.max;e.state='idle';e.st=0;e.knock.set(0,0);e.provoked=0;e.flash=0;e.tg=null;e.tgT=0;e.lean=e.leanV=0;
    e.root.visible=true;e.root.position.y=groundH(sp.x,sp.z);e.root.rotation.x=0;e.death.undo();
    solidMats(e);
    e.F=e.F0;e.p2=false;Object.assign(e.scd,SCD0);endTele(e);if(e.oni){e.oni.mask.emissive.setHex(e.oni.glow0||0);e.oni.charge&&e.oni.charge(0,false);}
    e.splitOn=false;e.realHits=0;e.eyeLag=0;e.second=false;endPools(e);
    clearBolts(e);e.pul=0;e.huntT=0;e.pst=0;e.pstT=0;e.tvx=e.tvz=0;e.lpx=e.pos.x;e.lpz=e.pos.z;e.trail=[];if(e.cpair){bossFx&&bossFx.posts&&bossFx.posts(e.cpair,0);e.cpair=null;}if(e.oni&&e.oni.pulse)e.oni.pulse(0);
    if(e.F0.fake){e.state='hidden';e.root.visible=false;e.solid.r=0;} // Shadow Split copies wait unseen
  }
  // ---- Shadow Split (Kage-Shogun): the boss sinks into ink, pools open round the target, and he
  // rises from one while copies rise from the others (only his eyes burn red; theirs are purple).
  // The copies are this list's `fake` foes (hidden until used). Ends after `life` s, or once the
  // real one has been hit SPLIT_BREAK times, or when he dies: the copies burst into ink.
  const SPLIT_SINK=.8,SPLIT_BREAK=2;
  let FK=null;const fakes=()=>FK||(FK=list.filter(o=>o.F0.fake)); // built once all spawns exist
  function endPools(e){for(const t of e.poolTele)t.end();e.poolTele.length=0;}
  function dismissFakes(e){e.splitOn=false;for(const f of fakes())if(f.state!=='hidden')die(f,_up);}
  function startSplit(e,K){
    const T=e.tg||player,n=Math.min(fakes().length+1,K.count+(e.p2?1:0)),a0=Math.random()*6.28,pools=[];
    for(let i=0;i<n;i++){let p=null;
      for(const r of[6,4.5,3]){const a=a0+i/n*6.28,x=T.pos.x+Math.sin(a)*r,z=T.pos.z+Math.cos(a)*r;if(ok(x,z)){p={x,z};break;}}
      pools.push(p||{x:e.pos.x+Math.sin(a0+i)*1.5,z:e.pos.z+Math.cos(a0+i)*1.5});}
    e.pools=pools;e.state='split';e.st=0;e.solid.r=0; // no blocker while he is under the ink
    for(const p of pools)e.poolTele.push(bossFx?bossFx.circle(p.x,p.z,1.6,SPLIT_SINK,[.43,.31,.66]):{end(){}});
  }
  function riseSplit(e,K){
    endPools(e);const pools=e.pools,real=Math.random()*pools.length|0,T=e.tg||player;
    const up=(o,p)=>{o.pos.set(p.x,groundH(p.x,p.z)-1.9*o.S,p.z); // start under the floor: no one-frame pop before the spawn case runs
      o.solid.x=p.x;o.solid.z=p.z;o.face=Math.atan2(T.pos.x-p.x,T.pos.z-p.z);
      o.root.visible=true;o.state='spawn';o.st=0;o.knock.set(0,0);};
    up(e,pools[real]);e.eyeLag=.15;e.solid.r=e.F0.solidR||.25;
    let j=0;for(const f of fakes()){if(f.state!=='hidden')continue;let i=j++;if(i>=real)i++;if(i>=pools.length)break;
      f.hp=f.max;f.F=f.F0;f.tg=T;f.provoked=0;f.cd=rnd(.6,1.4);f.solid.r=f.F0.solidR||.25;f.death.undo();f.root.rotation.x=0;up(f,pools[i]);}
    e.splitOn=true;e.splitT=K.life;e.realHits=0;e.scd.split=K.cd*(e.p2?.6:1);
  }
  function awaken(e){
    e.p2=true;const F=e.F0;
    e.F={...F,walk:F.walk*1.15,run:F.run*1.15,atk:{...F.atk,rate:F.atk.rate*1.25}};
    if(e.oni)e.oni.mask.emissive.setHex(e.oni.glow1||0x6a0d06);
    bossFx&&bossFx.awaken(e);
  }
  function endTele(e){if(e.tele){e.tele.end();e.tele=null;}}
  // ---- lightning (Raijin): a bolt lands `t` s after its circle opened; it strikes the player and
  // decoys inside r. Queued per boss, they keep falling after he moves on (not after he dies).
  const segDist=(px,pz,ax,az,bx,bz)=>{const vx=bx-ax,vz=bz-az,l2=vx*vx+vz*vz,u=l2>0?Math.max(0,Math.min(1,((px-ax)*vx+(pz-az)*vz)/l2)):0;return Math.hypot(px-ax-vx*u,pz-az-vz*u);};
  function queueBolt(e,x,z,r,delay,dmg,col,fx){e.bolts.push({x,z,r,t:delay,dmg,fx,tele:bossFx?bossFx.circle(x,z,r,delay,col):null});}
  function updateBolts(e,dt){
    for(let i=e.bolts.length-1;i>=0;i--){const b=e.bolts[i];if((b.t-=dt)>0)continue;e.bolts.splice(i,1);b.tele&&b.tele.end();
      if(b.fx==='ink'){bossFx&&bossFx.inkStep&&bossFx.inkStep(b.x,b.z,b.r);snd('splat',{at:{x:b.x,y:e.pos.y,z:b.z},pitch:.8,vol:.8});} // Kagebōshi: your footsteps
      else if(b.fx==='ice'){bossFx&&bossFx.ice&&bossFx.ice(b.x,b.z,b.r,e);snd('clang',{at:{x:b.x,y:e.pos.y,z:b.z},pitch:1.6,vol:.7});} // the Crystal Beast: ice spears
      else bossFx&&bossFx.bolt&&bossFx.bolt(b.x,b.z,e);
      for(const t of[player,...others()]){if(!t.alive())continue;
        if(Math.hypot(t.pos.x-b.x,t.pos.z-b.z)<b.r+.15)t.hurt(Math.round(rnd(b.dmg[0],b.dmg[1])),new THREE.Vector3(t.pos.x,t.pos.y+1.1,t.pos.z),null,e);}}
  }
  function clearBolts(e){for(const b of e.bolts)b.tele&&b.tele.end();e.bolts.length=0;}
  // the 墨 elite's ink pools (pooled discs; standing in one hurts its target every .6 s)
  const inkPools=[];let inkMat=null;const inkGeo=new THREE.CircleGeometry(1,28).rotateX(-Math.PI/2);
  function dropInk(e){const K=e.F.ink;
    if(!inkMat)inkMat=new THREE.MeshBasicMaterial({map:inkPoolTexture(),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    let p=inkPools.find(o=>o.t<0);
    if(!p){const m=new THREE.Mesh(inkGeo,inkMat.clone());m.renderOrder=1;scene.add(m);noInk.push(m);p={m,t:-1};inkPools.push(p);}
    Object.assign(p,{t:0,x:e.pos.x,z:e.pos.z,r:K.r,life:K.life,dmg:K.dmg,tick:0});
    // its own source, not the elite: a puddle must not trigger Iai / Kawarimi / parry (main.js checks src.pool)
    p.src=p.src||{pos:new THREE.Vector3(),r:0,face:0,pool:true,alive:()=>false,parried(){}};p.src.pos.set(p.x,e.pos.y,p.z);
    p.m.visible=true;p.m.position.set(e.pos.x,groundH(e.pos.x,e.pos.z)+.035,e.pos.z);p.m.scale.setScalar(.01);p.m.rotation.y=Math.random()*7;}
  function updateInk(dt){
    let Ts=null;
    for(const p of inkPools){if(p.t<0)continue;p.t+=dt;
      if(p.t>=p.life){p.t=-1;p.m.visible=false;continue;}
      const f=Math.min(1,(p.life-p.t)/.8);p.m.scale.setScalar(p.r*Math.min(1,p.t/.25));p.m.material.opacity=.9*f;
      if((p.tick-=dt)>0||f<.4)continue;
      for(const T of (Ts=Ts||[player,...decoys()])){if(!T.alive()||Math.hypot(T.pos.x-p.x,T.pos.z-p.z)>p.r*.85)continue;
        const d=new THREE.Vector3(T.pos.x-p.x,0,T.pos.z-p.z);if(d.lengthSq()<1e-4)d.set(0,0,1);d.normalize();
        T.hurt(p.dmg,T.pos.clone().setY(T.pos.y+.4),d,p.src);p.tick=.6;}}}
  function clearInk(){for(const p of inkPools){p.t=-1;p.m.visible=false;}}
  // Boss: pick a skill when it's ready and the range fits (leap: mid-long, dash: mid).
  function startSkill(e,dist){
    const K=e.F.skills,canLeap=K.leap&&e.A.leap&&e.scd.leap<=0&&dist>=K.leap.min&&dist<=K.leap.max,canDash=K.dash&&e.scd.dash<=0&&dist>=K.dash.min&&dist<=K.dash.max;
    const canJade=K.jade&&e.scd.jade<=0&&dist<=K.jade.max;
    const canCres=K.crescent&&e.scd.crescent<=0&&dist<=K.crescent.max;
    const canSplit=K.split&&e.scd.split<=0&&(!K.split.p2||e.p2)&&dist<=(K.split.max||9)&&!e.splitOn&&fakes().some(f=>f.state==='hidden');
    let ePts=null; // 影踏み: the footsteps of your last span s, at least `gap` apart (needs a walked path: 3+ steps)
    if(K.echo&&e.scd.echo<=0&&dist<=K.echo.max&&e.trail&&e.trail.length>8){const E=K.echo,span=e.p2?E.span2:E.span,now=e.life;ePts=[];
      for(let i=e.trail.length-1;i>=0;i--){const s=e.trail[i];if(now-s.t>span)break;const q=ePts[ePts.length-1];if(!q||Math.hypot(s.x-q.x,s.z-q.z)>=E.gap)ePts.push(s);}
      ePts.reverse();if(ePts.length>E.n)ePts.splice(0,ePts.length-E.n);if(ePts.length<3)ePts=null;}
    const canEcho=!!ePts;
    const canDrum=K.drum&&e.scd.drum<=0&&dist<=K.drum.max;let canChain=K.chain&&e.scd.chain<=0&&dist<=K.chain.max,cBest=null;
    if(canChain){const P0=(e.tg||player).pos,ps=K.chain.posts;let bd=Infinity; // only if some lane runs close to the target (else a sure whiff)
      for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){const d=segDist(P0.x,P0.z,ps[i][0],ps[i][1],ps[j][0],ps[j][1]);if(d<bd){bd=d;cBest=[i,j];}}
      canChain=bd<K.chain.w*1.5;}
    if(!canLeap&&!canDash&&!canJade&&!canCres&&!canSplit&&!canDrum&&!canChain&&!canEcho)return false;
    const P=(e.tg||player).pos,col=e.F.tint;
    if(canSplit){startSplit(e,K.split);bossFx&&bossFx.skill&&bossFx.skill(e,'split');return true;}
    if(canEcho&&(!(canCres||canDash)||Math.random()<.5)){ // 影踏み Shadow Step: the path you walked lights up, oldest first, and erupts in order
      const E=K.echo,pts=ePts;
      pts.forEach((s,i)=>queueBolt(e,s.x,s.z,E.r,E.delay+i*E.step,E.dmg,e.F.tint,'ink'));
      e.state='echo';e.st=0;e.at=.3;e.eEnd=.6+pts.length*E.step*.5;bossFx&&bossFx.skill&&bossFx.skill(e,'echo');snd('roar',{at:e.pos,pitch:.6,vol:.8});return true;}
    if(canChain&&(!canDrum||Math.random()<.45)){ // Thunder Chain: the two posts whose line runs nearest you
      const C=K.chain,ps=C.posts,[i,j]=cBest,a=ps[i],b=ps[j];e.cpair=cBest;e.state='chain';e.st=0;e.at=0;e.chit=false;
      e.cwind=e.p2?C.wind2:C.wind; // latched: awakening mid-wind-up must not fire before the lane is full
      e.tele=bossFx?bossFx.line(a[0],a[1],Math.atan2(b[0]-a[0],b[1]-a[1]),Math.hypot(b[0]-a[0],b[1]-a[1]),C.w,e.cwind,col):null;
      bossFx&&bossFx.skill&&bossFx.skill(e,'chain');return true;}
    if(canDrum&&((!canLeap&&!canCres&&!canDash)||Math.random()<(canLeap?.65:.4))){e.state='drum';e.st=0;e.at=.3;e.dn=0;e.dN=e.p2?K.drum.beats2:K.drum.beats;e.dB=e.p2?K.drum.beat2:K.drum.beat;bossFx&&bossFx.skill&&bossFx.skill(e,'drum');return true;}
    if(canCres&&(!canDash||dist<K.crescent.max*.8||Math.random()<.5)){ // Crescent Cut: a silver-purple fan fills in front of him
      const C=K.crescent;e.state='crescent';e.st=0;e.at=0;e.chit=false;e.second=false;
      e.carc=(e.p2?C.arc2:C.arc)*Math.PI/180;e.cwind=C.wind*(e.p2?.85:1); // latched: an awakening mid-wind-up must not change the fan shown
      e.tele=bossFx?bossFx.cone(e.pos.x,e.pos.z,e.face,C.r,e.carc,e.cwind,col):null;
    }else if(canJade&&(!canDash||dist<K.jade.max*.75||Math.random()<.5)){ // Jade Tide: plant the staff, a green circle fills round him
      e.state='jade';e.st=0;e.at=0;e.jhit=false;
      e.tele=bossFx?bossFx.circle(e.pos.x,e.pos.z,K.jade.r,K.jade.wind*(e.p2?.8:1)+.2,col):null;
    }else if(canLeap&&(!canDash||Math.random()<.55)){
      e.state='leap';e.st=0;e.at=K.leap.from;e.lt.set(P.x,P.z);
      e.tele=bossFx?bossFx.circle(P.x,P.z,K.leap.hitR,(K.leap.impact-K.leap.from)/(K.leap.rate*(e.p2?1.15:1)),col):null;
    }else{
      e.state='dash';e.st=0;e.at=0;e.dd=0;e.dhit=false;e.dl=Math.min(K.dash.max,dist+2.5);
      e.tele=bossFx?bossFx.line(e.pos.x,e.pos.z,e.face,e.dl,K.dash.w*2,K.dash.wind*(e.p2?.8:1),col):null;
    }
    bossFx&&bossFx.skill&&bossFx.skill(e,e.state);
    snd(e.state==='chain'||e.state==='jade'?'charge':e.state==='drum'?'roar':'whoosh',{at:e.pos,pitch:.7,k:1.4,dur:1.4});
    return true;
  }
  // 体幹 broken: drops to one knee (the death 'kneel' pose, held), skills and telegraphs end
  function breakPosture(e){
    const K=e.F.skills;if(K&&K[e.state]&&K[e.state].cd&&e.scd[e.state]!==undefined)e.scd[e.state]=K[e.state].cd*(e.p2?.6:1); // a broken skill still spends its cooldown
    e.oni&&e.oni.charge&&e.oni.charge(0,e.p2);
    endTele(e);if(e.cpair){bossFx&&bossFx.posts&&bossFx.posts(e.cpair,0);e.cpair=null;}
    e.state='broken';e.st=0;e.dG.copy(e.pos);e.death.start('kneel');e.flash=.6;
    sfx.play('gong',{at:e.pos,pitch:1.6,vol:.8});
    const c=e.pos.clone();c.y+=1.4*e.S;combat.number(c,'崩','parry');}
  function endBroken(e,toState='recover'){if(e._lq){e.spine.quaternion.copy(e._lq);e._lq=null;}e.death.undo(); // LIFO: the lean was saved over the kneel
   e.root.rotation.x=0;e.pos.y=groundH(e.pos.x,e.pos.z);
    e.state=toState;e.st=0;e.cd=Math.max(e.cd,.6);}
  function deathblow(e,dir,att){
    const boss=!!e.name,dmg=boss?Math.round(e.max*POSTURE.bossCut):e.hp;
    e.hp=Math.max(0,e.hp-dmg);e.pst=0;const killed=e.hp<=0;
    if(att&&att.by)net.send('d',list.indexOf(e),killed?1:0,dmg,att.by.id);else onDeathblow&&onDeathblow(e,killed,dmg); // a friend's 斬 plays on their screen
    if(killed){if(e._lq){e.spine.quaternion.copy(e._lq);e._lq=null;}e.death.undo();e.root.rotation.x=0;die(e,dir);return;}
    endBroken(e);e.leanAx.set(dir.z,0,-dir.x).normalize();e.leanV+=9;
    if(e.F.skills&&!e.p2&&e.hp<=e.max*e.F.skills.phase2)awaken(e);}
  function die(e,dir){
    sfx.play(e.name&&!e.F0.fake?'death':'splat',{at:e.pos});
    if(e.F0.fake){ // a Shadow Split copy: bursts into purple-black ink at once, gone until the next split
      endTele(e);e.state='hidden';e.st=0;e.solid.r=0;e.root.visible=false;
      const c=e.pos.clone();c.y+=1.1*e.S;combat.splatter(c,dir||_up,26,1.5);combat.splash(e.pos.x,e.pos.z,1.6,8);return;}
    if(e.splitOn)dismissFakes(e);endPools(e);clearBolts(e);if(e.cpair){bossFx&&bossFx.posts&&bossFx.posts(e.cpair,0);e.cpair=null;}
    e.state='dead';e.st=0;e.solid.r=0;endTele(e);
    // death animation: the Oni sinks to a knee; shades pitch forward or reel back and fall
    e.knock.set(0,0);e.lean=e.leanV=0;if(e._lq){e.spine.quaternion.copy(e._lq);e._lq=null;}
    e.dG.copy(e.pos);e.landed=e.melt=false;
    e.death.start(e.F.oni||e.F.body?'kneel':Math.random()<.5?'fwd':'back');
    const c=e.pos.clone();c.y+=1.1;
    combat.splatter(c,dir,34,1.6);combat.splash(e.pos.x,e.pos.z,2.2,9);combat.splash(e.pos.x+dir.x*.8,e.pos.z+dir.z*.8,1.3,9);
    for(const mt of e.mats){mt.transparent=true;mt.needsUpdate=true;}
  }

  // Move with walkable-area sliding and circular blockers (other foes, rocks, dummies, player).
  function move(e,dx,dz){
    let x=e.pos.x+dx,z=e.pos.z+dz;
    if(!ok(x,z)){if(ok(x,e.pos.z))z=e.pos.z;else if(ok(e.pos.x,z))x=e.pos.x;else{x=e.pos.x;z=e.pos.z;}}
    for(const o of solids){if(o===e.solid||!o.r)continue;const ax=x-o.x,az=z-o.z,d=Math.hypot(ax,az),m=o.r+.35;if(d<m&&d>0){x=o.x+ax/d*m;z=o.z+az/d*m;}}
    if(player.alive()){const ax=x-player.pos.x,az=z-player.pos.z,d=Math.hypot(ax,az),m=e.F.near||.75;if(d<m&&d>0){x=player.pos.x+ax/d*m;z=player.pos.z+az/d*m;}}
    if(net)for(const o of net.players()){if(!o.alive())continue;const ax=x-o.pos.x,az=z-o.pos.z,d=Math.hypot(ax,az),m=e.F.near||.75;if(d<m&&d>0){x=o.pos.x+ax/d*m;z=o.pos.z+az/d*m;}}
    e.pos.x=x;e.pos.z=z;e.solid.x=x;e.solid.z=z;
  }

  const _q=new THREE.Quaternion(),_pq=new THREE.Quaternion(),_wq=new THREE.Quaternion(),_v=new THREE.Vector3(),_hp=new THREE.Vector3(),_up=new THREE.Vector3(0,1,0);
  function update(e,dt,rdt=dt){ // rdt: real time (dt is slowed inside a Kekkai)
    const free=e.state==='idle'||e.state==='chase'||e.state==='recover'||e.state==='stagger';
    if(free&&((e.tgT=(e.tgT||0)-dt)<=0||!e.tg||!e.tg.alive())){e.tgT=RETARGET;e.tg=pickTarget(e);}
    const T=e.tg||(e.tg=player); // a decoy gone mid-swing: pAlive is false, the swing just whiffs
    const P=T.pos,dx=P.x-e.pos.x,dz=P.z-e.pos.z,dist=Math.hypot(dx,dz),pAlive=T.alive();
    const FOE=e.F;e.st+=dt;e.cd-=dt;e.poise-=dt;let kl=0;
    if(e.pst>0&&e.state!=='broken'&&(e.pstT+=dt)>POSTURE.regenDelay)e.pst=Math.max(0,e.pst-POSTURE.regen*(e.hp<e.max*.5?.5:1)*dt); // posture drains when calm (slower when hurt)
    const prov=(e.provoked=Math.max(0,(e.provoked||0)-dt))>0&&T===e.prBy; // hit by you (or a friend) lately
    if(FOE.skills){for(const k in e.scd)e.scd[k]-=dt;
      if(e.splitOn&&(e.splitT-=dt)<=0)dismissFakes(e); // the copies don't last
      if(e.bolts.length)updateBolts(e,rdt);
      if(e.oni&&e.oni.pulse&&e.pul>0){e.pul=Math.max(0,e.pul-dt*3.5);e.oni.pulse(e.pul);}
      // the target's velocity (smoothed): Drum Thunder opens its later circles where you're heading
      if(Math.hypot(P.x-e.lpx,P.z-e.lpz)>2.5){e.tvx=e.tvz=0;} // a teleport (Kawarimi, Iai, a retarget) is not a run
      else if(rdt>0){e.tvx+=((P.x-e.lpx)/rdt-e.tvx)*Math.min(1,rdt*6);e.tvz+=((P.z-e.lpz)/rdt-e.tvz)*Math.min(1,rdt*6);
        const vm=Math.hypot(e.tvx,e.tvz);if(vm>9){e.tvx*=9/vm;e.tvz*=9/vm;}} // capped
      e.lpx=P.x;e.lpz=P.z;
      // the target's path (Kagebōshi's 影踏み Shadow Step): a sample every .12 s, the last 6 s
      if(FOE.skills.echo&&e.trTg!==T){e.trTg=T;if(e.trail)e.trail.length=0;} // a new target: its own footsteps only
      if(FOE.skills.echo&&pAlive&&(e.trT=(e.trT||0)-dt)<=0){e.trT=.12;(e.trail||(e.trail=[])).push({x:P.x,z:P.z,t:e.life||0});if(e.trail.length>50)e.trail.shift();}
      e.life=(e.life||0)+dt;
      // phase 2 (Raijin): the storm hunts you, a small white circle under your feet every few seconds
      const H=FOE.skills.hunt;
      if(H&&e.p2&&pAlive&&e.state!=='idle'&&e.state!=='dead'&&e.state!=='broken'&&Math.hypot(P.x-e.pos.x,P.z-e.pos.z)<FOE.leash&&(e.huntT-=dt)<=0){e.huntT=H.every;queueBolt(e,P.x,P.z,H.r,H.delay,H.dmg,H.ice||H.ink?e.F.tint:[.9,.92,1],H.ice?'ice':H.ink?'ink':null);}}
    let speed=0,want=null,turn=6,sx=0,sz=0,kw=0;
    switch(e.state){
      case 'idle':{
        if(pAlive&&(prov||dist<FOE.aggro&&Math.abs(P.y-e.pos.y)<3)){e.state='chase';e.st=0;break;}
        const hx=e.spawn.x-e.pos.x,hz=e.spawn.z-e.pos.z;
        if(e.cine){kw=e.cine.kw;e.at=e.cine.at;} // a cutscene shows the boss off (src/cutscene.js)
        else if(Math.hypot(hx,hz)>1){want=Math.atan2(hx,hz);speed=FOE.walk;}
        break;}
      case 'chase':
        if(!pAlive||(dist>FOE.leash&&!prov)){e.state='idle';e.st=0;break;}
        want=Math.atan2(dx,dz);
        if(FOE.skills&&pAlive&&e.cd<=0&&startSkill(e,dist))break;
        if(dist>FOE.reach)speed=dist>6?FOE.run:FOE.walk;
        else if(e.cd<=0&&list.filter(o=>o.state==='attack'&&!o.F0.fake).length<FOE.maxAttackers+(net?net.players().length:0)&&Math.abs(wrap(want-e.face))<.6){
          e.state='attack';e.st=0;e.at=0;e.hits=FOE.atk.hits.map(()=>false);
          {const rt=e.F.atk.rate||1;sfx.play('swish',{at:e.pos,pitch:.8,delay:.5/rt});sfx.play('swish',{at:e.pos,pitch:.9,delay:.84/rt});}
        }else{ // wait your turn: circle the player, keep a little distance
          const k=dist<1.4?-1:0;sx=(-dz*e.strafe+dx*k)/dist*1.1;sz=(dx*e.strafe+dz*k)/dist*1.1;
          if(e.st%3<dt)e.strafe=Math.random()<.5?1:-1;
        }
        break;
      case 'attack':{
        const a=FOE.atk,t0=e.at;e.at+=dt*a.rate;
        if(e.at<a.track&&pAlive){want=Math.atan2(dx,dz);turn=5;}
        const fwd=(lunge(Math.min(e.at,a.to))-lunge(t0))*e.S;move(e,Math.sin(e.face)*fwd,Math.cos(e.face)*fwd);
        a.hits.forEach((w,i)=>{
          if(e.hits[i]||e.at<w[0]||e.at>w[1]||!pAlive)return;
          if(e.tracker.test(P,FOE.wide||.38,[.15,1.85],_hp)){e.hits[i]=true;
            if(FOE.fake){combat.splash(P.x,P.z,.7,3);return;} // a copy's blade is only shadow: no harm
            T.hurt(Math.round(rnd(a.dmg[0],a.dmg[1])),_hp.clone(),e.tracker.dir.clone(),e);}
        });
        kw=Math.max(0,Math.min(1,e.at/a.in,(a.to-e.at)/a.out));
        if(e.at>=a.to){e.state='recover';e.st=0;e.cd=rnd(1.1,2.3);}
        break;}
      case 'leap':{ // Oni Leap: run-up, leap, smash onto where the player stood -> ink shockwave
        const L=FOE.skills.leap,t0=e.at;e.at+=dt*L.rate*(e.p2?1.15:1);
        if(t0<L.lock&&pAlive){e.lt.set(P.x,P.z);if(e.tele)e.tele.move(P.x,P.z);want=Math.atan2(dx,dz);turn=8;}
        if(t0<L.impact){ // steer the clip's travel so the smash lands short of the target by short
          const a=Math.min(e.at,L.impact),clipLeft=leapRoot(L.impact)-leapRoot(t0),step=leapRoot(a)-leapRoot(t0);
          const tx=e.lt.x-e.pos.x,tz=e.lt.y-e.pos.z,tl=Math.hypot(tx,tz),need=Math.max(0,tl-L.short*e.S);
          if(clipLeft>1e-4&&tl>1e-3){const mvd=Math.min(need*step/clipLeft,need);move(e,tx/tl*mvd,tz/tl*mvd);}
          if(e.at>=L.impact){ // the smash
            endTele(e);const ix=e.pos.x+Math.sin(e.face)*L.short*e.S,iz=e.pos.z+Math.cos(e.face)*L.short*e.S;
            if(pAlive&&Math.hypot(P.x-ix,P.z-iz)<L.hitR)T.hurt(Math.round(rnd(L.dmg[0],L.dmg[1])),new THREE.Vector3(P.x,P.y+1.1,P.z),null,e);
            bossFx&&bossFx.slam(ix,iz,e);
          }
        }
        kl=Math.max(0,Math.min(1,(e.at-L.from)/.12,(L.to-e.at)/.3));
        if(e.at>=L.to){e.state='recover';e.st=0;e.cd=rnd(.9,1.6);e.scd.leap=L.cd*(e.p2?.6:1);}
        break;}
      case 'dash':{ // Oni Dash: a telegraphed line on the ground, then a lunge straight down it
        const D=FOE.skills.dash,wind=D.wind*(e.p2?.8:1);
        if(e.st<wind){
          if(e.st<wind*.7&&pAlive){want=Math.atan2(dx,dz);turn=9;e.dl=Math.min(D.max,dist+2.5);}
          e.at=Math.min(.5,e.st/wind*.5);kw=Math.min(1,e.st/.12);
          if(e.tele)e.tele.set(e.pos.x,e.pos.z,e.face,e.dl);
        }else if(e.dd<e.dl){
          endTele(e);const s=Math.min(D.speed*(e.p2?1.15:1)*dt,e.dl-e.dd),x0=e.pos.x,z0=e.pos.z;
          move(e,Math.sin(e.face)*s,Math.cos(e.face)*s);const got=Math.hypot(e.pos.x-x0,e.pos.z-z0);
          e.dd+=s;if(got<s*.3)e.dd=e.dl; // blocked: stop
          e.at=.6+.26*Math.min(1,e.dd/e.dl);kw=1;
          if(!e.dhit&&pAlive){ // anything along this frame's stretch of the path is cut
            const vx=e.pos.x-x0,vz=e.pos.z-z0,l2=vx*vx+vz*vz,u=l2>0?Math.max(0,Math.min(1,((P.x-x0)*vx+(P.z-z0)*vz)/l2)):0;
            if(Math.hypot(P.x-(x0+vx*u),P.z-(z0+vz*u))<D.w){e.dhit=true;
              T.hurt(Math.round(rnd(D.dmg[0],D.dmg[1])),new THREE.Vector3(P.x,P.y+1.1,P.z),null,e);}}
          if((e.st*20|0)%2===0)combat.splash(e.pos.x,e.pos.z,.8,3.5); // ink trail
        }else{
          e.at+=dt*1.2;kw=Math.max(0,Math.min(1,(1.3-e.at)/.3));
          if(e.at>=1.3){e.state='recover';e.st=0;e.cd=rnd(.8,1.4);e.scd.dash=D.cd*(e.p2?.6:1);}
        }
        break;}
      case 'jade':{ // Jade Tide: raise the staff (the orb charges green), drive it down -> the circle
        // is hit, then rings of jade spikes race outward
        const K=FOE.skills.jade,wind=K.wind*(e.p2?.8:1);
        if(e.st<wind){
          if(pAlive){want=Math.atan2(dx,dz);turn=3;}
          e.at=Math.min(.5,e.st/wind*.5);kw=Math.min(1,e.st/.15);
          e.oni&&e.oni.charge&&e.oni.charge(e.st/wind,e.p2);
        }else{
          e.at=Math.min(1.32,e.at+dt*1.2);kw=Math.max(0,Math.min(1,(1.32-e.at)/.3));
          if(!e.jhit&&e.at>=.72){e.jhit=true;endTele(e);
            if(pAlive&&dist<K.r+.3)T.hurt(Math.round(rnd(K.dmg[0],K.dmg[1])),new THREE.Vector3(P.x,P.y+1.1,P.z),null,e);
            const ix=e.pos.x+Math.sin(e.face)*.8*e.S,iz=e.pos.z+Math.cos(e.face)*.8*e.S;
            bossFx&&bossFx.jade(ix,iz,e);}
          if(e.jhit)e.oni&&e.oni.charge&&e.oni.charge(Math.max(0,1-(e.at-.72)/.5),e.p2);
          if(e.at>=1.32){e.state='recover';e.st=0;e.cd=rnd(1,1.6);e.scd.jade=K.cd*(e.p2?.6:1);}
        }
        break;}
      case 'crescent':{ // Crescent Cut: wind-up while the fan fills (aim locks at 70%), then one wide
        // cut across it: hit inside r and the arc. Phase 2: a wider fan and a second cut sweeping back.
        const C=FOE.skills.crescent,wind=e.second?C.gap:e.cwind,arc=e.carc;
        if(e.st<wind){
          if(e.st<wind*.7&&pAlive){want=Math.atan2(dx,dz);turn=9;}
          e.at=e.second?e.at+(.5-e.at)*Math.min(1,dt*12):Math.min(.5,e.st/wind*.5); // the return cut eases back to the wind-up
          kw=Math.min(1,e.st/.12+(e.second?1:0));
          if(e.tele)e.tele.aim(e.pos.x,e.pos.z,e.face);
        }else{
          if(!e.chit){e.chit=true;endTele(e);e.at=Math.max(e.at,.9);
            if(pAlive&&dist<C.r+.3&&Math.abs(wrap(Math.atan2(dx,dz)-e.face))<arc/2+.08)
              T.hurt(Math.round(rnd(C.dmg[0],C.dmg[1])),new THREE.Vector3(P.x,P.y+1.1,P.z),null,e);
            bossFx&&bossFx.crescent(e.pos.x,e.pos.z,e.face,C.r,arc,e);}
          e.at=Math.min(1.32,e.at+dt*1.4);kw=Math.max(0,Math.min(1,(1.32-e.at)/.3));
          if(e.at>=1.2&&e.p2&&!e.second){ // the return cut: a fresh fan, a short wind-up
            e.second=true;e.chit=false;e.st=0;
            e.tele=bossFx?bossFx.cone(e.pos.x,e.pos.z,e.face,C.r,arc,C.gap,e.F.tint):null;}
          else if(e.at>=1.32){e.state='recover';e.st=0;e.cd=rnd(.9,1.5);e.scd.crescent=C.cd*(e.p2?.6:1);}
        }
        break;}
      case 'split':{ // Shadow Split: sinking into the ink pool; at SPLIT_SINK he and the copies rise
        e.root.position.y=groundH(e.pos.x,e.pos.z)-2.4*Math.min(1,e.st/SPLIT_SINK)**2;
        if(e.st<.2&&(e.st*30|0)%2===0)combat.splash(e.pos.x,e.pos.z,1.4,5);
        if(e.st>=SPLIT_SINK)riseSplit(e,FOE.skills.split);
        break;}
      case 'echo':{ // 影踏み Shadow Step: it stamps; the queued footsteps do the rest (updateBolts)
        if(pAlive){want=Math.atan2(dx,dz);turn=3;}
        e.at=e.st<.3?.3+e.st:.6-.2*Math.min(1,(e.st-.3)/.3);kw=Math.max(0,Math.min(1,e.st/.15,(e.eEnd+.3-e.st)/.3));
        if(e.st<.25&&(e.st*30|0)%2===0)combat.splash(e.pos.x,e.pos.z,1.6*e.S,6);
        if(e.st>=e.eEnd+.3){e.state='recover';e.st=0;e.cd=rnd(.8,1.3);e.scd.echo=FOE.skills.echo.cd*(e.p2?.6:1);}
        break;}
      case 'drum':{ // Drum Thunder: he beats the drums on his back; each beat opens a circle round you
        // (the first on you, the later ones where you're heading); each circle's bolt lands `delay` s
        // after it opened, in the order they opened: step into a circle that has already struck
        const K=FOE.skills.drum,n=e.dN,bt=e.dB; // latched at the start
        if(pAlive){want=Math.atan2(dx,dz);turn=4;}
        while(e.dn<n&&e.st>=.25+e.dn*bt){
          const lead=e.dn?K.lead:0;let x=P.x+e.tvx*lead,z=P.z+e.tvz*lead;if(!ok(x,z)){x=P.x;z=P.z;}
          queueBolt(e,x,z,K.r,K.delay,K.dmg,e.F.tint,K.ice?'ice':null);e.dn++;e.pul=1;snd(K.ice?'chime':'drum',K.ice?{at:e.pos,pitch:1.3+e.dn*.12,vol:.8}:{at:e.pos,vol:1.2});}
        const ph=((e.st-.25)%bt)/bt; // a beat: the arm snaps down at each strike, rises between
        e.at=e.st<.25?.3+e.st*.8:.5-.18*Math.max(0,1-ph*4);
        const end=.25+n*bt+.15;kw=Math.max(0,Math.min(1,e.st/.15,(end+.3-e.st)/.3));
        if(e.st>=end+.3){e.state='recover';e.st=0;e.cd=rnd(.8,1.3);e.scd.drum=K.cd*(e.p2?.65:1);}
        break;}
      case 'chain':{ // Thunder Chain: the two posts glow while the lane between them fills; then the
        // bolt jumps post to post: anything in the lane is struck
        const C=FOE.skills.chain,wind=e.cwind,ps=C.posts,[i,j]=e.cpair;
        if(pAlive){want=Math.atan2(dx,dz);turn=4;}
        e.at=Math.min(.5,e.st/wind*.5);kw=Math.max(0,Math.min(1,e.st/.15,(wind+.6-e.st)/.3));
        bossFx&&bossFx.posts&&bossFx.posts(e.cpair,e.chit?Math.max(0,1-(e.st-wind)/.3):Math.min(1,e.st/wind));
        if(!e.chit&&e.st>=wind){e.chit=true;endTele(e);e.pul=1;
          const a=ps[i],b=ps[j];bossFx&&bossFx.chain(a[0],a[1],b[0],b[1],e);
          for(const t of[player,...others()]){if(!t.alive())continue;
            if(segDist(t.pos.x,t.pos.z,a[0],a[1],b[0],b[1])<C.w/2+.15)t.hurt(Math.round(rnd(C.dmg[0],C.dmg[1])),new THREE.Vector3(t.pos.x,t.pos.y+1.1,t.pos.z),null,e);}}
        if(e.st>=wind+.6){bossFx&&bossFx.posts&&bossFx.posts(e.cpair,0);e.cpair=null;e.state='recover';e.st=0;e.cd=rnd(.8,1.3);e.scd.chain=C.cd*(e.p2?.65:1);}
        break;}
      case 'hidden':break;
      case 'recover':
        if(pAlive){want=Math.atan2(dx,dz);if(dist<1.6)speed=-.9;}
        if(e.st>.55){e.state='chase';e.st=0;}
        break;
      case 'broken':{ // 体幹 broken: kneeling, open to a deathblow (any hit)
        kw=e._kw*=Math.exp(-8*dt);kl=e._kl*=Math.exp(-8*dt); // the swing / leap it was in eases out, no pop
        const R=e.death.root(Math.min(e.st,POSTURE.hold)),fx=Math.sin(e.face),fz=Math.cos(e.face),fwd=R.slide-R.drop*Math.sin(R.pitch);
        e.pos.set(e.dG.x+fx*fwd,groundH(e.dG.x,e.dG.z)-R.drop*Math.cos(R.pitch),e.dG.z+fz*fwd);e.root.rotation.x=R.pitch;
        if(e.st>POSTURE.dur){e.pst=e.pstMax*POSTURE.after;endBroken(e);}
        break;}
      case 'stagger':
        if(e.st>e.sdur){e.state='chase';e.st=0;e.cd=Math.max(e.cd,.4);}
        break;
      case 'dead':{
        // the fall (death.js), an ink splash where the body lands, then it melts into ink
        const D=e.death,st=D.style,R=D.root(e.st),fx=Math.sin(e.face),fz=Math.cos(e.face);
        const melt0=st==='kneel'?2.8:st==='fwd'?1.9:1.6,mdur=st==='kneel'?1.1:1.2,m=Math.min(1,Math.max(0,(e.st-melt0)/mdur));
        const fwd=R.slide-R.drop*Math.sin(R.pitch),gy=groundH(e.dG.x,e.dG.z);
        e.pos.set(e.dG.x+fx*fwd,gy-R.drop*Math.cos(R.pitch)-.35*e.S*m*m,e.dG.z+fz*fwd);
        e.root.rotation.x=R.pitch;
        kw=e._kw*=Math.exp(-8*dt);kl=e._kl*=Math.exp(-8*dt); // the last swing eases out, no pop
        if(!e.landed&&e.st>=DEATH_LAND[st]){e.landed=true;const d=st==='fwd'?.9:st==='back'?-.9:0;
          combat.splash(e.pos.x+fx*d*e.S,e.pos.z+fz*d*e.S,1.6*e.S,7);}
        if(!e.melt&&m>0){e.melt=true;const c=e.pos.clone();c.y+=.4*e.S;
          combat.splatter(c,_up,st==='kneel'?60:22,st==='kneel'?2.4:1.2);combat.splash(e.pos.x,e.pos.z,(st==='kneel'?3:2)*e.S,9);}
        for(const mt of e.mats)mt.opacity=1-m;
        // gone for good: a slain shade does not re-form
        if(m>=1)e.root.visible=false;
        break;}
      case 'spawn':{
        const s=Math.min(1,e.st/1.2);
        e.root.position.y=groundH(e.pos.x,e.pos.z)-1.9*e.S*(1-s)*(1-s);
        for(const mt of e.mats)mt.opacity=s*(e.F0.fake?.85:1);
        if(s>=1){solidMats(e);e.state='idle';e.st=0;}
        break;}
    }
    // turn, walk, strafe, knockback
    if(want!==null)e.face+=wrap(want-e.face)*Math.min(1,dt*turn);
    if(speed)move(e,Math.sin(e.face)*speed*dt,Math.cos(e.face)*speed*dt);
    if(sx||sz)move(e,sx*dt,sz*dt);
    if(e.knock.lengthSq()>1e-4){move(e,e.knock.x*dt,e.knock.y*dt);e.knock.multiplyScalar(Math.exp(-7*dt));}
    if(e.state!=='dead'&&e.state!=='spawn'&&e.state!=='split'&&e.state!=='broken')e.root.position.y+=(groundH(e.pos.x,e.pos.z)-e.root.position.y)*Math.min(1,dt*14);
    e.root.rotation.y=e.face;
    animateFoe(e,dt,Math.abs(speed)+Math.hypot(sx,sz)*.8,kw,kl);
  }
  function animateFoe(e,dt,sp,kw,kl){
    e._sp=sp;if(!e.root.visible)return;const FOE=e.F;

    // animation: same shared-stride walk/run blend as the player, plus the attack one-shot
    e.mv+=((sp>.1?1:0)-e.mv)*Math.min(1,dt*8);e.rb+=((sp>3?1:0)-e.rb)*Math.min(1,dt*6);
    if(e.F.elite&&e.state!=='idle'&&e.alive())e.show=Math.max(e.show||0,.6); // an elite shows its name while it fights
    if(e.F.ink&&e.alive()&&e.state!=='idle'&&e.mv>.4&&(e.inkT-=dt)<=0){e.inkT=e.F.ink.every;dropInk(e);}
    const wd=A(e).walk.getClip().duration,rd=A(e).run.getClip().duration;
    const ss=sp/e.S; // a bigger body strides further for the same speed
    e.phase=(e.phase+dt*e.mv*((1-e.rb)*Math.max(.5,ss/3.6)/wd+e.rb*(ss/7.5)/rd))%1;
    A(e).walk.time=e.phase*wd;A(e).run.time=e.phase*rd;A(e).atk.time=Math.min(e.at,FOE.atk.to);
    const lw=Math.max(0,1-kw-kl);if(e.state!=='dead'&&e.state!=='broken'){e._kw=kw;e._kl=kl;}
    A(e).walk.setEffectiveWeight((1-e.rb)*e.mv*lw);A(e).run.setEffectiveWeight(e.rb*e.mv*lw);
    A(e).idle.setEffectiveWeight((1-e.mv)*lw);A(e).atk.setEffectiveWeight(kw);
    if(A(e).leap){A(e).leap.time=e.state==='leap'?e.at:0;A(e).leap.setEffectiveWeight(kl);}
    // hit lean on Spine1, undone before the mixer runs (r128 skips unchanged bones)
    if(e._lq){e.spine.quaternion.copy(e._lq);e._lq=null;}
    e.death.undo();
    e.mixer.update(0);
    if(e.state==='dead'||e.state==='broken'){e.root.updateMatrixWorld(true);e.death.pose(e.state==='broken'?Math.min(e.st,POSTURE.hold):e.st,e.face);}
    if(e.oni&&e.oni.tick)e.oni.tick(dt,e,kw); // the Crystal Beast: tail, jaw, claws, breathing light
    e.leanV+=(-90*e.lean-11*e.leanV)*dt;e.lean+=e.leanV*dt;
    if(Math.abs(e.lean)>1e-3){
      e._lq=e.spine.quaternion.clone();
      e.spine.parent.getWorldQuaternion(_pq);e.spine.getWorldQuaternion(_wq);
      _q.setFromAxisAngle(e.leanAx,e.lean*.5);
      e.spine.quaternion.copy(_pq.invert().multiply(_q.multiply(_wq)));
    }
    // eyes: on the face, flaring through the wind-up (the tell)
    e.root.updateMatrixWorld(true);
    e.head.getWorldPosition(_v);
    const fx=Math.sin(e.face),fz=Math.cos(e.face);
    const flare=e.state==='attack'&&e.at>.2&&e.at<.65?1+2.2*Math.sin(Math.PI*(e.at-.2)/.45):1;
    const fl=e.flash>0?1+1.6*Math.sin(Math.min(1,e.flash/.7)*Math.PI):1; // alarm(): the eyes flare
    e.eyes.forEach((s,i)=>{const side=(i?1:-1)*(e.F.eyeSide||.034);const ef=e.F.eyeFwd||.1;if(e.oni&&e.oni.eyes)e.oni.eyes[i].getWorldPosition(s.position);else s.position.set(_v.x+(fx*ef+fz*side)*e.S,_v.y+(e.F.eyeUp||.085)*e.S,_v.z+(fz*ef-fx*side)*e.S);s.scale.setScalar(.07*flare*fl*e.S*(e.p2?1.5:1));});
    e.tracker.track(e.katana);
  }
  // ---- co-op: the leader's side ----
  function snapshot(){
    const now=performance.now();
    return{f:list.map((e,i)=>e.state==='dead'||e.state==='hidden'?null:[i,STATES.indexOf(e.state),r2(e.pos.x),r2(e.pos.y),r2(e.pos.z),r2(wrap(e.face)),r2(e.st),r2(e.at),Math.ceil(e.hp),Math.round(e.pst),r2(e._sp||0),r2(e.cine?0:e._kw),r2(e._kl),(e.p2?1:0)|(e.splitOn?2:0),e.pools?e.pools.length:0]).filter(Boolean),
      l:[...live.values()].slice(-40).map(r=>[r.id,r.kind,r.a.map(v=>typeof v==='number'?r2(v):v),r2((now-r.t)/1000),r.m?r.m.map(v=>typeof v==='number'?r2(v):v):0]),p:postsNow||0};}
  // ---- co-op: the follower's side ----
  const ghosts=new Map();let ghostPosts=null;
  const N=(x,d=0)=>Number.isFinite(x)?Math.max(-1e4,Math.min(1e4,x)):d,foeAt=i=>Number.isInteger(i)?list[i]:undefined;
  // what each effect takes: n number, e foe, s text (packets are untrusted)
  const SIG={bolt:'nne',ice:'nnne',inkStep:'nnn',chain:'nnnne',crescent:'nnnnne',slam:'nne',jade:'nne',skill:'es'};
  function clearGhosts(){for(const h of ghosts.values())h.end();ghosts.clear();if(ghostPosts){rawFx&&rawFx.posts&&rawFx.posts(ghostPosts,0);ghostPosts=null;}}
  function stopOwn(e){endTele(e);endPools(e);clearBolts(e);if(e.cpair){bossFx&&bossFx.posts&&bossFx.posts(e.cpair,0);e.cpair=null;}}
  function toState(e,s){
    const was=e.state;if(was===s)return;
    if(s==='broken'){breakPosture(e);return;}
    if(was==='broken')endBroken(e,s);
    if(was==='spawn')solidMats(e);
    if(was==='hidden'||was==='split'){e.root.visible=true;solidMats(e);} // (a lost packet may skip the rise)
    if(s==='spawn')e.eyeLag=e.F0.skills&&e.F0.skills.split?.15:0;
    if(s==='attack'){const rt=e.F.atk.rate||1;sfx.play('swish',{at:e.pos,pitch:.8,delay:.5/rt});sfx.play('swish',{at:e.pos,pitch:.9,delay:.84/rt});}
    e.state=s;e.st=0;e.solid.r=s==='split'?0:e.F0.solidR||.25;}
  function apply(sn){
    if(!sn||!Array.isArray(sn.f))return;const now=performance.now(),seen=new Set();
    for(const a of sn.f.slice(0,list.length)){
      if(!Array.isArray(a)||a.length<15)continue;const e=foeAt(a[0]),s=Number.isInteger(a[1])&&STATES[a[1]];if(!e||!s||e.state==='dead')continue;seen.add(e);
      const n=e.net,x=N(a[2],e.pos.x),y=N(a[3],e.pos.y),z=N(a[4],e.pos.z),st=N(a[6]),at=N(a[7]),same=n&&n.s===s&&st>n.st,ds=same?Math.max(.03,st-n.st):1;
      const fresh=!n||e.state==='hidden'||Math.hypot(x-e.pos.x,z-e.pos.z)>3.5;
      e.net={s,x,y,z,face:N(a[5]),st,at,t:now,atV:same?Math.max(0,Math.min(3,(at-n.at)/ds)):0,sp:Math.max(0,Math.min(20,N(a[10]))),kw:Math.max(0,Math.min(1,N(a[11]))),kl:Math.max(0,Math.min(1,N(a[12]))),
        vx:0,vz:0};
      if(n&&!fresh){const d=Math.max(.04,(now-n.t)/1000),m=Math.min(1,20/Math.max(.01,Math.hypot(x-n.x,z-n.z)/d));e.net.vx=(x-n.x)/d*m;e.net.vz=(z-n.z)/d*m;}
      toState(e,s);if(fresh){e.pos.set(x,y,z);e.face=e.net.face;}
      e.st=st;e.at=at;e.hp=Math.max(1,Math.min(e.max,N(a[8],e.hp)));e.pst=Math.max(0,Math.min(e.pstMax,N(a[9])));
      const fl=N(a[13]);if((fl&1)&&!e.p2&&e.F.skills)awaken(e);else if(!(fl&1)&&e.p2){e.p2=false;e.F=e.F0;if(e.oni)e.oni.mask.emissive.setHex(e.oni.glow0||0);} // the leader's foes were reset
      e.splitOn=!!(fl&2);const np=Math.max(0,Math.min(8,N(a[14])|0));if(np&&(!e.pools||e.pools.length!==np))e.pools=new Array(np).fill(null);
    }
    for(const e of list)if(e.F0.fake&&e.state!=='hidden'&&!seen.has(e))die(e,_up); // a copy burst
    if(!rawFx)return;
    const on=new Set();
    if(Array.isArray(sn.l))for(const r of sn.l.slice(0,40)){
      if(!Array.isArray(r)||!['circle','line','cone'].includes(r[1])||!Array.isArray(r[2]))continue;on.add(r[0]);
      let h=ghosts.get(r[0]);
      if(!h){const a=r[2].slice(0,7),di=r[1]==='circle'?3:5;for(let i=0;i<=di;i++)a[i]=N(a[i]);a[di]=Math.max(.05,a[di]-N(r[3]));if(!Array.isArray(a[di+1])||a[di+1].length<3)a.length=di+1;h=rawFx[r[1]](...a);ghosts.set(r[0],h);}
      const m=r[4];if(Array.isArray(m)&&['move','set','aim'].includes(m[0])&&h[m[0]])h[m[0]](...m.slice(1,5).map(v=>N(v)));}
    for(const [id,h] of ghosts)if(!on.has(id)){h.end();ghosts.delete(id);}
    const ps=list.map(e=>e.F0.skills&&e.F0.skills.chain).find(Boolean);
    if(ps&&rawFx.posts){const p=Array.isArray(sn.p)&&ps.posts[sn.p[0]]&&ps.posts[sn.p[1]]?sn.p:null;
      if(ghostPosts&&!p)rawFx.posts(ghostPosts,0);ghostPosts=p&&[p[0],p[1]];if(p)rawFx.posts(ghostPosts,Math.max(0,Math.min(1,N(p[2]))));}
  }
  // an effect or a sound of the leader's, replayed here (its ground waves hurt only the local player)
  function event(m){
    if(m[0]==='x'&&rawFx&&FXN.includes(m[1])&&rawFx[m[1]]&&Array.isArray(m[2])){let e=null;const sig=SIG[m[1]],a=[];
      for(let i=0;i<sig.length;i++){const v=m[2][i];
        if(sig[i]==='n')a.push(N(v));else if(sig[i]==='s')a.push(String(v).slice(0,12));else{e=Array.isArray(v)?foeAt(v[1]):null;if(!e)return;a.push(e);}}
      const K=e&&e.F.skills;if((m[1]==='slam'&&!(K&&K.leap))||(m[1]==='jade'&&!(K&&K.jade)))return;
      if(m[1]==='chain')e.pul=1;
      rawFx[m[1]](...a);}
    else if(m[0]==='s'&&SNDN.includes(m[1])){const e=list.find(o=>o.F0.skills);if((m[1]==='drum'||m[1]==='chime')&&e)e.pul=1;sfx.play(m[1],{at:{x:N(m[2]),y:N(m[3]),z:N(m[4])},pitch:Math.max(.3,Math.min(3,N(m[5],1))),vol:Math.max(0,Math.min(1.5,N(m[6],1))),k:1.4,dur:1.4});}}
  function follow(e,dt){
    const n=e.net;if(!n||e.state==='hidden'){if(e.state!=='hidden')animateFoe(e,dt,0,0,0);return;}
    const age=Math.min(.18,(performance.now()-n.t)/1000),k=1-Math.exp(-dt*16);
    e.st+=dt;if(e.state!=='broken')e.at+=n.atV*dt;
    e.pos.x+=(n.x+n.vx*age-e.pos.x)*k;e.pos.z+=(n.z+n.vz*age-e.pos.z)*k;e.pos.y+=(n.y-e.pos.y)*k;
    e.face+=wrap(n.face-e.face)*k;e.solid.x=e.pos.x;e.solid.z=e.pos.z;
    e.root.rotation.x=e.state==='broken'?e.death.root(Math.min(e.st,POSTURE.hold)).pitch:0;e.root.rotation.y=e.face;
    if(e.state==='spawn'){const s=Math.min(1,e.st/1.2);for(const mt of e.mats)mt.opacity=s*(e.F0.fake?.85:1);}
    if(e.oni&&e.oni.charge){const J=e.F.skills&&e.F.skills.jade,c=e.state==='jade'&&J?Math.min(1,e.st/(J.wind*(e.p2?.8:1))):0;if(c||e._chg){e._chg=c;e.oni.charge(c,e.p2);}}
    if(e.oni&&e.oni.pulse&&e.pul>0){e.pul=Math.max(0,e.pul-dt*3.5);e.oni.pulse(e.pul);}
    if((e.state==='dash'&&e.net.vx**2+e.net.vz**2>16||(e.state==='split'||e.state==='echo')&&e.st<.2)&&(e.st*30|0)%2===0)combat.splash(e.pos.x,e.pos.z,1.1,4);
    const cn=e.state==='idle'&&e.cine;if(cn)e.at=cn.at; // our own cutscene's flourish
    animateFoe(e,dt,n.sp,cn?cn.kw:n.kw,n.kl);}
  // start following (our own telegraphs end) / take the lead from where the bodies stand now
  function setFollow(on){if(api.follow===on)return;api.follow=on;
    for(const e of list){e.net=null;if(e.state==='dead')continue;stopOwn(e);
      if(!on){e.knock.set(0,0);e.tg=null;e.tgT=0;e.provoked=0;e.tvx=e.tvz=0;e.lpx=e.pos.x;e.lpz=e.pos.z;if(e.trail)e.trail.length=0;e.scd.leap=Math.max(e.scd.leap,1.5);
        if(e.splitOn)e.splitT=4;e.spawn=e.home;if(e.oni&&e.oni.charge)e.oni.charge(0,e.p2);
        if(e.state==='split'){e.root.visible=true;e.state='spawn';e.st=0;e.solid.r=e.F0.solidR||.25;}
        else if(!['idle','hidden','spawn','broken','chase'].includes(e.state)){e.state='recover';e.st=0;e.cd=.8;}}}
    clearGhosts();if(!on)for(const r of [...live.values()])live.delete(r.id);}
  const deadMask=()=>list.reduce((m,e,i)=>e.state==='dead'?m|1<<i:m,0);
  // a kill that happened elsewhere: in front of us (seen) the body falls, else it is simply gone
  function slay(i,seen){const e=list[i];if(!e||e.F0.fake||e.state==='dead')return null;
    if(e.state==='broken'){if(e._lq){e.spine.quaternion.copy(e._lq);e._lq=null;}e.death.undo();e.root.rotation.x=0;}
    e.hp=0;if(seen)die(e,new THREE.Vector3(-Math.sin(e.face),0,-Math.cos(e.face)));
    else{stopOwn(e);e.splitOn=false;e.state='dead';e.st=99;e.landed=e.melt=true;e.solid.r=0;e.root.visible=false;e.dG.copy(e.pos);for(const s of e.eyes)s.visible=false;}
    return e;}
  const A=e=>e.A;
  function setEyes(e){const dead=e.state==='dead',v=e.root.visible&&(!dead||e.st<.6);
    // a split's rise: the eyes light in the last .3 s, the real one's (red) `eyeLag` later than the copies'
    const sp=e.state==='spawn'?(e.F0.skills&&e.F0.skills.split||e.F0.fake?Math.min(1,Math.max(0,(e.st-.9-e.eyeLag)/.3)):Math.min(1,e.st/1.2)):1;
    const o=e.state==='split'?Math.max(0,1-e.st/.3):e.state==='spawn'?sp:dead?1-e.st/.6:1; // the eyes go out as it falls
    for(const s of e.eyes){s.visible=v;s.material.opacity=o;}}

  return Object.assign(api,{
    list,FOE,snapshot,apply,event,setFollow,deadMask,slay,
    spawn(n){for(let i=0;i<n;i++)make(spawns[i%spawns.length]);},
    update(dt){for(const e of list){if(e.flash>0)e.flash-=dt;if(api.follow&&e.state!=='dead'){follow(e,dt);setEyes(e);continue;}const k=slowField&&e.alive()&&!e.tele&&!(e.bolts&&e.bolts.length)?slowField(e.pos.x,e.pos.z,e):1;e.slowK=k;update(e,dt*k,dt);setEyes(e);}if(inkPools.length)updateInk(dt);},
    // wake them (the Taki-dera bell): every living foe that pred() picks is provoked by the player
    // (comes for you from any range, like being hit) and its eyes flare. Returns how many.
    alarm(pred=()=>true,dur=PROVOKE,who=player){let n=0;if(!who.alive())return 0;
      if(api.follow){net.send('b',r2(dur));return list.filter(e=>e.alive()&&pred(e)).length;}
      for(const e of list){if(!e.alive()||!pred(e))continue;n++;e.flash=.7;e.provoked=dur;e.prBy=e.tg=who;e.tgT=dur;
        if(e.state==='idle'){e.state='chase';e.st=0;}}
      return n;},
    // 百鬼夜行: a foe waits unseen (hide) until it is called up out of the ink at x,z (rise), already hunting the player
    clearInk,
    hide(e){endTele(e);clearBolts(e);e.state='hidden';e.st=0;e.solid.r=0;e.root.visible=false;},
    rise(e,x,z){place(e,{x,z});e.state='spawn';e.st=0;e.root.position.y=groundH(x,z)-1.9*e.S;
      e.provoked=30;e.prBy=e.tg=player;e.tgT=30;e.flash=.7;combat.splash(x,z,1.3*e.S,6);},
    // 手習い: the practice shades bow out (skip / end of the lessons)
    dismiss(){for(const e of list)if(e.alive())die(e,_up);},
    // back to their posts, healed. revive: the slain come back too (when the player falls);
    // otherwise (travelling between areas) they stay gone
    reset(revive=true){clearInk();if(api.follow||api.held)return; /* co-op: a friend is still fighting them */for(const e of list){if(!revive&&e.state==='dead')continue;e.spawn=e.home;place(e,e.spawn);}},
  });
}
