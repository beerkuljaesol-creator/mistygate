// Whole looks made in Blender and bound to a character's own skeleton (dressModel): the Onmyoji (陰陽師) and the
// Yumitori (弓取り, at the end of this file).
// 陰陽師: the Onmyoji's whole look, after the user's picture. The model is public/models/OnmyojiRobe.glb, built by
// blender/make_onmyoji.py over the rest skeleton of Onmyoji.fbx (head, tate-eboshi, white kariginu with red lining and
// laced cords, purple hakama, shoes, hands, a paper charm). dressOnmyoji() hides the FBX's own mesh and binds the glb's to
// the SAME bones (so every clip, IK and online pose still works), in the rest pose right after fitHeight.
// CLOTH: the sleeve bags (slL, slR) and the robe's skirts (fr, bk) are skinned to joints cl_<patch>_<row>_<col>. They
// are not bones of the character (nothing else sees them, they are not sent online): a small verlet sheet per patch,
// row 0 pinned to its Mixamo bone, colliding with the trunk and legs. It steps inside skeleton.update(), i.e. once per
// rendered frame, after all posing, for our own character and for other players' alike.
import * as THREE from 'three';

// name (Blender material om_<key>): colour, roughness, env reflection
const MAT={white:[0xe6e9f6,.82,.55],shade:[0xb4bbd6,.9,.4],red:[0xd6342c,.75,.5],hakama:[0x7f6192,.85,.3],fold:[0x6a4f76,.9,.25],
  line:[0x3a3548,.9,.3],hat:[0x1d1d21,.34,.9],emblem:[0x0c0c0e,.28,1],shoe:[0x121214,.3,.9],skin:[0xffe0cc,.62,.35],
  face:[0xfff0e2,.62,.35],hair:[0x171c30,.38,.9],gold:[0xe3b04b,.45,.7],paper:[0xdfeaea,.7,.5]};
export const CLOTH={g:9.8,damp:.965,iter:7,step:1/60,shear:.10,bend:.10,carry:.82,wind:7,back:1.6,out:.5, // back/out: where a sleeve drifts when its arm hangs straight down; carry: share of his own movement the cloth gets for free (else it bunches up at a run)
  trunk:[.172,.118],thigh:.116,shin:.132,reset:1.2}; // trunk half width/depth and leg radii in model metres (before fitHeight)

// halfway to linear, like charMaterial's colours (full conversion came out too dark and blue under this lighting)
const col=h=>{const c=new THREE.Color(h);return c.lerp(c.clone().convertSRGBToLinear(),.5);};
const _v=new THREE.Vector3(),_w=new THREE.Vector3(),_u=new THREE.Vector3(),_d=new THREE.Vector3(),_n=new THREE.Vector3(),_m=new THREE.Matrix4();
const _r=new THREE.Vector3(),_f=new THREE.Vector3(),_ax=new THREE.Vector3();

export const clothFrame={n:0}; // main.js render() counts it up, so the cloth steps once per frame however many passes are drawn
let faceTex=null;
class ClothSkeleton extends THREE.Skeleton{
  constructor(bones,inv,cloth){super(bones,inv);this.cloth=cloth;}
  update(){if(this.cloth)this.cloth.step();super.update();}
}

function basis(P,i,out){ // frame of particle i from its neighbours in the sheet
  const{rows,cols}=P,r=Math.floor(i/cols),c=i%cols,at=(a,b)=>P.p[a*cols+b];
  _u.subVectors(at(r,Math.min(cols-1,c+1)),at(r,Math.max(0,c-1)));
  _d.subVectors(at(Math.min(rows-1,r+1),c),at(Math.max(0,r-1),c));
  _u.normalize();_d.normalize();_n.crossVectors(_u,_d);
  const l=_n.length(),pn=P.n[i];
  if(l<.25&&pn.lengthSq()>0)_n.addScaledVector(pn,.25); // the sheet folded along itself: keep last frame's side
  if(_n.lengthSq()<1e-8)_n.set(0,0,1);_n.normalize();pn.copy(_n);
  _u.crossVectors(_d,_n).normalize();
  return out.makeBasis(_u,_d,_n).setPosition(P.p[i]);
}

