// 羅刹 RASETSU (the 5th character, weapon 'club'): a red oni mask, a tiger skin and a spiked iron kanabō. He uses the katana's
// machinery (carry, SWINGS, guard, parry: main.js `katana` IS the club) with the numbers below, so everything here is data
// and effects; the logic is in main.js, block "羅刹 RASETSU". Body + club: blender/make_rasetsu.py, onmyojidress.js.
import * as THREE from 'three';
import {createInkSpikes} from './inkspike.js';

// Like SWINGS in main.js (body frame, +z forward, -x his right), slower and heavier. pst = posture multiplier of the blow
// (combat -> enemies.js), quake = [radius] of ground shaken when the blow lands.
export const CLUB={
  len:1.04,reach:1.3,fat:.10, // club tip from the grip (m), blade tracker stretch, extra hit radius
  swings:[
    {name:'uchi-oroshi', // from behind the right shoulder down across the body
      hand:[[-.30,1.66,-.10],[-.10,1.42,.52],[.24,.98,.44]],dir:[[-.12,.42,-.90],[-.12,.58,.80],[.56,-.36,.74]],
      pole:[-.8,-.45,-.55],twist:[-.7,.6],bend:[-.14,.34],lunge:.4,drop:.14,lead:'R',stride:.6,pst:2,
      t:{wind:.28,strike:.44,hold:.56,dur:.94},dmg:[24,31]},
    {name:'nagi', // the wide return, left to right at chest height
      hand:[[.34,1.22,.12],[-.02,1.22,.58],[-.46,1.28,.26]],dir:[[.84,.06,-.54],[0,.02,1],[-.94,.12,-.2]],
      pole:[-.55,-.8,-.2],twist:[.75,-.8],bend:[.18,.04],lunge:.4,drop:.12,lead:'L',stride:.56,pst:2,
      t:{wind:.26,strike:.43,hold:.56,dur:.94},dmg:[24,31]},
    {name:'ji-uchi', // two-handed, straight overhead, into the ground
      hand:[[-.10,1.86,-.04],[-.07,1.58,.50],[-.04,1.02,.58]],dir:[[-.05,.30,-.95],[-.03,.74,.67],[0,-.60,.80]],
      pole:[-.75,-.4,-.4],twist:[-.2,.12],bend:[-.24,.50],lunge:.6,drop:.22,lead:'R',stride:.85,pst:2.2,quake:2.1,
      t:{wind:.38,strike:.54,hold:.80,dur:1.24},dmg:[40,52],big:true}],
  // the Ougi's blow (奈落): the same overhead out of a leap
  naraku:{name:'naraku',hand:[[-.08,1.92,-.06],[-.06,1.60,.50],[-.04,.98,.60]],dir:[[-.04,.10,-1],[-.03,.74,.67],[0,-.66,.75]],
    pole:[-.75,-.4,-.4],twist:[-.15,.1],bend:[-.34,.60],lunge:1.1,drop:0,lead:'R',stride:0,noLegs:true,pst:2,
    t:{wind:.52,strike:.68,hold:1.15,dur:1.7},dmg:[40,52],big:true},
  // the club rides on his right shoulder, one-handed; `hand`/`pole` replace the idle clip's arm
  carry:{idle:{hand:[-.40,1.28,.26],dir:[-.18,.78,-.60],pole:[-.75,-.7,-.05],edge:[0,0,1]}, // out beside the shoulder, not through its armour; edge = where the knuckles face (else down: the wrist bent back)
    walk:{hand:[-.40,1.29,.26],dir:[-.18,.78,-.60],pole:[-.75,-.7,-.05]},
    run:{hand:[-.41,1.28,.24],dir:[-.20,.72,-.66],pole:[-.75,-.7,-.15]},
    jump:{hand:[-.42,1.32,.23],dir:[-.22,.78,-.60],pole:[-.8,-.6,-.1]}},
  // 1 旋風 Senpū: `turns` turns in `dur` s, every turn its own attack round him; he can still walk
  senpu:{cd:7,in:.22,dur:1.35,out:.35,turns:3,r:1.75,speed:.8,dmg:[19,25],pst:1.6,
    pose:{hand:[-.34,1.22,.46],dir:[-.80,.02,.60],pole:[-.8,-.5,-.1],edge:[0,0,1]}},
  // 2 猛砕 Brutal Smash: feet planted, no jump: the club comes down on the floor. Press again while it falls or lies there and
  // he smashes again, up to three times, each one bigger (quake = radius); the third tears a burning rift open ahead of
  // him: len m long at `speed` m/s, half width w + grow per metre, its own attack. Played as SWINGS[5..7].
  brutal:{cd:9,swings:[
    {name:'brutal1',hand:[[-.16,1.90,-.06],[-.10,1.60,.50],[-.06,1.00,.60]],dir:[[-.16,.20,-.97],[-.06,.74,.67],[0,-.64,.77]],
      pole:[-.78,-.4,-.4],twist:[-.35,.14],bend:[-.26,.52],lunge:.3,drop:.20,lead:'R',stride:.7,pst:1.5,quake:2.3,
      t:{wind:.40,strike:.55,hold:.80,dur:1.30},dmg:[32,40],big:true},
    {name:'brutal2',hand:[[.14,1.90,-.04],[.04,1.60,.50],[.02,1.00,.62]],dir:[[.30,.20,-.93],[.08,.74,.67],[0,-.64,.77]],
      pole:[-.6,-.6,-.4],twist:[.40,-.10],bend:[-.28,.55],lunge:0,drop:.25,lead:'L',stride:0,pst:1.5,quake:2.8,
      t:{wind:.34,strike:.48,hold:.74,dur:1.26},dmg:[38,47],big:true},
    {name:'brutal3',hand:[[-.06,1.98,-.12],[-.05,1.64,.48],[-.03,.94,.62]],dir:[[-.03,-.10,-1],[-.03,.74,.67],[0,-.68,.73]],
      pole:[-.75,-.4,-.4],twist:[-.10,.06],bend:[-.42,.66],lunge:0,drop:.33,lead:'R',stride:0,pst:1.5,quake:3.4,rift:true,
      t:{wind:.52,strike:.66,hold:1.15,dur:1.75},dmg:[54,68],big:true}],
    rift:{len:7.5,speed:15,w:.75,grow:.30,dmg:[30,38],pst:1.2}},
  // 3 鬼哭 Kikoku: the roar. Foes in r reel and lose posture; fury for `fury` s: deals x dmg, takes x hurt
  roar:{cd:16,dur:1.05,at:.34,r:7.5,posture:26,fury:8,dmg:1.25,hurt:.7,
    pose:{hand:[-.46,1.62,.16],dir:[-.16,.97,.10],pole:[-.9,-.3,-.1],edge:[0,0,1]}},
  ougi:{r:9.5,speed:15,dmg:[85,108],posture:45,leap:1.25},
};

