// 氷晶獣 The Crystal Beast, the Frozen Lake's boss, after the user's character sheet: a hulking stone-skinned beast grown
// over with blue ice. Body = public/models/CrystalBeast.glb (+ textures/crystal_beast/), a static model made entirely in
// code by blender/make_crystal_beast.py; skinStatic (skinstatic.js) puts it on the shade's Kachujin skeleton: the hide by
// distance to the bones, every mesh named r_<Bone>_* (crystals, skull, teeth) rigidly with that bone.
// Loose parts (the empties P_* of the glb, pivots at their joints): the jaw (on the Head), the tail (8 links chained on the
// Hips, they sway after his turns) and the ice claws, which grow out of the right fist to strike: they stand where the
// katana would, so the enemy's blade tracker hits with them (userData.reach). enemies.js calls tick() once a frame.
// Internal keys stay `yuki` (scroll, emaki page, saves): he took the snow woman's place (yuki.js is the fallback body).
import * as THREE from 'three';
import { skinStatic } from './skinstatic.js';

// his joints, glb frame (metres, +y up, facing +z; sided joints for his left, +x)
const J={Hips:[0,.93,0],Spine:[0,1.04,0],Spine1:[0,1.18,-.01],Spine2:[0,1.31,-.01],Neck:[0,1.54,-.02],Head:[0,1.67,.05],HeadTop_End:[0,1.95,.08],
  Shoulder:[.09,1.45,0],Arm:[.41,1.39,0],ForeArm:[.60,1.05,-.02],Hand:[.735,.69,.055],HandMiddle1:[.775,.57,.08],
  UpLeg:[.17,.87,0],Leg:[.238,.49,.02],Foot:[.262,.12,-.02],ToeBase:[.268,.045,.14],Toe_End:[.268,.03,.26]};
const PLACE=['Spine','Spine1','Spine2','Neck','Head','HeadTop_End','Shoulder','Arm','UpLeg'],TAIL=8;
const ICE=0xffffff,RAGE=0xe070ff; // the light in him (tints the emissive maps): ice blue as painted, violet once awake

let tex=null;
function textures(){
  if(tex)return tex;const L=new THREE.TextureLoader(),t=n=>{const x=L.load('textures/crystal_beast/'+n+'.jpg');x.flipY=false;x.anisotropy=4;return x;};
  return tex={skin:t('skin'),skinN:t('skin_n'),skinE:t('skin_e'),ice:t('ice'),iceE:t('ice_e')};
}

