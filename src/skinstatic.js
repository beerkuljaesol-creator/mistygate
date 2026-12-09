// Skin a STATIC mesh (no rig) onto an enemy's Kachujin skeleton in code. Used for the Oni's
// death samurai (samurai.js), the Turtle Warrior (turtle.js) and the player Shinobi's armour
// (shinobi.js, on Ch24's skeleton: any Mixamo rig works).
//   cfg.J      joint positions measured on the source mesh, in its own frame (as loaded: its
//              matrixWorld applied); sided joints are given for the +x side and mirrored.
//   cfg.face   which way the source faces: -1 = -z (default: turned π about Y), +1 = +z (kept)
//   cfg.place  joints whose offset from their parent is SET to the source's (direction and
//              length; for the torso/clavicle/hip roots: only Hips has a position track, so
//              the clips still work). Every other joint in J only gets its LENGTH stretched
//              (limbs keep their axis so the clips' rotations still point them right) and
//              the limbs are then AIMED at the source's pose for the bind.
//   cfg.material(name) -> material for the source material `name`
//   cfg.cache  optional {} shared by clones of ONE rig with the same source: the first call stores
//              its geometries in it, later calls reuse them (no weights pass, shared GPU buffers)
//   cfg.rigid(p,meshName) -> bone name for a vertex that must move rigidly with one bone
//              (p = [x,y,z] in the source frame), or null for distance weights
// Steps: map the source into rig world (turn π, scale k = hips-to-foot drop, hips onto Hips),
// edit the rest skeleton, aim limbs (bind pose), new Skeleton(bones) there, weights = distance
// to the bone segments (top 4, 1/d^5), restore rest rotations, hide the rig's own meshes.
// Returns {mats, meshes, bone(name)}.
import * as THREE from 'three';

const PARENT={Spine:'Hips',Spine1:'Spine',Spine2:'Spine1',Neck:'Spine2',Head:'Neck',HeadTop_End:'Head',
  Shoulder:'Spine2',Arm:'Shoulder',ForeArm:'Arm',Hand:'ForeArm',HandMiddle1:'Hand',
  UpLeg:'Hips',Leg:'UpLeg',Foot:'Leg',ToeBase:'Foot',Toe_End:'ToeBase'};
const SIDED=new Set(['Shoulder','Arm','ForeArm','Hand','HandMiddle1','UpLeg','Leg','Foot','ToeBase','Toe_End']);
const ORDER=['Spine','Spine1','Spine2','Neck','Head','HeadTop_End','Shoulder','Arm','ForeArm','Hand','HandMiddle1','UpLeg','Leg','Foot','ToeBase','Toe_End'];

