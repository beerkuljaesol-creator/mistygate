// Taki-dera, Temple of the Falling Moon: the fourth area, past the moon gate at the back of the
// Bamboo Grove (opens when the Turtle Warrior falls). Its own floating rock (group at (0, Y, Z),
// the player arrives at the +z end facing -z): arrival torii and a small plaza, a stream crossed
// by an arched taikobashi bridge or a row of stepping stones, a gravel courtyard with the bell
// tower, six steps up onto a wooden kakezukuri stage on stilts (the arena, floor +1.2 m) in
// front of the main hall, and a cliff with a waterfall behind. Built like grove.js / shrine.js
// (merged per material, same helpers). Night lighting, the bell (bell.ring) and the lantern props are below.
//   ok(x,z) / groundH(x,z): walkable area + floor height (world coords)
//   solids, spawns, gate (arrival torii: back to the grove), arrive, update(dt)
import * as THREE from 'three';
import { builder, mergeGeos, rockGeo, blob, kasagi, roofGeo, makePortal, R, realMaker } from './shrine.js';

export const TAKI={Z:1260,Y:8};
const GATE_Z=38;                                   // local z of the arrival torii
const STREAM={z0:11.2,z1:17.6,hx:10};             // the stream runs along x between these, |x|<hx
const BRIDGE={x:4,half:1.05,z0:10.6,z1:18.4,h:1.4}; // taikobashi: deck height 1.4·sin(π·t)
const STONES=[17.15,16.0,14.85,13.7,12.55,11.6].map((z,i)=>({x:-6+(i%2?.25:-.2),z,r:.55}));
const onStone=(x,l)=>STONES.some(s=>Math.hypot(x-s.x,l-s.z)<.66); // walk radius > the .55 top: neighbours overlap
const COURT={hx:11,z0:-10,z1:STREAM.z0};
const STAIRS={hx:4,z0:-10,z1:-13,n:6,rise:.2};      // six .2 m steps, .5 m deep
const STAGE={hx:9.6,z0:-13,z1:-30,y:1.2};          // the arena
const BELL={x:-7,z:-3};
const HALL={z:-30.55,half:1.05};                      // the hall's centre door: the way up to Raiden-dake (main.js seals it)

const bridgeH=z=>BRIDGE.h*Math.sin(Math.PI*Math.min(1,Math.max(0,(BRIDGE.z1-z)/(BRIDGE.z1-BRIDGE.z0))));

function waterfallTexture(){
  const c=document.createElement('canvas');c.width=64;c.height=256;const g=c.getContext('2d');
  g.fillStyle='rgba(200,214,230,.55)';g.fillRect(0,0,64,256);
  for(let i=0;i<70;i++){g.fillStyle=`rgba(255,255,255,${R(.15,.5)})`;g.fillRect(R(0,64),R(0,256),R(1,3),R(30,120));}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,4);return t;
}

