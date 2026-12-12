// 陰陽師 ONMYŌJI (the 4th character, weapon 'ofuda'): paper talismans that home in and stick, a barrier circle that
// slows foes, paper-crane shikigami and the pentagram seal of her Ougi. All visuals; damage goes through combat.
//   createOnmyoji({scene,noInk,combat,groundH,solids}) -> {held(p,q|null), shoot(p,dir,att,tgt), stuck(), detonate(cb),
//     kekkai(x,z), slowAt(x,z), cranes(p,face,pick), pentagram(x,z,r), update(dt,P), reset()}
import * as THREE from 'three';

export const CHARM={speed:21,turn:5.5,life:1.7,stick:9,max:24,w:.09,h:.24};
export const KEKKAI={r:4.6,life:6.5,slow:.4};
export const CRANE={n:3,life:8,speed:9,dive:1.15,dmg:[8,11],range:18};

function charmTexture(){ // cream paper, red border, black writing (急急如律令), a red seal
  const c=document.createElement('canvas');c.width=64;c.height=168;const x=c.getContext('2d');
  x.fillStyle='#efe6cf';x.fillRect(0,0,64,168);
  for(let i=0;i<260;i++){x.fillStyle=`rgba(120,95,60,${Math.random()*.08})`;x.fillRect(Math.random()*64,Math.random()*168,1+Math.random()*2,1);}
  x.strokeStyle='#b0281c';x.lineWidth=4;x.strokeRect(4,4,56,160);x.lineWidth=1.5;x.strokeRect(9,9,46,150);
  x.fillStyle='#16110d';x.font='bold 21px "Yu Mincho","MS Mincho",serif';x.textAlign='center';
  ['急','急','如','律','令'].forEach((g,i)=>x.fillText(g,32,32+i*24));
  x.fillStyle='#b0281c';x.beginPath();x.arc(32,152,6,0,Math.PI*2);x.fill();
  const t=new THREE.CanvasTexture(c);return t;
}
function glowTexture(r,g,b){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),gr=x.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,`rgba(${r},${g},${b},1)`);gr.addColorStop(.35,`rgba(${r},${g},${b},.45)`);gr.addColorStop(1,`rgba(${r},${g},${b},0)`);
  x.fillStyle=gr;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);}
function circleTexture(star){ // the barrier's ring of seals, or the Ougi's pentagram (五芒星, Seimei's star)
  const S=512,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d'),m=S/2;
  x.strokeStyle='#d8352a';x.lineCap='round';
  const ring=(r,w)=>{x.lineWidth=w;x.beginPath();x.arc(m,m,r,0,Math.PI*2);x.stroke();};
  ring(m-8,9);ring(m-40,4);
  if(star){x.lineWidth=10;x.beginPath();for(let i=0;i<=5;i++){const a=-Math.PI/2+i*2*(Math.PI*2/5);const px=m+Math.cos(a)*(m-44),py=m+Math.sin(a)*(m-44);i?x.lineTo(px,py):x.moveTo(px,py);}x.stroke();
    ring((m-44)*.38,5);}
  else{x.fillStyle='#d8352a';x.font='bold 34px "Yu Mincho","MS Mincho",serif';x.textAlign='center';x.textBaseline='middle';
    const G='臨兵闘者皆陣列在前';for(let i=0;i<9;i++){const a=i/9*Math.PI*2;x.save();x.translate(m+Math.cos(a)*(m-24),m+Math.sin(a)*(m-24));x.rotate(a+Math.PI/2);x.fillText(G[i],0,0);x.restore();}
    ring(m*.42,4);for(let i=0;i<8;i++){const a=i/8*Math.PI*2;x.lineWidth=3;x.beginPath();x.moveTo(m+Math.cos(a)*m*.42,m+Math.sin(a)*m*.42);x.lineTo(m+Math.cos(a)*(m-40),m+Math.sin(a)*(m-40));x.stroke();}}
  return new THREE.CanvasTexture(c);
}
function craneGeometry(){ // origami crane: body diamond, neck + tail spikes (wings are separate meshes so they flap)
  const g=new THREE.BufferGeometry(),v=[
    0,0,.16, -.05,0,0, 0,.05,0,   0,0,.16, 0,.05,0, .05,0,0,   0,0,-.14, 0,.05,0, -.05,0,0,   0,0,-.14, .05,0,0, 0,.05,0,
    0,0,.16, 0,.2,.24, 0,.05,0,   0,0,-.14, 0,.17,-.25, 0,.05,0];
  g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.computeVertexNormals();return g;}