function makeCloth(patches,bone,S,o={}){
  const thigh=o.thigh||CLOTH.thigh,shin=o.shin||CLOTH.shin; // how far a hanging sheet keeps from the legs' bones
  let last=0,acc=0,seen=-1;
  const links=P=>{const L=[],{rows,cols}=P,add=(a,b,k)=>L.push([a,b,P.p[a].distanceTo(P.p[b]),k]);
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const i=r*cols+c;
      if(r+1<rows)add(i,i+cols,1);if(c+1<cols&&r)add(i,i+1,1);
      if(r+1<rows&&c+1<cols){add(i,i+cols+1,CLOTH.shear);add(i+1,i+cols,CLOTH.shear);}
      if(r+2<rows)add(i,i+2*cols,CLOTH.bend);if(c+2<cols&&r)add(i,i+2,CLOTH.bend);}
    return L;};
  for(const P of patches){P.links=links(P);P.old=P.p.map(v=>v.clone());P.n=P.p.map(()=>new THREE.Vector3());P.sleeve=P.name.startsWith('sl');P.side=P.name==='slL'?1:-1;P.free=P.name==='rb';}
  const w=(n,o)=>o.setFromMatrixPosition(bone(n).matrixWorld);
  const prev=new THREE.Vector3(),move=new THREE.Vector3();
  const C={hips:new THREE.Vector3(),neck:new THREE.Vector3(),legs:[0,1].map(()=>[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()]),legH:[0,1].map(()=>[{},{},{}]),up:new THREE.Vector3(),len:1,floor:-1e9};
  const capsule=(p,a,b,R)=>{_ax.subVectors(b,a);const t=Math.max(0,Math.min(1,_v.subVectors(p,a).dot(_ax)/Math.max(1e-6,_ax.lengthSq())));
    _v.copy(a).addScaledVector(_ax,t);_w.subVectors(p,_v);const d=_w.length();if(d<R&&d>1e-5)p.addScaledVector(_w,(R-d)/d);};
  function frame(){ // the body this frame
    w('Hips',C.hips);w('Neck',C.neck);C.up.subVectors(C.neck,C.hips);C.len=C.up.length()||1;C.up.divideScalar(C.len);
    w('LeftUpLeg',_v);w('RightUpLeg',_w);_r.subVectors(_v,_w);w('LeftArm',_v);w('RightArm',_w);_r.add(_v).sub(_w);
    _r.addScaledVector(C.up,-_r.dot(C.up)).normalize();_f.crossVectors(_r,C.up).normalize(); // his left, his front
    ['Left','Right'].forEach((s,i)=>{w(s+'UpLeg',C.legs[i][0]);w(s+'Leg',C.legs[i][1]);w(s+'Foot',C.legs[i][2]);});
    C.legs.forEach((L,i)=>L.forEach((q,j)=>{_v.subVectors(q,C.hips);const o=C.legH[i][j];o.h=_v.dot(C.up);o.x=_v.dot(_r);o.f=_v.dot(_f);}));
    C.floor=Math.min(C.legs[0][2].y,C.legs[1][2].y,C.hips.y,C.neck.y)-.09*S;}
  // a skirt stays on its side of BOTH legs: the limit is the legs' front (back) at that height, blended across, pushed
  // along his facing only. Round leg colliders shoved it sideways and it ended up stuck behind a leg after a run.
  const legAt=(L,h,o)=>{const k=L[1].h<L[0].h-1e-3&&h>L[1].h?0:1,a=L[k],b=L[k+1],t=Math.max(0,Math.min(1,(a.h-h)/Math.max(1e-3,a.h-b.h)));o.f=a.f+(b.f-a.f)*t;o.x=a.x+(b.x-a.x)*t;return o;};
  const lA={},lB={};
  function skirt(P,p){const sg=P.name==='fr'?1:-1;_v.subVectors(p,C.hips);const h=_v.dot(C.up),x=_v.dot(_r),f=_v.dot(_f);
    legAt(C.legH[0],h,lA);legAt(C.legH[1],h,lB);const t=Math.max(0,Math.min(1,(x-lB.x)/Math.max(.02,lA.x-lB.x)));
    const R=(thigh+(shin-thigh)*Math.max(0,Math.min(1,-h/(.5*S))))*S,lim=(lB.f+(lA.f-lB.f)*t)*sg+R;
    if(f*sg<lim)p.addScaledVector(_f,(lim-f*sg)*sg);if(p.y<C.floor)p.y=C.floor;}
  function collide(P,p){
    if(P.free){ // a ribbon on the hat: only kept behind his back and off the ground
      _v.subVectors(p,C.hips);const f=_v.dot(_f),lim=-.20*S;if(f>lim)p.addScaledVector(_f,lim-f);if(p.y<C.floor)p.y=C.floor;return;}
    if(!P.sleeve)return skirt(P,p);
    const g=1.12;
    _v.subVectors(p,C.hips);const h=_v.dot(C.up);
    if(h>-.06*S&&h<C.len){const x=_v.dot(_r)/(CLOTH.trunk[0]*S),z=_v.dot(_f)/(CLOTH.trunk[1]*S),l=Math.hypot(x,z);
      if(l<1&&l>1e-4){const k=1/l-1;p.addScaledVector(_r,x*k*CLOTH.trunk[0]*S).addScaledVector(_f,z*k*CLOTH.trunk[1]*S);}}
    for(const L of C.legs){capsule(p,L[0],L[1],CLOTH.thigh*S*g);capsule(p,L[1],L[2],CLOTH.shin*S*g);}
    if(p.y<C.floor)p.y=C.floor;}
  function pins(P){for(let c=0;c<P.cols;c++)P.p[c].copy(P.pin[c].local).applyMatrix4(P.pin[c].bone.matrixWorld);}
  function reset(P){ // the sheet hangs as modelled, carried rigidly by its pins' bones
    for(let i=0;i<P.p.length;i++){const q=P.pin[i%P.cols];P.p[i].copy(P.home[i]).applyMatrix4(q.bone.matrixWorld);P.old[i].copy(P.p[i]);}P.ready=true;}
  function sub(P,t){
    const dt=CLOTH.step,g=dt*dt,n=P.p.length,gust=.5+.5*Math.sin(t*1.3+P.side);
    for(let i=P.cols;i<n;i++){const p=P.p[i],o=P.old[i],x=p.x,y=p.y,z=p.z;
      p.x+=(x-o.x)*CLOTH.damp;p.y+=(y-o.y)*CLOTH.damp-CLOTH.g*g;p.z+=(z-o.z)*CLOTH.damp;o.set(x,y,z);
      if(P.sleeve)p.addScaledVector(_f,-CLOTH.back*g).addScaledVector(_r,CLOTH.out*P.side*g);
      if(P.free)p.addScaledVector(_f,-CLOTH.wind*(.55+.45*gust)*g).addScaledVector(_r,2.2*Math.sin(t*2.6+i*.5)*g);
      p.addScaledVector(_f,-(.5*gust*Math.sin(t*2.1+i*.7))*g);}
    for(let k=0;k<CLOTH.iter;k++){
      for(const[a,b,L,s]of P.links){const A=P.p[a],Z=P.p[b];_v.subVectors(Z,A);const d=_v.length();if(d<1e-6)continue;
        const e=(d-L)/d*s,wa=a<P.cols?0:1,wb=b<P.cols?0:1;if(!(wa+wb))continue;A.addScaledVector(_v,e*wa/(wa+wb));Z.addScaledVector(_v,-e*wb/(wa+wb));}
      if(k>=CLOTH.iter-3)for(let i=P.cols;i<n;i++)collide(P,P.p[i]);}}
  return{patches,step(){
    if(seen===clothFrame.n)return;seen=clothFrame.n; // (another pass of the same frame: outlines, shadows)
    const now=performance.now()/1000,dt=now-last;last=now;
    acc=Math.min(acc+Math.min(dt,.1),CLOTH.step*3);frame();let n=0;while(acc>=CLOTH.step){acc-=CLOTH.step;n++;}
    move.subVectors(C.hips,prev);prev.copy(C.hips);move.multiplyScalar(move.length()>CLOTH.reset?0:CLOTH.carry);
    for(const P of patches){
      _d.copy(P.p[0]);pins(P);
      for(let i=P.cols;i<P.p.length;i++){P.p[i].add(move);P.old[i].add(move);}
      if(!P.ready||_d.distanceTo(P.p[0])>CLOTH.reset||!Number.isFinite(P.p[P.p.length-1].x)){reset(P);pins(P);for(let k=0;k<40;k++)sub(P,now);for(let i=0;i<P.p.length;i++)P.old[i].copy(P.p[i]);}
      for(let k=0;k<n;k++)sub(P,now);
      for(let i=P.cols;i<P.p.length;i++)basis(P,i,P.joint[i].matrixWorld);}
  }};
}

