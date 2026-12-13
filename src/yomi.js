// 黄泉の門 Yomi-no-Mon, the Gate of Yomi: the seventh and last area, through the half-sunken torii in the
// Frozen Lake's far ice (sealed by 冥 until the Crystal Beast falls). A floating island of blank paper on which the world
// is only half painted: black ink torii and stroke pillars, a vast ensō with a red sun behind the arena. main.js
// forces the sumi-e look here (setYomi). KAGEBŌSHI (影法師), your own shadow, waits in the ensō's circle: it
// walks your footsteps back at you (影踏み Shadow Step) and, awakened, splits into copies of itself.
//   ok / groundH (world), solids, spawns, gate (back to the lake), arrive, update(dt)
import * as THREE from 'three';
import { builder, mergeGeos, rockGeo, kasagi, makePortal, R, realMaker } from './shrine.js';

export const YOMI={Z:2520,Y:8};
const GATE_Z=34;
const PLAZA={z:30,r:6};
const WAY={l0:25,l1:13,half:2};       // the path of paper slabs to the arena
const ARENA={z:-4,r:15};
const wayX=l=>1.4*Math.sin((l-13)*.28);
const ENSO={z:-24,r:10};               // the great ensō standing behind the arena (scenery)

// a brushed black stroke texture (dry edges) for the pillars and the ensō
function strokeTex(){
  const c=document.createElement('canvas');c.width=64;c.height=256;const g=c.getContext('2d');
  g.fillStyle='#141110';g.fillRect(0,0,64,256);
  for(let i=0;i<70;i++){const x=Math.random()<.5?Math.random()*8:56+Math.random()*8;g.fillStyle=`rgba(242,236,222,${.2+Math.random()*.6})`;
    g.fillRect(x,Math.random()*256,1+Math.random()*2,8+Math.random()*60);}
  for(let i=0;i<40;i++){g.fillStyle=`rgba(60,52,46,${Math.random()*.5})`;g.fillRect(Math.random()*64,Math.random()*256,1,20+Math.random()*80);}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}

