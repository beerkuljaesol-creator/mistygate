// The Shinobi's body: the user's armoured samurai model (public/models/ShinobiSamurai.glb, a
// static mesh, no rig: black lacquered armour, gold-crested helmet with a face mask, red cords;
// A-pose, faces +z, metres, y -1..1; its one texture is public/textures/shinobi/Shinobi_albedo.jpg,
// taken out of the glb). Skinned onto the player's own Ch24 skeleton by skinstatic.js, so every
// clip, the arm IK and the shuriken throw work unchanged; Ch24's own meshes are hidden.
import * as THREE from 'three';
import { skinStatic } from './skinstatic.js';

// joints in the glb's frame (metres, facing +z, +x side; mirrored for the other)
const J={Hips:[0,.04,0],Spine:[0,.14,0],Spine1:[0,.28,.01],Spine2:[0,.42,.01],Neck:[0,.62,0],Head:[0,.70,0],HeadTop_End:[0,.99,0],
  Shoulder:[.06,.58,0],Arm:[.21,.54,-.01],ForeArm:[.47,.35,0],Hand:[.65,.19,.06],HandMiddle1:[.74,.13,.1],
  UpLeg:[.11,-.03,0],Leg:[.18,-.38,-.02],Foot:[.25,-.88,-.05],ToeBase:[.25,-.97,.08],Toe_End:[.25,-.99,.15]};

export function dressShinobi(model,src){
  const map=new THREE.TextureLoader().load('textures/shinobi/Shinobi_albedo.jpg');
  map.flipY=false;map.anisotropy=4; // glTF UVs
  const r=skinStatic(model,src,{J,face:1,
    rigid:p=>p[1]>.66?'Head':null, // helmet, crest and mask move as one with the head
    material:()=>new THREE.MeshLambertMaterial({map,side:THREE.DoubleSide})});
  return r;
}