// look = {mat(k) -> a material for the glb's material <prefix>_k, noShadow(k), cloth: {thigh, shin}}
export function dressModel(obj,glb,look){
  let sm=null;obj.traverse(o=>{if(!sm&&o.isSkinnedMesh)sm=o;});if(!sm||!glb)return null;
  obj.updateMatrixWorld(true);glb.updateMatrixWorld(true);
  const key=n=>n.replace(/^mixamorig:?/,''),bones={};obj.traverse(o=>{if(o.isBone&&!bones[key(o.name)])bones[key(o.name)]=o;});
  const pInv=new THREE.Matrix4().copy(obj.parent.matrixWorld).invert();
  const src=[];glb.traverse(o=>{if(o.isSkinnedMesh)src.push(o);});
  const gj={};for(const b of src[0].skeleton.bones)gj[key(b.name)]=b;
  // glb metres -> parent space: same skeleton, scaled by fitHeight and set on the ground
  const at=(b,o=new THREE.Vector3())=>b.getWorldPosition(o),gp=n=>at(gj[n]),op=n=>at(bones[n]).applyMatrix4(pInv);
  const S=op('Head').distanceTo(op('LeftFoot'))/gp('Head').distanceTo(gp('LeftFoot'));
  const off=op('Hips').sub(gp('Hips').multiplyScalar(S));
  const toP=new THREE.Matrix4().makeScale(S,S,S).setPosition(off);
  // the cloth sheets, in parent space at rest
  const patches={};
  for(const n in gj){const q=/^cl_(\w+?)_(\d+)_(\d+)$/.exec(n);if(!q)continue;const P=patches[q[1]]||(patches[q[1]]={name:q[1],rows:0,cols:0,cell:{}});
    P.rows=Math.max(P.rows,+q[2]+1);P.cols=Math.max(P.cols,+q[3]+1);P.cell[q[2]+'_'+q[3]]=gj[n];}
  const jointOf=new Map();
  for(const P of Object.values(patches)){P.p=[];P.pin=[];P.joint=[];P.home=[];
    for(let r=0;r<P.rows;r++)for(let c=0;c<P.cols;c++)P.p.push(at(P.cell[r+'_'+c]).applyMatrix4(toP));
    for(let c=0;c<P.cols;c++){const b=bones[key(P.cell['0_'+c].parent.name)]||bones.Hips;P.pin.push({bone:b,inv:new THREE.Matrix4().copy(b.matrixWorld).invert()});}
    P.p.forEach((p,i)=>{const q=P.pin[i%P.cols];P.home.push(p.clone().applyMatrix4(obj.parent.matrixWorld).applyMatrix4(q.inv));});
    P.pin.forEach((q,c)=>q.local=P.home[c]);}
  const cloth=makeCloth(Object.values(patches),n=>bones[n],S,look.cloth);
  for(const P of cloth.patches)P.p.forEach((p,i)=>{const j=new THREE.Object3D();j.matrixAutoUpdate=false;P.joint.push(j);
    const rest=basis(P,i,new THREE.Matrix4());jointOf.set(P.cell[Math.floor(i/P.cols)+'_'+i%P.cols],[j,rest.clone().invert()]);j.matrixWorld.copy(rest);});
  const list=[],inv=[];
  for(const b of src[0].skeleton.bones){const J=jointOf.get(b);
    if(J){list.push(J[0]);inv.push(J[1]);}
    else{const o=bones[key(b.name)]||bones.Hips;list.push(o);inv.push(new THREE.Matrix4().multiplyMatrices(pInv,o.matrixWorld).invert());}}
  const skel=new ClothSkeleton(list,inv,cloth);
  const mats=[],out=[],I=new THREE.Matrix4();
  for(const m of src){const k=m.material.name.replace(/^[a-z]+_/,''),mt=look.mat(k);mats.push(mt);
    const g=m.geometry.clone();_m.multiplyMatrices(toP,m.matrixWorld);
    g.setAttribute('position',g.attributes.position.clone());g.attributes.position.applyMatrix4(_m);
    const o=new THREE.SkinnedMesh(g,mt);o.name=mt.name;o.frustumCulled=false;o.userData.noShadow=!!look.noShadow&&look.noShadow(k);
    o.castShadow=!o.userData.noShadow;o.receiveShadow=true;
    obj.add(o);o.updateMatrixWorld(true);o.bind(skel,I);out.push(o);}
  sm.visible=false; // the FBX body stays as the skeleton's owner only
  return{meshes:out,mats,cloth,skel};
}