export function createYomi({inkify,inkTex,real}){
  const {Z,Y}=YOMI;
  const zone=new THREE.Group(),group=new THREE.Group();group.position.set(0,Y,Z);zone.add(group);
  const L=realMaker(inkify,inkTex,real);
  const sTex=strokeTex();
  const MAT={
    cliff:L(0x2e2a27,{},{drip:1.2},['cliff',{scale:1/5,normal:1.4,rough:[.3,.55]}]),
    paper:L(0xeee6d4,{},{wash:.25,drip:0},['plaster',{scale:1/2.4,normal:.5,rough:[.2,.8],tint:.3}]),
    slab:L(0xe2d8c2,{},{wash:.4,drip:.2},['step',{scale:1/1.4,normal:.8,rough:[.25,.6],tint:.5}]),
    ink:new THREE.MeshBasicMaterial({color:0xffffff,map:sTex}),  // unlit: pure brush black whatever the light
    red:new THREE.MeshBasicMaterial({color:0xb8291c}),
    rope:L(0xcfc2a0,{},{wash:.4,drip:0},['cloth',{scale:1/.6,normal:1,rough:[.2,.75]}]),
  };
  const b=builder(),solidsL=[];const solid=(x,z,r)=>solidsL.push([x,z,r]);

  // ---- the rock under the paper ---------------------------------------------------------------
  b.add('cliff',rockGeo(PLAZA.r+1.6,2,14,16,1.1),0,0,PLAZA.z);
  for(let l=WAY.l0;l>WAY.l1-2;l-=3.2)b.add('cliff',rockGeo(WAY.half+1.4,1,10,10,.7),wayX(l),0,l,0,R(0,3),0);
  b.add('cliff',rockGeo(ARENA.r+1.4,4,24,26,1.6),0,0,ARENA.z);

  const walk=(x,l)=>{
    if(x*x+(l-PLAZA.z)**2<PLAZA.r*PLAZA.r)return true;
    if(Math.abs(x)<1.9&&l>PLAZA.z&&l<GATE_Z+.8)return true;                // out through the torii
    if(l<=WAY.l0+1&&l>=WAY.l1-3&&Math.abs(x-wayX(l))<WAY.half)return true; // the paper path
    return x*x+(l-ARENA.z)**2<(ARENA.r-.4)**2;                             // the arena
  };

  // ---- ground: paper, the path of slabs, a faint ink ring on the arena -------------------------
  b.add('paper',new THREE.CircleGeometry(PLAZA.r+1.4,32).rotateX(-Math.PI/2),0,.01,PLAZA.z);
  for(let l=WAY.l0+1;l>WAY.l1-3;l-=1.15)b.add('slab',new THREE.BoxGeometry(2*WAY.half+.6,.24,1),wayX(l),-.1,l,0,Math.atan(1.4*.28*Math.cos((l-13)*.28))+R(-.05,.05),0);
  b.add('paper',new THREE.CircleGeometry(ARENA.r+1.2,64).rotateX(-Math.PI/2),0,.01,ARENA.z);
  b.add('ink',new THREE.RingGeometry(ARENA.r-1.1,ARENA.r-.7,64,1,.3,5.6).rotateX(-Math.PI/2),0,.025,ARENA.z); // a brushed ring, left open
  b.add('ink',new THREE.RingGeometry(3.2,3.45,48,1,1.1,5).rotateX(-Math.PI/2),0,.025,ARENA.z-4);

  // ---- the arrival torii: black ink --------------------------------------------------------------
  {const z=GATE_Z,hw=2.3,h=5,pr=.28;
    for(const s of[-1,1]){b.add('ink',new THREE.CylinderGeometry(pr*.85,pr,h,10),s*hw,h/2,z);solid(s*hw,z,pr+.15);}
    b.add('ink',new THREE.BoxGeometry(2*hw+1,.28,.28),0,h-1,z);
    b.add('ink',kasagi(hw+1.2,.34,.5),0,h,z);
    for(let i=0;i<=12;i++){const t=i/12,x=-hw+2*hw*t,y=h-1.35-.35*Math.sin(Math.PI*t);b.add('rope',new THREE.SphereGeometry(.12,8,6),x,y,z,0,0,0,1.3,1,1);}}

  // ---- stroke pillars: tall leaning brush strokes round the arena (four inside are cover) --------
  const pillar=(x,z,h,w,lean,inside)=>{b.add('ink',new THREE.BoxGeometry(w,h,w*.55),x,h/2-.2,z,R(-lean,lean),R(0,3),R(-lean,lean));if(inside)solid(x,z,w*.5+.15);};
  for(let i=0;i<14;i++){const a=i/14*Math.PI*2+R(-.1,.1),d=ARENA.r+R(1.5,4);if(Math.cos(a)>.8)continue; // leave the path open
    pillar(Math.sin(a)*d,ARENA.z+Math.cos(a)*d,R(4,9),R(.5,.9),.12,false);}
  for(const [x,z] of[[-8,0],[8,-1],[-6,-11],[6.5,-12]])pillar(x,ARENA.z+z,R(3.2,4.2),.75,.06,true);
  for(const [x,z] of[[-4.2,20],[4.6,17],[-4.4,14.5]])pillar(x,z,R(2.6,3.6),.5,.1,false);

  // ---- the great ensō and its red sun ------------------------------------------------------------
  {const g=new THREE.TorusGeometry(ENSO.r,.55,10,64,Math.PI*1.84);g.rotateZ(.35);
    b.add('ink',g,0,ENSO.r+1.5,ENSO.z);
    b.add('red',new THREE.CircleGeometry(4.2,48),0,ENSO.r+3,ENSO.z-1.5);}

  for(const k in b.P){const mesh=new THREE.Mesh(mergeGeos(b.P[k]),MAT[k]);mesh.name='ym_'+k;
    mesh.receiveShadow=true;mesh.castShadow=k==='ink'||k==='rope';group.add(mesh);}
  // drifting scraps of paper round the island
  const scraps=[];
  for(let i=0;i<9;i++){const a=i*.7+R(-.3,.3),d=R(28,44),s=R(1,2.6);
    const m=new THREE.Mesh(new THREE.PlaneGeometry(s,s*.7),new THREE.MeshBasicMaterial({color:0xf0e9d8,side:THREE.DoubleSide,transparent:true,opacity:.85}));
    m.position.set(Math.sin(a)*d,R(-4,12),Math.cos(a)*d);m.rotation.set(R(-1,1),R(0,6),R(-1,1));m.userData={y:m.position.y,ph:R(0,6.28),s:R(.1,.3)};group.add(m);scraps.push(m);}
  const portal=makePortal(4.0,4.2);portal.position.set(0,2.1,GATE_Z);group.add(portal);

  const ok=(x,z)=>walk(x,z-Z);
  const inArea=(x,z)=>Math.abs(z-Z)<80&&Math.abs(x)<80;
  const solids=solidsL.map(([x,z,r])=>({x,z:Z+z,r}));
  // KAGEBŌSHI: your shadow. 影踏み Shadow Step (the path you walked erupts, oldest step first), a fan cut, a
  // dash; phase 2 (鏡 the mirror) it splits into copies of itself, the footsteps run longer and it hunts you.
  const kagebo={name:'Kagebōshi',page:'kagebo',body:'kagebo',title:'影法師 &nbsp;KAGEBŌSHI',
    awake:'<small>鏡</small>Your shadow learns your ways',fall:'<small>黄泉</small>The shadow returns to you',
    hp:720,scale:2.2,eyeFwd:.235,eyeUp:.085,eyeSide:.065,r:1.15,h:[.2,4.4],solidR:1.05,near:1.9,wide:.75,tough:true,aggro:14,leash:32,reach:3.6,walk:2.3,run:5.2,
    color:0x09090b,aura:0x000000,eye:0xffc21a,arcCol:0x9a5cff,tint:[.56,.30,.95],atk:{dmg:[14,19],rate:1.15},
    skills:{phase2:.5,
      echo:{cd:6.5,max:20,span:3,span2:5,gap:1.4,n:8,r:1.5,delay:1.15,step:.2,dmg:[14,19]},
      crescent:{cd:7,max:6.5,wind:1,r:6.5,arc:110,arc2:150,gap:.45,dmg:[16,22]},
      dash:{cd:7,min:4,max:13,wind:.8,speed:16,w:.9,dmg:[15,20]},
      split:{cd:16,max:9,count:2,life:11,p2:true},
      hunt:{ink:true,every:3.4,delay:1.05,r:1.6,dmg:[11,15]}}};
  const copy={fake:true,body:'kagebo',hp:1,scale:2.2,eyeFwd:.235,eyeUp:.085,eyeSide:.065,r:1.15,h:[.2,4.4],solidR:1.05,near:1.9,wide:.75,aggro:30,leash:60,reach:3.6,walk:2.3,run:5.2,
    color:0x09090b,eye:0x7a4cff,atk:{dmg:[0,0],rate:1.15}};
  const spawns=[{x:wayX(18)+.5,z:Z+18},{x:-6,z:Z+ARENA.z+8},{x:6,z:Z+ARENA.z+7},
    {x:0,z:Z+ARENA.z-6,kind:kagebo},...[0,1,2].map(()=>({x:0,z:Z+ARENA.z-12,kind:copy}))];

  let time=0;
  return{
    zone,group,ok,inArea,groundH:()=>Y,solids,spawns,portal,noInk:[portal,...scraps],
    arrive:{x:0,z:Z+30.5,face:Math.PI},
    gate:{z:Z+GATE_Z,half:1.9},                    // back out through here -> the lake's sunken torii
    arena:{x:0,z:Z+ARENA.z,r:ARENA.r},
    addBackdrop(mesh){mesh.updateWorldMatrix(true,false);const c=mesh.clone();
      mesh.matrixWorld.decompose(c.position,c.quaternion,c.scale);c.position.z+=Z-66;zone.add(c);},
    update(dt){time+=dt;
      for(const s of scraps){const u=s.userData;s.position.y=u.y+Math.sin(time*.4+u.ph)*.8;s.rotation.y+=dt*u.s;s.rotation.x+=dt*u.s*.5;}
      portal.userData.mat.uniforms.t.value=time;},
  };
}
