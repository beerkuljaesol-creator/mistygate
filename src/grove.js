// The Bamboo Grove: the third area, past the shrine's back gate (opens when the Oni falls).
// Its own floating rock far out in the mist (group at (0, Y, Z), the player arrives at the +z
// end facing -z): an arrival torii on a small plaza, a path winding through dense bamboo past
// jizo statues and lanterns, then a clearing with a pond and a three-storey pagoda, guarded by
// ink shades and the Turtle Warrior (src/turtle.js). Built like shrine.js (merged per material, same helpers).
//   ok(x,z) / groundH(x,z): walkable area + floor height (world coords)
//   solids, spawns, gate (arrival torii: back to the shrine), arrive, update(dt)
import * as THREE from 'three';
import { builder, mergeGeos, facet, jitter, rockGeo, blob, kasagi, makePortal, R, realMaker } from './shrine.js';

export const GROVE={Z:840,Y:8};
const GATE_Z=34;                                  // local z of the arrival torii
const CL={x:0,z:-24,r:14.5};                      // the clearing
const POND={x:-6,z:-27,r:4.3},PAGODA={x:7,z:-33,h:3};
const MOON={z:-38.6,cy:1.75,r:1.6,half:1.2};        // the moon gate -> Taki-dera (local)
// the path: from the plaza (l 27) winding down to the clearing (l -12)
const pathX=l=>3.2*Math.sin((l-27)*.11);
const PATH={from:-12,to:27,half:2.1};

function bambooTexture(){
  const c=document.createElement('canvas');c.width=64;c.height=256;const g=c.getContext('2d');
  const gr=g.createLinearGradient(0,0,64,0);gr.addColorStop(0,'#6f8a55');gr.addColorStop(.45,'#9fb67a');gr.addColorStop(1,'#5a7244');
  g.fillStyle=gr;g.fillRect(0,0,64,256);
  for(let i=0;i<40;i++){g.fillStyle=`rgba(${R(30,80)|0},${R(50,90)|0},30,${R(.05,.15)})`;g.fillRect(R(0,64),R(0,256),R(1,3),R(20,90));} // long streaks
  // the node: a dark ring with a pale swelling above it (one node per texture repeat)
  g.fillStyle='rgba(40,48,28,.85)';g.fillRect(0,250,64,6);g.fillStyle='rgba(225,230,190,.55)';g.fillRect(0,240,64,8);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}
function earthTexture(){
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
  g.fillStyle='#a3937a';g.fillRect(0,0,256,256);
  for(let i=0;i<3500;i++){const v=R(110,200)|0;g.fillStyle=`rgba(${v},${v-10},${v-28},.5)`;g.fillRect(R(0,256),R(0,256),R(1,3),R(1,3));}
  for(let i=0;i<140;i++){g.fillStyle=`rgba(90,110,60,${R(.15,.35)})`;g.beginPath();g.ellipse(R(0,256),R(0,256),R(2,6),R(1,2),R(0,3),0,7);g.fill();} // fallen leaves
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}
function leafTexture(){
  const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d');
  g.translate(16,16);g.rotate(-.7);g.scale(1,.28);
  const gr=g.createRadialGradient(0,0,0,0,0,15);gr.addColorStop(0,'#dfe7b6');gr.addColorStop(.6,'#9bb06a');gr.addColorStop(1,'rgba(120,140,80,0)');
  g.fillStyle=gr;g.beginPath();g.arc(0,0,15,0,7);g.fill();return new THREE.CanvasTexture(c);
}

