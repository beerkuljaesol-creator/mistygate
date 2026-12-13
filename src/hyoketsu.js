// 氷結湖 Hyōketsu-ko, the Frozen Lake: the sixth area, through the frost gate on the west rim of
// Raiden-dake's summit (sealed by a pale 氷 until Raijin falls). A snowbound floating rock (group at
// (0, Y, Z)); the player arrives at the +z end facing -z: a frosted stone torii and a snowy plaza, a
// causeway between snow-laden pines, then the lake itself: a disc of black-blue ice (walkable, r 16)
// ringed by a snow shore, a half-sunken torii frozen in the far ice, ice spires, and a frozen
// waterfall on the cliff behind. THE CRYSTAL BEAST (氷晶獣, crystal.js) waits on the ice. Built like raiden.js.
//   ok / groundH (world), solids, spawns, gate (back to Raiden-dake), arrive, update(dt)
import * as THREE from 'three';
import { builder, mergeGeos, rockGeo, blob, kasagi, makePortal, R, realMaker } from './shrine.js';

export const LAKE={Z:2100,Y:8};
const GATE_Z=34;                       // the arrival torii (way back)
const PLAZA={z:30,r:6};
const WAY={l0:25,l1:12,half:2.2};      // the causeway from the plaza to the shore
const ICE={z:-8,r:16,shore:18.6};      // the frozen lake (walkable ice) and its snow shore
const wayX=l=>1.2*Math.sin((l-12)*.32);
const SUNK={x:0,z:-19};                // the half-sunken torii in the far ice (scenery, solid posts)
const FALL={z:-30};                    // the frozen waterfall on the cliff behind

// ice: dark blue-black with white crack lines and frozen bubbles (canvas, tiled)
function iceTexture(){
  const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');
  const gr=g.createRadialGradient(256,256,40,256,256,360);gr.addColorStop(0,'#5d7f99');gr.addColorStop(1,'#3d5a72');
  g.fillStyle=gr;g.fillRect(0,0,512,512);
  for(let i=0;i<900;i++){const x=Math.random()*512,y=Math.random()*512,r=Math.random()*2.2;g.fillStyle=`rgba(225,240,255,${.1+Math.random()*.25})`;g.beginPath();g.arc(x,y,r,0,7);g.fill();}
  g.lineCap='round';
  for(let k=0;k<26;k++){let x=Math.random()*512,y=Math.random()*512,a=Math.random()*6.28;
    g.strokeStyle=`rgba(235,246,255,${.25+Math.random()*.4})`;g.lineWidth=.6+Math.random()*1.4;g.beginPath();g.moveTo(x,y);
    for(let s=0;s<14;s++){a+=(Math.random()-.5)*1.1;x+=Math.cos(a)*14;y+=Math.sin(a)*14;g.lineTo(x,y);
      if(Math.random()<.2){g.moveTo(x,y);}}
    g.stroke();}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t;
}

