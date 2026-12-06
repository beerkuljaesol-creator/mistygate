// The Turtle Warrior: boss of the Bamboo Grove. Body = the user's turtle kaiju model
// (public/models/Turtle.fbx: a static mesh, hunched, big shell, faces -z; textures in
// public/textures/turtle/), skinned onto the enemy's Kachujin skeleton by skinstatic.js.
// Its torso/neck/head and hip/shoulder roots are PLACED onto the model's own joints (the neck
// runs forward from the top of the shell, the head hangs low in front); the head is rigid.
// Staff: makeStaff() builds a long bo of dark wood with bronze bands, a bronze foot cap and a
// jade orb held in three prongs at the striking end; it replaces the katana in the same hand
// frame (+Y = striking end), so the enemy's blade tracker hits with it (userData.reach).
// Returns {mask (the jade orb: glows), glow0, charge(k), mats}.
import * as THREE from 'three';
import { skinStatic } from './skinstatic.js';

// turtle joints, its own frame (cm, facing -z; sided joints for +x)
const J={Hips:[0,100,10],Spine:[0,125,0],Spine1:[0,155,-15],Spine2:[0,185,-35],Neck:[0,204,-70],Head:[0,168,-160],HeadTop_End:[0,150,-228],
  Shoulder:[22,190,-60],Arm:[50,170,-85],ForeArm:[73,115,-80],Hand:[70,72,-115],HandMiddle1:[78,52,-130],
  UpLeg:[52,98,15],Leg:[57,50,10],Foot:[68,14,-10],ToeBase:[70,4,-32],Toe_End:[70,3,-45]};
const PLACE=['Spine','Spine1','Spine2','Neck','Head','HeadTop_End','Shoulder','Arm','UpLeg'];

let tex=null;
function textures(){
  if(tex)return tex;const L=new THREE.TextureLoader();
  tex={map:L.load('textures/turtle/Turtle_albedo.jpg')};
  tex.map.anisotropy=4;return tex;
}
function woodTexture(){
  const c=document.createElement('canvas');c.width=64;c.height=256;const g=c.getContext('2d');
  g.fillStyle='#4a3626';g.fillRect(0,0,64,256);
  for(let i=0;i<70;i++){const x=Math.random()*64,v=Math.random()<.5?20:120;g.strokeStyle=`rgba(${v},${v*.75|0},${v*.5|0},${.08+Math.random()*.15})`;
    g.lineWidth=.5+Math.random()*1.8;g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+Math.random()*8-4,85,x+Math.random()*8-4,170,x+Math.random()*6-3,256);g.stroke();}
  for(let i=0;i<5;i++){const y=Math.random()*256;g.fillStyle='rgba(25,15,8,.55)';g.beginPath();g.ellipse(Math.random()*64,y,3,6,0,0,7);g.fill();} // knots
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}
// the staff, in the katana's frame (grip at the origin, +Y = striking end), metres
export function makeStaff(){
  const g=new THREE.Group(),wood=woodTexture();wood.repeat.set(1,4);
  const M={wood:new THREE.MeshLambertMaterial({map:wood}),bronze:new THREE.MeshStandardMaterial({color:0x8a6a32,roughness:.38,metalness:.9}),
    jade:new THREE.MeshPhongMaterial({color:0x3fbf74,emissive:0x0d5a2a,specular:0xbbffcc,shininess:80,transparent:true,opacity:.92}),
    cord:new THREE.MeshLambertMaterial({color:0x9b1f18})};
  const add=(geo,mat,y,rx=0,rz=0)=>{const m=new THREE.Mesh(geo,mat);m.position.y=y;m.rotation.set(rx,0,rz);m.castShadow=true;g.add(m);return m;};
  // shaft: slightly tapered, a gentle bend (two segments)
  add(new THREE.CylinderGeometry(.034,.04,1.25,9),M.wood,.47);
  add(new THREE.CylinderGeometry(.04,.036,.95,9),M.wood,-.62);
  for(const y of[-.95,-.12,.12,.9])add(new THREE.CylinderGeometry(.046,.046,.06,10),M.bronze,y);
  add(new THREE.CylinderGeometry(.05,.03,.14,10),M.bronze,-1.14); // foot cap
  // red cord wrapped at the grip with two tassel ends
  for(let i=0;i<6;i++)add(new THREE.TorusGeometry(.043,.011,5,12),M.cord,-.08+i*.032,Math.PI/2);
  for(const s of[-1,1])add(new THREE.CylinderGeometry(.012,.02,.22,5),M.cord,-.24,0,s*.18).position.x=s*.04;
  // head: a bronze collar, three curling prongs and the jade orb they hold
  add(new THREE.CylinderGeometry(.06,.045,.1,10),M.bronze,1.13);
  for(let i=0;i<3;i++){const a=i/3*Math.PI*2,curve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a)*.05,1.16,Math.sin(a)*.05),new THREE.Vector3(Math.cos(a)*.13,1.24,Math.sin(a)*.13),
      new THREE.Vector3(Math.cos(a)*.12,1.36,Math.sin(a)*.12),new THREE.Vector3(Math.cos(a)*.05,1.42,Math.sin(a)*.05)]);
    const m=new THREE.Mesh(new THREE.TubeGeometry(curve,10,.014,5),M.bronze);m.castShadow=true;g.add(m);}
  const orb=add(new THREE.IcosahedronGeometry(.095,2),M.jade,1.29);
  g.userData.reach=1.65; // the blade tracker samples up to .8 m: stretch it along the staff
  return{group:g,orb,mats:Object.values(M),jade:M.jade};
}

export function dressTurtle(model,src,katana){
  const T=textures();
  const r=skinStatic(model,src,{J,place:PLACE,
    rigid:p=>p[2]<-150?'Head':null, // the head (jaw, horns, crest) is one rigid piece
    material:()=>new THREE.MeshStandardMaterial({map:T.map,roughness:.62,metalness:0,envMapIntensity:.7})}); // (its normal map rendered the skinned mesh black)
  // the staff replaces the katana (same hand frame, so the enemy's hit test uses it)
  const st=makeStaff();
  // held upright-ish (the katana grip points the blade forward-down): tilt it up about the grip
  if(katana){katana.children.forEach(c=>c.visible=false);katana.add(st.group);st.group.rotation.x=-1.25;}
  const glow0=0x0d5a2a,_c=new THREE.Color();
  return{mask:st.jade,glow0,glow1:0x2fd06a,mats:[...r.mats,...st.mats],weapon:st.group, // weapon: what the enemy's hit test tracks
    // k 0..1: the orb charges up (Jade Tide wind-up); p2: phase 2 base glow
    charge(k,p2){k=Math.max(0,Math.min(1,k));st.jade.emissive.setHex(p2?0x2fd06a:glow0).lerp(_c.setHex(0x9dffc8),k);st.orb.scale.setScalar(1+.45*k);}};
}