function wingGeometry(s){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([0,.04,.08, 0,.04,-.08, s*.3,.02,-.02],3));g.computeVertexNormals();return g;}

export function createOnmyoji({scene,noInk,combat,groundH,solids}){
  const tex=charmTexture(),paper=new THREE.MeshLambertMaterial({map:tex,side:THREE.DoubleSide});
  const charmGeo=new THREE.PlaneGeometry(CHARM.w,CHARM.h);
  const redGlow=new THREE.SpriteMaterial({map:glowTexture(255,70,50),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.7});
  const pool=[];
  for(let i=0;i<CHARM.max;i++){const m=new THREE.Mesh(charmGeo,paper);m.visible=false;m.castShadow=true;scene.add(m);
    const gl=new THREE.Sprite(redGlow.clone());gl.scale.setScalar(.32);gl.visible=false;scene.add(gl);noInk.push(gl);
    pool.push({m,gl,state:'off',v:new THREE.Vector3(),prev:new THREE.Vector3(),off:new THREE.Vector3(),age:0,att:null,tgt:null,aim:null,flut:0});}
  let pi=0;const hand=new THREE.Mesh(charmGeo,paper);hand.visible=false;scene.add(hand);
  // bursts: an expanding additive flash per detonation
  const bursts=[];for(let i=0;i<12;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture(255,120,70),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
    s.visible=false;scene.add(s);noInk.push(s);bursts.push({s,t:9});}let bi=0;
  function burst(p,k=1){const b=bursts[bi++%bursts.length];b.s.position.copy(p);b.t=0;b.k=k;b.s.visible=true;}
  // barrier field
  const kTex=circleTexture(false),disc=new THREE.Mesh(new THREE.CircleGeometry(KEKKAI.r,48),new THREE.MeshBasicMaterial({map:kTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0}));
  disc.rotation.x=-Math.PI/2;disc.visible=false;scene.add(disc);noInk.push(disc);
  const posts=[];for(let i=0;i<6;i++){const m=new THREE.Mesh(charmGeo,paper);m.scale.setScalar(1.6);m.visible=false;scene.add(m);posts.push(m);}
  let field=null;
  // pentagram (Ougi)
  const star=new THREE.Mesh(new THREE.CircleGeometry(1,64),new THREE.MeshBasicMaterial({map:circleTexture(true),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0}));
  star.rotation.x=-Math.PI/2;star.visible=false;scene.add(star);noInk.push(star);let starT=-1;
  // cranes
  const craneMat=new THREE.MeshLambertMaterial({color:0xf3eee2,side:THREE.DoubleSide,emissive:0x3a2a20}),bodyG=craneGeometry(),wingL=wingGeometry(1),wingR=wingGeometry(-1);
  const cranes=[];for(let i=0;i<CRANE.n;i++){const g=new THREE.Group(),b=new THREE.Mesh(bodyG,craneMat),l=new THREE.Mesh(wingL,craneMat),r=new THREE.Mesh(wingR,craneMat);
    g.add(b,l,r);g.scale.setScalar(1.6);g.visible=false;scene.add(g);cranes.push({g,l,r,t:-1,tgt:null,v:new THREE.Vector3(),dive:0,ph:i*2.1,att:null});}
  let pick=null;
  const _p=new THREE.Vector3(),_d=new THREE.Vector3(),_a=new THREE.Vector3(),_Y=new THREE.Vector3(0,1,0);
  const chest=(t,out)=>out.copy(t.pos).setY(t.pos.y+(t.h[0]+t.h[1])*.55);
  function segHit(a,b,t,out){for(let i=1;i<=5;i++){out.lerpVectors(a,b,i/5);const y=out.y-t.pos.y;
    if(y>t.h[0]-.1&&y<t.h[1]+.05&&Math.hypot(out.x-t.pos.x,out.z-t.pos.z)<t.r+.15)return true;}return false;}
  function off(s){s.state='off';s.m.visible=false;s.gl.visible=false;s.tgt=null;}
  return{
    held(p,q){hand.visible=!!p;if(p){hand.position.copy(p);hand.quaternion.copy(q);}},
    shoot(p,dir,att,tgt){const s=pool[pi++%pool.length];s.state='fly';s.age=0;s.att=att;s.tgt=null;s.aim=tgt&&tgt.alive()?tgt:null;
      s.v.copy(dir).normalize().multiplyScalar(CHARM.speed);s.m.position.copy(p);s.prev.copy(p);s.m.visible=true;s.flut=Math.random()*6;s.m.scale.setScalar(1);return s;},
    stuck:()=>pool.filter(s=>s.state==='stuck'&&s.tgt&&s.tgt.alive()).length,
    // every armed talisman bursts: cb(target, worldPos) once per talisman
    detonate(cb){let n=0;for(const s of pool){if(s.state!=='stuck')continue;const t=s.tgt;burst(s.m.position,1);
      if(t&&t.alive()){n++;cb(t,s.m.position.clone());}off(s);}return n;},
    kekkai(x,z){field={x,z,t:0};const y=groundH(x,z)+.06;disc.position.set(x,y,z);disc.visible=true;posts.forEach(m=>m.visible=true);},
    get fieldAt(){return field&&field.t<KEKKAI.life?[field.x,field.z]:0;},
    slowAt:(x,z)=>field&&field.t<KEKKAI.life&&Math.hypot(x-field.x,z-field.z)<KEKKAI.r?KEKKAI.slow:1,
    cranes(p,face,pk){pick=pk;cranes.forEach((c,i)=>{c.t=0;c.tgt=null;c.dive=.4+i*.3;c.g.visible=true;
      c.g.position.set(p.x+Math.sin(face+i-1)*.6,p.y+1.5,p.z+Math.cos(face+i-1)*.6);c.v.set(Math.sin(face+(i-1)*.6),.4,Math.cos(face+(i-1)*.6)).multiplyScalar(CRANE.speed*.6);});},
    pentagram(x,z,r){star.position.set(x,groundH(x,z)+.08,z);star.scale.setScalar(r);star.visible=true;starT=0;},
    burst,
    update(dt,P){
      for(const s of pool){if(s.state==='off')continue;const m=s.m;s.age+=dt;
        if(s.state==='fly'){s.prev.copy(m.position);
          if(s.aim&&s.aim.alive()){chest(s.aim,_a).sub(m.position);const sp=s.v.length();_d.copy(s.v).normalize();
            _d.lerp(_a.normalize(),Math.min(1,CHARM.turn*dt)).normalize();s.v.copy(_d).multiplyScalar(sp);}
          m.position.addScaledVector(s.v,dt);s.flut+=dt*18;
          m.lookAt(_p.copy(m.position).add(s.v));m.rotateX(Math.PI/2);m.rotateY(Math.sin(s.flut)*.6);
          let hit=null;for(const t of combat.targets){if(!t.alive()||s.att.hit.has(t))continue;if(segHit(s.prev,m.position,t,_p)){hit=t;break;}}
          if(hit){_d.copy(s.v).setY(0).normalize();combat.hit(s.att,hit,_p.clone(),_d.clone());
            m.position.copy(_p).addScaledVector(_d,-.1);s.tgt=hit;s.off.subVectors(m.position,hit.pos);s.state='stuck';s.age=0;s.gl.position.copy(m.position);s.gl.visible=true;continue;}
          const gy=groundH(m.position.x,m.position.z);let dead=m.position.y<=gy+.02||s.age>CHARM.life;
          for(const c of solids){if(!c.foe&&c.r>.05&&Math.hypot(m.position.x-c.x,m.position.z-c.z)<c.r&&m.position.y<gy+2.6){dead=true;break;}}
          if(dead){burst(m.position,.4);off(s);}}
        else{ // stuck: rides its target, glows (armed) until it lapses or bursts
          if(!s.tgt||!s.tgt.alive()||s.age>CHARM.stick){off(s);continue;}
          m.position.addVectors(s.tgt.pos,s.off);s.gl.position.copy(m.position);s.gl.material.opacity=.45+.3*Math.sin(s.age*7);}
      }
      for(const b of bursts){if(b.t>.45){b.s.visible=false;continue;}b.t+=dt;const u=b.t/.45;b.s.scale.setScalar((.4+u*2.2)*b.k);b.s.material.opacity=(1-u)*(1-u);}
      if(field){field.t+=dt;const L=KEKKAI.life,a=Math.min(1,field.t/.3,(L-field.t)/.5);disc.material.opacity=.85*Math.max(0,a);disc.rotation.z+=dt*.4;
        posts.forEach((m,i)=>{const ang=i/6*Math.PI*2+field.t*.6;m.position.set(field.x+Math.cos(ang)*KEKKAI.r,disc.position.y+.9+Math.sin(field.t*2+i)*.12,field.z+Math.sin(ang)*KEKKAI.r);m.rotation.set(0,-ang,0);});
        if(field.t>=L){field=null;disc.visible=false;posts.forEach(m=>m.visible=false);}}
      if(starT>=0){starT+=dt;const a=Math.min(1,starT/.5,(1.8-starT)/.6);star.material.opacity=Math.max(0,a);star.rotation.z+=dt*.3;if(starT>1.8){starT=-1;star.visible=false;}}
      for(const c of cranes){if(c.t<0)continue;c.t+=dt;const g=c.g;
        if(c.t>CRANE.life){c.t=-1;g.visible=false;burst(g.position,.5);continue;}
        if(!c.tgt||!c.tgt.alive())c.tgt=pick?pick(g.position):null;
        c.dive-=dt;let goal;
        if(c.tgt){goal=chest(c.tgt,_a);if(c.dive>0){const ang=c.t*2.2+c.ph;goal.x+=Math.cos(ang)*1.6;goal.z+=Math.sin(ang)*1.6;goal.y+=.9;}}
        else{goal=_a.copy(P);const ang=c.t*1.8+c.ph;goal.x+=Math.cos(ang)*1.4;goal.z+=Math.sin(ang)*1.4;goal.y+=1.8;}
        _d.subVectors(goal,g.position);const dist=_d.length();
        _d.normalize().multiplyScalar(CRANE.speed*(c.dive<=0&&c.tgt?1.7:1));c.v.lerp(_d,Math.min(1,dt*3.5));g.position.addScaledVector(c.v,dt);
        if(c.tgt&&c.dive<=0&&(dist<.5||segHit(_a.copy(g.position).addScaledVector(c.v,-dt),g.position,c.tgt,_p))){const att=combat.attack(CRANE.dmg,false);att.auto=true; // a summon: never a deathblow
          combat.hit(att,c.tgt,g.position.clone(),_p.copy(c.v).setY(0).normalize());c.dive=CRANE.dive;c.v.multiplyScalar(-.6).setY(4);}
        if(c.v.lengthSq()>.01)g.lookAt(_p.copy(g.position).add(c.v));
        const fl=Math.sin(c.t*16+c.ph)*.7;c.l.rotation.z=fl;c.r.rotation.z=-fl;}
    },
    reset(){pool.forEach(off);hand.visible=false;field=null;disc.visible=false;posts.forEach(m=>m.visible=false);starT=-1;star.visible=false;
      cranes.forEach(c=>{c.t=-1;c.g.visible=false;});bursts.forEach(b=>{b.t=9;b.s.visible=false;});},
  };
}