export function dressCrystal(model,glb,katana){
  const T=textures(),light=new THREE.Color(ICE); // one colour shared by everything that glows
  const M={
    cb_skin:new THREE.MeshStandardMaterial({color:0xb9ada6,map:T.skin,normalMap:T.skinN,normalScale:new THREE.Vector2(1.1,-1.1),emissiveMap:T.skinE,roughness:.78,metalness:0,envMapIntensity:.6}),
    cb_ice:new THREE.MeshStandardMaterial({map:T.ice,emissiveMap:T.iceE,roughness:.16,metalness:.05,envMapIntensity:1.1}),
    cb_bone:new THREE.MeshStandardMaterial({color:0xcfc4a8,roughness:.45}),
    cb_eye:new THREE.MeshStandardMaterial({color:0x300000,emissive:0xff1408,emissiveIntensity:1.6,roughness:.3})};
  // the loose parts need their OWN copies: r128 compiles one program per material, so one shared with a plain mesh loses
  // its skinning (the body stood still in its bind pose)
  const M2={};for(const n in M)M2[n]=M[n].clone();
  const all=n=>[M[n],M2[n]],G0={skin:1.6,ice:.42},shine=(n,v)=>{for(const m of all(n))m.emissiveIntensity=v;};
  for(const m of [...all('cb_skin'),...all('cb_ice')])m.emissive=light;shine('cb_skin',G0.skin);shine('cb_ice',G0.ice);
  // the loose parts leave the copy before it is skinned; a group carries them into the rig's world (skinStatic's own mapping)
  const src=glb.clone(true),loose={},b={};src.traverse(o=>{if(/^P_/.test(o.name))loose[o.name.slice(2)]=o;});
  model.traverse(o=>{if(o.isBone)b[o.name.replace(/^mixamorig:?/,'')]=o;});model.updateMatrixWorld(true);
  const at=n=>b[n].getWorldPosition(new THREE.Vector3()),H=at('Hips'),k=(H.y-at('RightFoot').y)/(J.Hips[1]-J.Foot[1]);
  const map=new THREE.Group();map.scale.setScalar(k);map.position.set(H.x-k*J.Hips[0],H.y-k*J.Hips[1],H.z-k*J.Hips[2]);
  for(const p of Object.values(loose)){map.add(p);p.traverse(o=>{if(o.isMesh){o.material=M2[o.material.name]||M2.cb_ice;o.castShadow=o.receiveShadow=true;o.frustumCulled=false;}});}
  map.updateMatrixWorld(true);
  const r=skinStatic(model,src,{J,place:PLACE,face:1,material:n=>M[n]||M.cb_ice,rigid:(p,n)=>{const m=/^r_([A-Za-z0-9]+)_/.exec(n);return m&&b[m[1]]?m[1]:null;}});
  // jaw and tail hang on the bones (rest pose now: attach() keeps their place)
  const tail=[];if(loose.Jaw)b.Head.attach(loose.Jaw);
  for(let i=0;i<TAIL;i++){const t=loose['Tail'+i];if(!t)break;(i?tail[i-1].o:b.Hips).attach(t);tail.push({o:t,q:t.quaternion.clone()});}
  const jaw=loose.Jaw,jq=jaw&&jaw.quaternion.clone();
  // the claws stand in the katana's frame (grip at the origin, +Y = out of the fist)
  const claws=loose.Claws;if(claws){katana.children.forEach(c=>c.visible=false);claws.position.set(0,0,0);claws.quaternion.identity();claws.scale.setScalar(1.05);katana.add(claws);claws.visible=false;katana.userData.reach=1.1;}
  const E=new THREE.Euler(),Q=new THREE.Quaternion(),bend=(o,q,x,y,z=0)=>o.quaternion.copy(q).multiply(Q.setFromEuler(E.set(x,y,z)));
  const iceC=[new THREE.Color(0xffffff),new THREE.Color(0xd39bff)];let wrath=0;
  let time=Math.random()*9,lag=0,lf=null,open=0,grow=0,beat=0;
  return{mats:[...Object.values(M),...Object.values(M2)],mask:M.cb_ice,glow0:ICE,glow1:RAGE,
    pulse(v){beat=v;}, // each ice bloom he calls
    // kw = weight of his swing (claws out), st = the state he is in
    tick(dt,e,kw){
      time+=dt;const st=e.state,dead=st==='dead',rage=e.p2?1:0;
      if(lf===null)lf=e.face;let d=e.face-lf;d=Math.atan2(Math.sin(d),Math.cos(d));lf=e.face; // the tail trails behind his turns
      if(dt>0)lag+=(Math.max(-.22,Math.min(.22,-d/dt*.05))-lag)*(1-Math.exp(-dt*6));
      const calm=dead||st==='broken'?.25:1,sp=e.mv||0;
      tail.forEach((t,i)=>{const f=.35+i/TAIL,a=time*(1.5+1.6*sp)-i*.55;
        bend(t.o,t.q,(.018*Math.sin(a*.7+1)+(dead?-.03:0))*calm*f,(Math.sin(a)*(.055+.03*sp+.03*rage)*calm+lag)*f);});
      const roar=st==='attack'||st==='crescent'||st==='leap'||st==='dash'?.30:st==='drum'?.42:e.cine?.45:st==='broken'?.22:0;
      open+=(roar-open)*(1-Math.exp(-dt*9));if(jaw)bend(jaw,jq,.03+.025*Math.sin(time*2.1)+open,0);
      if(claws){const g=kw>.12&&!dead?1:0;grow+=(g-grow)*(1-Math.exp(-dt*(g?22:9)));claws.visible=grow>.03;claws.scale.set(1.05*(.5+.5*grow),1.05*Math.max(.03,grow),1.05*(.5+.5*grow));}
      wrath+=(rage-wrath)*(1-Math.exp(-dt*1.6));for(const m of all('cb_ice'))m.color.copy(iceC[0]).lerp(iceC[1],wrath); // awake: the ice turns violet
      const breath=1+.14*Math.sin(time*2.1),on=dead?Math.max(0,1-e.st/1.2):1;
      shine('cb_skin',G0.skin*breath*on*(1+1.4*beat+.5*rage));shine('cb_ice',G0.ice*(.94+.06*breath)*on*(1+.9*beat+.35*rage));M.cb_eye.emissiveIntensity=1.6*on;}};
}