function crackTexture(){ // a broken-ground star: dark cracks with embers deep inside
  const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');let seed=7;const R=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const g=x.createRadialGradient(256,256,0,256,256,250);g.addColorStop(0,'rgba(14,10,8,.85)');g.addColorStop(.25,'rgba(20,14,11,.45)');g.addColorStop(1,'rgba(20,14,11,0)');x.fillStyle=g;x.fillRect(0,0,512,512);
  const lines=[];const walk=(px,py,a,l,w,d)=>{const pts=[[px,py]];for(let r=0;r<l;){const s=10+R()*16;a+=(R()-.5)*.75;px+=Math.cos(a)*s;py+=Math.sin(a)*s;r+=s;pts.push([px,py]);if(d<2&&R()<.28)walk(px,py,a+(R()<.5?-1:1)*(.5+R()*.6),(l-r)*.6,w*.6,d+1);}lines.push([pts,w]);};
  for(let i=0;i<13;i++)walk(256,256,i/13*6.283+(R()-.5)*.3,120+R()*118,10,0);
  const draw=(col,k)=>{x.strokeStyle=col;x.lineJoin='round';for(const[p,w]of lines)for(let i=1;i<p.length;i++){x.lineWidth=Math.max(.6,w*k*(1-i/p.length*.9));x.beginPath();x.moveTo(...p[i-1]);x.lineTo(...p[i]);x.stroke();}};
  draw('rgba(8,5,4,.95)',1);draw('rgba(190,58,18,.75)',.36);draw('rgba(255,190,90,.8)',.12);return new THREE.CanvasTexture(c);}
