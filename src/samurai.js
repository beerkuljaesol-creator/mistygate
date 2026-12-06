// The "death samurai" model (public/models/Samurai.fbx, textures in public/textures/samurai/)
// as the Oni boss's body: a static mesh (no rig, A-pose, faces -z, cm) skinned onto the
// enemy's Kachujin skeleton by skinstatic.js. Only the joints, materials and the rigid helmet
// are specific to it. Returns {mask, mats} like dressOni (mask glows in phase 2).
import * as THREE from 'three';
import { skinStatic } from './skinstatic.js';

// samurai joints, its own frame (cm, facing -z, +x side; mirrored for the other)
const J={Hips:[0,98,2],Spine:[0,108,2],Spine1:[0,121,2],Spine2:[0,134,2],Neck:[0,153,2],Head:[0,161,1],HeadTop_End:[0,186,1],
  Shoulder:[5,147,4],Arm:[17,144,6],ForeArm:[37,132,8],Hand:[56,118,1],HandMiddle1:[63,111,-4],
  UpLeg:[9,92,3],Leg:[15,54,3],Foot:[21,11,5],ToeBase:[21,2,-6],Toe_End:[21,1,-14]};
const TEX={Armature:'Armature_BaseColor',Armature_Detail:'Armature_Detail_BaseColor',Laces_Rope:'Laces_Rope_BaseColor',
  armature_low:'armature_low_BaseColor',Samurai_Arm:'Samurai_Arm_Diffuse',Helmet:'Helmet_BaseColor',
  Samurai_mask:'Samurai_mask_Diffuse',Skull:'Skull_Diffuse',Bend:'Bend_Diffuse',Bend_1:'Bend_1_Diffuse',Samurai_pants:'Samurai_pants_BaseColor'};

let texCache=null;
function textures(){
  if(texCache)return texCache;const L=new THREE.TextureLoader();texCache={};
  for(const [m,f] of Object.entries(TEX)){const t=L.load('textures/samurai/'+f+'.jpg');t.anisotropy=4;texCache[m]=t;}
  return texCache;
}

export function dressSamurai(model,src){
  const T=textures();let mask=null;
  const r=skinStatic(model,src,{J,
    rigid:(p,mesh)=>/^cylinder_017/.test(mesh)?'Head':null, // helmet, mask, skull: one rigid piece
    material:name=>{const m=new THREE.MeshStandardMaterial({map:T[name]||null,side:THREE.DoubleSide,roughness:/mask|Helmet|Armature/.test(name)?.42:.75,metalness:/Helmet|Armature_Detail/.test(name)?.35:0,envMapIntensity:.8});if(name==='Samurai_mask')mask=m;return m;}});
  return{mask:mask||r.mats[0],mats:r.mats};
}
