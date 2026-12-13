// 雪女 Yuki-onna, the Frozen Lake's FIRST boss, now only the fallback if CrystalBeast.glb does not load (crystal.js): the shade's own Kachujin body (a woman) in pale snow-white,
// dressed in code in the REST pose (T-pose, facing +z, root unscaled; like oni.js): long black hair
// down her back, a white kimono skirt with a blue hem, a pale-blue obi with a bow, hanging furisode
// sleeves, an ice crown (the phase-2 glow = `mask`), and her katana turned to an ice blade.
// Each piece is placed at bone REST world positions and parented with bone.attach().
import * as THREE from 'three';

function kimonoTexture(){
  const c=document.createElement('canvas');c.width=256;c.height=512;const g=c.getContext('2d');
  const gr=g.createLinearGradient(0,0,0,512);gr.addColorStop(0,'#f3f6fa');gr.addColorStop(.62,'#e6eef6');gr.addColorStop(.86,'#9fbfdc');gr.addColorStop(1,'#4f7aa6');
  g.fillStyle=gr;g.fillRect(0,0,256,512);
  // snowflakes scattered toward the hem
  g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=1.4;
  for(let i=0;i<46;i++){const x=Math.random()*256,y=200+Math.random()*300,r=3+Math.random()*6;
    for(let k=0;k<3;k++){const a=k*Math.PI/3;g.beginPath();g.moveTo(x-Math.cos(a)*r,y-Math.sin(a)*r);g.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);g.stroke();}}
  const t=new THREE.CanvasTexture(c);t.wrapS=THREE.RepeatWrapping;t.repeat.set(3,1);return t;
}

export function dressYuki(model,katana){
  const B={};model.traverse(o=>{if(!o.isBone)return;for(const k of['Head','Neck','Spine2','Spine','Hips','LeftForeArm','RightForeArm','LeftHand','RightHand','LeftFoot'])
    if(!B[k]&&new RegExp(k+'$').test(o.name))B[k]=o;});
  model.updateMatrixWorld(true);
  const P=k=>B[k].getWorldPosition(new THREE.Vector3());
  const head=P('Head'),neck=P('Neck'),chest=P('Spine2'),waist=P('Spine'),hips=P('Hips'),foot=P('LeftFoot');
  const mats=[];const M=(o)=>{const m=new THREE.MeshStandardMaterial(o);mats.push(m);return m;};
  const hairM=M({color:0x0c0c10,roughness:.38,envMapIntensity:.8});
  const silk=M({color:0xffffff,map:kimonoTexture(),roughness:.62,side:THREE.DoubleSide});
  const obiM=M({color:0x6d9ec4,roughness:.5,metalness:.1});
  const crown=M({color:0xcfeeff,roughness:.1,emissive:0x000000,envMapIntensity:1.6,flatShading:true});
  const put=(mesh,bone,pos,rot)=>{mesh.position.copy(pos);if(rot)mesh.rotation.set(...rot);mesh.castShadow=true;mesh.updateMatrixWorld(true);B[bone].attach(mesh);/* no parent first: the model is scaled */return mesh;};

  // hair: a cap over the crown and back of the head + a long tapering fall down her back
  const hr=Math.max(.1,(head.y-neck.y)*1.1);
  put(new THREE.Mesh(new THREE.SphereGeometry(hr,16,12,0,Math.PI*2,0,Math.PI*.62),hairM),'Head',new THREE.Vector3(head.x,head.y+hr*.55,head.z-hr*.18),[-.35,0,0]);
  {const top=head.y+hr*.4,bot=waist.y-.12,len=top-bot,g=new THREE.CylinderGeometry(.1,.05,len,10,6);g.scale(1.55,1,.45);
    // curve it to follow the back (out at the shoulders, in at the waist)
    const p=g.attributes.position;for(let i=0;i<p.count;i++){const u=(p.getY(i)+len/2)/len;p.setZ(i,p.getZ(i)-.05*Math.sin(u*Math.PI));}g.computeVertexNormals();
    put(new THREE.Mesh(g,hairM),'Spine2',new THREE.Vector3(head.x,(top+bot)/2,head.z-hr*.95));}
  // fringe over the brow (hime cut) either side of the face
  for(const s of[-1,1])put(new THREE.Mesh(new THREE.BoxGeometry(.05,.24,.07),hairM),'Head',new THREE.Vector3(head.x+s*hr*.82,head.y-.02,head.z+hr*.25));

  // kimono skirt: hips to the ankles, flaring a little
  {const top=hips.y+.06,bot=foot.y-.02,h=top-bot,g=new THREE.CylinderGeometry(.19,.34,h,20,4,true);
    put(new THREE.Mesh(g,silk),'Hips',new THREE.Vector3(hips.x,(top+bot)/2,hips.z));}
  // collar overlay on the chest (white over the shade's dark cloth) and the obi + its bow
  put(new THREE.Mesh(new THREE.CylinderGeometry(.165,.18,Math.max(.12,chest.y-waist.y+.1),16,1,true),silk),'Spine2',new THREE.Vector3(chest.x,(chest.y+waist.y)/2+.04,chest.z));
  put(new THREE.Mesh(new THREE.CylinderGeometry(.175,.175,.15,18),obiM),'Spine',new THREE.Vector3(waist.x,waist.y,waist.z));
  {const bow=new THREE.Group();for(const s of[-1,1]){const w=new THREE.Mesh(new THREE.BoxGeometry(.16,.12,.05),obiM);w.position.x=s*.09;w.rotation.z=s*.25;bow.add(w);}
    bow.add(new THREE.Mesh(new THREE.BoxGeometry(.06,.16,.09),obiM));bow.children.forEach(c=>c.castShadow=true);put(bow,'Spine',new THREE.Vector3(waist.x,waist.y+.02,waist.z-.2));}
  // furisode sleeves: flat panels hanging under each forearm
  for(const side of['Left','Right']){const fa=P(side+'ForeArm'),hd=P(side+'Hand'),mid=fa.clone().lerp(hd,.45),len=fa.distanceTo(hd);
    put(new THREE.Mesh(new THREE.BoxGeometry(len*.9,.34,.03),silk),side+'ForeArm',new THREE.Vector3(mid.x,mid.y-.15,mid.z));}

  // the ice crown: a ring of crystal points round the crown of her head (glows in phase 2)
  {const g=new THREE.Group(),n=9;for(let i=0;i<n;i++){const a=i/n*Math.PI*2,h=i%2?.07:.12;
      const c=new THREE.Mesh(new THREE.ConeGeometry(.018,h,5),crown);c.position.set(Math.sin(a)*hr*.78,h/2,Math.cos(a)*hr*.78);c.rotation.set(Math.cos(a)*.25,0,-Math.sin(a)*.25);g.add(c);}
    put(g,'Head',new THREE.Vector3(head.x,head.y+hr*.75,head.z-hr*.1),[-.3,0,0]);}

  // her katana becomes an ice blade
  if(katana){const ice=M({color:0xd6f2ff,roughness:.05,metalness:0,emissive:0x1e5a7a,envMapIntensity:2});
    katana.traverse(o=>{if(o.isMesh)o.material=ice;});}
  return{mats,mask:crown,glow0:0x000000,glow1:0x58c8ff};
}
