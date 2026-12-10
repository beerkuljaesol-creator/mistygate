// Shadow archers (idea-scout #3): ink shades with a yumi that hold high ground and shoot. The body
// is Erika Archer (public/animations/Shooting_Arrow.fbx = her mesh + the "Shooting Arrow" clip; the
// Idle clip was made on her too), so neither clip is retargeted. They never walk: idle, then the
// shot cycle (clip times, measured): reach to the quiver .3-1.1, nock at the waist 1.1-1.9, raise
// the bow 2-2.5, draw + hold 2.5-3.9, RELEASE ~3.9, lower 4-5. While the bow is up a red aim line
// runs from the bow to the target's chest; it stops tracking AIM.lock s (real) before the release,
// so stepping aside dodges. A hit before the release breaks the shot (stagger). Arrows fly
// straight (AIM.speed), hit the player or a decoy (Ninja Clone) through its hurt(), stick in the
// ground / blockers. The bow (built in code) is posed in WORLD space every frame from the hands:
// grip at the left hand, its plane through the arrow line (left hand - right hand), string pulled
// to the right hand while drawn. The spine pitches the draw up/down toward the target.
// createArchers({scene,noInk,combat,src,idle,addHat,groundH,ok,solids,player,decoys,spawns,charMaterial,createDeath,DEATH_LAND})
//   spawns: [{x,z,zone}] -> {list, update(dt,zone), reset()}
import * as THREE from 'three';
import * as SU from 'three/examples/jsm/utils/SkeletonUtils.js';
import { sfx } from './audio.js';

const skClone=SU.clone||SU.SkeletonUtils.clone;
const rnd=(a,b)=>a+Math.random()*(b-a);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
// clip times (s) of the Shooting Arrow clip, played at `rate`
export const ARCHER={hp:55,range:28,rate:1.2,raise:2.25,release:3.9,end:5,lock:.38,in:.2,out:.3,cd:[1.2,2.4],
  dmg:[13,18],speed:30,life:1.6,stick:2.5,height:1.8,yawFix:-.1,clipPitch:-.19,stagger:.6,eye:0xff3a2a};

function eyeTexture(){
  const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
  const gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'#fff');gr.addColorStop(.25,'#ffd0b0');gr.addColorStop(.5,'rgba(255,80,30,.5)');gr.addColorStop(1,'rgba(255,40,0,0)');
  g.fillStyle=gr;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);
}
// yumi in its own frame: grip at the origin, +Y up the bow, +Z toward the target (the bow's back);
// asymmetric (grip a third of the way up), tips curling back toward the archer
export const BOW={top:1.18,bot:-.62,bend:.17};
export function bowGeometry(){
  const pts=[];for(let i=0;i<=24;i++){const h=BOW.bot+(BOW.top-BOW.bot)*i/24,u=h>0?h/BOW.top:h/BOW.bot;pts.push(new THREE.Vector3(0,h,-BOW.bend*u*u));}
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),48,.013,6,false);
}
export function arrowGeometry(){ // along +Y from the nock (0) to the head (.86)
  const shaft=new THREE.CylinderGeometry(.006,.006,.8,5);shaft.translate(0,.4,0);
  const head=new THREE.ConeGeometry(.016,.07,4);head.translate(0,.835,0);
  const f1=new THREE.PlaneGeometry(.03,.12);f1.translate(.016,.1,0);const f2=f1.clone();f2.rotateY(Math.PI*2/3);const f3=f1.clone();f3.rotateY(-Math.PI*2/3);
  const gs=[shaft,head,f1,f2,f3].map(g=>g.toNonIndexed());
  const n=gs.reduce((s,g)=>s+g.attributes.position.count,0),pos=new Float32Array(n*3),nor=new Float32Array(n*3);let o=0;
  for(const g of gs){pos.set(g.attributes.position.array,o*3);nor.set(g.attributes.normal.array,o*3);o+=g.attributes.position.count;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));return g;
}