// the rift: a torn line along v, embers inside (RIFT pieces are laid end to end, each with its own slice of it)
const RIFT=12;
function riftTexture(){
  const W=128,H=1024,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');let seed=11;const R=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const mid=[];let m=0;for(let y=0;y<=H;y+=16){m=m*.82+(R()-.5)*20;mid.push(64+m);}
  const band=(w,col)=>{x.fillStyle=col;x.beginPath();const n=mid.length-1,hw=i=>w*(1-.75*i/n)*(.7+.6*((i*37)%11)/11)*Math.min(1,(n-i)/3);
    for(let i=0;i<=n;i++)x.lineTo(mid[i]-hw(i),H-i*16);for(let i=n;i>=0;i--)x.lineTo(mid[i]+hw(i),H-i*16);x.fill();};
  x.lineCap='round';for(let i=2;i<mid.length-2;i++)if(R()<.55){const s=R()<.5?-1:1,y=H-i*16,l=(18+R()*30)*(1-.5*i/mid.length);
    for(const[col,w]of[['rgba(8,5,4,.9)',6],['rgba(210,70,20,.8)',2]]){x.strokeStyle=col;x.lineWidth=w;x.beginPath();x.moveTo(mid[i],y);x.lineTo(mid[i]+s*l*.6,y-10);x.lineTo(mid[i]+s*l,y-26);x.stroke();}}
  band(26,'rgba(8,5,4,.96)');band(15,'rgba(190,52,14,.95)');band(7,'rgba(255,190,90,1)');return new THREE.CanvasTexture(c);}
function dustTexture(){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,255,255,.9)');g.addColorStop(.5,'rgba(255,255,255,.35)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);}

