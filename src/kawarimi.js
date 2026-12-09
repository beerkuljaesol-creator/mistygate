// Kawarimi (変わり身, the Shinobi's skill 3) visuals: the log left where he stood, a white smoke
// "poof" at both ends of the swap, and the faint ring at his feet while the skill is armed.
// The logic (arming, the swap, where he lands) is in main.js (SKILLS.kawa / kawaHit).
// createKawarimi({scene,noInk,groundH}) -> {log(pos,face), puff(pos,n), aura(pos,k,t), update(dt), reset()}
import * as THREE from 'three';

export const KAWA_LOG={len:1.05,r:.14,life:1.7,fade:.5};

function barkTexture(){
  const c=document.createElement('canvas');c.width=128;c.height=256;const g=c.getContext('2d');
  g.fillStyle='#5a3f2b';g.fillRect(0,0,128,256);
  for(let i=0;i<70;i++){ // vertical furrows
    const x=Math.random()*128,w=1+Math.random()*3,l=30+Math.random()*120,y=Math.random()*256;
    g.fillStyle=Math.random()<.6?'rgba(30,18,10,.55)':'rgba(140,105,75,.35)';g.fillRect(x,y,w,l);g.fillRect(x,y-256,w,l);}
  for(let i=0;i<5;i++){const y=Math.random()*256;g.fillStyle='rgba(25,15,8,.6)';g.fillRect(0,y,128,2);} // cut marks
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}
function endTexture(){
  const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
  g.fillStyle='#c49a66';g.fillRect(0,0,64,64);
  for(let r=30;r>2;r-=3+Math.random()*2){g.strokeStyle=`rgba(110,72,40,${.35+Math.random()*.3})`;g.lineWidth=1;g.beginPath();g.arc(32+Math.random(),32,r,0,Math.PI*2);g.stroke();}
  g.strokeStyle='#4a301c';g.lineWidth=4;g.beginPath();g.arc(32,32,30,0,Math.PI*2);g.stroke(); // bark rim
  return new THREE.CanvasTexture(c);
}
function smokeTexture(){
  const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
  for(let i=0;i<9;i++){const x=26+Math.random()*12,y=26+Math.random()*12,r=12+Math.random()*8,gr=g.createRadialGradient(x,y,0,x,y,r);
    gr.addColorStop(0,'rgba(255,255,255,.55)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);}
  return new THREE.CanvasTexture(c);
}

export function createKawarimi({scene,noInk,groundH}){
  const L=KAWA_LOG;
  // --- logs (pool of 3): upright where he stood, then topple over a pivot at the base
  const geo=new THREE.CylinderGeometry(L.r*.92,L.r,L.len,12,1);geo.translate(0,L.len/2,0);
  const bark=new THREE.MeshStandardMaterial({map:barkTexture(),roughness:.95,metalness:0,transparent:true}),
    end=new THREE.MeshStandardMaterial({map:endTexture(),roughness:.85,metalness:0,transparent:true});
  const logs=[];
  for(let i=0;i<3;i++){
    const piv=new THREE.Group(),m=new THREE.Mesh(geo,[bark.clone(),end.clone(),end.clone()]);
    m.castShadow=true;piv.add(m);piv.visible=false;scene.add(piv);
    logs.push({piv,m,t:-1,th:0,v:0,ax:new THREE.Vector3(),q:new THREE.Quaternion()});
  }
  const _q=new THREE.Quaternion(),_up=new THREE.Vector3(0,1,0);
  // --- smoke puffs: pooled sprites that swell and fade
  const stex=smokeTexture(),puffs=[];
  for(let i=0;i<36;i++){
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:stex,color:0xeae6de,transparent:true,depthWrite:false,opacity:0}));
    s.visible=false;scene.add(s);noInk.push(s);puffs.push({s,t:-1,life:1,v:new THREE.Vector3(),s0:1});
  }
  let pi=0;
  // --- the armed ring: a dashed circle that turns at his feet, in noInk
  const rc=document.createElement('canvas');rc.width=256;rc.height=16;const rg=rc.getContext('2d');
  for(let i=0;i<12;i++){rg.fillStyle='#fff';rg.globalAlpha=.4+.6*(i%2);rg.fillRect(i*256/12+3,3,256/12-8,10);}
  const rtex=new THREE.CanvasTexture(rc);rtex.wrapS=THREE.RepeatWrapping;
  const ring=new THREE.Mesh(new THREE.RingGeometry(.7,.86,48,1),new THREE.MeshBasicMaterial({color:0xc8d4ff,transparent:true,opacity:0,
    blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}));
  { // map the dashes round the ring
    const uv=ring.geometry.attributes.uv,p=ring.geometry.attributes.position;
    for(let i=0;i<uv.count;i++){const a=Math.atan2(p.getY(i),p.getX(i));uv.setXY(i,(a/(Math.PI*2)+.5)*2,Math.hypot(p.getX(i),p.getY(i))<.78?0:1);}
    ring.material.map=rtex;
  }
  ring.rotation.x=-Math.PI/2;ring.visible=false;scene.add(ring);noInk.push(ring);

  function puff(p,n=10,spread=.5){
    for(let k=0;k<n;k++){
      const P=puffs[pi++%puffs.length],a=Math.random()*Math.PI*2,u=Math.random();
      P.t=0;P.life=.55+Math.random()*.4;P.s0=.5+Math.random()*.5;
      P.s.position.set(p.x+Math.cos(a)*spread*u,p.y+.2+Math.random()*1.4,p.z+Math.sin(a)*spread*u);
      P.v.set(Math.cos(a)*(.6+u),.5+Math.random()*.7,Math.sin(a)*(.6+u));P.s.visible=true;
    }
  }
  function log(p,face){
    const o=logs.find(l=>l.t<0)||logs[0];
    o.t=0;o.th=.08+Math.random()*.1;o.v=.6;
    const a=face+(Math.random()<.5?1:-1)*(Math.PI/2)+(Math.random()-.5)*.8; // falls to one side
    o.ax.set(Math.cos(a),0,-Math.sin(a));
    o.q.setFromAxisAngle(_up,Math.random()*Math.PI*2); // spin about its own axis
    o.piv.position.set(p.x,groundH(p.x,p.z),p.z);o.piv.visible=true;
    o.m.material.forEach(m=>m.opacity=1);
  }
  function aura(p,k,t){
    ring.visible=k>0;if(!ring.visible)return;
    ring.position.set(p.x,groundH(p.x,p.z)+.12,p.z);ring.rotation.z=t*1.6; // .12: clears the flagstones
    ring.material.opacity=k*(.75+.25*Math.sin(t*6));
  }
  function update(dt){
    for(const o of logs){
      if(o.t<0)continue;o.t+=dt;
      if(o.th<Math.PI/2-.12||Math.abs(o.v)>.05){ // topple: gravity about the base, a small bounce on landing
        o.v+=9*Math.sin(o.th)*dt;o.th+=o.v*dt;
        if(o.th>=Math.PI/2-.12){o.th=Math.PI/2-.12;o.v=-o.v*.22;if(Math.abs(o.v)<.3)o.v=0;}
      }
      _q.setFromAxisAngle(o.ax,o.th);o.piv.quaternion.copy(_q).multiply(o.q);
      // lying down, a cylinder of radius r rests r above the floor
      o.piv.position.y=groundH(o.piv.position.x,o.piv.position.z)+L.r*Math.sin(o.th);
      const f=Math.min(1,Math.max(0,(L.life-o.t)/L.fade));
      o.m.material.forEach(m=>m.opacity=f);o.m.position.y=-(1-f)*.15;
      if(o.t>=L.life){o.t=-1;o.piv.visible=false;}
    }
    for(const P of puffs){
      if(P.t<0)continue;P.t+=dt;const u=P.t/P.life;
      if(u>=1){P.t=-1;P.s.visible=false;continue;}
      P.s.position.addScaledVector(P.v,dt);P.v.multiplyScalar(1-dt*3);
      P.s.scale.setScalar(P.s0*(.6+1.4*Math.sqrt(u)));P.s.material.opacity=.85*(1-u)*Math.min(1,u*8);
    }
  }
  function reset(){for(const o of logs){o.t=-1;o.piv.visible=false;}for(const P of puffs){P.t=-1;P.s.visible=false;}ring.visible=false;}
  return {log,puff,aura,update,reset};
}