export function createGrove({inkify,inkTex,real}){
  const {Z,Y}=GROVE;
  const zone=new THREE.Group(),group=new THREE.Group();group.position.set(0,Y,Z);zone.add(group);
  const L=realMaker(inkify,inkTex,real);
  const earth=real?null:earthTexture();
  const MAT={
    cliff:L(0x5f5b55,{},{drip:1.3},['cliff',{scale:1/5,normal:1.4,rough:[.3,.66]}]),
    stone:L(0x8f8b83,{},{drip:.5,scale:1/3},['rock',{scale:1/1.2,normal:1.2,rough:[.3,.6]}]),
    flag:L(0x9b968c,{},{drip:.3},['step',{scale:1/1.4,normal:1.2,rough:[.3,.6],tint:.85}]),
    moss:L(0x58603f,{},{wash:.5,drip:0,sat:.75},['moss',{scale:1/1.2,normal:1.1,rough:[.15,.8],macro:.8,tint:.85}]),
    earth:L(real?0x6b5844:0xffffff,real?{}:{map:earth},{wash:.3,drip:0,sat:.7},['earth',{scale:1/2.2,normal:1.3,rough:[.2,.75],macro:.6}]),
    bamboo:L(0xffffff,{map:bambooTexture(),rough:.45},{wash:.25,drip:0,sat:.55}),
    leaf:L(0x86a65e,{side:THREE.DoubleSide,rough:.6},{wash:.2,drip:0,sat:.45}),
    red:L(0xb3261e,{},{drip:0,wash:.5},['lacquer',{scale:1/.8,normal:.6,rough:[.55,.08],detail:.6,macro:.2}]),
    black:L(0x1f1b19,{},{drip:0,wash:.5},['lacquer',{scale:1/.8,normal:.6,rough:[.6,.1],detail:.5,macro:.2}]),
    wood:L(0x5b4535,{},{wash:.6,drip:0,scale:1/2},['wood',{scale:1/1.4,normal:1,rough:[.4,.4]}]),
    roof:L(0x34333a,{},{wash:.7,drip:0,scale:1/3},['roof',{scale:1/1.6,normal:1.4,rough:[.5,.25]}]),
    plaster:L(0xe8e0cf,{},{wash:.4,drip:0},['plaster',{scale:1/1.5,normal:1,rough:[.3,.65]}]),
    straw:L(0xc9b37c,{},{wash:.3,drip:0},['grass',{scale:1/.8,normal:1,rough:[.2,.75],tint:1.4}]),
    paper:L(0xf6f3ec,{side:THREE.DoubleSide,rough:.9}),
    light:new THREE.MeshBasicMaterial({color:0xffcf8a}),gold:new THREE.MeshBasicMaterial({color:0xcbb47a}),
    water:new THREE.MeshBasicMaterial({color:0xaab8b2}),
  };
  const b=builder(),solidsL=[];const solid=(x,z,r)=>solidsL.push([x,z,r]);

  // ---- the rock: plaza, path, clearing -------------------------------------------------
  const ROCKS=[[0,30,8,1.5,14,1],[0,9,12,2,20,1.2],[0,-24,19.5,3,28,1.6]];
  for(const [x,z,rt,rb,h,amp] of ROCKS){
    b.add('cliff',rockGeo(rt,rb,h,16,amp),x,0,z);
    b.add('moss',new THREE.CircleGeometry(rt+.5,32).rotateX(-Math.PI/2),x,-.03,z);
  }
  const onRock=(x,z,m)=>ROCKS.some(([cx,cz,r])=>Math.hypot(x-cx,z-cz)<r-m);
  // walkable (local coords); m widens it (for keeping bamboo off the path)
  const walk=(x,l,m=0)=>{
    if(x*x+(l-30)*(l-30)<(6+m)*(6+m))return true;
    if(l>PATH.from-m&&l<PATH.to+m&&Math.abs(x-pathX(l))<PATH.half+m)return true;
    return Math.hypot(x-CL.x,l-CL.z)<CL.r+m;
  };
  // trodden earth: plaza disc, path strip, clearing disc
  {const tile=(g,s)=>{const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*s,uv.getY(i)*s);return g;};
    b.add('earth',tile(new THREE.CircleGeometry(6.2,32).rotateX(-Math.PI/2),3),0,.02,30);
    b.add('earth',tile(new THREE.CircleGeometry(CL.r+.3,48).rotateX(-Math.PI/2),7),CL.x,.02,CL.z);
    // the path as a ribbon following pathX
    const N=60,pos=[],uv=[],idx=[];
    for(let i=0;i<=N;i++){const l=PATH.from-1+(PATH.to+2-PATH.from)*i/N,x=pathX(l),dx=(pathX(l+.1)-x)/.1,k=1/Math.hypot(1,dx);
      for(const s of[-1,1]){pos.push(x+s*(PATH.half+.25)*k,.025,l-s*(PATH.half+.25)*dx*k);uv.push((s+1),l/2.2);}
      if(i){const a=(i-1)*2;idx.push(a,a+2,a+1,a+1,a+2,a+3);}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();if(g.attributes.normal.getY(0)<0)for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];
    g.setIndex(idx);g.computeVertexNormals();b.add('earth',g);
    // stepping stones down the middle of the path
    for(let l=PATH.to-1;l>PATH.from;l-=1.25)b.add('flag',new THREE.BoxGeometry(R(.8,1),.1,R(.6,.75)),pathX(l)+R(-.12,.12),.05,l,0,R(-.3,.3),0);
  }

  // ---- arrival torii (the way back to the shrine) --------------------------------------
  {const z=GATE_Z,hw=2.3,h=5.2,pr=.28;
    for(const s of[-1,1]){b.add('red',new THREE.CylinderGeometry(pr*.88,pr,h,14),s*hw,h/2,z);
      b.add('black',new THREE.CylinderGeometry(pr+.07,pr+.11,.5,14),s*hw,.25,z);solid(s*hw,z,pr+.15);}
    b.add('red',new THREE.BoxGeometry(2*hw+1.1,.3,.24),0,h-1.05,z);
    b.add('red',kasagi(hw+1.3,.34,.5),0,h,z);b.add('black',kasagi((hw+1.3)*1.03,.16,.58),0,h+.34,z);}

  // ---- bamboo: dense groves either side of the path and round the clearing --------------
  // one frond: a few narrow leaves fanned out along +z (low poly, flat-faceted)
  const frond=(()=>{const parts=[];for(let k=0;k<5;k++){const g=new THREE.ConeGeometry(.07,.75,3,1);g.rotateX(Math.PI/2);g.scale(1,.25,1);g.rotateY((k-2)*.32);g.translate(Math.sin((k-2)*.32)*.3,0,Math.cos((k-2)*.32)*.3);parts.push(g.toNonIndexed());}return facet(mergeGeos(parts));})();
  function bamboo(x,z){
    const h=R(8,13),r=R(.07,.12),lx=R(-.07,.07),lz=R(-.07,.07);
    const g=new THREE.CylinderGeometry(r*.8,r,h,6,1,true),uv=g.attributes.uv;
    const rep=h/R(1.1,1.5);for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i),uv.getY(i)*rep);
    b.add('bamboo',g,x+lx*h/2,h/2,z+lz*h/2,lz,0,-lx);
    // leaf sprays near the top: narrow drooping fronds fanned round short twigs
    for(let i=0;i<7;i++){const a=R(0,6.28),y=h*R(.55,1),d=R(.25,.9),cx=x+lx*y+Math.sin(a)*d,cz=z+lz*y+Math.cos(a)*d;
      for(let j=0;j<3;j++){const ya=a+R(-.9,.9);
        b.add('leaf',frond,cx+Math.sin(ya)*.35,y-.15-j*.12,cz+Math.cos(ya)*.35,R(.25,.6),ya,R(-.2,.2),R(.8,1.2));}}
  }
  let placed=0;
  for(let i=0;i<1400&&placed<330;i++){const x=R(-20,20),z=R(-44,39);
    if(!onRock(x,z,.8)||walk(x,z,1.3))continue;
    // the far side of the clearing stays a bit open so the pagoda shows from the path
    if(Math.hypot(x-PAGODA.x,z-PAGODA.z)<4.5)continue;
    bamboo(x,z);placed++;}
  // small clumps for the edges of the trodden ground (look denser from the path)
  for(let l=PATH.from+2;l<PATH.to-1;l+=1.7)for(const s of[-1,1]){const x=pathX(l)+s*R(3.4,4.2);if(onRock(x,l,.5))bamboo(x,l+R(-.5,.5));}

  // ---- jizo statues along the path (red bibs), stone lanterns --------------------------
  function jizo(x,z,a,s=1){
    b.add('stone',new THREE.BoxGeometry(.6,.25,.5),x,.125*s,z,0,a,0,s);
    b.add('stone',new THREE.CylinderGeometry(.2,.26,.75,8),x,.62*s,z,0,a,0,s);
    b.add('stone',new THREE.SphereGeometry(.2,10,8),x,1.14*s,z,0,a,0,s);
    b.add('red',new THREE.ConeGeometry(.29,.34,8,1,true),x+Math.sin(a)*.04*s,.88*s,z+Math.cos(a)*.04*s,0,a,0,s);
  }
  for(const [l,s] of[[22,1],[21.3,1],[20.6,1],[9,-1],[8.2,-1],[-4,1]]){const x=pathX(l)+s*2.6,a=s>0?-Math.PI/2:Math.PI/2;jizo(x,l,a);}
  function lantern(x,z,s=1){
    const A=(m,g,y)=>b.add(m,g,x,y*s,z,0,0,0,s);
    A('stone',new THREE.BoxGeometry(.9,.25,.9),.125);A('stone',new THREE.CylinderGeometry(.16,.22,1.0,6),.75);
    A('stone',new THREE.CylinderGeometry(.42,.32,.18,6),1.34);
    for(const [cx,cz] of[[-1,-1],[1,-1],[-1,1],[1,1]])b.add('stone',new THREE.BoxGeometry(.1,.5,.1),x+cx*.21*s,1.68*s,z+cz*.21*s,0,0,0,s);
    A('light',new THREE.BoxGeometry(.36,.4,.36),1.68);A('stone',new THREE.ConeGeometry(.62,.42,6),2.14);A('stone',new THREE.SphereGeometry(.12,8,6),2.42);
  }
  for(const s of[-1,1])lantern(s*3.6,27.2);
  for(const l of[15,3])lantern(pathX(l)-2.7,l,.9);
  for(const [x,z] of[[-4,-11.5],[4.5,-12],[11,-20],[-12,-19]]){lantern(x,z,1.1);solid(x,z,.6);}

  // ---- the pond (with rocks round it and a little stone bridge of stepping slabs) -------
  b.add('water',new THREE.CircleGeometry(POND.r,32).rotateX(-Math.PI/2),POND.x,.04,POND.z);
  for(let i=0;i<16;i++){const a=i/16*6.28+R(-.1,.1),r=POND.r+R(.05,.35);
    b.add('stone',blob(R(.3,.6),.3),POND.x+Math.sin(a)*r,.12,POND.z+Math.cos(a)*r,0,0,0,1,.55,1);}
  solid(POND.x,POND.z,POND.r-.2);

  // ---- three-storey pagoda ---------------------------------------------------------------
  {const {x,z}=PAGODA;
    b.add('stone',new THREE.BoxGeometry(5.4,.7,5.4),x,.35,z);
    for(let k=0;k<3;k++)b.add('stone',new THREE.BoxGeometry(2,.22*(k+1),.45),x,.11*(k+1),z+2.95+.45*(2-k));
    let y=.7;
    for(let s=0;s<3;s++){const w=3.8-s*.7,hh=2.1-s*.25;
      b.add('plaster',new THREE.BoxGeometry(w,hh,w),x,y+hh/2,z);
      for(const [cx,cz] of[[-1,-1],[1,-1],[-1,1],[1,1]])b.add('red',new THREE.BoxGeometry(.22,hh,.22),x+cx*w/2,y+hh/2,z+cz*w/2);
      b.add('red',new THREE.BoxGeometry(w+.1,.25,w+.1),x,y+hh-.12,z);
      // front door panel + railing
      b.add('wood',new THREE.BoxGeometry(w*.35,hh*.6,.06),x,y+hh*.38,z+w/2+.03);
      y+=hh;
      // roof: wide square hip roof with lifted corners (a 4-sided cone, flattened) + black eave
      const rw=w*1.05+1.5;
      b.add('black',new THREE.BoxGeometry(rw*1.42,.18,rw*1.42),x,y+.05,z,0,0,0);
      b.add('roof',new THREE.ConeGeometry(rw,.95,4,1),x,y+.55,z,0,Math.PI/4,0);
      for(const [cx,cz] of[[-1,-1],[1,-1],[-1,1],[1,1]])b.add('black',new THREE.BoxGeometry(.2,.16,.9),x+cx*rw*.68,y+.22,z+cz*rw*.68,.35*cz,Math.atan2(cx,cz),0);
      y+=.5;
    }
    // sorin: the spire with its rings
    b.add('gold',new THREE.CylinderGeometry(.07,.09,3,8),x,y+1.5,z);
    for(let i=0;i<7;i++)b.add('gold',new THREE.TorusGeometry(.26-i*.015,.04,6,14).rotateX(Math.PI/2),x,y+.5+i*.3,z);
    b.add('gold',new THREE.SphereGeometry(.16,10,8),x,y+3.1,z);
    solid(x,z,3.3);
  }
  // a great stone in the clearing, bound with a straw rope
  {const x=-7,z=-36;b.add('stone',blob(1.8,.2),x,1.3,z,0,.4,0,1,.9,1);
    b.add('straw',new THREE.TorusGeometry(1.62,.12,6,26).rotateX(Math.PI/2),x,1.55,z);
    for(let i=0;i<5;i++){const a=i*1.2;b.add('paper',new THREE.PlaneGeometry(.15,.45),x+Math.sin(a)*1.7,1.25,z+Math.cos(a)*1.7,0,a,0);}
    solid(x,z,1.9);}

  // ---- the moon gate (marumon) at the back of the clearing: the way on to Taki-dera -------
  // A short plaster wall with a round opening; main.js seals it (red 月) until the Turtle falls.
  // Built without R() so the seeded random sequence (and so the bamboo above) is unchanged.
  {const z=MOON.z,hw=4.5,h=3.8,d=.5;
    const s=new THREE.Shape();s.moveTo(-hw,0);s.lineTo(hw,0);s.lineTo(hw,h);s.lineTo(-hw,h);s.lineTo(-hw,0);
    const hole=new THREE.Path();hole.absarc(0,MOON.cy,MOON.r,0,Math.PI*2,true);s.holes.push(hole);
    const g=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:false,curveSegments:40});g.translate(0,0,-d/2);
    b.add('plaster',g,0,0,z);
    b.add('red',new THREE.TorusGeometry(MOON.r+.02,.09,8,48),0,MOON.cy,z+d/2);
    b.add('red',new THREE.TorusGeometry(MOON.r+.02,.09,8,48),0,MOON.cy,z-d/2);
    for(const sx of[-1,1])b.add('stone',new THREE.BoxGeometry(hw-MOON.half+.15,.3,d+.3),sx*(hw+MOON.half+.15)/2,.15,z); // sill, open where you walk through
    b.add('black',new THREE.BoxGeometry(2*hw+.6,.22,d+.7),0,h+.08,z);
    b.add('roof',new THREE.ConeGeometry(.9,.5,4,1),0,h+.4,z,0,Math.PI/4,0,(2*hw+.4)/1.27,1,(d+.9)/1.27);
    for(const sx of[-1,1])solid(sx*2.6,z,.6);}

  // ---- build: one mesh per material -----------------------------------------------------
  for(const k in b.P){const mesh=new THREE.Mesh(mergeGeos(b.P[k]),MAT[k]);mesh.name='gr_'+k;
    mesh.receiveShadow=true;mesh.castShadow=!['cliff','moss','earth','flag','water'].includes(k);group.add(mesh);
    if(k==='leaf')mesh.castShadow=false;} // thousands of leaf tufts: a shadow map full of noise
  // floating stones drifting round the rock
  const stones=[];
  for(let i=0;i<6;i++){const a=i*1.05+R(-.3,.3),d=R(30,44),s=R(1.4,3.4);
    const m=new THREE.Mesh(rockGeo(s,s*.2,s*2.6,9,s*.25),MAT.cliff);
    const top=new THREE.Mesh(new THREE.CircleGeometry(s+.15,18).rotateX(-Math.PI/2),MAT.moss);m.add(top);
    m.position.set(Math.sin(a)*d,R(-9,3),Math.cos(a)*d-6);m.userData={y:m.position.y,ph:R(0,6.28)};
    m.castShadow=true;group.add(m);stones.push(m);}

  // drifting bamboo leaves (in noInk via `leaves`)
  const NL=160,lp=new Float32Array(NL*3);
  const resetLeaf=(i,top)=>{lp[i*3]=R(-18,18);lp[i*3+1]=top?R(8,12):R(0,12);lp[i*3+2]=R(-42,36);};
  for(let i=0;i<NL;i++)resetLeaf(i,false);
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.BufferAttribute(lp,3));
  const leaves=new THREE.Points(lg,new THREE.PointsMaterial({map:leafTexture(),size:.2,transparent:true,depthWrite:false,alphaTest:.08}));
  leaves.frustumCulled=false;group.add(leaves);

  const portal=makePortal(4.0,4.4);portal.position.set(0,2.2,GATE_Z);group.add(portal);

  // ---- collision (world coords) -----------------------------------------------------------
  const ok=(x,z)=>{const l=z-Z;return walk(x,l)||(Math.abs(x)<MOON.half&&l>MOON.z-.8&&l<MOON.z+1.5);}; // + the way through the moon gate
  const inArea=(x,z)=>Math.abs(z-Z)<80&&Math.abs(x)<80;
  const solids=solidsL.map(([x,z,r])=>({x,z:Z+z,r}));
  const spawns=[{x:pathX(12),z:Z+12},{x:pathX(-2),z:Z-2},{x:-3,z:Z-17},{x:6,z:Z-21},{x:-1,z:Z-30},
    // the boss: the Turtle Warrior (turtle kaiju body from turtle.js, a jade-headed staff, a
    // green skill: Jade Tide; plus a shell-first charge down a green lane)
    {x:1,z:Z-25,kind:{name:'Turtle Warrior',title:'亀 &nbsp;TURTLE WARRIOR',body:'turtle',
      awake:'<small>亀</small>The Turtle Warrior awakens',fall:'<small>静寂</small>The Turtle Warrior returns to ink',
      hp:600,scale:.8,r:.95,h:[.2,2.3],solidR:.85,tough:true,home:true,aggro:12,leash:30,reach:2.9,walk:1.9,run:4.0,
      eye:0x7dffa0,eyeFwd:.39,eyeUp:.08,eyeSide:.15,tint:[.08,.5,.24],atk:{dmg:[16,22],rate:.95},
      skills:{phase2:.5,
        // Jade Tide: wind-up `wind` s (orb charges, a green circle r fills round him), the staff
        // comes down: hit inside r, then `waves` rings of jade spikes race outward
        jade:{cd:7,max:7.5,wind:1.1,r:3.4,waves:3,dmg:[20,26],spikeDmg:[13,17]},
        dash:{cd:6,min:4,max:11,wind:.9,speed:13,w:1.3,dmg:[18,24]}}}}];

  let time=0;
  return{
    zone,group,ok,inArea,groundH:()=>Y,solids,spawns,portal,noInk:[leaves,portal],
    arrive:{x:0,z:Z+30.5,face:Math.PI},          // facing down the path
    gate:{z:Z+GATE_Z,half:1.9},                   // back out through here -> the shrine
    // the moon gate: on through here -> Taki-dera; `out` = where you arrive coming back
    moon:{x:0,z:Z+MOON.z,y:Y+MOON.cy,r:MOON.r,half:MOON.half,out:{x:0,z:Z+MOON.z+2.4,face:0}},
    addBackdrop(mesh){mesh.updateWorldMatrix(true,false);const c=mesh.clone();
      mesh.matrixWorld.decompose(c.position,c.quaternion,c.scale);c.position.z+=Z-66;zone.add(c);},
    update(dt){time+=dt;
      for(const s of stones){const u=s.userData;s.position.y=u.y+Math.sin(time*.35+u.ph)*.6;s.rotation.y+=dt*.02;}
      for(let i=0;i<NL;i++){const j=i*3;
        lp[j+1]-=dt*(.45+(i%5)*.08);lp[j]+=dt*(.25+Math.sin(time*1.1+i)*.5);lp[j+2]+=dt*Math.cos(time*.8+i*1.3)*.35;
        if(lp[j+1]<.04||lp[j]>20)resetLeaf(i,true);}
      lg.attributes.position.needsUpdate=true;
      portal.userData.mat.uniforms.t.value=time;},
  };
}