export function createLake({inkify,inkTex,real,lite=false}){
  const {Z,Y}=LAKE;
  const zone=new THREE.Group(),group=new THREE.Group();group.position.set(0,Y,Z);zone.add(group);
  const L=realMaker(inkify,inkTex,real);
  const glossy=(lam,ink,o,after)=>{let m=inkify(lam,inkTex,ink);if(real){m=real.standardFrom(m,o);after&&after(m);}return m;};
  const iceTex=iceTexture();iceTex.repeat.set(5,5);
  const MAT={
    cliff:L(0x5a6470,{},{drip:1.1},['cliff',{scale:1/5,normal:1.5,rough:[.3,.5]}]),
    snow:L(0xeef3f8,{},{wash:.2,drip:0},['plaster',{scale:1/2.2,normal:.7,rough:[.2,.72],tint:.4}]),
    stone:L(0x8a9098,{},{drip:.4,scale:1/3},['rock',{scale:1/1.2,normal:1.2,rough:[.25,.45]}]),
    step:L(0x8c9096,{},{drip:.3},['step',{scale:1/1.4,normal:1.1,rough:[.25,.4],tint:.8}]),
    wood:L(0x3a2e26,{},{wash:.6,drip:0,scale:1/2},['bark',{scale:1/1.2,normal:1.2,rough:[.3,.55]}]),
    needles:L(0x24372c,{},{wash:.5,drip:0},['needles',{scale:1/1.4,normal:1,rough:[.2,.6]}]),
    red:L(0x7e2a24,{},{drip:0,wash:.5},['lacquer',{scale:1/.8,normal:.6,rough:[.5,.12],detail:.6,macro:.2}]),
    rope:L(0xcfc2a0,{},{wash:.4,drip:0},['cloth',{scale:1/.6,normal:1,rough:[.2,.75]}]),
    paper:new THREE.MeshBasicMaterial({color:0xf2eee2,side:THREE.DoubleSide}),
    // inkified like the rest (the P look), then glossy PBR
    ice:glossy(new THREE.MeshLambertMaterial({color:0x6b88a2,map:iceTex}),{wash:.3,drip:0,sat:.7},{rough:.06,envI:1.1}),
    crystal:glossy(new THREE.MeshLambertMaterial({color:0xbfe2f4,emissive:0x16303f}),{wash:.25,drip:0,sat:.8},{rough:.12,envI:1.6},m=>{m.emissive.setHex(0x16303f);m.flatShading=true;}),
  };
  const b=builder(),solidsL=[];const solid=(x,z,r)=>solidsL.push([x,z,r]);
  const tile=(g,s)=>{const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*s,uv.getY(i)*s);return g;};

  // ---- the rock: plaza, causeway, the lake basin --------------------------------------------
  b.add('cliff',rockGeo(PLAZA.r+1.6,2,14,16,1.1),0,0,PLAZA.z);
  for(let l=WAY.l0;l>WAY.l1-2;l-=3.4)b.add('cliff',rockGeo(WAY.half+1.6,1,11,10,.7),wayX(l),0,l,0,R(0,3),0);
  b.add('cliff',rockGeo(ICE.shore+1.4,4,26,26,1.8),0,0,ICE.z);
  // the cliff + frozen waterfall behind, crags either side (scenery)
  b.add('cliff',rockGeo(7,9,24,12,2),0,16,FALL.z-4,0,0,0,1.6,1,1);
  b.add('cliff',rockGeo(5,6,18,11,1.6),-15,10,ICE.z-17);b.add('cliff',rockGeo(4,5,15,11,1.4),16,8,ICE.z-15);
  for(const [x,y,z,s] of[[0,16.1,FALL.z-4,1.6],[-15,10.1,ICE.z-17,1],[16,8.1,ICE.z-15,1]])
    b.add('snow',new THREE.CircleGeometry(s>1?9:5.6,20).rotateX(-Math.PI/2),x,y,z,0,0,0,s>1?1.3:1,1,1);

  // walkable (local)
  const walk=(x,l)=>{
    if(x*x+(l-PLAZA.z)**2<PLAZA.r*PLAZA.r)return true;
    if(Math.abs(x)<1.9&&l>PLAZA.z&&l<GATE_Z+.8)return true;                 // out through the torii
    if(l<=WAY.l0+1&&l>=WAY.l1-3&&Math.abs(x-wayX(l))<WAY.half)return true;  // the causeway
    return x*x+(l-ICE.z)**2<(ICE.shore-.5)**2;                              // shore + ice
  };
  const floor=()=>0;

  // ---- ground: snow plaza, causeway, the shore and the ice ----------------------------------
  b.add('snow',new THREE.CircleGeometry(PLAZA.r+1.6,32).rotateX(-Math.PI/2),0,.01,PLAZA.z);
  b.add('step',tile(new THREE.CircleGeometry(2.6,24).rotateX(-Math.PI/2),2),0,.02,PLAZA.z);
  for(let l=WAY.l0+1;l>WAY.l1-3;l-=1)b.add('snow',new THREE.BoxGeometry(2*WAY.half+1,.3,1.1),wayX(l),-.14,l,0,Math.atan(1.2*.32*Math.cos((l-12)*.32)),0);
  for(let l=WAY.l0;l>WAY.l1;l-=1.3)b.add('step',blob(R(.32,.45),.25),wayX(l)+R(-.4,.4),.02,l,0,R(0,3),0,1.3,.25,1);
  b.add('snow',new THREE.RingGeometry(ICE.r-.2,ICE.shore+1.4,48,2).rotateX(-Math.PI/2),0,.015,ICE.z);
  {const g=tile(new THREE.CircleGeometry(ICE.r+.1,64).rotateX(-Math.PI/2),1);const m=new THREE.Mesh(g,MAT.ice);m.position.set(0,-.02,ICE.z);m.receiveShadow=true;m.name='lk_ice';group.add(m);}
  // drifts heaped round the shore (scenery at the rim, off the walk)
  for(let i=0;i<44;i++){const a=i/44*Math.PI*2+R(-.05,.05),d=ICE.shore+R(.3,1.4);
    if(Math.abs(Math.sin(a))<.16&&Math.cos(a)>0)continue; // leave the causeway open
    b.add('snow',blob(R(.8,1.5),.35),Math.sin(a)*d,-.2,ICE.z+Math.cos(a)*d,0,R(0,3),0,1.4,.5,1);}

  // ---- the arrival torii: frosted stone -------------------------------------------------------
  {const z=GATE_Z,hw=2.3,h=5,pr=.3;
    for(const s of[-1,1]){b.add('stone',new THREE.CylinderGeometry(pr*.88,pr,h,12),s*hw,h/2,z);b.add('snow',blob(.42,.2),s*hw,.1,z,0,0,0,1.2,.4,1.2);solid(s*hw,z,pr+.15);}
    b.add('stone',new THREE.BoxGeometry(2*hw+1,.3,.3),0,h-1,z);
    b.add('stone',kasagi(hw+1.2,.36,.55),0,h,z);b.add('snow',new THREE.BoxGeometry(2*hw+2.2,.12,.62),0,h+.25,z);
    for(let i=0;i<=12;i++){const t=i/12,x=-hw+2*hw*t,y=h-1.35-.35*Math.sin(Math.PI*t);b.add('rope',new THREE.SphereGeometry(.13,8,6),x,y,z,0,0,0,1.3,1,1);}
    for(const x of[-1.2,0,1.2])b.add('paper',new THREE.PlaneGeometry(.16,.5),x,h-1.95,z+.02);}

  // ---- snow-laden pines along the causeway and round the shore -------------------------------
  const pine=(x,z,s)=>{b.add('wood',new THREE.CylinderGeometry(.12*s,.2*s,2.2*s,7),x,1.1*s,z);
    for(let k=0;k<4;k++){const y=(1.5+k*1.05)*s,r=(1.7-k*.36)*s;
      b.add('needles',new THREE.ConeGeometry(r,1.5*s,9),x,y,z,0,R(0,3),0);
      b.add('snow',new THREE.ConeGeometry(r*.86,.7*s,9),x,y+.5*s,z,0,R(0,3),0);}
    solid(x,z,.45*s);};
  for(const [x,z,s] of[[-4.6,22,1],[4.4,19,1.15],[-4.3,15.5,.9],[4.8,13,1.05],[-7.5,27,1.2],[7.2,30,1.1],[-8,33,.9],[7.8,24.5,.95]])pine(x,z,s);
  for(let i=0;i<14;i++){const a=i/14*Math.PI*2+.2,d=ICE.shore+R(2,5);if(Math.cos(a)>.75)continue;pine(Math.sin(a)*d,ICE.z+Math.cos(a)*d,R(1.1,1.6));}

  // ---- the half-sunken torii, frozen in the far ice -------------------------------------------
  {const {x,z}=SUNK,hw=2.2,h=3.4;
    for(const s of[-1,1]){b.add('red',new THREE.CylinderGeometry(.24,.27,h,12),x+s*hw,h/2-.5,z,0,0,s*.06);solid(x+s*hw,z,.45);
      b.add('crystal',new THREE.ConeGeometry(.6,.9,6),x+s*hw,.1,z);}
    b.add('red',new THREE.BoxGeometry(2*hw+.8,.24,.26),x,h-1.25,z,0,0,.05);
    b.add('red',kasagi(hw+1,.3,.45),x+.1,h-.45,z,0,0,.08);b.add('snow',new THREE.BoxGeometry(2*hw+1.9,.1,.5),x+.1,h-.24,z,0,0,.08);}

  // ---- ice spires breaking the lake (solids) and the frozen waterfall ------------------------
  const spire=(x,z,h,r)=>{b.add('crystal',new THREE.ConeGeometry(r,h,5),x,h/2-.1,z,R(-.12,.12),R(0,3),R(-.12,.12));
    b.add('crystal',new THREE.ConeGeometry(r*.5,h*.55,5),x+r*.7,h*.27-.1,z+R(-.3,.3),R(-.3,.3),0,R(-.4,.4));solid(x,z,r+.2);};
  for(const [x,z,h,r] of[[-10.5,-3,3.4,.7],[11,-6,2.8,.6],[-7,-16,4.2,.8],[8.5,-17,3.6,.75],[13.5,2,2.2,.5],[-13,6,2.4,.55]])spire(x,ICE.z+z+8,h,r);
  {const z=FALL.z+.6;
    b.add('crystal',new THREE.BoxGeometry(5.2,15,.9),0,7,z,.08,0,0);
    for(let i=0;i<9;i++)b.add('crystal',new THREE.ConeGeometry(R(.2,.45),R(1.4,3),5),R(-2.6,2.6),-.2+R(0,.6),z+R(.3,1.3),Math.PI,0,0);
    b.add('crystal',blob(2.6,.3),0,-.2,z+1.2,0,0,0,1.6,.45,1);}

  // ---- build: one mesh per material ---------------------------------------------------------
  for(const k in b.P){const mesh=new THREE.Mesh(mergeGeos(b.P[k]),MAT[k]);mesh.name='lk_'+k;
    mesh.receiveShadow=true;mesh.castShadow=!['cliff','snow','step','paper'].includes(k);group.add(mesh);}
  // floating ice floes drifting round the rock
  const floes=[];
  for(let i=0;i<7;i++){const a=i*.9+R(-.3,.3),d=R(30,46),s=R(1.4,3.4);
    const m=new THREE.Mesh(rockGeo(s,s*.2,s*2.4,9,s*.25),MAT.cliff);m.add(new THREE.Mesh(new THREE.CircleGeometry(s+.15,18).rotateX(-Math.PI/2),MAT.snow));
    m.position.set(Math.sin(a)*d,R(-6,10),Math.cos(a)*d+2);m.userData={y:m.position.y,ph:R(0,6.28)};m.castShadow=true;group.add(m);floes.push(m);}
  const portal=makePortal(4.0,4.2);portal.position.set(0,2.1,GATE_Z);group.add(portal);

  const ok=(x,z)=>walk(x,z-Z);
  const inArea=(x,z)=>Math.abs(z-Z)<80&&Math.abs(x)<80;
  const solids=solidsL.map(([x,z,r])=>({x,z:Z+z,r}));
  // THE CRYSTAL BEAST (氷晶獣, took Yuki-onna's place; keys stay `yuki`): ice blooms (circles round you burst into ice spears in the order they opened), the
  // frost fan (claws), a charge across the ice; phase 2 = the whiteout (main.js thickens the snow) and the
  // ice hunts you. Every blow of his CHILLS (main.js: you move slower for `chill` s).
  const yuki={name:'Crystal Beast',title:'氷晶獣 &nbsp;CRYSTAL BEAST',body:'yuki',chill:2.2,
    awake:'<small>吹雪</small>The whiteout falls',fall:'<small>静寂</small>The snow lies still',
    hp:640,scale:1.4,r:.72,h:[.2,3.2],solidR:.7,tough:true,aggro:13,leash:32,reach:2.9,walk:2.3,run:5.2,
    color:0xdfe7ef,aura:0x1c3446,eye:0xff2a18,eyeFwd:.21,eyeUp:.088,eyeSide:.073,arcCol:0x7fd8ff,tint:[.62,.86,1],atk:{dmg:[13,18],rate:1.15},
    skills:{phase2:.5,
      // Ice Bloom: `beats` circles (beats2 in phase 2) round you and where you are heading; each bursts
      // into ice spears `delay` s after it opened, in order
      drum:{ice:true,cd:6,max:16,beats:4,beats2:6,beat:.45,beat2:.34,delay:1.15,r:2.1,lead:.55,dmg:[14,19]},
      // Frost Fan: a pale fan fills in front of him, then the cut (a second one in phase 2)
      crescent:{cd:7,max:6.5,wind:1.05,r:6,arc:110,arc2:150,gap:.45,dmg:[17,23]},
      // Charge: he charges across the ice along a lane
      dash:{cd:7.5,min:4,max:13,wind:.8,speed:16,w:.9,dmg:[15,20]},
      // phase 2: every `every` s a small circle under you, spears `delay` s later
      hunt:{ice:true,every:2.9,delay:1,r:1.6,dmg:[11,15]}}};
  const spawns=[{x:wayX(15)+.6,z:Z+15},{x:wayX(12)-.5,z:Z+12},
    {x:-7,z:Z+ICE.z+6},{x:7,z:Z+ICE.z+5},{x:-4,z:Z+ICE.z-6},
    {x:0,z:Z+ICE.z-6,kind:yuki}];

  let time=0;
  return{
    zone,group,ok,inArea,groundH:(x,z)=>Y+floor(x,z-Z),solids,spawns,portal,noInk:[portal],
    arrive:{x:0,z:Z+30.5,face:Math.PI},
    gate:{z:Z+GATE_Z,half:1.9},                    // back out through here -> Raiden-dake's summit
    ice:{x:0,z:Z+ICE.z,r:ICE.r},
    // through the half-sunken torii (going -z) -> 黄泉 Yomi; back from it you arrive in front of it facing the shore
    sunk:{x:SUNK.x,z:Z+SUNK.z,y:Y,half:1.7,out:{x:SUNK.x,z:Z+SUNK.z+2.6,face:0}},
    addBackdrop(mesh){mesh.updateWorldMatrix(true,false);const c=mesh.clone();
      mesh.matrixWorld.decompose(c.position,c.quaternion,c.scale);c.position.z+=Z-66;zone.add(c);},
    update(dt){time+=dt;
      for(const s of floes){const u=s.userData;s.position.y=u.y+Math.sin(time*.3+u.ph)*.5;s.rotation.y+=dt*.015;}
      portal.userData.mat.uniforms.t.value=time;},
  };
}