const ONMYOJI={noShadow:k=>k==='shade'||k==='line', // the robe's inner layer: its outer one casts already
  mat(k){const[hex,rough,env]=MAT[k]||MAT.white,mt=new THREE.MeshStandardMaterial({color:col(hex),roughness:rough,envMapIntensity:env,side:THREE.DoubleSide,skinning:true});
    mt.name='onmyoji_'+k;
    if(k==='face'){if(!faceTex){faceTex=new THREE.TextureLoader().load('textures/onmyoji/face.png');faceTex.flipY=false;faceTex.anisotropy=4;}mt.map=faceTex;}
    return mt;}};
export const dressOnmyoji=(obj,glb)=>dressModel(obj,glb,ONMYOJI);

// The skull-faced ninja (files named Yumitori: first made for the archer, worn by the Shinobi since the user swapped them), after the user's picture (red scarf, grey gi with black flame hems,
// gold armour, back case). public/models/Yumitori.glb, modelled AND painted by blender/make_yumitori.py over Ch24's
// skeleton: one atlas (textures/yumitori/color|normal|orm.jpg; orm = occlusion (already in the colour), roughness,
// metalness), one mesh + the glowing eyes. Cloth: the belt's two tails (ta, tb), kept behind his legs.
let yuTex=null;
const yuLoad=n=>{const t=new THREE.TextureLoader().load('textures/yumitori/'+n+'.jpg');t.flipY=false;t.anisotropy=4;return t;};
const YUMITORI={cloth:{thigh:.125,shin:.085},mat(k){
  if(k==='eye'){const e=new THREE.MeshStandardMaterial({color:0x200202,emissive:0xff0a04,emissiveIntensity:1.5,roughness:.4,skinning:true});e.name='yumitori_eye';return e;}
  if(!yuTex)yuTex={c:yuLoad('color'),n:yuLoad('normal'),o:yuLoad('orm')};
  // no tangents in the glb: three derives them from the uvs, whose v runs down the image (like GLTFLoader, flip y)
  const m=new THREE.MeshStandardMaterial({map:yuTex.c,normalMap:yuTex.n,normalScale:new THREE.Vector2(1,-1),roughnessMap:yuTex.o,metalnessMap:yuTex.o,roughness:1,metalness:.75,
    envMapIntensity:1.1,side:THREE.DoubleSide,skinning:true});m.color.setScalar(1.3); // the painted colours are sRGB: lifted to sit with the other characters' half-linear ones
  m.name='yumitori_body';return m;}};