export function createRasetsu({scene,noInk,groundH,ok,combat}){
  const group=new THREE.Group();scene.add(group);noInk.push(group);
  const crackT=crackTexture(),dustT=dustTexture(),rnd=(a,b)=>a+Math.random()*(b-a);
  const cracks=[0,1,2,3,4].map(()=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.MeshBasicMaterial({map:crackT,transparent:true,depthWrite:false,opacity:0,polygonOffset:true,polygonOffsetFactor:-3}));
    m.rotation.order='YXZ';m.rotation.x=-Math.PI/2;m.renderOrder=2;m.visible=false;group.add(m);return{m,t:9};});
  const riftT=riftTexture();riftT.anisotropy=4;
  const rift=[...Array(RIFT)].map((_,i)=>{const g=new THREE.PlaneGeometry(1,1),u=g.attributes.uv;for(let k=0;k<4;k++)u.setY(k,(i+u.getY(k))/RIFT);
    const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:riftT,transparent:true,depthWrite:false,opacity:0,polygonOffset:true,polygonOffsetFactor:-4}));
    m.rotation.order='YXZ';m.rotation.x=-Math.PI/2;m.renderOrder=3;m.visible=false;group.add(m);return m;});
  let rt=null; // the rift running now: {x,z,fx,fz,len,d: how far it has torn, t}
  const dust=[...Array(72)].map(()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:dustT,color:0xb9a88e,transparent:true,depthWrite:false,opacity:0}));s.visible=false;group.add(s);return{s,t:9,life:1,v:new THREE.Vector3()};});
  const rocks=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),new THREE.MeshStandardMaterial({color:0x6a635a,roughness:.95,flatShading:true}),64);
  rocks.frustumCulled=false;rocks.castShadow=true;rocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(rocks);
  const R=[...Array(64)].map(()=>({t:9,p:new THREE.Vector3(),v:new THREE.Vector3(),q:new THREE.Quaternion(),ax:new THREE.Vector3(0,1,0),s:0}));
  const ember=[...Array(26)].map((_,i)=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:dustT,color:i%3?0xff3a14:0xffa040,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0,fog:false}));s.visible=false;group.add(s);return{s,o:i/26,a:i*2.4,r:.3+.25*((i*7)%5)/5};});
  // red-hot spikes for the Ougi: only a picture, the wave itself does the damage (main.js)
  const spikes=createInkSpikes({scene,noInk,groundH,ok:(x,z)=>ok(x,z),combat:{...combat,area(){return 0;}},size:120,splash:false,colors:{ink:0x1a0d0a,wash:0x5a2a1c,seam:0xff5a1c}});
  let nc=0,nd=0,nr=0;const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),V=new THREE.Vector3(),Z=new THREE.Matrix4().makeScale(0,0,0);
  for(let i=0;i<64;i++)rocks.setMatrixAt(i,Z);rocks.visible=false;
  function puff(x,y,z,vx,vy,vz,size,life,col=0xb9a88e){const d=dust[nd++%dust.length];d.t=0;d.life=life;d.size=size;d.s.material.color.setHex(col);d.s.position.set(x,y,z);d.v.set(vx,vy,vz);d.s.visible=true;}
  function stone(x,y,z,u,up){const o=R[nr++%R.length],a=rnd(0,6.283);o.t=0;o.p.set(x,y+.1,z);o.v.set(Math.sin(a)*u,rnd(up,up*2),Math.cos(a)*u);o.ax.set(rnd(-1,1),rnd(-1,1),rnd(-1,1)).normalize();o.w=rnd(4,13);o.s=rnd(.04,.11);rocks.visible=true;}
  return{spikes,
    // the ground breaks at (x,z): cracks, a ring of dust, flying stone
    quake(x,z,r,big=0){const y=groundH(x,z);
      const c=cracks[nc++%cracks.length];c.t=0;c.r=r*1.15;c.life=big?3.2:2.2;c.m.position.set(x,y+.035,z);c.m.rotation.y=rnd(0,6.28);c.m.visible=true;
      const n=big?34:16;for(let i=0;i<n;i++){const a=i/n*6.283+rnd(-.1,.1),s=Math.sin(a),k=Math.cos(a);if(!ok(x+s*r*.4,z+k*r*.4))continue;puff(x+s*r*.35,y+.2,z+k*r*.35,s*r*rnd(1.8,2.6),rnd(.3,1.1),k*r*rnd(1.8,2.6),rnd(.5,.9)*(big?1.5:1),rnd(.55,.95));}
      for(let i=0;i<(big?30:12);i++){const o=R[nr++%R.length],a=rnd(0,6.283),u=rnd(.5,1.6)*Math.sqrt(r);o.t=0;o.p.set(x+Math.sin(a)*r*.25,y+.1,z+Math.cos(a)*r*.25);o.v.set(Math.sin(a)*u,rnd(2.6,5.4)*(big?1.25:1),Math.cos(a)*u);o.ax.set(rnd(-1,1),rnd(-1,1),rnd(-1,1)).normalize();o.w=rnd(4,13);o.s=rnd(.035,.10)*(big?1.4:1);}
      rocks.visible=true;},
    // the floor tears open from (x,z) along (fx,fz); riftTo(d) lays it out as far as d m, it burns on and fades by itself
    riftFrom(x,z,fx,fz,len){for(const m of rift)m.visible=false;rt={x,z,fx,fz,len,d:0,n:0,t:0};},
    riftTo(d){if(!rt)return;const l=rt.len/RIFT;rt.d=d;
      while(rt.n<RIFT&&d>=rt.n*l){const i=rt.n++,q=(i+.5)*l,X=rt.x+rt.fx*q,Z=rt.z+rt.fz*q;if(!ok(X,Z)){rt.n=RIFT;break;}
        const m=rift[i],y=groundH(X,Z);m.position.set(X,y+.05,Z);m.rotation.y=Math.atan2(rt.fx,rt.fz)+Math.PI;m.scale.set(1.5,l*1.02,1);m.visible=true;
        for(const s of[-1,1]){puff(X+rt.fz*s*.3,y+.2,Z-rt.fx*s*.3,rt.fz*s*rnd(1.5,3),rnd(.8,2),-rt.fx*s*rnd(1.5,3),rnd(.6,1),rnd(.5,.8),i%2?0xb9a88e:0xd0703a);}
        stone(X,y,Z,.8,2.2);if(i%2)stone(X,y,Z,.8,2.2);}},
    // dust dragged up by the whirl
    swirl(x,z,r){const a=rnd(0,6.283),y=groundH(x,z);puff(x+Math.sin(a)*r,y+.15,z+Math.cos(a)*r,-Math.cos(a)*2.4,rnd(.4,1),Math.sin(a)*2.4,rnd(.35,.6),.6);},
    shout(x,y,z,r){for(let i=0;i<26;i++){const a=i/26*6.283;puff(x+Math.sin(a)*.5,y+1.2,z+Math.cos(a)*.5,Math.sin(a)*r*1.7,rnd(-.4,.4),Math.cos(a)*r*1.7,.9,.55,i%2?0xc8402a:0x3a1512);}},
    update(dt,pos,fury,t){
      for(const c of cracks)if(c.m.visible){c.t+=dt;const k=Math.min(1,c.t/.09);c.m.scale.setScalar(c.r*(.35+.65*k));c.m.material.opacity=Math.min(1,k)*Math.max(0,Math.min(1,(c.life-c.t)/.9));if(c.t>c.life)c.m.visible=false;}
      if(rt){rt.t+=dt;const o=Math.max(0,Math.min(1,(3-rt.t)/1.1));for(const m of rift)m.material.opacity=o*(.86+.14*Math.sin(t*17));if(o<=0){for(const m of rift)m.visible=false;rt=null;}}
      for(const d of dust)if(d.s.visible){d.t+=dt;const u=d.t/d.life;if(u>=1){d.s.visible=false;continue;}d.s.position.addScaledVector(d.v,dt);d.v.multiplyScalar(Math.exp(-3.6*dt));d.s.scale.setScalar(d.size*(.5+1.3*u));d.s.material.opacity=.42*(1-u)*Math.min(1,u*9);}
      if(rocks.visible){let live=false;R.forEach((o,i)=>{if(o.t>1.6){rocks.setMatrixAt(i,Z);return;}live=true;o.t+=dt;o.v.y-=13*dt;o.p.addScaledVector(o.v,dt);const f=groundH(o.p.x,o.p.z)+o.s*.5;if(o.p.y<f&&o.v.y<0){o.p.y=f;o.v.y*=-.32;o.v.x*=.6;o.v.z*=.6;o.w*=.5;}
        o.q.premultiply(Q.setFromAxisAngle(o.ax,o.w*dt));const k=o.s*Math.min(1,(1.6-o.t)/.35);rocks.setMatrixAt(i,M.compose(o.p,o.q,V.set(k,k*.8,k)));});rocks.instanceMatrix.needsUpdate=true;rocks.visible=live;}
      for(const e of ember){const on=fury>.01;e.s.visible=on;if(!on)continue;const u=(t*.75+e.o)%1,a=e.a+t*1.1+u*1.6;e.s.position.set(pos.x+Math.sin(a)*e.r,pos.y+.1+u*2.1,pos.z+Math.cos(a)*e.r);e.s.scale.setScalar(.16*(1-u*.6));e.s.material.opacity=fury*.85*Math.sin(Math.PI*u);}
      spikes.update(dt);},
    reset(){rt=null;for(const m of rift)m.visible=false;for(const c of cracks)c.m.visible=false;for(const d of dust)d.s.visible=false;for(const o of R)o.t=9;rocks.visible=false;for(const e of ember)e.s.visible=false;spikes.reset();},
  };}
