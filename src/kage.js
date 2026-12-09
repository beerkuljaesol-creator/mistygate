// The Kage-Shogun (影将軍), boss of Taki-dera: the user's armoured samurai model
// (public/models/ShinobiSamurai.glb: static, A-pose, faces +z, metres; texture
// public/textures/shinobi/Shinobi_albedo.jpg) skinned onto the enemy's Kachujin skeleton by
// skinstatic.js, with the same joints as the (optional) Shinobi body in shinobi.js.
// Armour treatment (art-director): black lacquer with a moonlit sheen, the gold crest turned
// metal, and the RED cords hue-shifted to shadow purple, so red is left for the real body's
// eyes only. The cords glow purple in phase 2 (`mask.emissive`, masked to the cords).
// fake:true = a Shadow Split copy: translucent indigo-purple, faint glow, casts no shadow.
// Returns {mask, glow0, glow1, mats} like the other boss dressers.
import * as THREE from 'three';
import { skinStatic } from './skinstatic.js';

const J={Hips:[0,.04,0],Spine:[0,.14,0],Spine1:[0,.28,.01],Spine2:[0,.42,.01],Neck:[0,.62,0],Head:[0,.70,0],HeadTop_End:[0,.99,0],
  Shoulder:[.06,.58,0],Arm:[.21,.54,-.01],ForeArm:[.47,.35,0],Hand:[.65,.19,.06],HandMiddle1:[.74,.13,.1],
  UpLeg:[.11,-.03,0],Leg:[.18,-.38,-.02],Foot:[.25,-.88,-.05],ToeBase:[.25,-.97,.08],Toe_End:[.25,-.99,.15]};

let map=null;
const caches=new WeakMap(); // src -> skinStatic cache: the boss and his 4 copies share one geometry (one weights pass)
function albedo(){if(!map){map=new THREE.TextureLoader().load('textures/shinobi/Shinobi_albedo.jpg');map.flipY=false;map.anisotropy=4;}return map;}

function armourMaterial(fake){
  const m=new THREE.MeshStandardMaterial({map:albedo(),side:THREE.DoubleSide,roughness:.32,metalness:.15,envMapIntensity:1.2,
    emissive:new THREE.Color(fake?0x241640:0)});
  if(fake){m.color.setHex(0x8a78c8);m.transparent=true;m.opacity=.85;m.depthWrite=true;}
  m.onBeforeCompile=sh=>{
    sh.fragmentShader=sh.fragmentShader
      // after the albedo is read: find the red cords and the gold crest by hue
      .replace('#include <map_fragment>',`#include <map_fragment>
  vec3 kc=diffuseColor.rgb;float kMax=max(kc.r,max(kc.g,kc.b))+1e-4;
  float kRed=smoothstep(1.5,2.4,kc.r/(max(kc.g,kc.b)+1e-3))*smoothstep(.02,.08,kc.r);
  float kGold=smoothstep(1.3,1.9,kc.r/(kc.b+1e-3))*smoothstep(1.,1.25,kc.g/(kc.b+1e-3))*(1.-kRed)*smoothstep(.05,.15,kMax);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.29,.18,.42)*(.35+kMax*1.4),kRed);  // red cords -> shadow purple`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
  metalnessFactor=mix(metalnessFactor,.85,kGold);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  roughnessFactor=mix(roughnessFactor,.3,kGold);`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
  totalEmissiveRadiance*=${fake?'1.':'kRed'};                               // the cords glow (phase 2)`);
  };
  m.customProgramCacheKey=()=>'kage'+(fake?'F':'R');
  return m;
}

export function dressKage(model,src,{fake=false}={}){
  const mats=[];
  if(!caches.has(src))caches.set(src,{});
  const r=skinStatic(model,src,{J,face:1,cache:caches.get(src),
    rigid:p=>p[1]>.66?'Head':null, // helmet, crest and mask move as one with the head
    material:()=>{const m=armourMaterial(fake);mats.push(m);return m;}});
  if(fake)model.traverse(o=>{if(o.isMesh)o.castShadow=false;});
  return{mask:mats[0]||r.mats[0],glow0:fake?0x241640:0,glow1:fake?0x3a2466:0x6e4fa8,mats:r.mats.length?r.mats:mats};
}
