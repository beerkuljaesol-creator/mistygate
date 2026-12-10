// Raiden-dake (雷山), the Thunder Peak: the fifth area, through the main hall of Taki-dera (its centre
// door, sealed by a red 雷 until the Kage-Shogun falls). A storm-wrapped crag on its own floating
// rock (group at (0, Y, Z)); the player arrives at the +z end facing -z: a weathered stone torii and a
// small plaza, then a narrow stepped ridge climbing 6 m to the summit ring (the arena, r 13) where
// RAIJIN waits before his great drum. Four lightning posts (stone pillars with copper spikes) stand
// round the arena: his Thunder Chain runs between two of them (enemies.js 'chain'). Behind: the
// iwakura (sacred rock) with its shimenawa, and a hokora. Built like takidera.js (shrine.js helpers).
//   ok / groundH (world), solids, spawns, gate (back to Taki-dera), arrive, posts (world), update(dt),
//   charge(i,k): post i's spike glows (the chain wind-up)
import * as THREE from 'three';
import { builder, mergeGeos, rockGeo, blob, kasagi, makePortal, R, realMaker } from './shrine.js';

export const RAIDEN={Z:1680,Y:8};
const GATE_Z=34;                                    // the arrival torii (way back)
const PLAZA={z:30,r:6};
const PATH={l0:25.6,l1:2.6,half:1.6,n:20,rise:.3}; // the ridge: 20 steps of .3 m from l0 down to l1
const ARENA={z:-9,r:13,y:6};
const pathX=l=>2.4*Math.sin((l-2.6)*.2);
const stepH=l=>Math.min(PATH.n,Math.max(0,Math.ceil((PATH.l0-l)/((PATH.l0-PATH.l1)/PATH.n))))*PATH.rise;
const POSTS=[0,1,2,3].map(i=>{const a=Math.PI/4+i*Math.PI/2;return[Math.sin(a)*10.2,ARENA.z+Math.cos(a)*10.2];});
const DRUM={x:0,z:-19.6};
const FROST={x:-12.2,z:ARENA.z,half:1.25}; // the frost gate (氷門) on the west rim: on to the Frozen Lake

