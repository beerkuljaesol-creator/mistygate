// 陰陽師 dress (user's request: an eboshi and onmyōji robes over the Space Pirate body). Called in loadPlayer / makeAvatar
// right after fitHeight, in the rest pose. Garments are skinned shells over her body (wanderer.js makeShell, painted
// by paintMaterial from the rest position aRest, parent-space metres):
//   KARIGINU (狩衣): ivory outer robe over torso, arms and the thighs, a round collar, Seimei's star (晴明桔梗) on the
//   back, an ate-obi sash, purple lining at the cuffs;  SASHINUKI hakama: purple with pale wisteria roundels, gathered
//   dark at the ankle.  Rigid pieces (bone.attach in world space, like yuki.js): the wide open kariginu sleeves hanging
//   from each forearm with a red cuff cord, and a tall black lacquered tate-eboshi on the head.
import * as THREE from 'three';
import { makeShell, paintMaterial } from './wanderer.js';

export const ODRESS={robe:.03,hakama:.017,thigh:.3,sleeve:{r:.16,flat:.42,drop:.07,len:1.12},
  eboshi:{h:.27,r0:.078,r1:.05,wide:.78,depth:1.3,tilt:-.3,sink:.05}};

export function dressOnmyoji(obj){
  let sm=null;obj.traverse(o=>{if(!sm&&o.isSkinnedMesh)sm=o;});if(!sm)return null;
  const bones=sm.skeleton.bones,bi=re=>bones.findIndex(b=>re.test(b.name));
  obj.updateMatrixWorld(true);
  const pInv=new THREE.Matrix4().copy(obj.parent.matrixWorld).invert();
  const toP=pInv.clone().multiply(sm.matrixWorld); // geometry -> parent space (metres)
  const bone=n=>bones[bi(new RegExp(n+'$'))];
  const at=n=>bone(n).getWorldPosition(new THREE.Vector3()).applyMatrix4(pInv);
  const B={hips:at('Hips').y,chest:at('Spine2').y,neck:at('Neck').y,arm:Math.abs(at('LeftArm').x),ankle:at('LeftFoot').y,
    wrist:Math.abs(at('LeftHand').x)};
  const P=sm.geometry.attributes.position,SI=sm.geometry.attributes.skinIndex.array,SW=sm.geometry.attributes.skinWeight.array;
  const rest=new Array(P.count);for(let i=0;i<P.count;i++)rest[i]=new THREE.Vector3().fromBufferAttribute(P,i).applyMatrix4(toP);
  const set=(...re)=>new Set(bones.map((b,i)=>re.some(r=>r.test(b.name))?i:-1).filter(i=>i>=0));
  const wOf=(i,s)=>{let w=0;for(let q=0;q<4;q++)if(s.has(SI[i*4+q]))w+=SW[i*4+q];return w;};
  const HEAD=set(/Head$/,/Neck$/,/HeadTop_End$/),HAND=set(/Hand/),FOOT=set(/Foot$/,/Toe/),
    TORSO=set(/Spine\d?$/,/Shoulder$/,/Arm$/,/ForeArm$/),HIPS=set(/Hips$/),THIGH=set(/UpLeg$/),LEG=set(/UpLeg$/,/Leg$/);
  const skip=i=>wOf(i,HEAD)>.4||wOf(i,HAND)>.3||wOf(i,FOOT)>.3;
  const robeIn=i=>{if(skip(i))return false;const y=rest[i].y;
    return wOf(i,TORSO)>=.5||(wOf(i,HIPS)>=.5&&y>B.hips-.02)||(wOf(i,THIGH)>.3&&y>B.hips-ODRESS.thigh);};
  const hakamaIn=i=>{if(skip(i))return false;const y=rest[i].y;return (wOf(i,LEG)+wOf(i,HIPS))>=.5&&y<B.hips+.06&&y>B.ankle+.02;};
  const u=v=>({value:v});
  const robeMat=paintMaterial('onmyojiRobe',{uHip:u(B.hips),uChest:u(B.chest),uNeck:u(B.neck),uTorso:u(B.arm-.02),
    uCuff:u(B.wrist-.07),uHem:u(B.hips-ODRESS.thigh+.025)},`
      float weave=.93+.07*h*(.6+.4*sin(y*640.)*sin(x*640.+z*640.));
      vec3 ivory=vec3(.88,.86,.8)*weave,lining=vec3(.42,.24,.52),red=vec3(.62,.12,.1),sash=vec3(.8,.78,.72);
      col=ivory;
      // faint woven lozenges (karabishi) all over
      vec2 q=vec2(x+z,y)*48.;vec2 f=abs(fract(q)-.5);if(f.x+f.y<.1)col*=.95;
      if(abs(x)<uTorso){
        float dn=length(vec2(x,(y-uNeck)*1.4));            // round collar (agekubi) with a cord
        if(y>uNeck-.07&&abs(dn-.085)<.006)col=red;
        if(z<0.){ // Seimei's star on the back
          vec2 c=vec2(x,y-(uChest-.01));float r=length(c),a=atan(c.x,c.y);
          float star=abs(fract(a*5./6.28318)-.5)*2.;            // 0 at the points
          float rr=mix(.055,.022,star);
          if(r<rr&&r>rr-.008)col=vec3(.1,.08,.08);
          if(abs(r-.066)<.004)col=vec3(.1,.08,.08);
        }
        if(y>uHip+.02&&y<uHip+.075){col=sash*(.92+.08*h);if(abs(y-uHip-.047)<.003)col=red;} // ate-obi
      }else if(abs(x)>uCuff)col=lining;                       // the purple under-robe at the wrist
      if(y<uHem)col*=.86;                                       // hem shadow on the thigh skirts
  `);
  const hakamaMat=paintMaterial('onmyojiHakama',{uHip:u(B.hips),uAnkle:u(B.ankle)},`
      float weave=.92+.08*h;
      vec3 purple=vec3(.3,.17,.4)*weave,dark=vec3(.16,.09,.22),fuji=vec3(.62,.52,.72);
      col=purple;
      // wisteria roundels (fujimaru) in a staggered grid
      vec2 g=vec2(x*9.+z*9.,y*9.);g.x+=step(.5,fract(g.y*.5))*.5;vec2 c=fract(g)-.5;float d=length(c);
      if(d<.2&&d>.15)col=mix(col,fuji,.7);if(d<.06)col=mix(col,fuji,.5);
      float lx=abs(x)-.1;if(z>0.&&abs(fract(lx*22.+.5)-.5)<.05)col*=.9;   // front pleats
      if(y<uAnkle+.1){col=dark*(.9+.1*h);if(abs(fract(y*90.)-.5)<.12)col*=.75;} // gathered at the ankle
  `);
  const robe=makeShell(sm,rest,toP,ODRESS.robe,robeIn,robeMat);robe.name='onmyojiRobe';
  const hakama=makeShell(sm,rest,toP,ODRESS.hakama,hakamaIn,hakamaMat);hakama.name='onmyojiHakama';

  // rigid pieces, built in WORLD space at the rest pose and attached to their bone (keeps the world placement)
  const W=n=>bone(n).getWorldPosition(new THREE.Vector3());
  const put=(mesh,b,pos,rot)=>{mesh.position.copy(pos);if(rot)mesh.rotation.set(...rot);mesh.castShadow=true;mesh.updateMatrixWorld(true);bone(b).attach(mesh);return mesh;};
  const sleeveMat=new THREE.MeshStandardMaterial({color:0xe0dbcd,roughness:.85,side:THREE.DoubleSide});sleeveMat.name='onmyojiSleeve';
  const cordMat=new THREE.MeshStandardMaterial({color:0x9a1c16,roughness:.6});cordMat.name='onmyojiCord';
  const S=ODRESS.sleeve;
  for(const side of['Left','Right']){const a=W(side+'ForeArm'),b=W(side+'Hand'),len=a.distanceTo(b)*S.len,mid=a.clone().lerp(b,.5);
    const g=new THREE.CylinderGeometry(S.r,S.r*1.12,len,18,1,true);g.scale(1,1,S.flat);g.rotateZ(Math.PI/2); // along the arm (T-pose: x)
    put(new THREE.Mesh(g,sleeveMat),side+'ForeArm',new THREE.Vector3(mid.x,mid.y-S.drop,mid.z));
    const cord=new THREE.Mesh(new THREE.TorusGeometry(S.r*.98,.008,6,24),cordMat);cord.scale.set(1,S.flat*1.05,1);
    const end=a.clone().lerp(b,.5+.5*S.len*.98);put(cord,side+'ForeArm',new THREE.Vector3(end.x,end.y-S.drop,end.z),[0,Math.PI/2,0]);}
  // tate-eboshi: tall, oval, black lacquer over a fine weave, leaning back a little, its tip folded forward
  const E=ODRESS.eboshi,top=W('HeadTop_End'),hd=W('Head');
  const eb=new THREE.Group(),lac=new THREE.MeshStandardMaterial({color:0x111114,roughness:.32,metalness:.05});lac.name='onmyojiEboshi';
  const body=new THREE.CylinderGeometry(E.r1,E.r0,E.h,22,4,false);body.scale(E.wide,1,E.depth); // pinched side to side
  {const p=body.attributes.position;for(let i=0;i<p.count;i++){const yy=p.getY(i)/E.h+.5;p.setZ(i,p.getZ(i)+.035*yy*yy);}body.computeVertexNormals();} // crown bulges back
  const cap=new THREE.Mesh(body,lac);cap.position.y=E.h/2;eb.add(cap);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(E.r1,18,8,0,Math.PI*2,0,Math.PI/2),lac);dome.scale.set(E.wide,.7,E.depth);dome.position.set(0,E.h,.035);eb.add(dome); // rounded crown
  const fold=new THREE.Mesh(new THREE.BoxGeometry(E.r1*1.5*E.wide,.045,E.r1*1.1),lac);fold.position.set(0,E.h-.005,E.r1*.75);fold.rotation.x=.55;eb.add(fold);
  const band=new THREE.Mesh(new THREE.CylinderGeometry(E.r0*1.02,E.r0*1.04,.025,22,1,true),new THREE.MeshStandardMaterial({color:0x2a2228,roughness:.7}));
  band.scale.set(E.wide,1,E.depth);band.position.y=.03;eb.add(band);
  eb.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  // stand it on the crown, pushed back over the bun and leaning back
  const up=top.clone().sub(hd).normalize();
  put(eb,'Head',top.clone().addScaledVector(up,-E.sink).add(new THREE.Vector3(0,0,-.015)),[E.tilt,0,0]);
  return{robe,hakama,mats:[robeMat,hakamaMat,sleeveMat,cordMat,lac]};
}