export function skinStatic(model,src,cfg){
  const {J,place=[],material,rigid=()=>null,power=5,face=-1}=cfg;const F=face; // -1 = turn π (source faces -z), +1 = kept
  const bone={};model.traverse(o=>{if(o.isBone)bone[o.name.replace(/^mixamorig:?/,'')]=o;});
  const key=(n,s)=>SIDED.has(n)?(s<0?'Left':'Right')+n:n;
  const skinned=[];model.traverse(o=>{if(o.isSkinnedMesh)skinned.push(o);});
  const bones=skinned[0].skeleton.bones;
  model.updateMatrixWorld(true);
  const W=n=>bone[n].getWorldPosition(new THREE.Vector3());
  // scale: the rig's hips-to-foot drop over the source's (the Hips track keeps the rig's
  // hip height, so this keeps the feet on the ground)
  const k=(W('Hips').y-W('RightFoot').y)/(J.Hips[1]-J.Foot[1]);
  const H0=W('Hips'),hs=J.Hips;
  const toW=(p,s=1)=>new THREE.Vector3(H0.x+F*k*(s*p[0]-hs[0]),H0.y+k*(p[1]-hs[1]),H0.z+F*k*(p[2]-hs[2]));
  // s = +1 for the rig's RIGHT joints, which must land at world -x
  const target=(n,s)=>toW(J[n],SIDED.has(n)?-s*F:1);
  const sides=n=>SIDED.has(n)?[1,-1]:[1];

  // ---- rest edit ------------------------------------------------------------------------
  for(const n of ORDER){if(!J[n])continue;
    for(const s of sides(n)){const c=bone[key(n,s)];if(!c)continue;const pn=PARENT[n],pk=key(pn,s);
      if(place.includes(n)){c.position.copy(c.parent.worldToLocal(target(n,s)));}
      else if(J[pn]&&bone[pk]&&c.parent===bone[pk]){
        const want=target(n,s).distanceTo(target(pn,s)),now=W(key(n,s)).distanceTo(W(pk));
        if(now>1e-6)c.position.multiplyScalar(want/now);}
      model.updateMatrixWorld(true);}}
  // ---- bind pose: aim the limbs at the source's pose --------------------------------------
  const saved=bones.map(b=>b.quaternion.clone());
  const aim=(bk,ck,tgt)=>{const b=bone[bk],c=bone[ck];if(!b||!c)return;model.updateMatrixWorld(true);
    const bp=W(bk),cur=W(ck).sub(bp).normalize(),want=tgt.clone().sub(bp).normalize();
    const d=new THREE.Quaternion().setFromUnitVectors(cur,want);
    const pq=b.parent.getWorldQuaternion(new THREE.Quaternion()),bq=b.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(pq.invert().multiply(d).multiply(bq));model.updateMatrixWorld(true);};
  for(const s of [1,-1]){
    if(!place.includes('Arm'))aim(key('Shoulder',s),key('Arm',s),target('Arm',s));
    aim(key('Arm',s),key('ForeArm',s),target('ForeArm',s));aim(key('ForeArm',s),key('Hand',s),target('Hand',s));
    if(J.HandMiddle1)aim(key('Hand',s),key('HandMiddle1',s),target('HandMiddle1',s));
    aim(key('UpLeg',s),key('Leg',s),target('Leg',s));aim(key('Leg',s),key('Foot',s),target('Foot',s));
  }
  model.updateMatrixWorld(true);
  const segP=[];
  const addSeg=(bk,ck,ext=0)=>{if(!bone[bk]||!bone[ck])return;const a=W(bk),b=W(ck);if(ext)b.lerp(a,-ext);segP.push({i:bones.indexOf(bone[bk]),a,b});};
  addSeg('Hips','Spine');addSeg('Spine','Spine1');addSeg('Spine1','Spine2');addSeg('Spine2','Neck');addSeg('Neck','Head');addSeg('Head','HeadTop_End');
  for(const s of ['Left','Right']){
    addSeg(s+'Shoulder',s+'Arm');addSeg(s+'Arm',s+'ForeArm');addSeg(s+'ForeArm',s+'Hand');addSeg(s+'Hand',s+'HandMiddle1',.6);
    addSeg(s+'UpLeg',s+'Leg');addSeg(s+'Leg',s+'Foot');addSeg(s+'Foot',s+'ToeBase');addSeg(s+'ToeBase',s+'Toe_End');}
  const skel=new THREE.Skeleton(bones); // inverses = this bind pose
  const out={mats:[],meshes:[],bone:n=>bone[n]};
  const addMesh=(name,g)=>{const mat=material(name);mat.skinning=true;
    const mesh=new THREE.SkinnedMesh(g,mat);mesh.name='static_'+name;mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;
    model.add(mesh);mesh.updateMatrixWorld(true);mesh.bind(skel,mesh.matrixWorld);out.mats.push(mat);out.meshes.push(mesh);};
  const finish=()=>{bones.forEach((b,i)=>b.quaternion.copy(saved[i]));model.updateMatrixWorld(true);for(const s of skinned)s.visible=false;return out;};
  // cfg.cache ({}): the same source on another clone of the same rig (same bone order, same root
  // rotation/scale) gets the same model-space geometry: reuse it, skip the weights pass
  if(cfg.cache&&cfg.cache.geos){for(const [name,g] of cfg.cache.geos)addMesh(name,g);return finish();}

  // ---- geometry: merged per material, baked into the model's local space -----------------
  src.updateMatrixWorld(true);
  const inv=new THREE.Matrix4().copy(model.matrixWorld).invert();
  const buckets={};
  const v=new THREE.Vector3(),nv=new THREE.Vector3(),nm=new THREE.Matrix3();
  src.traverse(o=>{
    if(!o.isMesh)return;const g=o.geometry,P=g.attributes.position,N=g.attributes.normal,U=g.attributes.uv,I=g.index;
    const mats=Array.isArray(o.material)?o.material:[o.material];
    const groups=g.groups.length?g.groups:[{start:0,count:I?I.count:P.count,materialIndex:0}];
    nm.getNormalMatrix(o.matrixWorld);
    for(const gr of groups){
      const name=(mats[gr.materialIndex]||mats[0]).name;const B=buckets[name]||(buckets[name]={pos:[],nor:[],uv:[],rig:[]});
      for(let q=gr.start;q<gr.start+gr.count;q++){const i=I?I.getX(q):q;
        v.fromBufferAttribute(P,i).applyMatrix4(o.matrixWorld);const rb=rigid([v.x,v.y,v.z],o.name);
        const w=toW([v.x,v.y,v.z],1);B.pos.push(w.x,w.y,w.z);B.rig.push(rb?bones.indexOf(bone[rb]):-1);
        if(N){nv.fromBufferAttribute(N,i).applyMatrix3(nm);B.nor.push(F*nv.x,nv.y,F*nv.z);}else B.nor.push(0,1,0);
        if(U)B.uv.push(U.getX(i),U.getY(i));else B.uv.push(0,0);}
    }
  });
  const ab=new THREE.Vector3(),ap=new THREE.Vector3(),cl=new THREE.Vector3(),eps=.4*k;
  const m3=new THREE.Matrix3().getNormalMatrix(inv);
  for(const [name,B] of Object.entries(buckets)){
    const n=B.pos.length/3,si=new Uint16Array(n*4),sw=new Float32Array(n*4),pos=new Float32Array(n*3),nor=new Float32Array(B.nor);
    const top=[0,0,0,0],tw=[0,0,0,0];
    for(let i=0;i<n;i++){
      v.set(B.pos[i*3],B.pos[i*3+1],B.pos[i*3+2]);
      if(B.rig[i]>=0){si[i*4]=B.rig[i];sw[i*4]=1;}
      else{
        top.fill(-1);tw.fill(0);
        for(const sg of segP){ab.subVectors(sg.b,sg.a);ap.subVectors(v,sg.a);const t=Math.max(0,Math.min(1,ap.dot(ab)/ab.lengthSq()));
          cl.copy(sg.a).addScaledVector(ab,t);const w=1/Math.pow(v.distanceTo(cl)+eps,power);
          let slot=top.indexOf(sg.i);if(slot>=0){if(w>tw[slot])tw[slot]=w;continue;}
          let mi=0;for(let q=1;q<4;q++)if(tw[q]<tw[mi])mi=q;if(w>tw[mi]){tw[mi]=w;top[mi]=sg.i;}}
        const sum=tw[0]+tw[1]+tw[2]+tw[3];
        for(let q=0;q<4;q++){si[i*4+q]=Math.max(0,top[q]);sw[i*4+q]=top[q]<0?0:tw[q]/sum;}
      }
      v.applyMatrix4(inv);pos[i*3]=v.x;pos[i*3+1]=v.y;pos[i*3+2]=v.z;
      nv.set(nor[i*3],nor[i*3+1],nor[i*3+2]).applyMatrix3(m3).normalize();nor[i*3]=nv.x;nor[i*3+1]=nv.y;nor[i*3+2]=nv.z;
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(B.uv,2));
    g.setAttribute('skinIndex',new THREE.BufferAttribute(si,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(sw,4));
    addMesh(name,g);if(cfg.cache)(cfg.cache.list||(cfg.cache.list=[])).push([name,g]);
  }
  if(cfg.cache)cfg.cache.geos=cfg.cache.list;
  return finish();
}