export function createArchers({scene,noInk,combat,src,idle,addHat,groundH,ok,solids,player,decoys=()=>[],spawns,charMaterial,createDeath,DEATH_LAND}){
  const A=ARCHER,shootClip=(src.animations.find(a=>a.name==='mixamo.com')||src.animations[0]).clone();
  const pin=c=>{for(const t of c.tracks)if(/Hips\.position$/.test(t.name)){const v=t.values;for(let i=3;i<v.length;i+=3){v[i]=v[0];v[i+2]=v[2];}}return c;};
  pin(shootClip);const idleClip=idle?pin(idle.clone()):null;
  const base=skClone(src);base.updateMatrixWorld(true);
  const bx=new THREE.Box3().setFromObject(base),k=A.height/(bx.max.y-bx.min.y);
  const eyeTex=eyeTexture(),bowGeo=bowGeometry(),arrowGeo=arrowGeometry();
  const lacquer=new THREE.MeshStandardMaterial({color:0x15110f,roughness:.35,metalness:.1}),gripMat=new THREE.MeshStandardMaterial({color:0x7a1a12,roughness:.8});
  const arrowMat=new THREE.MeshStandardMaterial({color:0x2a2420,roughness:.7,side:THREE.DoubleSide});
  const lineMat=new THREE.MeshBasicMaterial({color:0xff3a22,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,fog:false});
  const lineGeo=new THREE.CylinderGeometry(.014,.014,1,5,1,true);lineGeo.translate(0,.5,0);
  const list=[],_v=new THREE.Vector3(),_w=new THREE.Vector3(),_u=new THREE.Vector3(),_x=new THREE.Vector3(),_m=new THREE.Matrix4(),
    _q=new THREE.Quaternion(),_q2=new THREE.Quaternion(),_Y=new THREE.Vector3(0,1,0),_up=new THREE.Vector3(0,1,0);

  function make(sp){
    const m=skClone(base),root=new THREE.Group();root.add(m);m.scale.multiplyScalar(k);root.rotation.order='YXZ';scene.add(root);
    const mats=[];
    m.traverse(o=>{if(!o.isMesh)return;o.castShadow=o.receiveShadow=true;o.frustumCulled=false;
      const conv=s=>{const c=charMaterial(Object.assign(s.clone(),{shininess:0}),{rough:.5,envI:.7});c.map=null;c.normalMap=null;c.color.setHex(0x2b2624);c.needsUpdate=true;mats.push(c);return c;};
      o.material=Array.isArray(o.material)?o.material.map(conv):conv(o.material);});
    const B={};m.traverse(o=>{if(!o.isBone)return;for(const n of['Head','LeftHand','LeftHandMiddle1','RightHand','RightHandIndex1','RightHandMiddle1','Spine1','Spine2'])if(!B[n]&&o.name.endsWith(n)&&!o.name.endsWith('_End'))B[n]=o;});
    addHat(B.Head,0x2a231b,0x0f0c0a);
    m.traverse(o=>{if(!o.isMesh)return;const own=s=>{if(mats.includes(s))return s;const c=charMaterial(s.clone());mats.push(c);return c;};
      o.material=Array.isArray(o.material)?o.material.map(own):own(o.material);});
    const mixer=new THREE.AnimationMixer(m),act={shoot:mixer.clipAction(shootClip),idle:idleClip?mixer.clipAction(idleClip):null};
    for(const a of Object.values(act))if(a){a.play();a.setEffectiveWeight(0);}
    act.shoot.setLoop(THREE.LoopOnce);act.shoot.clampWhenFinished=true;
    // bow + string + nocked arrow + aim line: world-space objects, posed every frame
    const bow=new THREE.Group(),limb=new THREE.Mesh(bowGeo,lacquer),grip=new THREE.Mesh(new THREE.CylinderGeometry(.02,.02,.13,8),gripMat);
    limb.castShadow=true;bow.add(limb,grip);scene.add(bow);
    const sGeo=new THREE.BufferGeometry();sGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(9),3));
    const string=new THREE.Line(sGeo,new THREE.LineBasicMaterial({color:0xcfc6b4}));string.frustumCulled=false;scene.add(string);noInk.push(string);
    const nock=new THREE.Mesh(arrowGeo,arrowMat);nock.visible=false;scene.add(nock);
    const line=new THREE.Mesh(lineGeo,lineMat.clone());line.visible=false;scene.add(line);noInk.push(line);
    const eyes=[0,1].map(()=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:eyeTex,color:A.eye,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}));s.scale.setScalar(.07);scene.add(s);noInk.push(s);return s;});
    const solid={x:sp.x,z:sp.z,r:.3,foe:true};solids.push(solid);
    const a={enemy:true,archer:true,root,model:m,mixer,act,B,mats,bow,string,nock,line,eyes,solid,death:createDeath(m),dG:new THREE.Vector3(),
      pos:root.position,r:.3,h:[.2,1.8],hp:A.hp,max:A.hp,barH:2.15,home:sp,zone:sp.zone,
      state:'idle',st:0,cd:rnd(.5,1.5),face:0,w:0,ct:0,tgt:null,aim:new THREE.Vector3(),lockT:0,shot:false,lean:0,leanV:0,leanAx:new THREE.Vector3(1,0,0),saved:[],landed:false,melt:false,
      alive(){return this.state!=='dead';},
      // a parried arrow (Wanderer passive) doesn't stagger an archer 20 m away; up close it does
      parried(dir){if(!this.alive())return;if(Math.hypot(player.pos.x-this.pos.x,player.pos.z-this.pos.z)<3)breakShot(this,dir);},
      hurt(amt,p,dir,big){
        this.hp=Math.max(0,this.hp-amt);
        this.leanAx.set(dir.z,0,-dir.x).normalize();this.leanV+=big?7:4;
        if(this.hp<=0){die(this,dir);return;}
        if(this.state==='shoot'&&!this.shot)breakShot(this,dir); // the draw is broken
      }};
    place(a);combat.addTarget(a);list.push(a);return a;
  }
  function breakShot(a){a.state='stagger';a.st=0;a.line.visible=false;a.nock.visible=false;}
  function place(a){
    const sp=a.home;a.pos.set(sp.x,groundH(sp.x,sp.z),sp.z);a.face=sp.face!==undefined?sp.face:Math.atan2(player.pos.x-sp.x,player.pos.z-sp.z);
    a.hp=a.max;a.state='idle';a.st=0;a.cd=rnd(.5,1.5);a.w=0;a.shot=false;a.lean=a.leanV=0;a.root.visible=true;a.root.rotation.x=0;a.death.undo();
    a.solid.x=sp.x;a.solid.z=sp.z;a.solid.r=.3;a.line.visible=a.nock.visible=false;a.bow.visible=a.string.visible=true;
    for(const mt of a.mats){mt.opacity=1;mt.transparent=false;mt.needsUpdate=true;}

  }
  function die(a,dir){
    a.state='dead';a.st=0;a.solid.r=0;a.line.visible=a.nock.visible=false;
    a.dG.copy(a.pos);a.landed=a.melt=false;a.death.start('back');
    _v.copy(a.pos);_v.y+=1.1;combat.splatter(_v.clone(),dir,30,1.5);combat.splash(a.pos.x,a.pos.z,2,9);
    for(const mt of a.mats){mt.transparent=true;mt.needsUpdate=true;}
  }
  function pickTarget(a){
    let best=player.alive()?player:null,bd=best?Math.hypot(player.pos.x-a.pos.x,player.pos.z-a.pos.z):Infinity;
    for(const d of decoys()){if(!d.alive())continue;const dd=Math.hypot(d.pos.x-a.pos.x,d.pos.z-a.pos.z)*.8;if(dd<bd){bd=dd;best=d;}}
    return best&&bd<=A.range?best:null;
  }
  // --- arrows in flight (pool) ---
  const flying=[];
  for(let i=0;i<16;i++){const mesh=new THREE.Mesh(arrowGeo,arrowMat);mesh.visible=false;mesh.castShadow=true;scene.add(mesh);flying.push({mesh,t:-1,stuck:0,v:new THREE.Vector3(),src:null,att:false});}
  function loose(a,from,dir){
    sfx.play('twang',{at:a.pos});
    const f=flying.find(x=>x.t<0)||flying[0];
    f.t=0;f.stuck=0;f.src=a;f.att=false;f.v.copy(dir).multiplyScalar(A.speed);f.mesh.position.copy(from);f.mesh.visible=true;
    f.mesh.quaternion.setFromUnitVectors(_Y,dir);
  }
  const _p0=new THREE.Vector3(),_p1=new THREE.Vector3(),_s=new THREE.Vector3();
  function updateArrows(dt){
    for(const f of flying){
      if(f.t<0)continue;f.t+=dt;
      if(f.stuck){if(f.t>=A.stick){f.t=-1;f.mesh.visible=false;}continue;}
      if(f.t>A.life){f.t=-1;f.mesh.visible=false;continue;}
      _p0.copy(f.mesh.position);_p1.copy(_p0).addScaledVector(f.v,dt);
      f.mesh.quaternion.setFromUnitVectors(_Y,_s.copy(f.v).normalize());
      // tip runs ~.86 ahead of the nock end: test the head's path
      let hit=null;const Ts=[player,...decoys()];
      for(let i=1;i<=4&&!hit;i++){_s.lerpVectors(_p0,_p1,i/4).addScaledVector(f.v,.86/f.v.length());
        for(const T of Ts){if(!T.alive())continue;
          if(Math.hypot(_s.x-T.pos.x,_s.z-T.pos.z)<.42&&_s.y>T.pos.y+.1&&_s.y<T.pos.y+1.9){hit=T;break;}}
        if(!hit){
          if(_s.y<groundH(_s.x,_s.z)){f.stuck=1;f.t=0;f.mesh.position.copy(_p1);break;}
          for(const o of solids){if(o.r&&o!==f.src.solid&&Math.hypot(_s.x-o.x,_s.z-o.z)<o.r&&_s.y<groundH(o.x,o.z)+2.2){f.stuck=1;f.t=0;f.mesh.position.copy(_p1);break;}}
          if(f.stuck)break;}
      }
      if(hit){
        const d=_s.clone().sub(_p0).setY(0).normalize();
        hit.hurt(Math.round(rnd(A.dmg[0],A.dmg[1])),_s.clone(),d,f.src);
        combat.splatter(_s.clone(),d,6,.7);f.t=-1;f.mesh.visible=false;continue;}
      if(!f.stuck)f.mesh.position.copy(_p1);
    }
  }
  // --- per-frame pose: bow, string, nocked arrow, aim line, spine pitch ---
  const _L=new THREE.Vector3(),_R=new THREE.Vector3(),_L2=new THREE.Vector3(),_R2=new THREE.Vector3(),_A=new THREE.Vector3(),_G=new THREE.Vector3();
  function restore(a){for(let i=a.saved.length-1;i>=0;i--)a.saved[i][0].quaternion.copy(a.saved[i][1]);a.saved.length=0;}
  const _q3=new THREE.Quaternion();
  function rotW(a,bone,axis,ang){
    a.saved.push([bone,bone.quaternion.clone()]);
    bone.parent.getWorldQuaternion(_q);bone.getWorldQuaternion(_q2);
    bone.quaternion.copy(_q.invert().multiply(_q3.setFromAxisAngle(axis,ang).multiply(_q2)));bone.updateMatrixWorld(true);
  }
  function poseGear(a,ct){
    const B=a.B;B.LeftHand.getWorldPosition(_L);(B.LeftHandMiddle1||B.LeftHand).getWorldPosition(_L2);_G.lerpVectors(_L,_L2,.6);
    B.RightHand.getWorldPosition(_R);(B.RightHandIndex1||B.RightHand).getWorldPosition(_R2);_R.lerp(_R2,.6);
    _A.subVectors(_G,_R);if(_A.length()<.15)_A.set(Math.sin(a.face),0,Math.cos(a.face));_A.normalize();
    _u.copy(_up).addScaledVector(_A,-_A.dot(_up));if(_u.lengthSq()<1e-4)_u.set(0,0,1);_u.normalize();
    _x.crossVectors(_u,_A);_m.makeBasis(_x,_u,_A);a.bow.quaternion.setFromRotationMatrix(_m);a.bow.position.copy(_G);
    a.bow.updateMatrixWorld(true);
    const P=a.string.geometry.attributes.position;
    _v.set(0,BOW.top,-BOW.bend);a.bow.localToWorld(_v);P.setXYZ(0,_v.x,_v.y,_v.z);
    _w.set(0,BOW.bot,-BOW.bend);a.bow.localToWorld(_w);P.setXYZ(2,_w.x,_w.y,_w.z);
    const drawn=a.state==='shoot'&&ct>=A.raise&&ct<A.release+.04&&_G.distanceTo(_R)>.25;
    if(drawn)P.setXYZ(1,_R.x,_R.y,_R.z);else P.setXYZ(1,(_v.x+_w.x)/2,(_v.y+_w.y)/2,(_v.z+_w.z)/2);
    P.needsUpdate=true;
    // the arrow: in the hand from the quiver, nocked from 1.9 until the release
    const inHand=a.state==='shoot'&&ct>=1.05&&ct<A.release;
    a.nock.visible=inHand;
    if(inHand){
      if(ct<1.9){B.RightHand.getWorldQuaternion(_q);_s.set(0,1,0).applyQuaternion(_q);}else _s.subVectors(_G,_R).normalize();
      a.nock.position.copy(_R).addScaledVector(_s,ct<1.9?-.3:0);a.nock.quaternion.setFromUnitVectors(_Y,_s);}
    return drawn;
  }
  function update(dt,zone){
    updateArrows(dt);
    for(const a of list){
      const here=a.zone===zone;
      if(!here){a.root.visible=a.bow.visible=a.string.visible=false;a.line.visible=a.nock.visible=false;for(const s of a.eyes)s.visible=false;continue;}
      restore(a);a.st+=dt;
      if(a.state==='dead'){updateDead(a,dt);continue;}
      a.root.visible=a.bow.visible=a.string.visible=true;
      // lean from hits (spring)
      a.leanV+=(-a.lean*60-a.leanV*9)*dt;a.lean+=a.leanV*dt;
      let ct=0;
      if(a.state==='idle'){
        a.w=Math.max(0,a.w-dt/A.out);a.cd-=dt;
        const T=pickTarget(a);
        if(T){const want=Math.atan2(T.pos.x-a.pos.x,T.pos.z-a.pos.z)+A.yawFix;a.face+=wrap(want-a.face)*Math.min(1,dt*4);
          if(a.cd<=0){a.state='shoot';a.st=0;a.ct=0;a.tgt=T;a.shot=false;a.act.shoot.reset().play();sfx.play('creak',{at:a.pos,delay:A.raise/A.rate});}}
      }else if(a.state==='stagger'){
        a.w=Math.max(0,a.w-dt/.15);if(a.st>=A.stagger){a.state='idle';a.st=0;a.cd=rnd(.6,1.2);}
      }else if(a.state==='shoot'){
        ct=a.ct=a.st*A.rate;a.w=Math.min(1,a.w+dt/A.in);
        const T=a.tgt,locked=ct>=A.release-A.lock*A.rate;
        if(!T||!T.alive()){a.state='idle';a.st=0;a.cd=.5;a.line.visible=false;}
        else{
          if(!locked){a.aim.set(T.pos.x,T.pos.y+1.25,T.pos.z);
            const want=Math.atan2(T.pos.x-a.pos.x,T.pos.z-a.pos.z)+A.yawFix;a.face+=wrap(want-a.face)*Math.min(1,dt*6);}
          if(ct>=A.end){a.state='idle';a.st=0;a.cd=rnd(A.cd[0],A.cd[1]);}
        }
      }
      // mixer: idle under the shot, by weight w
      a.act.shoot.time=Math.min(a.ct,A.end-.01);a.act.shoot.setEffectiveWeight(a.w);
      if(a.act.idle)a.act.idle.setEffectiveWeight(1-a.w);
      a.mixer.update(a.state==='shoot'?0:dt);
      a.root.rotation.y=a.face;a.pos.y=groundH(a.pos.x,a.pos.z);a.root.updateMatrixWorld(true);
      // draw pitched toward the target (on top of the clip's own slightly-down draw), and the hit lean
      const left=_w.set(Math.cos(a.face),0,-Math.sin(a.face));
      if(a.state==='shoot'&&ct>A.raise-.3){
        const k=Math.min(1,(ct-A.raise+.3)/.4)*Math.max(0,Math.min(1,(A.release+.5-ct)/.4));
        a.B.Spine2.getWorldPosition(_v);const hz=Math.hypot(a.aim.x-_v.x,a.aim.z-_v.z),pitch=Math.atan2(a.aim.y-_v.y-.25,hz);
        const d=-(pitch-A.clipPitch)*k;if(a.B.Spine1)rotW(a,a.B.Spine1,left,d*.5);if(a.B.Spine2)rotW(a,a.B.Spine2,left,d*.5);}
      if(Math.abs(a.lean)>1e-3&&a.B.Spine1)rotW(a,a.B.Spine1,a.leanAx,-a.lean*.06);
      const drawn=poseGear(a,ct);
      // aim line + release
      const showLine=a.state==='shoot'&&drawn&&ct>=A.raise+.15;
      a.line.visible=showLine;
      if(showLine){
        _s.subVectors(a.aim,_G);const L=_s.length();a.line.position.copy(_G);a.line.quaternion.setFromUnitVectors(_Y,_s.normalize());a.line.scale.set(1,L,1);
        const lk=ct>=A.release-A.lock*A.rate;a.line.material.opacity=lk?.95:.25+.25*Math.sin(a.st*20);a.line.scale.x=a.line.scale.z=lk?1.6:1;}
      if(a.state==='shoot'&&!a.shot&&ct>=A.release){a.shot=true;
        _s.subVectors(a.aim,_R).normalize();loose(a,_v.copy(_R).addScaledVector(_s,.05),_s);}
      // eyes (flare while locked on)
      a.B.Head.getWorldPosition(_v);const fx=Math.sin(a.face),fz=Math.cos(a.face);
      const flare=a.state==='shoot'&&ct>=A.release-A.lock*A.rate&&ct<A.release+.1?2.2:1;
      a.eyes.forEach((s,i)=>{const sd=(i?1:-1)*.032;s.visible=true;s.material.opacity=1;s.position.set(_v.x+fx*.1+fz*sd,_v.y+.08,_v.z+fz*.1-fx*sd);s.scale.setScalar(.065*flare);});
    }
  }
  function updateDead(a,dt){
    a.death.undo();a.mixer.update(dt); // undo last frame's bend BEFORE the mixer writes this one
    const D=a.death,R=D.root(a.st),fx=Math.sin(a.face),fz=Math.cos(a.face),m=Math.min(1,Math.max(0,(a.st-1.6)/1.2));
    const fwd=R.slide-R.drop*Math.sin(R.pitch),gy=groundH(a.dG.x,a.dG.z);
    a.pos.set(a.dG.x+fx*fwd,gy-R.drop*Math.cos(R.pitch)-.35*m*m,a.dG.z+fz*fwd);
    a.root.rotation.y=a.face;a.root.rotation.x=R.pitch;a.root.updateMatrixWorld(true);
    D.pose(a.st,a.face);a.root.updateMatrixWorld(true);
    if(!a.landed&&a.st>=DEATH_LAND.back){a.landed=true;combat.splash(a.pos.x-fx*.9,a.pos.z-fz*.9,1.6,7);}
    if(!a.melt&&m>0){a.melt=true;_v.copy(a.pos);_v.y+=.4;combat.splatter(_v.clone(),_up,22,1.2);combat.splash(a.pos.x,a.pos.z,2,9);}
    for(const mt of a.mats)mt.opacity=1-m;
    const vis=m<1;a.root.visible=vis;
    // the bow falls with her hands for a moment, then is gone with the body
    if(a.st<.5)poseGear(a,0);a.bow.visible=a.string.visible=vis&&a.st<1.6;
    for(const s of a.eyes){s.visible=a.st<.6;s.material.opacity=1-a.st/.6;}
  }
  for(const sp of spawns)make(sp);
  return{list,update,
    // back to their posts, healed; the slain stay gone (like the shades)
    reset(){for(const f of flying){f.t=-1;f.mesh.visible=false;}for(const a of list){if(a.state==='dead')continue;restore(a);place(a);}},
    living:z=>list.filter(a=>a.zone===z&&a.alive()).length};
}
