// 弓取り YUMITORI's gear: the player's yumi (posed in WORLD space from both hands every frame, like the
// shadow archers' bows), its string (through the right hand while drawn), the nocked arrow, and the player's
// arrow pool: straight, fast, a little gravity; segment test against combat.targets → combat.hit(att,...)
// (once per target per attack: att's own hit set); `pierce` arrows fly on through, the rest stick in what they
// hit (riding the target), the ground or a solid, then fade. `rain()` drops arrows from the sky.
import * as THREE from 'three';
import { BOW, bowGeometry, arrowGeometry } from './archers.js';

export const GRAV=2.2;const SPEED=44,LIFE=1.8,STICK=2.5;
const _a=new THREE.Vector3(),_b=new THREE.Vector3(),_d=new THREE.Vector3(),_up=new THREE.Vector3(0,1,0),_Y=new THREE.Vector3(0,1,0),
  _x=new THREE.Vector3(),_u=new THREE.Vector3(),_m=new THREE.Matrix4(),_v=new THREE.Vector3(),_w=new THREE.Vector3();

export function createYumi({scene,noInk,combat,groundH,solids,size=64,gear=null}){ // gear: {bow,arrow (geometries), mat, top, bot, bend} = his own bow (samuraiGear), else the plain yumi
  const D=gear||BOW;
  const lacquer=new THREE.MeshStandardMaterial({color:0x2a1410,roughness:.35,metalness:.1}),
    gripMat=new THREE.MeshStandardMaterial({color:0xd9cdb0,roughness:.9}),
    arrowMat=gear?gear.mat:new THREE.MeshStandardMaterial({color:0xcbb68e,roughness:.7,side:THREE.DoubleSide}),
    redMat=gear?gear.mat.clone():new THREE.MeshStandardMaterial({color:0xc8362a,roughness:.6,side:THREE.DoubleSide});
  if(gear)redMat.color.set(0xff6a50);
  const bow=new THREE.Group(),limb=new THREE.Mesh(gear?gear.bow:bowGeometry(),gear?gear.mat:lacquer),grip=new THREE.Mesh(new THREE.CylinderGeometry(.02,.02,.13,8),gripMat);
  grip.visible=!gear;limb.castShadow=true;bow.add(limb,grip);bow.visible=false;scene.add(bow);
  const sGeo=new THREE.BufferGeometry();sGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(9),3));
  const string=new THREE.Line(sGeo,new THREE.LineBasicMaterial({color:0xe8dcc4}));string.frustumCulled=false;string.visible=false;scene.add(string);noInk.push(string);
  const aGeo=gear?gear.arrow:arrowGeometry();
  const nock=new THREE.Mesh(aGeo,arrowMat);nock.visible=false;scene.add(nock);
  // a faint white streak behind each flying arrow (FX: no ink outlines)
  const fx=new THREE.Group();scene.add(fx);noInk.push(fx);
  const streakMat=new THREE.MeshBasicMaterial({color:0xfff6e4,transparent:true,opacity:.35,depthWrite:false,blending:THREE.AdditiveBlending});
  const pool=[];
  for(let i=0;i<size;i++){const m=new THREE.Mesh(aGeo,arrowMat);m.visible=false;scene.add(m);
    const s=new THREE.Mesh(new THREE.PlaneGeometry(.02,1),streakMat);s.visible=false;fx.add(s);
    pool.push({m,s,on:false,p:new THREE.Vector3(),v:new THREE.Vector3(),t:0,att:null,pierce:false,stuck:null,off:new THREE.Vector3(),st:0,red:false});}
  let next=0;
  function launch(p,dir,att,o={}){
    const a=pool[next];next=(next+1)%pool.length;
    Object.assign(a,{on:true,t:0,att,onHit:o.onHit||null,pierce:!!o.pierce,stuck:null,st:0,grav:o.grav??GRAV,life:o.life??LIFE});
    a.p.copy(p);a.v.copy(dir).normalize().multiplyScalar(o.speed??SPEED);
    a.m.material=o.red?redMat:arrowMat;a.m.visible=true;a.m.scale.setScalar(o.scale||1);a.s.visible=true;a.s.scale.y=o.pierce?2.2:1;
    a.s.material=streakMat;return a;}
  function orient(o,dir){o.quaternion.setFromUnitVectors(_Y,_d.copy(dir).normalize());}
  // stuck: the head .26 m in, mesh origin (the nock) .6 m back along the flight
  function stick(a,target){a.stuck=target||true;a.st=0;a.s.visible=false;orient(a.m,a.v);
    a.m.position.copy(a.p).addScaledVector(_d.copy(a.v).normalize(),-.6);if(target&&target.pos)a.off.subVectors(a.m.position,target.pos);}
  function update(dt){
    for(const a of pool){if(!a.on)continue;
      if(a.stuck){a.st+=dt;if(a.stuck!==true&&a.stuck.pos){if(!a.stuck.alive()){a.on=false;a.m.visible=false;continue;}a.m.position.copy(a.stuck.pos).add(a.off);}
        if(a.st>STICK){a.on=false;a.m.visible=false;}else if(a.st>STICK-.4)a.m.scale.setScalar(Math.max(.01,(STICK-a.st)/.4));continue;}
      a.t+=dt;if(a.t>a.life){a.on=false;a.m.visible=a.s.visible=false;continue;}
      _a.copy(a.p);a.v.y-=a.grav*dt;a.p.addScaledVector(a.v,dt);_b.copy(a.p);
      // targets: closest point of the segment to the target's axis, inside its radius and height band
      let hitT=null;
      if(a.att)for(const t of combat.targets){if(!t.alive()||a.att.hit.has(t))continue;
        const r=(t.r||.4)+.12,dx=_b.x-_a.x,dz=_b.z-_a.z,L=dx*dx+dz*dz;
        const s=L>1e-8?Math.max(0,Math.min(1,((t.pos.x-_a.x)*dx+(t.pos.z-_a.z)*dz)/L)):0;
        const cx=_a.x+dx*s,cz=_a.z+dz*s,cy=_a.y+(_b.y-_a.y)*s;
        if(Math.hypot(cx-t.pos.x,cz-t.pos.z)>r)continue;
        const h=t.h||[0,1.8];if(cy<t.pos.y+h[0]-.1||cy>t.pos.y+h[1]+.1)continue;
        _v.set(cx,cy,cz);combat.hit(a.att,t,_v.clone(),a.v.clone().normalize());hitT=t;if(a.onHit){const f=a.onHit;a.onHit=null;f(t,_v.clone());}
        if(!a.pierce){a.p.copy(_v).addScaledVector(a.v.clone().normalize(),-.25);break;}}
      if(hitT&&!a.pierce){a.p.addScaledVector(_d.copy(a.v).normalize(),.5);stick(a,hitT);continue;}
      const g=groundH(a.p.x,a.p.z);
      if(a.p.y<g+.02&&a.p.y>g-1.5){a.p.y=g;if(a.onHit){const f=a.onHit;a.onHit=null;f(null,a.p.clone());}stick(a,null);continue;}
      let hs=false;for(const s of solids){if(s.r>3||s.foe)continue;/* foes: the target test hits them */if(Math.hypot(a.p.x-s.x,a.p.z-s.z)<s.r&&a.p.y<g+2.6){hs=true;break;}}
      if(hs){if(a.onHit){const f=a.onHit;a.onHit=null;f(null,a.p.clone());}stick(a,null);continue;}
      orient(a.m,a.v);a.m.position.copy(a.p).addScaledVector(_d.copy(a.v).normalize(),-.86); // p = the head
      orient(a.s,a.v);a.s.position.copy(a.p).addScaledVector(_d,-.6*a.s.scale.y);
    }}
  return{parts:[bow,string,nock],
    bow,string,nock,
    shoot:launch,
    // the bow from the two hands: grip L, the bow's back (+Z) along `aim` (or forward), +Y up; string
    // through R while drawn (k > 0), nocked arrow from R to the grip
    pose(L,R,aim,k,up=null,visible=true){ // up: the bow's own up (the fist's axis); without it, upright
      bow.visible=string.visible=visible;if(!visible){nock.visible=false;return;}
      _u.copy(up||_up).addScaledVector(aim,-aim.dot(up||_up));if(_u.lengthSq()<1e-4)_u.set(0,0,1);_u.normalize();
      _x.crossVectors(_u,aim);_m.makeBasis(_x,_u,aim);bow.quaternion.setFromRotationMatrix(_m);bow.position.copy(L);bow.updateMatrixWorld(true);
      const P=sGeo.attributes.position;
      _v.set(0,D.top,-D.bend);bow.localToWorld(_v);P.setXYZ(0,_v.x,_v.y,_v.z);
      _w.set(0,D.bot,-D.bend);bow.localToWorld(_w);P.setXYZ(2,_w.x,_w.y,_w.z);
      const mx=(_v.x+_w.x)/2,my=(_v.y+_w.y)/2,mz=(_v.z+_w.z)/2;
      P.setXYZ(1,mx+(R.x-mx)*k,my+(R.y-my)*k,mz+(R.z-mz)*k);P.needsUpdate=true;
      nock.visible=k>.05;if(nock.visible){_d.set(mx+(R.x-mx)*k,my+(R.y-my)*k,mz+(R.z-mz)*k);nock.position.copy(_d);
        _a.subVectors(L,_d);if(_a.lengthSq()<1e-4)_a.copy(aim);nock.quaternion.setFromUnitVectors(_Y,_a.normalize());}
    },
    update,
    reset(){for(const a of pool){a.on=false;a.m.visible=a.s.visible=false;}},
  };
}
