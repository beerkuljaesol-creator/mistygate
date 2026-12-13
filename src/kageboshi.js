// 影法師 Kagebōshi, the last boss, after the user's character sheet: a huge crouching demon carved out of smoke. Body =
// public/models/Kageboshi.glb (+ textures/kageboshi/), sculpted in code by blender/make_kageboshi.py; skinStatic puts it on the
// shade's Kachujin skeleton (the hide by distance to the bones, meshes r_<Bone>_* rigidly). Every body (he and his Shadow
// Split copies, `fake`) shares one set of geometries. Loose parts: the jaw; the shadow claws in the katana's frame, shown only
// while he strikes; the strands of smoke (P_Smk_<Bone>_<n>), merged per bone and waved in the vertex shader: they always rise,
// whatever the bone does, and trail behind his moves.
// CROUCH: the clips are a standing human's. tick() (enemies.js, after the mixer) lowers the hips, solves the legs so the feet
// stay where the clip put them, bends the back forward and lets the arms hang; undo() (through e.death.undo) takes it all
// back before the next mixer.update (r128 only rewrites a bone when its blended value changes).
import * as THREE from 'three';
import { skinStatic } from './skinstatic.js';

// his joints, glb frame (metres, +y up, facing +z; sided joints for his left, +x)
const J={Hips:[0,.92,0],Spine:[0,1.03,0],Spine1:[0,1.18,-.01],Spine2:[0,1.32,-.01],Neck:[0,1.55,-.03],Head:[0,1.69,.05],HeadTop_End:[0,2.0,.05],
  Shoulder:[.09,1.47,-.02],Arm:[.43,1.40,0],ForeArm:[.59,1.03,-.02],Hand:[.705,.62,.05],HandMiddle1:[.745,.48,.08],
  UpLeg:[.17,.87,0],Leg:[.236,.49,.02],Foot:[.262,.12,-.02],ToeBase:[.268,.045,.15],Toe_End:[.268,.03,.28]};
const PLACE=['Spine','Spine1','Spine2','Neck','Head','HeadTop_End','Shoulder','Arm','UpLeg'];
const RIM=0x2a2438,RAGE=0x8a35ff; // the light round his edges: smoke violet, blazing once awake
// how far he crouches: drop = share of the leg, back = forward bend (rad)
const POSE={idle:[.46,.80],walk:[.27,.62],run:[.20,.74],strike:[.36,.42],cast:[.50,.92]};