export function createRaiden({inkify,inkTex,real,lite=false}){
  const {Z,Y}=RAIDEN;
  const zone=new THREE.Group(),group=new THREE.Group();group.position.set(0,Y,Z);zone.add(group);
  const L=realMaker(inkify,inkTex,real);
  const MAT={
    cliff:L(0x4a4c52,{},{drip:1.3},['cliff',{scale:1/5,normal:1.6,rough:[.3,.55]}]),
    stone:L(0x6c6e74,{},{drip:.5,scale:1/3},['rock',{scale:1/1.2,normal:1.3,rough:[.25,.45]}]),
    wet:L(0x5a5d64,{},{drip:.2},['rock',{scale:1/1.2,normal:1.2,rough:[.15,.12]}]),
    step:L(0x75767a,{},{drip:.3},['step',{scale:1/1.4,normal:1.2,rough:[.25,.4],tint:.85}]),
    moss:L(0x3e4a3a,{},{wash:.5,drip:0,sat:.7},['moss',{scale:1/1.2,normal:1.1,rough:[.15,.6],macro:.8,tint:.8}]),
    gravel:L(0x8f8d88,{},{wash:.3,drip:0},['gravel',{scale:1/1.2,normal:1.2,rough:[.15,.5]}]),
    wood:L(0x3e3026,{},{wash:.6,drip:0,scale:1/2},['wood',{scale:1/1.4,normal:1,rough:[.35,.35]}]),
    red:L(0x8a1f18,{},{drip:0,wash:.5},['lacquer',{scale:1/.8,normal:.6,rough:[.5,.1],detail:.6,macro:.2}]),
    black:L(0x18171a,{},{drip:0,wash:.5},['lacquer',{scale:1/.8,normal:.6,rough:[.55,.1],detail:.5,macro:.2}]),
    roof:L(0x2a2b31,{},{wash:.7,drip:0,scale:1/3},['roof',{scale:1/1.6,normal:1.4,rough:[.45,.2]}]),
    rope:L(0xcfc2a0,{},{wash:.4,drip:0},['cloth',{scale:1/.6,normal:1,rough:[.2,.75]}]),
    hide:L(0xd8cbb0,{},{wash:.3,drip:0},['plaster',{scale:1/1.5,normal:.5,rough:[.3,.6]}]),
    copper:L(0x3f7a68,{rough:.4},{drip:0,wash:.3}),
    frost:L(0xa9c3d4,{},{drip:.2,wash:.4},['rock',{scale:1/1.2,normal:1,rough:[.15,.2],tint:.7}]),
    paper:new THREE.MeshBasicMaterial({color:0xf2eee2,side:THREE.DoubleSide}),
    gold:new THREE.MeshBasicMaterial({color:0xcbb47a}),
  };
  const b=builder(),solidsL=[];const solid=(x,z,r)=>solidsL.push([x,z,r]);
  const tile=(g,s)=>{const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*s,uv.getY(i)*s);return g;};
  const flat=(w,d)=>new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2);

  // ---- rocks: plaza, the ridge, the summit -------------------------------------------------
  b.add('cliff',rockGeo(PLAZA.r+1.6,2,15,16,1.1),0,0,PLAZA.z);b.add('moss',new THREE.CircleGeometry(PLAZA.r+2.1,28).rotateX(-Math.PI/2),0,-.03,PLAZA.z);
  for(let l=PATH.l0+1;l>PATH.l1-1;l-=3.2){const x=pathX(l),h=stepH(l); // the ridge: a spine of narrow crags under the steps
    b.add('cliff',rockGeo(2.6,.8,14+h,10,.7),x,h-.25,l,0,R(0,3),0);}
  b.add('cliff',rockGeo(ARENA.r+1.2,3,22,22,1.6),0,ARENA.y,ARENA.z);
  b.add('moss',new THREE.CircleGeometry(ARENA.r+1.6,32).rotateX(-Math.PI/2),0,ARENA.y-.03,ARENA.z);
  // crags round the summit: the iwakura behind, two horns either side (scenery, not walkable)
  b.add('cliff',rockGeo(4,7,14,12,1.4),-13,ARENA.y+9,ARENA.z-12);b.add('cliff',rockGeo(3,6,11,11,1.2),14,ARENA.y+6,ARENA.z-9);

  // walkable (local)
  const walk=(x,l)=>{
    if(x*x+(l-PLAZA.z)**2<PLAZA.r*PLAZA.r)return true;
    if(Math.abs(x)<1.9&&l>PLAZA.z&&l<GATE_Z+.8)return true;                        // out through the torii
    if(l<=PATH.l0+.4&&l>=PATH.l1-.6&&Math.abs(x-pathX(l))<PATH.half)return true;    // the ridge steps
    return x*x+(l-ARENA.z)**2<(ARENA.r-.4)**2;                                     // the summit
  };
  const floor=(x,l)=>{
    if(x*x+(l-ARENA.z)**2<ARENA.r*ARENA.r)return ARENA.y;
    if(l<=PATH.l0+.5&&l>=PATH.l1-.8&&Math.abs(x-pathX(l))<PATH.half+.4)return stepH(l);
    return 0;
  };

  // ---- ground: plaza flags, the steps, summit gravel ----------------------------------------
  b.add('step',tile(new THREE.CircleGeometry(PLAZA.r+.2,32).rotateX(-Math.PI/2),3),0,.02,PLAZA.z);
  {const d=(PATH.l0-PATH.l1)/PATH.n;
    for(let i=0;i<=PATH.n;i++){const l=PATH.l0-d*(i+.5),h=stepH(l),x=pathX(l),ang=Math.atan(2.4*.2*Math.cos((l-2.6)*.2));
      b.add('step',new THREE.BoxGeometry(2*PATH.half+.3,h+.6,d+.06),x,h/2-.3,l,0,ang,0);
      if(i%3===1)for(const s of[-1,1])b.add('wet',blob(R(.35,.6),.35),x+s*(PATH.half+.45),h+.05,l+R(-.3,.3),0,R(0,3),0,1,.6,1);}}
  b.add('gravel',tile(new THREE.CircleGeometry(ARENA.r,48).rotateX(-Math.PI/2),9),0,ARENA.y+.02,ARENA.z);
  // a ring of flat stones round the arena's rim
  for(let i=0;i<40;i++){const a=i/40*Math.PI*2;b.add('stone',blob(R(.5,.8),.25),Math.sin(a)*(ARENA.r-.1),ARENA.y+.05,ARENA.z+Math.cos(a)*(ARENA.r-.1),0,R(0,3),0,1,.45,1);}

  // ---- the arrival torii: weathered stone (ishi-dorii) ---------------------------------------
  {const z=GATE_Z,hw=2.3,h=5,pr=.3;
    for(const s of[-1,1]){b.add('stone',new THREE.CylinderGeometry(pr*.88,pr,h,12),s*hw,h/2,z);solid(s*hw,z,pr+.15);}
    b.add('stone',new THREE.BoxGeometry(2*hw+1,.3,.3),0,h-1,z);
    b.add('stone',kasagi(hw+1.2,.36,.55),0,h,z);
    // shimenawa slung under the kasagi, with shide
    for(let i=0;i<=12;i++){const t=i/12,x=-hw+2*hw*t,y=h-1.35-.35*Math.sin(Math.PI*t);b.add('rope',new THREE.SphereGeometry(.13,8,6),x,y,z,0,0,0,1.3,1,1);}
    for(const x of[-1.2,0,1.2])b.add('paper',new THREE.PlaneGeometry(.16,.5),x,h-1.95,z+.02);}

  // ---- stone lanterns along the ridge ------------------------------------------------------
  for(const l of[22,15,8]){const x=pathX(l),h=stepH(l),side=l===15?-1:1,lx=x+side*(PATH.half+.7);
    b.add('stone',new THREE.BoxGeometry(.7,.2,.7),lx,h+.1,l);b.add('stone',new THREE.CylinderGeometry(.13,.18,.8,6),lx,h+.6,l);
    b.add('stone',new THREE.BoxGeometry(.5,.36,.5),lx,h+1.18,l);b.add('stone',new THREE.ConeGeometry(.5,.36,6),lx,h+1.54,l);}

  // ---- the four lightning posts: stone shafts with a copper spike, shimenawa round the waist -
  for(const [x,z] of POSTS){
    b.add('stone',new THREE.BoxGeometry(.9,.4,.9),x,ARENA.y+.2,z);
    b.add('stone',new THREE.CylinderGeometry(.32,.42,4,7),x,ARENA.y+2.4,z);
    b.add('copper',new THREE.ConeGeometry(.16,1.3,6),x,ARENA.y+5.05,z);
    b.add('copper',new THREE.TorusGeometry(.36,.05,6,14),x,ARENA.y+4.2,z,Math.PI/2);
    b.add('rope',new THREE.TorusGeometry(.43,.07,6,16),x,ARENA.y+2.2,z,Math.PI/2);
    for(const a of[0,2.1,4.2])b.add('paper',new THREE.PlaneGeometry(.14,.42),x+Math.sin(a)*.47,ARENA.y+1.9,z+Math.cos(a)*.47,0,a,0);
    solid(x,z,.6);}

  // ---- Raijin's great drum on its stand (behind his post), the iwakura and the hokora ---------
  {const {x,z}=DRUM,y=ARENA.y,r=1.25;
    b.add('red',new THREE.CylinderGeometry(r,r,1.3,20).rotateX(Math.PI/2),x,y+2.05,z);
    for(const s of[-1,1])b.add('hide',new THREE.CircleGeometry(r-.04,24),x,y+2.05,z+s*.66,0,s>0?0:Math.PI,0);
    for(const s of[-1,1])b.add('gold',new THREE.TorusGeometry(r,.04,6,26),x,y+2.05,z+s*.6);
    for(const s of[-1,1]){b.add('black',new THREE.BoxGeometry(.18,2.2,.18),x+s*1.05,y+1.1,z,0,0,s*.25);b.add('black',new THREE.BoxGeometry(.18,2.2,.18),x+s*1.05,y+1.1,z,0,0,-s*.25);}
    b.add('black',new THREE.BoxGeometry(2.8,.18,.8),x,y+.09,z);
    solid(x,z,1.5);}
  {const x=-4.5,z=ARENA.z-15.5,y=ARENA.y; // the iwakura: a great rock bound by a thick shimenawa
    b.add('stone',blob(3,.3),x,y+1.6,z,0,.4,0,1,1.25,1);
    for(let i=0;i<=24;i++){const a=i/24*Math.PI*2;b.add('rope',new THREE.SphereGeometry(.22,8,6),x+Math.sin(a)*3.05,y+1.7+Math.sin(a*2)*.08,z+Math.cos(a)*3.05);}
    for(let i=0;i<6;i++){const a=-.9+i*.36;b.add('paper',new THREE.PlaneGeometry(.18,.6),x+Math.sin(a)*3.2,y+1.2,z+Math.cos(a)*3.2,0,a,0);}}
  {const x=5.5,z=ARENA.z-14.5,y=ARENA.y; // a small hokora
    b.add('stone',new THREE.BoxGeometry(1.6,.5,1.4),x,y+.25,z);b.add('wood',new THREE.BoxGeometry(1.1,.9,.9),x,y+.95,z);
    b.add('roof',new THREE.ConeGeometry(1.05,.6,4),x,y+1.7,z,0,Math.PI/4,0);}

  // ---- the frost gate: a pale stone torii on the west rim, facing the arena (+x) -----------------
  {const {x,z}=FROST,hw=1.45,h=3.6,y=ARENA.y;
    for(const s of[-1,1]){b.add('frost',new THREE.CylinderGeometry(.2,.24,h,10),x,y+h/2,z+s*hw);solid(x,z+s*hw,.4);}
    b.add('frost',new THREE.BoxGeometry(.24,.22,2*hw+.7),x,y+h-.75,z);
    b.add('frost',kasagi(hw+.9,.3,.45),x,y+h,z,0,Math.PI/2,0);}
  // ---- build: one mesh per material ---------------------------------------------------------
  for(const k in b.P){const mesh=new THREE.Mesh(mergeGeos(b.P[k]),MAT[k]);mesh.name='rd_'+k;
    mesh.receiveShadow=true;mesh.castShadow=!['cliff','moss','gravel','step','paper'].includes(k);group.add(mesh);}
  // floating crags drifting in the storm
  const stones=[];
  for(let i=0;i<7;i++){const a=i*.9+R(-.3,.3),d=R(30,46),s=R(1.4,3.6);
    const m=new THREE.Mesh(rockGeo(s,s*.2,s*2.6,9,s*.25),MAT.cliff);m.add(new THREE.Mesh(new THREE.CircleGeometry(s+.15,18).rotateX(-Math.PI/2),MAT.moss));
    m.position.set(Math.sin(a)*d,R(-6,10),Math.cos(a)*d+2);m.userData={y:m.position.y,ph:R(0,6.28)};m.castShadow=true;group.add(m);stones.push(m);}
  const portal=makePortal(4.0,4.2);portal.position.set(0,2.1,GATE_Z);group.add(portal);

  // post spikes glow when the chain winds up (additive sprites, noInk)
  const gTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
    const gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,255,240,1)');gr.addColorStop(.3,'rgba(255,230,120,.6)');gr.addColorStop(1,'rgba(255,200,60,0)');
    g.fillStyle=gr;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);})();
  const sparks=POSTS.map(([x,z])=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:gTex,color:0xffe48a,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));
    s.position.set(x,ARENA.y+5.4,z);s.scale.setScalar(.1);group.add(s);return s;});
  const chg=[0,0,0,0];

  const ok=(x,z)=>walk(x,z-Z);
  const inArea=(x,z)=>Math.abs(z-Z)<80&&Math.abs(x)<80;
  const solids=solidsL.map(([x,z,r])=>({x,z:Z+z,r}));
  const postsW=POSTS.map(([x,z])=>[x,Z+z]);
  // Raijin: drum thunder (bolts fall where the drum circles open, in the order they opened), the
  // thunder chain between two posts, the leap from the clouds; phase 2 the storm hunts you
  const raijin={name:'Raijin',title:'雷神 &nbsp;RAIJIN',body:'raijin',
    awake:'<small>嵐</small>The storm breaks loose',fall:'<small>静寂</small>The thunder rolls away',
    hp:680,scale:1.4,r:.55,h:[.2,2.6],solidR:.5,tough:true,aggro:14,leash:34,reach:2.6,walk:2.1,run:4.6,
    eye:0xffe27a,eyeFwd:.14,eyeUp:.118,eyeSide:.034,tint:[.95,.78,.16],atk:{dmg:[15,21],rate:1.05},
    skills:{phase2:.5,
      // Drum Thunder: `beats` strikes of the drum (beats2 in phase 2), each opens a circle of radius r
      // round where you are (and are heading, `lead` s); each circle's bolt lands `delay` s after it opened
      drum:{cd:6.5,max:18,beats:3,beats2:5,beat:.55,beat2:.42,delay:1.25,r:2.3,lead:.6,dmg:[16,22]},
      // Thunder Chain: the two posts whose line runs nearest you glow, a lane `w` wide fills for `wind` s
      chain:{cd:9,max:30,wind:1.5,wind2:1.15,w:2.6,dmg:[18,24],posts:postsW},
      leap:{cd:9,min:5,max:14,from:.25,lock:.55,impact:1.48,to:2.3,rate:1.05,short:1.1,hitR:2.6,dmg:[22,28],spikeDmg:[12,16]},
      // phase 2: every `every` s a small white circle opens under you; the bolt lands `delay` s later
      hunt:{every:3.4,delay:1.05,r:1.7,dmg:[12,16]}}};
  const spawns=[{x:pathX(19),z:Z+19},{x:pathX(15)+.6,z:Z+15}, // up the ridge, clear of the arrival point
    {x:pathX(11),z:Z+11},{x:-5,z:Z-3},{x:5,z:Z-4},
    {x:0,z:Z+DRUM.z+3.2,kind:raijin}];

  let time=0;
  return{
    zone,group,ok,inArea,groundH:(x,z)=>Y+floor(x,z-Z),solids,spawns,portal,noInk:[portal,...sparks],
    arrive:{x:0,z:Z+30.5,face:Math.PI},
    gate:{z:Z+GATE_Z,half:1.9},                    // back out through here -> Taki-dera's hall
    frost:{x:FROST.x,z:Z+FROST.z,y:Y+ARENA.y,half:FROST.half,out:{x:FROST.x+2.6,z:Z+FROST.z,face:Math.PI/2}}, // -> the Frozen Lake (main.js seals it)
    posts:postsW.map(([x,z])=>({x,z,y:Y+ARENA.y+5.1})),
    charge(i,k){chg[i]=k;},
    addBackdrop(mesh){mesh.updateWorldMatrix(true,false);const c=mesh.clone();
      mesh.matrixWorld.decompose(c.position,c.quaternion,c.scale);c.position.z+=Z-66;zone.add(c);},
    update(dt){time+=dt;
      for(const s of stones){const u=s.userData;s.position.y=u.y+Math.sin(time*.35+u.ph)*.6;s.rotation.y+=dt*.02;}
      portal.userData.mat.uniforms.t.value=time;
      sparks.forEach((s,i)=>{const k=chg[i];s.material.opacity=k*(.75+.25*Math.sin(time*40+i));s.scale.setScalar(.3+2.4*k*(.8+.2*Math.sin(time*23+i*2)));});},
  };
}