export const dressYumitori=(obj,glb)=>dressModel(obj,glb,YUMITORI);
// The Yumitori's samurai-archer look (the user's character sheet): public/models/SamuraiArcher.glb, modelled and painted by
// blender/make_samurai_archer.py over Ch24's skeleton. Cloth: the apron (fr) and the hat's ribbon (rb, streams behind him).
// The glb also holds his recurve bow and arrow (static meshes SA_Bow / SA_Arrow): samuraiGear() for yumi.js.
let saTex=null;
const saMat=skinning=>{
  if(!saTex){const l=n=>{const t=new THREE.TextureLoader().load('textures/samurai_archer/'+n+'.jpg');t.flipY=false;t.anisotropy=4;return t;};saTex={c:l('color'),n:l('normal'),o:l('orm')};}
  const m=new THREE.MeshStandardMaterial({map:saTex.c,normalMap:saTex.n,normalScale:new THREE.Vector2(1,-1),roughnessMap:saTex.o,metalnessMap:saTex.o,roughness:1,metalness:.75,
    envMapIntensity:1.1,side:THREE.DoubleSide,skinning});m.color.setScalar(1.3);m.name='samurai_body';return m;};
const SAMURAI={cloth:{thigh:.165,shin:.16},mat(k){
  if(k==='eye'){const e=new THREE.MeshStandardMaterial({color:0x200202,emissive:0xff0a04,emissiveIntensity:1.8,roughness:.4,skinning:true});e.name='samurai_eye';return e;}
  return saMat(true);}};
