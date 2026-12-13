// Ninja Clone (the Shinobi's skill 2): ink-shadow copies of the player (SkeletonUtils clones of
// his model with dark indigo, faintly glowing copies of his materials). They keep a formation on
// his flanks and replay his pose a beat late (each clone `delay` s more than the last: a pose
// history of every bone + the body's own transform), so they walk, run, jump, roll and spin with
// him; echo(fn) runs fn(clone) for each clone after its delay (main.js uses it to make them throw
// when he throws). After `life` s, on his death or on travel, they burst back into ink.
// createClones({scene,model,body,ok,groundH,combat}) ->
//   {spawn(pos,face), update(dt), record(t), echo(fn), dismiss(), active()}
import * as THREE from 'three';
import * as SU from 'three/examples/jsm/utils/SkeletonUtils.js';

export const CLONE={count:2,life:10,delay:.09,side:1.45,back:.6,fadeIn:.28,fadeOut:.4,follow:7,
  tint:[.3,.27,.46],glow:0x2c1f52,glowI:.6,alpha:.8, // alpha: always a little see-through (shadows)
  hp:45,inv:.3,knock:3.5};  // enemies go after them (enemies.js decoys): this much HP, then they burst

export function createClones({scene,model,body,ok,groundH,combat}){
  // the player's posed objects, in traverse order (SkeletonUtils.clone keeps the hierarchy)
  const src=[];model.traverse(o=>{if(o.isBone)src.push(o);});
  const NB=src.length,hipsI=src.findIndex(b=>/Hips$/.test(b.name));
  const clones=[];
  // A dressed body's cloth joints (onmyojidress.js) are not in the scene graph, so SkeletonUtils leaves holes for them:
  // each clone wears the player's own live cloth, moved from his hips to the clone's.
  const skels=[];model.traverse(o=>{if(o.isSkinnedMesh)skels.push(o.skeleton);});const _rel=new THREE.Matrix4();
  function wearCloth(obj,hips){let k=0;obj.traverse(o=>{if(!o.isSkinnedMesh)return;const S=skels[k++],own=o.skeleton,miss=[];
    S.bones.forEach((b,i)=>{if(!own.bones[i]){own.bones[i]=new THREE.Object3D();miss.push([own.bones[i],b]);}});
    if(!miss.length)return;const up=own.update;
    own.update=function(){_rel.copy(src[hipsI].matrixWorld).invert().premultiply(hips.matrixWorld);
      for(const[j,b]of miss)j.matrixWorld.multiplyMatrices(_rel,b.matrixWorld);up.call(this);};});}
  for(let i=0;i<CLONE.count;i++){
    const obj=(SU.clone||SU.SkeletonUtils.clone)(model),bones=[],mats=[]; // r128 exports SkeletonUtils.clone
    obj.traverse(o=>{
      if(o.isBone)bones.push(o);
      if(o.isMesh){
        const conv=m=>{const c=m.clone();
          // Material.clone() drops onBeforeCompile: keep the player's shader patches (gloss, ink grade)
          if(m.onBeforeCompile)c.onBeforeCompile=m.onBeforeCompile;
          if(m.customProgramCacheKey)c.customProgramCacheKey=m.customProgramCacheKey;
          c.color.multiply(new THREE.Color(...CLONE.tint));
          if(c.emissive){c.emissive.setHex(CLONE.glow);c.emissiveIntensity=CLONE.glowI;}
          c.transparent=true;c.opacity=0;mats.push(c);return c;};
        o.material=Array.isArray(o.material)?o.material.map(conv):conv(o.material);
        o.castShadow=true;o.receiveShadow=false;o.frustumCulled=false;}
    });
    wearCloth(obj,bones[hipsI]);
    const root=new THREE.Group(),bod=new THREE.Group();bod.rotation.order='YXZ';
    root.add(bod);bod.add(obj);root.visible=false;scene.add(root);
    const find=re=>bones.find(b=>re.test(b.name));
    clones.push({root,bod,obj,bones,mats,side:i%2?-1:1,delay:CLONE.delay*(i+1),pos:root.position,face:0,
      hand:find(/RightHandMiddle1$/)||find(/RightHand$/),lHand:find(/LeftHand$/),chest:find(/Spine2$/),
      state:'off',t:0,op:0,wisp:0,hp:0,inv:0,flash:0,kn:new THREE.Vector2()});
  }
  // each clone as an enemy target (enemies.js `decoys`): same shape as main's playerAPI
  for(const c of clones){
    c.target={pos:c.pos,clone:true,alive:()=>c.state==='in'||c.state==='on',
      hurt(amt,p,dir,src){
        if(!c.target.alive()||c.inv>0)return;
        c.hp-=amt;c.inv=CLONE.inv;c.flash=1;
        const hp=p?p.clone():c.pos.clone().setY(c.pos.y+1.2);
        combat.number(hp,amt,'hurt');
        let kx=src&&src.pos?c.pos.x-src.pos.x:0,kz=src&&src.pos?c.pos.z-src.pos.z:0;const kl=Math.hypot(kx,kz)||1;kx/=kl;kz/=kl;
        c.kn.set(kx*CLONE.knock,kz*CLONE.knock);
        combat.splatter(hp,fd.set(kx,.3,kz),8,1.1);
        if(c.hp<=0){c.state='out';c.t=0;puff(c,26);} // beaten: bursts back into ink
      }};
  }
  // pose history: {t, q (bones' local quaternions), hp (hips position), bp (body pos), bx (pitch), face}
  const hist=[];let now=0;
  function record(t){
    now=t;
    const h=hist.length>90?hist.shift():{q:new Float32Array(NB*4),hp:new THREE.Vector3(),bp:new THREE.Vector3()};
    h.t=t;for(let i=0;i<NB;i++)src[i].quaternion.toArray(h.q,i*4);
    if(hipsI>=0)h.hp.copy(src[hipsI].position);h.bp.copy(body.position);h.bx=body.rotation.x;h.face=body.rotation.y;
    hist.push(h);
  }
  function sample(dl){ // the newest snapshot at least dl s old
    for(let i=hist.length-1;i>=0;i--)if(hist[i].t<=now-dl)return hist[i];
    return hist[0];
  }
  const fx=new THREE.Vector3(),fd=new THREE.Vector3(),tgt=new THREE.Vector3();
  function puff(c,n=10){
    fx.copy(c.pos);fx.y+=1;combat.splatter(fx,fd.set(0,.5,0),n,1.6);combat.splash(c.pos.x,c.pos.z,.9,3);
  }
  let player=null,pFace=0;
  function spawn(pos,face){
    player=pos;pFace=face;
    for(const c of clones){
      c.state='in';c.t=0;c.op=0;c.hp=CLONE.hp;c.inv=0;c.flash=0;c.kn.set(0,0);c.wisp=Math.random()*.2;c.face=face;c.root.visible=true;
      c.pos.set(pos.x,pos.y,pos.z);   // they split off from him and dash out to his flanks
      for(const m of c.mats){m.opacity=0;m.transparent=true;}
    }
    fx.copy(pos);fx.y+=1;combat.splatter(fx,fd.set(0,.6,0),16,2.4);combat.splash(pos.x,pos.z,1.6,4);
  }
  function dismiss(){for(const c of clones)if(c.state==='in'||c.state==='on'){c.state='out';c.t=0;puff(c,14);}queue.length=0;}
  const queue=[];
  function echo(fn){for(const c of clones)if(c.state==='in'||c.state==='on')queue.push({at:now+c.delay,c,fn});}
  function slot(c,out){ // formation spot on his flank, a little behind
    const s=Math.sin(pFace),co=Math.cos(pFace),x=c.side*CLONE.side,z=-CLONE.back;
    return out.set(player.x+x*co+z*s,0,player.z-x*s+z*co);
  }
  function update(dt,face){
    pFace=face;
    for(let i=queue.length-1;i>=0;i--){const e=queue[i];if(now>=e.at){queue.splice(i,1);if(e.c.state!=='off'&&e.c.state!=='out')e.fn(e.c);}}
    for(const c of clones){
      if(c.state==='off')continue;
      c.t+=dt;
      if(c.state==='in'&&c.t>=CLONE.fadeIn)c.state='on';
      if(c.state==='on'&&c.t>=CLONE.life){c.state='out';c.t=0;puff(c,14);}
      if(c.state==='out'&&c.t>=CLONE.fadeOut){c.state='off';c.root.visible=false;continue;}
      c.op=c.state==='in'?c.t/CLONE.fadeIn:c.state==='out'?1-c.t/CLONE.fadeOut:1;
      c.inv-=dt;c.flash=Math.max(0,c.flash-dt*5);
      for(const m of c.mats){m.opacity=c.op*CLONE.alpha;m.transparent=true;m.depthWrite=true;
        if(m.emissive)m.emissiveIntensity=CLONE.glowI+c.flash*2.5;} // hit flash
      // follow: fast dash out on arrival, then a steady trail; stay on walkable ground
      slot(c,tgt);
      if(ok(tgt.x,tgt.z)){const k=Math.min(1,dt*(c.state==='in'?14:CLONE.follow));c.pos.x+=(tgt.x-c.pos.x)*k;c.pos.z+=(tgt.z-c.pos.z)*k;}
      else{const k=Math.min(1,dt*CLONE.follow);c.pos.x+=(player.x-c.pos.x)*k*.5;c.pos.z+=(player.z-c.pos.z)*k*.5;}
      if(c.kn.lengthSq()>1e-4){const nx=c.pos.x+c.kn.x*dt,nz=c.pos.z+c.kn.y*dt;if(ok(nx,nz)){c.pos.x=nx;c.pos.z=nz;}c.kn.multiplyScalar(Math.exp(-8*dt));}
      c.pos.y+=(groundH(c.pos.x,c.pos.z)-c.pos.y)*Math.min(1,dt*14);
      // his pose (and body transform) from `delay` s ago
      const h=sample(c.delay);if(!h)continue;
      for(let j=0;j<NB&&j<c.bones.length;j++)c.bones[j].quaternion.fromArray(h.q,j*4);
      if(hipsI>=0&&c.bones[hipsI])c.bones[hipsI].position.copy(h.hp);
      c.face=h.face;c.bod.rotation.set(h.bx,h.face,0);c.bod.position.copy(h.bp);
      // ink wisps rising off them
      c.wisp-=dt;if(c.wisp<=0&&c.state!=='out'){c.wisp=.22+Math.random()*.2;
        fx.copy(c.pos);fx.y+=.4+Math.random()*1.2;combat.splatter(fx,fd.set(0,.35,0),1,.35);}
    }
  }
  return{spawn,update,record,echo,dismiss,active:()=>clones.some(c=>c.state!=='off'),list:clones,
    targets:()=>clones.map(c=>c.target)};
}