export function createTakidera({inkify,inkTex,real,lite=false}){
  const {Z,Y}=TAKI;
  const zone=new THREE.Group(),group=new THREE.Group();group.position.set(0,Y,Z);zone.add(group);
  const L=realMaker(inkify,inkTex,real);
  const MAT={
    cliff:L(0x55565c,{},{drip:1.3},['cliff',{scale:1/5,normal:1.5,rough:[.3,.6]}]),
    stone:L(0x7d7f86,{},{drip:.5,scale:1/3},['rock',{scale:1/1.2,normal:1.2,rough:[.3,.6]}]),
    wet:L(0x6d7078,{},{drip:.2},['rock',{scale:1/1.2,normal:1.2,rough:[.2,.15]}]),
    flag:L(0x8f8c86,{},{drip:.3},['step',{scale:1/1.4,normal:1.2,rough:[.3,.6],tint:.85}]),
    moss:L(0x4a5640,{},{wash:.5,drip:0,sat:.75},['moss',{scale:1/1.2,normal:1.1,rough:[.15,.8],macro:.8,tint:.85}]),
    gravel:L(0xb9b4aa,{},{wash:.3,drip:0},['gravel',{scale:1/1.2,normal:1.2,rough:[.2,.7]}]),
    wood:L(0x4a3a2e,{},{wash:.6,drip:0,scale:1/2},['wood',{scale:1/1.4,normal:1,rough:[.4,.4]}]),
    red:L(0xa8241c,{},{drip:0,wash:.5},['lacquer',{scale:1/.8,normal:.6,rough:[.55,.08],detail:.6,macro:.2}]),
    black:L(0x1c1a1d,{},{drip:0,wash:.5},['lacquer',{scale:1/.8,normal:.6,rough:[.6,.1],detail:.5,macro:.2}]),
    roof:L(0x2c2d35,{},{wash:.7,drip:0,scale:1/3},['roof',{scale:1/1.6,normal:1.4,rough:[.5,.25]}]),
    plaster:L(0xe2dccf,{},{wash:.4,drip:0},['plaster',{scale:1/1.5,normal:1,rough:[.3,.65]}]),
    bronze:L(0x3e4a40,{rough:.45},{drip:0,wash:.3}),
    water:L(0x5d7891,{rough:.08},{wash:.1,drip:0}),
    light:new THREE.MeshBasicMaterial({color:0xffb86a}),gold:new THREE.MeshBasicMaterial({color:0xcbb47a}),
  };
  const b=builder(),solidsL=[];const solid=(x,z,r)=>solidsL.push([x,z,r]);
  const glowAt=[]; // lantern lights (local), for the night glow sprites
  const tile=(g,s)=>{const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*s,uv.getY(i)*s);return g;};
  const flat=(w,d)=>new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2);

  // ---- the rocks: plaza, north bank, courtyard, stage base ------------------------------
  // (the [0,14,...] rock widens the waist under the stream so the water doesn't hang over the edge)
  const ROCKS=[[0,32,8,1.5,14,1],[0,20,9,2,16,1.1],[0,14,11.5,2,18,1.2],[0,0,16.5,3,24,1.4],[0,-32,11,2.5,26,1.5]];
  for(const [x,z,rt,rb,h,amp] of ROCKS){
    b.add('cliff',rockGeo(rt,rb,h,16,amp),x,0,z);
    b.add('moss',new THREE.CircleGeometry(rt+.5,32).rotateX(-Math.PI/2),x,-.03,z);
  }
  // walkable (local coords)
  const walk=(x,l)=>{
    if(x*x+(l-32)*(l-32)<36)return true;                                         // plaza
    if(Math.abs(x)<1.9&&l>31&&l<GATE_Z+.8)return true;                          // out through the arrival torii
    if(Math.abs(x)<6&&l>STREAM.z1&&l<29.5)return true;                             // north bank
    if(Math.abs(x-BRIDGE.x)<BRIDGE.half&&l>BRIDGE.z0&&l<BRIDGE.z1)return true;   // the bridge
    if(onStone(x,l))return true;                                                 // stepping stones
    if(Math.abs(x)<COURT.hx&&l>COURT.z0&&l<COURT.z1)return true;                 // courtyard
    if(Math.abs(x)<STAIRS.hx-.2&&l<=STAIRS.z0&&l>STAIRS.z1)return true;          // steps
    if(Math.abs(x)<HALL.half&&l<=STAGE.z1+.01&&l>HALL.z-.9)return true;              // into the hall's centre door (-> Raiden-dake)
    return Math.abs(x)<STAGE.hx&&l<=STAGE.z0&&l>STAGE.z1;                        // the stage
  };
  const floor=(x,l)=>{
    if(Math.abs(x-BRIDGE.x)<BRIDGE.half+.1&&l>BRIDGE.z0&&l<BRIDGE.z1)return bridgeH(l)+.12;
    if(Math.abs(x)<STAIRS.hx&&l<=STAIRS.z0&&l>STAIRS.z1)return Math.min(STAIRS.n,Math.ceil((STAIRS.z0-l)/.5))*STAIRS.rise;
    if(Math.abs(x)<STAGE.hx+.6&&l<=STAIRS.z1&&l>STAGE.z1-1.6)return STAGE.y;
    if(l>STREAM.z0&&l<STREAM.z1&&onStone(x,l))return .2;                           // stone tops, above the water
    return 0;
  };

  // ---- ground: plaza flagstones, north-bank path, the stream, courtyard gravel ------------
  b.add('flag',tile(new THREE.CircleGeometry(6.2,32).rotateX(-Math.PI/2),3),0,.02,32);
  b.add('flag',tile(flat(12,9.6),4),0,.02,22.2);
  b.add('gravel',tile(flat(2*COURT.hx+.4,COURT.z1-COURT.z0+.2),8),0,.02,(COURT.z0+COURT.z1)/2);
  {const w=2*STREAM.hx,d=STREAM.z1-STREAM.z0;
    b.add('water',flat(w,d),0,.09,(STREAM.z0+STREAM.z1)/2);
    for(const z of[STREAM.z0,STREAM.z1])for(let x=-STREAM.hx+.4;x<=STREAM.hx-.4;x+=.9){
      if(Math.abs(x-BRIDGE.x)<1.3||Math.abs(x-STONES[0].x)<.9)continue;           // keep the bridge + stone crossing clear
      b.add('wet',blob(R(.28,.45),.3),x+R(-.2,.2),.08,z+R(-.15,.15),0,R(0,3),0,1,.5,1);}}
  for(const s of STONES)b.add('wet',new THREE.CylinderGeometry(s.r,s.r+.08,.2,9),s.x,.1,s.z,0,R(0,3),0);

  // ---- taikobashi: arched red bridge -------------------------------------------------------
  {const {x,half,z0,z1}=BRIDGE,N=16,len=z1-z0;
    for(let i=0;i<N;i++){const za=z1-len*i/N,zb=z1-len*(i+1)/N,ya=bridgeH(za),yb=bridgeH(zb);
      const zm=(za+zb)/2,ym=(ya+yb)/2,seg=Math.hypot(za-zb,ya-yb),tilt=Math.atan2(yb-ya,za-zb);
      b.add('wood',new THREE.BoxGeometry(2*half+.3,.14,seg+.02),x,ym+.05,zm,tilt,0,0);           // deck
      b.add('red',new THREE.BoxGeometry(.12,.3,seg+.02),x-half-.12,ym-.12,zm,tilt,0,0);         // side beams
      b.add('red',new THREE.BoxGeometry(.12,.3,seg+.02),x+half+.12,ym-.12,zm,tilt,0,0);
      for(const s of[-1,1])b.add('red',new THREE.BoxGeometry(.08,.08,seg+.02),x+s*(half+.12),ym+.82,zm,tilt,0,0); // hand rails
      if(i%2===0)for(const s of[-1,1])b.add('red',new THREE.BoxGeometry(.1,.82,.1),x+s*(half+.12),ya+.45,za);}
    for(const z of[z0,z1])for(const s of[-1,1]){                                                    // end posts + giboshi
      b.add('red',new THREE.CylinderGeometry(.09,.1,1.05,8),x+s*(half+.12),.52,z);
      b.add('gold',new THREE.SphereGeometry(.12,10,8),x+s*(half+.12),1.12,z);}
    for(const z of[z0+1.6,z1-1.6])b.add('red',new THREE.CylinderGeometry(.12,.12,1.6,8),x,-.5,z); // piers into the water
  }

  // ---- arrival torii (the way back to the grove) ------------------------------------------
  {const z=GATE_Z,hw=2.3,h=5.2,pr=.28;
    for(const s of[-1,1]){b.add('red',new THREE.CylinderGeometry(pr*.88,pr,h,14),s*hw,h/2,z);
      b.add('black',new THREE.CylinderGeometry(pr+.07,pr+.11,.5,14),s*hw,.25,z);solid(s*hw,z,pr+.15);}
    b.add('red',new THREE.BoxGeometry(2*hw+1.1,.3,.24),0,h-1.05,z);
    b.add('red',kasagi(hw+1.3,.34,.5),0,h,z);b.add('black',kasagi((hw+1.3)*1.03,.16,.58),0,h+.34,z);}

  // ---- stone lanterns ------------------------------------------------------------------------
  function lantern(x,z,y0=0,s=1){
    const A=(m,g,y)=>b.add(m,g,x,y0+y*s,z,0,0,0,s);
    A('stone',new THREE.BoxGeometry(.9,.25,.9),.125);A('stone',new THREE.CylinderGeometry(.16,.22,1.0,6),.75);
    A('stone',new THREE.CylinderGeometry(.42,.32,.18,6),1.34);
    for(const [cx,cz] of[[-1,-1],[1,-1],[-1,1],[1,1]])b.add('stone',new THREE.BoxGeometry(.1,.5,.1),x+cx*.21*s,y0+1.68*s,z+cz*.21*s,0,0,0,s);
    glowAt.push([x,y0+1.68*s,z,s]);
    A('light',new THREE.BoxGeometry(.36,.4,.36),1.68);A('stone',new THREE.ConeGeometry(.62,.42,6),2.14);A('stone',new THREE.SphereGeometry(.12,8,6),2.42);
  }
  for(const s of[-1,1])lantern(s*3.4,30.5);
  for(const [x,z] of[[-9.8,8],[9.8,8],[-9.8,-1],[9.8,-1],[-5.2,-9.3],[5.2,-9.3]]){lantern(x,z);solid(x,z,.6);}
  for(const [x,z] of[[-8.9,-14],[8.9,-14],[-8.9,-29.2],[8.9,-29.2]]){lantern(x,z,STAGE.y,.8);solid(x,z,.5);}

  // ---- bell tower (shoro) with its bronze bell and the striking log -------------------------
  {const {x,z}=BELL;
    b.add('stone',new THREE.BoxGeometry(4.2,.6,4.2),x,.3,z);
    for(const [cx,cz] of[[-1,-1],[1,-1],[-1,1],[1,1]])b.add('red',new THREE.CylinderGeometry(.16,.19,4.3,10),x+cx*1.55,.6+2.15,z+cz*1.55);
    for(const s of[-1,1]){b.add('red',new THREE.BoxGeometry(3.5,.22,.2),x,4.1,z+s*1.55);b.add('red',new THREE.BoxGeometry(.2,.22,3.5),x+s*1.55,4.1,z);}
    b.add('roof',roofGeo(4.6,2.9,4.6,6.1,.25),x,0,z);
    solid(x,z,2.2);}
  // the bell and the shumoku move (bell.ring), so they're their own meshes, built after the merge

  // ---- steps and the kakezukuri stage on its stilts -----------------------------------------
  for(let i=0;i<STAIRS.n;i++){const h=(i+1)*STAIRS.rise;
    b.add('stone',new THREE.BoxGeometry(2*STAIRS.hx,h,.5),0,h/2,STAIRS.z0-.25-.5*i);}
  {const w=2*(STAGE.hx+.5),d=STAGE.z0-STAGE.z1+.5,zc=(STAGE.z0+STAGE.z1)/2-.25;
    b.add('wood',tile(new THREE.BoxGeometry(w,.25,d),1),0,STAGE.y-.125,zc);
    for(let x=-STAGE.hx;x<=STAGE.hx+.01;x+=STAGE.hx/3)for(let z=STAGE.z0-.4;z>=STAGE.z1;z-=3.4){
      b.add('wood',new THREE.CylinderGeometry(.2,.22,16,8),x,STAGE.y-8.2,z);}
    for(let y=-2;y>-14;y-=4)for(const z of[STAGE.z0-.4,STAGE.z1+.4])b.add('wood',new THREE.BoxGeometry(w,.25,.25),0,y,z); // nuki crossbeams
    for(let y=-2;y>-14;y-=4)for(const s of[-1,1])b.add('wood',new THREE.BoxGeometry(.25,.25,d),s*STAGE.hx,y,zc);
    // railing: both sides and the front (open over the steps)
    const rail=(x0,z0,x1,z1)=>{const len=Math.hypot(x1-x0,z1-z0),a=Math.atan2(x1-x0,z1-z0),n=Math.ceil(len/1.6);
      for(const y of[.55,1.0])b.add(y>.9?'red':'black',new THREE.BoxGeometry(.1,.1,len),(x0+x1)/2,STAGE.y+y,(z0+z1)/2,0,a,0);
      for(let i=0;i<=n;i++){const t=i/n;b.add('red',new THREE.BoxGeometry(.13,1.05,.13),x0+(x1-x0)*t,STAGE.y+.52,z0+(z1-z0)*t);}};
    for(const s of[-1,1]){rail(s*(STAGE.hx+.35),STAGE.z0,s*(STAGE.hx+.35),STAGE.z1);rail(s*(STAGE.hx+.35),STAGE.z0+.2,s*STAIRS.hx,STAGE.z0+.2);}}

  // ---- main hall (hondo): two-tier roof, behind the stage ------------------------------------
  {const z=-35,hx=7,hz=4.5,fy=STAGE.y;
    b.add('stone',new THREE.BoxGeometry(2*hx+1,fy-.01,2*hz+1),0,(fy-.01)/2,z); // a hair under the stage floor (no z-fighting)
    b.add('wood',new THREE.BoxGeometry(2*hx,.2,2*hz),0,fy+.1,z);
    for(let i=0;i<=6;i++)for(const s of[-1,1])b.add('red',new THREE.CylinderGeometry(.2,.22,3.6,10),-hx+i*hx/3,fy+1.9,z+s*hz);
    b.add('plaster',new THREE.BoxGeometry(2*hx-.6,3.2,2*hz-.6),0,fy+1.8,z-.3);
    for(let i=0;i<3;i++)b.add('wood',new THREE.BoxGeometry(2.1,2.6,.08),-hx/3*2+i*hx/3*2,fy+1.6,z+hz-.28); // lattice doors
    b.add('black',new THREE.BoxGeometry(2*hx+.4,.35,2*hz+.4),0,fy+3.75,z);
    b.add('roof',roofGeo(2*hx+3,hz+2.2,fy+3.9,fy+5.6,.35),0,0,z);
    b.add('red',new THREE.BoxGeometry(2*hx-2,1.1,2*hz-2),0,fy+6.1,z);
    b.add('roof',roofGeo(2*hx-.5,hz+.8,fy+6.6,fy+8.6,.3),0,0,z);
    b.add('gold',new THREE.BoxGeometry(2*hx-.6,.12,.14),0,fy+8.55,z);}

  // ---- the cliff behind and its waterfall -----------------------------------------------------
  // two peaks either side of the hall, leaving the sky over it open for the moon (main.js MOON_DIR)
  b.add('cliff',rockGeo(9,12,44,20,3.2),-15,22,-48);b.add('cliff',rockGeo(7,10,36,16,2.6),14,14,-52);
  b.add('moss',new THREE.CircleGeometry(9.4,28).rotateX(-Math.PI/2),-15,21.97,-48);

  // ---- build: one mesh per material ---------------------------------------------------------
  for(const k in b.P){const mesh=new THREE.Mesh(mergeGeos(b.P[k]),MAT[k]);mesh.name='tk_'+k;
    mesh.receiveShadow=true;mesh.castShadow=!['cliff','moss','flag','gravel','water','wet'].includes(k);group.add(mesh);}
  const wtex=waterfallTexture();
  const fall=new THREE.Mesh(new THREE.PlaneGeometry(5,48),new THREE.MeshBasicMaterial({map:wtex,transparent:true,opacity:.85,depthWrite:false,side:THREE.DoubleSide}));
  fall.position.set(-9.5,-2,-40.6);group.add(fall);
  // floating stones drifting round the rock
  const stones=[];
  for(let i=0;i<6;i++){const a=i*1.05+R(-.3,.3),d=R(32,46),s=R(1.4,3.4);
    const m=new THREE.Mesh(rockGeo(s,s*.2,s*2.6,9,s*.25),MAT.cliff);
    const top=new THREE.Mesh(new THREE.CircleGeometry(s+.15,18).rotateX(-Math.PI/2),MAT.moss);m.add(top);
    m.position.set(Math.sin(a)*d,R(-9,3),Math.cos(a)*d-4);m.userData={y:m.position.y,ph:R(0,6.28)};
    m.castShadow=true;group.add(m);stones.push(m);}

  const portal=makePortal(4.0,4.4);portal.position.set(0,2.2,GATE_Z);group.add(portal);

  // ---- night: warm glow round every lantern (additive sprites, in noInk) + a few real lights ---
  // Only three PointLights (one on phones: `lite`), no shadows; the rest is glow + the unlit
  // lantern boxes. They live in the zone group, so they're off while another area is shown.
  const glowTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
    const gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,220,170,1)');gr.addColorStop(.25,'rgba(255,184,106,.55)');gr.addColorStop(1,'rgba(255,160,80,0)');
    g.fillStyle=gr;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);})();
  const glowMat=new THREE.SpriteMaterial({map:glowTex,color:0xffb86a,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.75,fog:false}); // additive + fog would add the fog colour
  const glows=[];
  for(const [x,y,z,s] of glowAt){const sp=new THREE.Sprite(glowMat);sp.position.set(x,y,z);sp.scale.setScalar(1.5*s);group.add(sp);glows.push(sp);}
  const warm=new THREE.Color(0xffb86a).convertSRGBToLinear();
  const LIGHTS=lite?[[0,3.6,-21]]:[[BELL.x+1.2,3.2,BELL.z+1.5],[0,3.4,-29],[0,3.6,-19]]; // bell tower, hall front, stage
  const plights=LIGHTS.map(([x,y,z])=>{const l=new THREE.PointLight(warm,1.6,15,1.6);l.position.set(x,y,z);group.add(l);return l;});
  let dimK=0; // the eclipse (boss phase 2) dims the lanterns

  // ---- the bell (梵鐘) and its striking log: ring() swings the log into it ----------------------
  // Bell hangs from a pivot at the crossbeam (sways after a strike); the shumoku hangs on two ropes
  // from a pivot .7 m above it and swings about local z (+ = pulled back, away from the bell).
  const bellPiv=new THREE.Group(),logPiv=new THREE.Group();
  {const {x,z}=BELL;
    const prof=[[0,1.7],[.22,1.68],[.4,1.55],[.47,1.2],[.5,.6],[.55,.15],[.6,0],[.56,0],[.5,.15],[.45,.6],[.42,1.2],[.36,1.52],[0,1.6]]
      .map(([r,y])=>new THREE.Vector2(r,y));
    const bg=mergeGeos([new THREE.LatheGeometry(prof,18).translate(0,-1.77,0),new THREE.TorusGeometry(.12,.04,6,12)]);
    const bell=new THREE.Mesh(bg,MAT.bronze);bell.castShadow=true;bell.receiveShadow=true;bellPiv.add(bell);
    bellPiv.position.set(x,3.62,z);group.add(bellPiv);
    const lg=new THREE.Mesh(new THREE.CylinderGeometry(.11,.11,1.6,8).rotateZ(Math.PI/2).translate(0,-.7,0),MAT.wood);lg.castShadow=true;
    const rope=mergeGeos([-1,1].map(s=>new THREE.CylinderGeometry(.015,.015,.7,4).translate(s*.6,-.35,0)));
    logPiv.add(lg,new THREE.Mesh(rope,MAT.black));logPiv.position.set(x+1.3,3.3,z);group.add(logPiv);}
  // three moon-silver rings racing out from the bell (additive, noInk)
  const ringGeo=new THREE.RingGeometry(.9,1,64).rotateX(-Math.PI/2),rings=[];
  for(let i=0;i<3;i++){const m=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({color:0xc9c3e6,transparent:true,opacity:0,
    blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}));
    m.visible=false;m.renderOrder=2;m.position.set(BELL.x,.15,BELL.z);group.add(m);rings.push(m);}
  const RING={pull:.45,hit:.62,life:1.6,gap:.28,r:20,cd:5}; // timing (s) of a strike, ring life/stagger/radius
  let bellT=-1,bellCd=0,onRing=null;

  // ---- lantern props ---------------------------------------------------------------------------
  // tōrō nagashi: 12 paper lanterns drifting down the stream (+x), appearing below the stepping
  // stones and fading out at the far end; lanes clear of the bridge piers. Sky lanterns: 40 rising
  // slowly behind the hall and fading out high up. One InstancedMesh + one Points (glow) per set.
  const paper=0xffb878;
  function lanternSet(geo,n){
    const mesh=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,fog:false}),n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;group.add(mesh);
    const pos=new Float32Array(n*3),col=new Float32Array(n*3),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(col,3)); // colour = per-lantern fade (additive)
    const pts=new THREE.Points(g,new THREE.PointsMaterial({map:glowTex,color:0xffb86a,vertexColors:true,size:1,transparent:true,depthWrite:false,
      blending:THREE.AdditiveBlending,fog:false}));pts.frustumCulled=false;group.add(pts);
    return{mesh,pts,pos,col,n};}
  const colored=(g,hex)=>{const c=new THREE.Color(hex),n=g.attributes.position.count,a=new Float32Array(n*3);
    for(let i=0;i<n;i++)a.set([c.r,c.g,c.b],i*3);g.setAttribute('color',new THREE.BufferAttribute(a,3));return g;};
  const boatGeo=mergeGeos([colored(new THREE.BoxGeometry(.3,.32,.3).translate(0,.24,0),paper),
    colored(new THREE.BoxGeometry(.42,.08,.42).translate(0,.04,0),0x2a1d16),colored(new THREE.BoxGeometry(.33,.03,.33).translate(0,.415,0),0x2a1d16)]);
  const skyGeo=mergeGeos([colored(new THREE.CylinderGeometry(.24,.17,.55,8),paper),colored(new THREE.CylinderGeometry(.175,.175,.04,8).translate(0,-.29,0),0x3a2a20)]);
  const boats=lanternSet(boatGeo,12),sky=lanternSet(skyGeo,40);boats.pts.material.size=.9;sky.pts.material.size=1.4;
  const RIVER={x0:-5.2,x1:9.6,lanes:[13.25,14.4,15.55],speed:.32};
  const boatS=[...Array(12)].map((_,i)=>({u:i/12+Math.random()*.05,lane:RIVER.lanes[i%3]+(Math.random()-.5)*.3,ph:Math.random()*6.28,sp:RIVER.speed*(.85+Math.random()*.3)}));
  const newSky=(s,born)=>{let x,z;do{x=(Math.random()-.5)*30;z=-30-Math.random()*22;} // not inside the cliffs; start over the hall roof
    while(Math.hypot(x+15,z+48)<13||Math.hypot(x-14,z+52)<11);
    return Object.assign(s,{x,z,y:born?11+Math.random()*27:11,v:.35+Math.random()*.3,ph:Math.random()*6.28});};
  const skyS=[...Array(40)].map(()=>newSky({},true));
  const _m=new THREE.Matrix4(),_q=new THREE.Quaternion(),_e=new THREE.Euler(),_p=new THREE.Vector3(),_s=new THREE.Vector3();
  // glow fade g is pre-gamma'd: realism.js mgLin()s vertex colours
  function placeSet(S,set,fn){let k=0;for(let i=0;i<set.n;i++){const r=fn(S[i]);
      _q.setFromEuler(_e.set(r.rx||0,r.ry||0,r.rz||0));_p.set(r.x,r.y,r.z);_s.setScalar(Math.max(1e-3,r.a)); // in/out = grow/shrink (one material for all)
      set.mesh.setMatrixAt(i,_m.compose(_p,_q,_s));set.pos[i*3]=r.x;set.pos[i*3+1]=r.y+(r.gy||0);set.pos[i*3+2]=r.z;const g=Math.pow(Math.max(0,r.a)*(r.glow??1),1/2.2);set.col[i*3]=set.col[i*3+1]=set.col[i*3+2]=g;k+=r.a;}
    set.mesh.instanceMatrix.needsUpdate=true;set.pts.geometry.attributes.position.needsUpdate=true;set.pts.geometry.attributes.color.needsUpdate=true;return k/set.n;}

  // ---- collision (world coords) ------------------------------------------------------------
  const ok=(x,z)=>walk(x,z-Z);
  const inArea=(x,z)=>Math.abs(z-Z)<80&&Math.abs(x)<80;
  const solids=solidsL.map(([x,z,r])=>({x,z:Z+z,r}));
  // six shades: three in the courtyard, three on the stage; then the boss and his Shadow Split
  // copies (fake: hidden until a split, they burst at one hit and their blades do no harm)
  const EYES={eyeFwd:.232,eyeUp:.075,eyeSide:.045}; // eyeFwd: the mask face is ~.23 (×scale .31 m) ahead of the Head bone
  const kage={name:'Kage-Shogun',title:'影将軍 &nbsp;KAGE-SHOGUN',body:'kage',
    awake:'<small>月蝕</small>The moon is eaten',fall:'<small>静寂</small>The shadow returns to the moon',
    hp:600,scale:1.35,r:.5,h:[.2,2.5],solidR:.45,tough:true,aggro:13,leash:30,reach:2.6,walk:2.1,run:4.6,
    eye:0xff3b2f,...EYES,tint:[.43,.31,.66],atk:{dmg:[15,21],rate:1.05},
    skills:{phase2:.5,
      // Crescent Cut: a fan of radius r (arc°, arc2° in phase 2) fills for `wind` s, then one wide cut;
      // phase 2 adds a return cut after `gap` s
      crescent:{cd:6,max:6,wind:.9,gap:.5,r:7,arc:120,arc2:150,dmg:[18,24]},
      // Shadow Split: `count` bodies (one real) rise from ink pools round you, +1 in phase 2
      split:{cd:15,max:9,count:3,life:12},
      dash:{cd:7,min:4,max:11,wind:.9,speed:13,w:1.3,dmg:[16,22]}}};
  const shadow={fake:true,body:'kage',hp:1,scale:1.35,r:.5,h:[.2,2.5],solidR:.45,aggro:30,leash:60,reach:2.6,walk:2.1,run:4.6,
    eye:0xa77bff,...EYES,atk:{dmg:[0,0],rate:1.05}};
  const SH={x:0,z:Z-27}; // the copies' posts (unused: they rise where the split puts them)
  const spawns=[{x:-3,z:Z+6},{x:5,z:Z+2},{x:2,z:Z-5},{x:-4,z:Z-19},{x:4,z:Z-22},{x:0,z:Z-26},
    {x:0,z:Z-24,kind:kage},...[0,1,2,3].map(()=>({...SH,kind:shadow}))];

  let time=0;
  return{
    zone,group,ok,inArea,groundH:(x,z)=>Y+floor(x,z-Z),solids,spawns,portal,noInk:[portal,fall,...glows,...rings,boats.mesh,boats.pts,sky.mesh,sky.pts],
    stream:(x,z)=>{const l=z-Z;return l>STREAM.z0-.6&&l<STREAM.z1+.6&&Math.abs(x)<STREAM.hx+.6;}, // keep grass cards out of the water
    arrive:{x:0,z:Z+34.5,face:Math.PI},           // facing in, toward the moon
    gate:{z:Z+GATE_Z,half:1.9},                    // back out through here -> the grove's moon gate
    hall:{x:0,z:Z+HALL.z,half:HALL.half,y:Y+STAGE.y,out:{x:0,z:Z+HALL.z+2.6,face:0}}, // through the door -> Raiden-dake; back from it you arrive on the stage facing out
    addBackdrop(mesh){mesh.updateWorldMatrix(true,false);const c=mesh.clone();
      mesh.matrixWorld.decompose(c.position,c.quaternion,c.scale);c.position.z+=Z-66;zone.add(c);},
    dim(k){dimK=k;for(const l of plights)l.intensity=1.6*(1-.7*k);},
    update(dt){time+=dt;
      for(const s of stones){const u=s.userData;s.position.y=u.y+Math.sin(time*.35+u.ph)*.6;s.rotation.y+=dt*.02;}
      wtex.offset.y-=dt*1.1;
      glowMat.opacity=(.68+.07*Math.sin(time*2.7)+.04*Math.sin(time*7.3))*(1-.65*dimK); // a slow candle flicker
      portal.userData.mat.uniforms.t.value=time;
      // the bell: pull the log back, swing it in, the bell sways and the rings race out
      bellCd=Math.max(0,bellCd-dt);
      if(bellT>=0){const t=bellT+=dt,P=RING.pull,H=RING.hit,a=t-H;
        logPiv.rotation.z=t<P?.55*Math.sin(t/P*Math.PI/2):t<H?.55*(1-((t-P)/(H-P))**2):.18*Math.sin(a*6)*Math.exp(-a*2.5);
        bellPiv.rotation.z=t<H?0:-.06*Math.sin(a*5)*Math.exp(-a*1.1);
        if(t>=H&&onRing){const f=onRing;onRing=null;f();}
        rings.forEach((m,i)=>{const u=(a-i*RING.gap)/RING.life;m.visible=u>0&&u<1;
          if(m.visible){m.scale.setScalar(.5+RING.r*(1-(1-u)**2));m.material.opacity=(1-u)*(.55-i*.12);}});
        if(a>RING.life+2*RING.gap&&a>4){bellT=-1;logPiv.rotation.z=0;bellPiv.rotation.z=0;}}
      // drifting lanterns: bob on the water, turn slowly; grow in below the stones, shrink out at the end
      const lit=1-.6*dimK;
      placeSet(boatS,boats,s=>{s.u+=dt*s.sp/(RIVER.x1-RIVER.x0);if(s.u>1){s.u-=1;s.lane=RIVER.lanes[Math.random()*3|0]+(Math.random()-.5)*.3;}
        const x=RIVER.x0+(RIVER.x1-RIVER.x0)*s.u,a=Math.min(1,s.u/.06,(1-s.u)/.06);
        return{x,y:.07+Math.sin(time*1.6+s.ph)*.02,z:s.lane+Math.sin(time*.4+s.ph)*.12,rx:Math.sin(time*1.3+s.ph)*.05,ry:time*.15+s.ph,rz:Math.cos(time*1.1+s.ph)*.05,a,gy:.25,glow:lit};});
      placeSet(skyS,sky,s=>{s.y+=s.v*dt;if(s.y>40)newSky(s,false);
        const a=Math.min(1,(s.y-11)/2,(40-s.y)/8);
        return{x:s.x+Math.sin(time*.3+s.ph)*.8,y:s.y,z:s.z+Math.cos(time*.25+s.ph)*.5,rz:Math.sin(time*.7+s.ph)*.06,a,glow:lit*(.85+.15*Math.sin(time*3+s.ph*5))};});},
    // E near the bell: returns false while it's still sounding. cb() fires as the log strikes
    bell:{x:BELL.x,z:Z+BELL.z,
      busy:()=>bellT>=0||bellCd>0,
      ring(cb){if(bellT>=0||bellCd>0)return false;bellT=0;bellCd=RING.cd;onRing=cb||null;return true;},
      reset(){bellT=-1;bellCd=0;onRing=null;logPiv.rotation.z=0;bellPiv.rotation.z=0;for(const m of rings)m.visible=false;}},
  };
}