let tex=null;const caches=new WeakMap();
function textures(){
  if(tex)return tex;const L=new THREE.TextureLoader(),t=n=>{const x=L.load('textures/kageboshi/'+n+'.jpg');x.flipY=false;x.anisotropy=4;return x;};
  return tex={skin:t('skin'),skinN:t('skin_n'),smoke:t('smoke')};
}
let puff=null;
function puffTexture(){
  if(puff)return puff;const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
  for(let i=0;i<46;i++){const a=i*2.4,r=34*Math.sqrt(i/46),x=64+Math.cos(a)*r,y=64+Math.sin(a)*r,R=14+(i*37%13),q=g.createRadialGradient(x,y,0,x,y,R);
    q.addColorStop(0,'rgba(255,255,255,.17)');q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.fillRect(0,0,128,128);}
  return puff=new THREE.CanvasTexture(c);
}
// a violet light round the silhouette; `smoke` = the strands' vertex shader
function shadowMaterial(o,rim,smoke){
  const m=new THREE.MeshStandardMaterial(Object.assign({metalness:0,envMapIntensity:.6},o));
  m.onBeforeCompile=sh=>{sh.uniforms.uRim=rim;
    sh.fragmentShader='uniform vec3 uRim;\n'+sh.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
  totalEmissiveRadiance+=uRim*pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.6);`);
    if(smoke){Object.assign(sh.uniforms,smoke);
      sh.vertexShader=`attribute vec4 aRoot;uniform mat3 uUp;uniform vec3 uLag;uniform float uT,uGrow;
`+sh.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n  objectNormal=uUp*objectNormal;')
        .replace('#include <begin_vertex>',`float sv=uv.y;vec3 so=position;
  so.x+=(sin(sv*7.-uT*2.1+aRoot.w)*.11+sin(sv*15.-uT*3.4+aRoot.w*2.)*.03)*sv;so.z+=cos(sv*5.6-uT*1.7+aRoot.w*1.3)*.09*sv;
  so+=uLag*sv*sv;so*=mix(.15,1.,uGrow);
  vec3 transformed=aRoot.xyz+uUp*so;`);}};
  m.customProgramCacheKey=()=>'kageboshi'+(smoke?'S':'');
  return m;
}
// the strands of one bone as one geometry: offsets from their roots, the root (and a phase) in aRoot
function mergeStrands(list){
  const P=[],N=[],U=[],R=[],I=[];let o=0;
  list.forEach((p,n)=>{const g=p.children[0].geometry,a=g.attributes,r=p.position,m=p.children[0].position;
    for(let i=0;i<a.position.count;i++){P.push(a.position.getX(i)+m.x,a.position.getY(i)+m.y,a.position.getZ(i)+m.z);N.push(a.normal.getX(i),a.normal.getY(i),a.normal.getZ(i));U.push(a.uv.getX(i),a.uv.getY(i));R.push(r.x,r.y,r.z,n*2.4+r.x*9);}
    for(let i=0;i<g.index.count;i++)I.push(g.index.getX(i)+o);o+=a.position.count;});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setAttribute('aRoot',new THREE.Float32BufferAttribute(R,4));g.setIndex(I);return g;
}

export function dressKageboshi(model,glb,katana,{fake=false}={}){
  const T=textures(),light=new THREE.Color(RIM),rim={value:new THREE.Color()},b={};let cache=caches.get(glb);if(!cache)caches.set(glb,cache={});
  const tint=fake?0x8f7cc0:0xd2c9d0,hide=()=>shadowMaterial({map:T.skin,normalMap:T.skinN,normalScale:new THREE.Vector2(1.2,-1.2),roughness:.82,color:tint},rim);
  const M={kb_skin:hide(),kb_bone:new THREE.MeshStandardMaterial({color:0x9c93a4,roughness:.45}),
    kb_eye:new THREE.MeshStandardMaterial({color:0x2a1c00,emissive:fake?0x7a4cff:0xffc21a,emissiveIntensity:fake?1:2,roughness:.4,side:THREE.DoubleSide})};
  const M2={kb_skin:hide(),kb_bone:M.kb_bone.clone()}; // loose parts: their own copies (r128: one program per material, skinned or not)
  const claw=new THREE.MeshBasicMaterial({color:0x6f3ad6,transparent:true,opacity:.75,depthWrite:false,side:THREE.DoubleSide});
  // the loose parts leave the copy before it is skinned; a group carries them into the rig's world (skinStatic's own mapping)
  const src=glb.clone(true),loose={},smk={};src.traverse(o=>{if(/^P_/.test(o.name))loose[o.name.slice(2)]=o;});
  model.traverse(o=>{if(o.isBone)b[o.name.replace(/^mixamorig:?/,'')]=o;});model.updateMatrixWorld(true);
  const at=n=>b[n].getWorldPosition(new THREE.Vector3()),H=at('Hips'),k=(H.y-at('RightFoot').y)/(J.Hips[1]-J.Foot[1]);
  const map=new THREE.Group();map.scale.setScalar(k);map.position.set(H.x-k*J.Hips[0],H.y-k*J.Hips[1],H.z-k*J.Hips[2]);
  for(const [n,p] of Object.entries(loose)){p.parent.remove(p);const q=/^Smk_([A-Za-z0-9]+)_/.exec(n);if(q){(smk[q[1]]||(smk[q[1]]=[])).push(p);continue;}
    map.add(p);p.traverse(o=>{if(o.isMesh){o.material=n==='Claws'?claw:M2[o.material.name]||M2.kb_skin;o.castShadow=o.receiveShadow=n!=='Claws';o.frustumCulled=false;}});}
  const strands=[];cache.smk=cache.smk||{};
  for(const [n,list] of Object.entries(smk)){if(!b[n])continue;const u={uUp:{value:new THREE.Matrix3()},uLag:{value:new THREE.Vector3()},uT:{value:0},uGrow:{value:1}};
    const m=new THREE.Mesh(cache.smk[n]||(cache.smk[n]=mergeStrands(list)),shadowMaterial({map:T.smoke,roughness:.8,color:tint},rim,u));
    m.frustumCulled=false;m.receiveShadow=true;map.add(m);strands.push({m,u,bone:b[n]});}
  const eyes=[-1,1].map(s=>{const o=new THREE.Object3D();o.position.set(s*.060,1.770,.295);map.add(o);return o;}); // where enemies.js keeps the eyes' glow
  map.updateMatrixWorld(true);
  const r=skinStatic(model,src,{J,place:PLACE,face:1,cache,material:n=>M[n]||M.kb_skin,rigid:(p,n)=>{const m=/^r_([A-Za-z0-9]+)_/.exec(n);return m&&b[m[1]]?m[1]:null;}});
  for(const s of strands)s.bone.attach(s.m);for(const o of eyes)b.Head.attach(o);
  const jaw=loose.Jaw;if(jaw)b.Head.attach(jaw);const jq=jaw&&jaw.quaternion.clone();
  const claws=loose.Claws;if(claws){katana.children.forEach(c=>c.visible=false);claws.position.set(0,0,0);claws.quaternion.identity();claws.scale.setScalar(1);katana.add(claws);claws.visible=false;}
  katana.userData.reach=1.1;
  // violet smoke creeping over the ground round him
  const puffs=[];if(!fake)for(let i=0;i<11;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:puffTexture(),color:0x7d62b8,transparent:true,opacity:0,depthWrite:false,rotation:i}));
    s.userData.u=i/11;s.userData.a=i*2.4;model.parent.add(s);puffs.push(s);}

  // ---- the crouch ----
  const V=()=>new THREE.Vector3(),Qn=()=>new THREE.Quaternion(),_a=V(),_b=V(),_c=V(),_d=V(),_f=V(),_x=V(),_k=V(),_q=Qn(),_p=Qn(),_w=Qn(),_fq=Qn(),_m=new THREE.Matrix4(),_E=new THREE.Euler(),_Y=new THREE.Vector3(0,1,0);
  const BONES=['Hips','Spine','Spine1','Spine2','Neck','Head','LeftArm','RightArm','LeftForeArm','RightForeArm','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'].map(n=>b[n]);
  const saved=BONES.map(()=>Qn()),hp=V();let posed=false,drop=POSE.idle[0],back=POSE.idle[1],on=1;
  const setW=(o,q)=>{o.parent.getWorldQuaternion(_p);o.quaternion.copy(_p.invert().multiply(q));}; // world rotation q
  const turn=(o,ax,a)=>{if(Math.abs(a)<1e-4)return;o.getWorldQuaternion(_w);setW(o,_q.setFromAxisAngle(ax,a).multiply(_w));};
  const aim=(o,child,to)=>{o.getWorldPosition(_c);child.getWorldPosition(_d).sub(_c).normalize();_k.copy(to).sub(_c).normalize();o.getWorldQuaternion(_w);setW(o,_q.setFromUnitVectors(_d,_k).multiply(_w));};
  function undo(){if(!posed)return;posed=false;BONES.forEach((o,i)=>o.quaternion.copy(saved[i]));b.Hips.position.copy(hp);}
  function crouch(e,kw,S){
    BONES.forEach((o,i)=>saved[i].copy(o.quaternion));hp.copy(b.Hips.position);posed=true;
    model.parent.updateMatrixWorld(true);
    _f.set(Math.sin(e.face),0,Math.cos(e.face));_x.set(Math.cos(e.face),0,-Math.sin(e.face)); // ahead, and his left
    const feet=['Left','Right'].map(s=>({s,p:b[s+'Foot'].getWorldPosition(V()),q:b[s+'Foot'].getWorldQuaternion(Qn())}));
    const L1=b.LeftLeg.getWorldPosition(_a).distanceTo(b.LeftUpLeg.getWorldPosition(_b)),L2=b.LeftFoot.getWorldPosition(_c).distanceTo(_a),d=drop*on*(L1+L2),B=back*on;
    b.Hips.getWorldPosition(_a);_a.y-=d;_a.addScaledVector(_f,-.30*d);b.Hips.position.copy(b.Hips.parent.worldToLocal(_a));
    turn(b.Hips,_x,B*.25);turn(b.Spine,_x,B*.25);turn(b.Spine1,_x,B*.28);turn(b.Spine2,_x,B*.22);turn(b.Neck,_x,-B*.22);turn(b.Head,_x,-B*.66);
    const hang=1-kw;for(const s of['Left','Right']){const o=s==='Left'?1:-1;turn(b[s+'Arm'],_x,-B*.92*hang);turn(b[s+'Arm'],_f,o*.16*hang*on);turn(b[s+'ForeArm'],_x,-B*.30*hang);}
    turn(b.RightArm,_x,-B*.95*kw); // the striking arm stays level: its claws pass at a man's chest, not at his feet
    for(const F of feet){const up=b[F.s+'UpLeg'],lo=b[F.s+'Leg'],ft=b[F.s+'Foot'],o=F.s==='Left'?1:-1;
      F.p.addScaledVector(_x,o*.16*d); // a wider stance
      up.getWorldPosition(_a);_b.subVectors(F.p,_a);const D=Math.min(_b.length(),(L1+L2)*.999);_b.normalize();
      const x=(L1*L1-L2*L2+D*D)/(2*D),y=Math.sqrt(Math.max(0,L1*L1-x*x));
      const pole=V().copy(_f).addScaledVector(_x,o*.55);pole.addScaledVector(_b,-pole.dot(_b)).normalize();
      const knee=V().copy(_a).addScaledVector(_b,x).addScaledVector(pole,y);aim(up,lo,knee);aim(lo,ft,F.p);setW(ft,F.q);}
  }
  const bend=(o,q,x)=>o.quaternion.copy(q).multiply(_q.setFromEuler(_E.set(x,0,0)));
  let time=Math.random()*20,open=0,grow=0,beat=0,lx=null,lz=0;const vel=V(),lag=V();
  return{mats:[...Object.values(M),...Object.values(M2),...strands.map(s=>s.m.material)],mask:{emissive:light},glow0:RIM,glow1:RAGE,eyes,noInk:[...strands.map(s=>s.m),...puffs,...(claws?[claws]:[])],undo,
    pulse(v){beat=v;},
    tick(dt,e,kw){
      time+=dt;const st=e.state,S=e.S,dead=st==='dead',down=dead||st==='broken',rage=e.p2?1:0,busy=st==='echo'||st==='split'||st==='spawn';
      const P=busy?POSE.cast:kw>.3?POSE.strike:e.mv>.4?(e.rb>.5||st==='dash'?POSE.run:POSE.walk):POSE.idle,K=1-Math.exp(-dt*(kw>.3?9:5));
      drop+=(P[0]-drop)*K;back+=(P[1]+.025*Math.sin(time*1.7)-back)*K;on+=((down?0:1)-on)*(1-Math.exp(-dt*6));
      if(on>.01)crouch(e,Math.min(1,kw),S);
      // the strands: always up, trailing behind his moves
      if(lx===null||Math.hypot(e.pos.x-lx,e.pos.z-lz)>3){lx=e.pos.x;lz=e.pos.z;vel.set(0,0,0);}
      if(dt>0){vel.set((e.pos.x-lx)/dt,0,(e.pos.z-lz)/dt);lx=e.pos.x;lz=e.pos.z;}
      _a.copy(vel).multiplyScalar(-.16/S).applyAxisAngle(_Y,-e.face);if(_a.length()>.8)_a.setLength(.8);lag.lerp(_a,1-Math.exp(-dt*3.5));
      model.parent.updateMatrixWorld(true);_fq.setFromAxisAngle(_Y,e.face);const gone=dead?Math.max(0,1-e.st/2.2):1;
      for(const s of strands){s.m.getWorldQuaternion(_w);s.u.uUp.value.setFromMatrix4(_m.makeRotationFromQuaternion(_w.invert().multiply(_fq)));s.u.uLag.value.copy(lag);s.u.uT.value=time*(1+.5*rage);s.u.uGrow.value=gone;}
      const roar=st==='attack'||st==='crescent'||st==='dash'?.36:busy?.52:e.cine?.50:st==='broken'?.25:0;
      open+=(roar-open)*(1-Math.exp(-dt*9));if(jaw)bend(jaw,jq,.02+.02*Math.sin(time*1.7)+open);
      if(claws){const g=kw>.12&&!dead?1:0;grow+=(g-grow)*(1-Math.exp(-dt*(g?20:8)));claws.visible=grow>.03;claws.scale.set(.6+.4*grow,Math.max(.03,grow),.6+.4*grow);claw.opacity=.75*grow;}
      rim.value.copy(light).multiplyScalar((.85+.15*Math.sin(time*1.7)+.8*beat+.35*rage)*(dead?Math.max(0,1-e.st/3):1));
      const D=dead?Math.min(1,Math.max(0,e.st-.8)/1.2)*Math.max(0,1-Math.max(0,e.st-3)/.9):0; // slain: he goes up in violet smoke
      for(const s of puffs){const u=(s.userData.u+=dt*(.22+.12*rage+.2*D))%1,a=s.userData.a+u*(.9+3*D),R=(.45+u*.5)*(1-.45*D);s.position.set(Math.sin(a)*R,.05+u*u*.75+u*1.5*D,Math.cos(a)*R-.05);s.scale.setScalar(.45+u*(.75+.3*D));
        s.material.opacity=Math.sin(Math.PI*u)*(dead?.75*D:.30+.2*rage)*(st==='spawn'?Math.min(1,e.st):1);s.material.rotation+=dt*.2;}
    }};
}