export const dressSamuraiArcher=(obj,glb)=>dressModel(obj,glb,SAMURAI);
export function samuraiGear(glb){ // string nocks at +top / bot along the bow, `bend` behind the grip
  const g={};glb.traverse(o=>{if(o.isMesh&&/^SA_(Bow|Arrow)/.test(o.name))g[o.name.slice(3).toLowerCase()]=o.geometry;});
  return g.bow&&g.arrow?{...g,mat:saMat(false),top:.76,bot:-.646,bend:.160}:null;}
// 羅刹 Rasetsu: public/models/Rasetsu.glb, by blender/make_rasetsu.py over Ch24's skeleton. Cloth: the apron (fr). The glb also
// holds his kanabō (static mesh RA_Club, grip at the origin, +Y to the head): rasetsuClub() stands in for the katana.
let raTex=null;
const raMat=skinning=>{
  if(!raTex){const l=n=>{const t=new THREE.TextureLoader().load('textures/rasetsu/'+n+'.jpg');t.flipY=false;t.anisotropy=4;return t;};raTex={c:l('color'),n:l('normal'),o:l('orm')};}
  const m=new THREE.MeshStandardMaterial({map:raTex.c,normalMap:raTex.n,normalScale:new THREE.Vector2(1,-1),roughnessMap:raTex.o,metalnessMap:raTex.o,roughness:1,metalness:.75,
    envMapIntensity:1.1,side:THREE.DoubleSide,skinning});m.color.setScalar(1.3);m.name='rasetsu_body';return m;};
const RASETSU={cloth:{thigh:.175,shin:.165},mat(k){
  if(k==='eye'){const e=new THREE.MeshStandardMaterial({color:0x2a1402,emissive:0xff9a10,emissiveIntensity:1.5,roughness:.3,skinning:true});e.name='rasetsu_eye';return e;}
  return raMat(true);}};
export const dressRasetsu=(obj,glb)=>dressModel(obj,glb,RASETSU);
export function rasetsuClub(glb){let g=null;glb.traverse(o=>{if(o.isMesh&&/^RA_Club/.test(o.name))g=o.geometry;});if(!g)return null;
  const k=new THREE.Group(),c=new THREE.Mesh(g,raMat(false));c.castShadow=c.receiveShadow=true;k.add(c);k.userData.reach=1.3;return k;}
export const DRESS={onmyoji:dressOnmyoji,skull:dressYumitori,samurai:dressSamuraiArcher,rasetsu:dressRasetsu}; // CHARS.*.dress
