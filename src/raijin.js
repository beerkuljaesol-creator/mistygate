// RAIJIN (雷神), the god of thunder: Raiden-dake's boss. Built on the shade's Kachujin rig with the
// code armour + hannya mask of oni.js (dressOni, sashimono 雷), recoloured storm-blue in the shader
// (anything clearly red → blue; gold, silver and black stay), and his RENKO: a ring of eight taiko
// drums on a bronze hoop behind his shoulders (on Spine2). Dressed in the rest pose (root unscaled),
// like every boss body. Returns the dressOni handle + {glow0, glow1, pulse(k)}: pulse lights the
// drum heads (each beat of Drum Thunder, enemies.js).
import * as THREE from 'three';
import { dressOni } from './oni.js';

// red-dominant → storm blue (after the map is applied); one program for all of them
function blueShift(m){
  const prev=m.onBeforeCompile;
  m.onBeforeCompile=(s,r)=>{prev&&prev(s,r);
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      {vec3 c=diffuseColor.rgb;float mx=max(max(c.g,c.b),.002),k=smoothstep(1.3,2.,c.r/mx);
       diffuseColor.rgb=mix(c,vec3(c.b*.7+c.r*.08,c.g*.9+c.r*.28,c.r*1.08+.02),k);}`);};
  const key=m.customProgramCacheKey?m.customProgramCacheKey.bind(m):()=>'';
  m.customProgramCacheKey=()=>'raijinBlue'+key();m.needsUpdate=true;
}

// a taiko head: hide with the black mitsudomoe (three commas)
function tomoeTexture(){
  const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
  g.fillStyle='#e6dcc4';g.fillRect(0,0,128,128);
  g.strokeStyle='#2a1a12';g.lineWidth=6;g.beginPath();g.arc(64,64,58,0,7);g.stroke();
  g.fillStyle='#1a1210';
  for(let i=0;i<3;i++){const a=i*Math.PI*2/3;g.save();g.translate(64,64);g.rotate(a);
    g.beginPath();g.arc(0,-20,17,0,Math.PI*2);g.fill();
    g.beginPath();g.moveTo(17,-20);g.quadraticCurveTo(26,12,-6,30);g.quadraticCurveTo(10,4,-17,-20);g.fill();g.restore();}
  const t=new THREE.CanvasTexture(c);t.anisotropy=4;return t;
}

export function dressRaijin(model){
  const o=dressOni(model,{glyph:'雷'});
  for(const m of o.mats)blueShift(m);
  o.mask.emissiveMap=null; // the glow (phase 2) is a plain electric blue, not the red face
  let chest=null;model.traverse(b=>{if(!chest&&b.isBone&&/Spine2$/.test(b.name))chest=b;});
  model.updateMatrixWorld(true);
  const c=chest.getWorldPosition(new THREE.Vector3());
  // the renko: hoop (vertical, facing +z) behind the shoulders, 8 drums round it
  const bronze=new THREE.MeshLambertMaterial({color:0x7a6236,emissive:0x000000});
  const lac=new THREE.MeshLambertMaterial({color:0x7d1a14});
  const head=new THREE.MeshLambertMaterial({map:tomoeTexture(),emissive:0x000000,side:THREE.DoubleSide});
  blueShift(lac);
  const ring=new THREE.Group(),R=.62;
  const hoop=new THREE.Mesh(new THREE.TorusGeometry(R,.028,8,40),bronze);hoop.castShadow=true;ring.add(hoop);
  const body=new THREE.CylinderGeometry(.115,.115,.11,16).rotateX(Math.PI/2),face=new THREE.CircleGeometry(.108,16);
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2+Math.PI/8,x=Math.sin(a)*R,y=Math.cos(a)*R;
    const d=new THREE.Mesh(body,lac);d.position.set(x,y,0);d.castShadow=true;ring.add(d);
    for(const s of[-1,1]){const f=new THREE.Mesh(face,head);f.position.set(x,y,s*.056);f.rotation.y=s>0?0:Math.PI;ring.add(f);}}
  // spokes from the hoop to the back plate
  for(const s of[-1,1]){const sp=new THREE.Mesh(new THREE.CylinderGeometry(.015,.015,.36,6),bronze);sp.position.set(s*.16,-.2,.12);sp.rotation.x=.9;ring.add(sp);}
  ring.position.set(c.x,c.y+.3,c.z-.3);ring.updateMatrixWorld(true);chest.attach(ring);
  o.mats.push(bronze,lac,head);
  const glowCol=new THREE.Color(0xffd86a);
  return Object.assign(o,{glow0:0x000000,glow1:0x2a58d8,ring,
    pulse(k){head.emissive.copy(glowCol).multiplyScalar(Math.max(0,k)*.9);bronze.emissive.copy(glowCol).multiplyScalar(Math.max(0,k)*.3);}});
}
