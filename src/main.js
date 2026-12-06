import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useJsonModels } from './jsonmodels.js';
import { createCombat } from './combat.js';
import { createEnemies } from './enemies.js';
import { makeInkTexture, inkify, inkGrade, inkUniforms, paperPass } from './inkstyle.js';
import { createInkSpikes } from './inkspike.js';
import { createBossFx } from './bossfx.js';
import { createDeath, DEATH_LAND } from './death.js';
import { createRoll, ROLL } from './roll.js';
import { createClones, CLONE } from './clones.js';
import { createOnline } from './online.js';
import { createShrine, makePortal, makeSeal, SHRINE } from './shrine.js';
import { createGrove, GROVE } from './grove.js';
import { createShuriken } from './shuriken.js';
import { createInkTornado } from './inktornado.js';
import { dressShinobi } from './shinobi.js';
import { dressWanderer } from './wanderer.js';
import { patchColorPipeline, prepMaterials, realify, standardFrom, makeSky, envFrom, SKY, cardMaterial, scatterCards, wind, charMaterial, charify } from './realism.js';
patchColorPipeline(); // before ANY material compiles: linear lighting, sRGB out (src/realism.js)
// Hosted as a Claude artifact, .fbx/.glb can't be served or shared (the share review only takes
// images/video/PDF/fonts/CSS/JS/JSON/text): the models and clips are uploaded as plain three.js
// JSON assets (tools/export-json.js → web-json/) and assets.json (written at publish time) maps
// 'models/x.fbx' -> {kind, parts:[asset url...]}; src/jsonmodels.js makes FBXLoader/GLTFLoader
// rebuild them from it. A string value is still a plain url swap in THREE.FileLoader. Not
// fetched on the dev server, except with ?json (tests web-json/ locally).
const ASSET_MAP={};
const LOCAL=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
if(!LOCAL||/[?&]json\b/.test(location.search)){
  try{
    if(LOCAL){const r=await fetch('/web-json/index.json');const ix=await r.json();
      for(const [k,v] of Object.entries(ix))ASSET_MAP[k]={kind:v.kind,parts:v.parts.map(p=>'/web-json/'+p)};}
    else{const r=await fetch('assets.json');if(r.ok)Object.assign(ASSET_MAP,await r.json());}
  }catch(e){console.warn('assets.json',e);}
  useJsonModels(ASSET_MAP);
  const fl=THREE.FileLoader.prototype.load;
  THREE.FileLoader.prototype.load=function(url,...a){const m=typeof url==='string'&&ASSET_MAP[url];return fl.call(this,typeof m==='string'?m:url,...a);};
}

const rng=(()=>{let s=11;return()=>(s=(s*16807)%2147483647)/2147483647})();
const r=(a,b)=>a+rng()*(b-a);
const M=c=>new THREE.MeshLambertMaterial({color:c,flatShading:true});
const scene=new THREE.Scene();
// Two looks: REAL (default: PBR, hazy sky, ACES) and INK (P: the sumi-e paper look). Fog is
// applied after the sRGB encoding in r128, so its colour is a plain sRGB hex in both.
const FOG_INK=new THREE.Color(0xd8cfbd),FOG_REAL=SKY.horizon.clone();
scene.fog=new THREE.FogExp2(FOG_REAL.getHex(),0.0068);
const cam=new THREE.PerspectiveCamera(55,1,0.1,700);
// Phones/tablets (no hover, coarse pointer): on-screen controls (body.touch) and a lighter
// render (pixel ratio 1.25, 1024 shadow map) so mid-range phones keep a playable frame rate.
const TOUCH=matchMedia('(hover:none) and (pointer:coarse)').matches;
if(TOUCH)document.body.classList.add('touch');
const ren=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
ren.setPixelRatio(Math.min(devicePixelRatio,TOUCH?1.25:2));
ren.shadowMap.enabled=true;ren.shadowMap.type=THREE.PCFSoftShadowMap;
ren.outputEncoding=THREE.sRGBEncoding;ren.toneMapping=THREE.ACESFilmicToneMapping;ren.toneMappingExposure=1.0;
document.body.prepend(ren.domElement);
document.getElementById('noload')?.remove(); // the "open it from the server" notice

// Sky: parchment that darkens to a dusty wash overhead, a red sun with a brushed smear
const sky=new THREE.Mesh(new THREE.SphereGeometry(450,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
uniforms:{sun:{value:new THREE.Vector3(.55,.22,-.8).normalize()}},
vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
fragmentShader:`varying vec3 d;uniform vec3 sun;
void main(){float h=clamp(d.y*1.5+.08,0.,1.);vec3 c=mix(vec3(.87,.83,.75),vec3(.62,.55,.48),pow(h,.8));
  vec3 sx=normalize(cross(sun,vec3(0.,1.,0.))),sy=cross(sx,sun);vec2 q=vec2(dot(d,sx),dot(d,sy));
  float br=.5+.5*sin(q.y*140.+sin(q.x*35.)*3.);                     // dry-brush bristle lines
  float sm=smoothstep(.22,.04,length(q*vec2(.55,1.5)))*(.55+.45*br);   // smear
  c=mix(c,vec3(.74,.27,.18),sm*.75);
  float s=dot(d,sun);c=mix(c,vec3(.72,.14,.1),smoothstep(.9935,.9945,s));
  gl_FragColor=vec4(c,1.);}`}));
scene.add(sky);sky.visible=false; // the INK look's sky
// the REAL look's sky: hazy, a low morning sun (same direction as the sun light), clouds
const SUN_DIR=new THREE.Vector3(.5,.42,-.76).normalize();
const realSky=makeSky(SUN_DIR);scene.add(realSky);
scene.environment=envFrom(ren,SUN_DIR); // image-based light for the PBR materials

// Lights (linear colours: the pipeline lights in linear space)
const lin=h=>new THREE.Color(h).convertSRGBToLinear();
const hemi=new THREE.HemisphereLight(lin(0xc9d6e6),lin(0x4a4438),.9);scene.add(hemi);
const sun=new THREE.DirectionalLight(lin(0xffe6c4),2.5);
sun.castShadow=true;sun.shadow.mapSize.set(TOUCH?1024:2048,TOUCH?1024:2048);sun.shadow.bias=-.0006;sun.shadow.normalBias=.06;
Object.assign(sun.shadow.camera,{left:-26,right:26,top:26,bottom:-26,near:1,far:110});
scene.add(sun,sun.target);
// switch between the two looks (P); `ink` = the sumi-e look
function setLook(ink){
  sky.visible=ink;realSky.visible=!ink;
  scene.fog.color.copy(ink?FOG_INK:FOG_REAL);scene.fog.density=ink?.009:.0068;
  ren.toneMapping=ink?THREE.NoToneMapping:THREE.ACESFilmicToneMapping;
  hemi.intensity=ink?.95:.9;sun.intensity=ink?1.6:2.5;scene.environment=ink?null:realEnv;
  sea.material.color.set(ink?0xd6cebd:FOG_REAL);
  scene.traverse(o=>{const m=o.material;if(m)(Array.isArray(m)?m:[m]).forEach(x=>x.needsUpdate=true);}); // tone mapping is compiled in
}
const realEnv=scene.environment;

// Mist sea
const sea=new THREE.Mesh(new THREE.CircleGeometry(500,32),new THREE.MeshBasicMaterial({color:FOG_REAL.clone()}));
sea.rotation.x=-Math.PI/2;sea.position.y=-14;scene.add(sea);

// ---------------------------------------------------------------------------
// Scenery: built in Blender (blender/misty_gate_scene.blend) and exported to
// public/models/scene.glb. Layout matches ok()/groundH() below: plateau top at 0
// (r 26), 24 steps from z -14 to -38 rising to 8, island top at 8 around z -50.
// Empties named COL_* carry extras {col: radius} -> circular blockers in solids[].
// ---------------------------------------------------------------------------
const solids=[],STEPS=24;
const noInk=[sky,realSky]; // filled further below with mist + waterfall (no ink lines on those)

// Waterfall texture (applied to the "Waterfall" mesh from the glb)
const wc=document.createElement('canvas');wc.width=32;wc.height=256;const wx=wc.getContext('2d');
for(let i=0;i<9;i++){wx.fillStyle='rgba(255,255,255,'+r(.4,.95)+')';wx.fillRect(i*3.6,0,r(1,3),256);}
for(let i=0;i<20;i++){wx.fillStyle='rgba(255,255,255,.5)';wx.fillRect(r(0,32),r(0,256),r(1,3),r(20,60));}
const wt=new THREE.CanvasTexture(wc);wt.wrapS=wt.wrapT=THREE.RepeatWrapping;wt.repeat.set(1,3);

const FOG=new THREE.Color(0xd8cfbd);
// Sumi-e look (src/inkstyle.js): per scene material, how much stone wash / ink drips.
// Stone gets both; wood and foliage only the colour drain; reds keep their colour.
const inkTex=makeInkTexture();
const INK={Basalt:{drip:1.2},Cliff:{drip:1.3},DarkRock:{},GreyRock:{},MidSpire:{wash:.8,drip:1.2},Flagstone:{drip:.4},Flagstone2:{drip:.4},
  StepStone:{drip:.5},LanternStone:{drip:.5,scale:1/3},Bark:{wash:.6,drip:0,scale:1/2},
  PineLeaves:{wash:.3,drip:0,sat:.85},Grass:{wash:.3,drip:0,sat:.8},Moss:{wash:.5,drip:0,sat:.8},
  FarMountain:{wash:.55,drip:0,scale:1/40,sat:.9},ToriiBlack:{drip:0,wash:.5},ToriiPlaque:{drip:0,wash:.5}};
// glTF colours are linear; this scene (three r128, no output encoding) was tuned in sRGB.
const toSRGB=x=>x<=.0031308?x*12.92:1.055*Math.pow(x,1/2.4)-.055;
function srgbColors(geo){
  const a=geo.attributes.color;if(!a||a.userData?.srgb)return;
  const arr=a.array,max=a.normalized?(arr instanceof Uint8Array?255:65535):1;
  for(let i=0;i<a.count;i++)for(let k=0;k<3;k++){const j=i*a.itemSize+k;arr[j]=toSRGB(arr[j]/max)*max;}
  a.userData={srgb:true};a.needsUpdate=true;
}
function sceneMaterial(m,hasColors){
  const name=m.name,c=m.color.clone();c.r=toSRGB(c.r);c.g=toSRGB(c.g);c.b=toSRGB(c.b);
  if(name==='Waterfall')return new THREE.MeshBasicMaterial({map:wt,transparent:true,opacity:.8,depthWrite:false,side:THREE.DoubleSide});
  if(name==='LanternLight')return new THREE.MeshBasicMaterial({color:0xffcf8a});
  const o={color:c,vertexColors:hasColors};
  if(name==='Grass'||name==='PineLeaves')o.side=THREE.DoubleSide;
  if(name==='FarMountain'){o.fog=false;o.color=c.lerp(new THREE.Color(0x7d8794),.5);} // hazy blue-grey ridges // faint, painted-backdrop ridges
  if(CARDS[name])return cardMaterial(CARDS[name]);
  if(name==='StreamWater')return new THREE.MeshStandardMaterial({color:lin(0x2d3c3a),roughness:.06,metalness:0,envMapIntensity:1.4,transparent:true,opacity:.88});
  const mat=new THREE.MeshLambertMaterial(o);
  const inked=INK[name]?inkify(mat,inkTex,INK[name]):mat;
  const R=REAL[name];
  if(name==='FarMountain'||!R)return name==='FarMountain'?inked:standardFrom(inked,{rough:.9});
  return realify(inked,R[0],R[1]);
}
// Alpha "cards" from blender/upgrade_scene.py (pine sprigs, grass clumps, shrub leaves): RGBA png,
// glTF UVs (flipY false), alpha-tested, swaying in the wind (tip = uv.y 0 after the glTF flip).
const CARDS={PineCard:'pinecard',GrassCard:'grasscard',LeafCard:'leafcard'}; // realism.js cardMaterial()
// REAL look: PBR texture set per glTF material (src/realism.js; scale = tiles per metre)
const REAL={Basalt:['rock',{scale:1/3.2,normal:1.3,rough:[.35,.62]}],Cliff:['cliff',{scale:1/5,normal:1.4,rough:[.3,.66]}],
  DarkRock:['rock',{scale:1/2.4,normal:1.2,rough:[.3,.64]}],GreyRock:['rock',{scale:1/2.8,normal:1.2,rough:[.3,.62]}],
  MidSpire:['cliff',{scale:1/9,normal:1.2,rough:[.3,.66],macro:.7}],Flagstone:['rock',{scale:1/4.5,normal:1.3,rough:[.25,.68],macro:.85,tint:.6}], // the plateau floor: weathered bedrock
  Flagstone2:['flag',{scale:1/4,normal:1.3,rough:[.3,.6],tint:.78}],StepStone:['step',{scale:1/1.6,normal:1.1,rough:[.3,.6]}],
  LanternStone:['rock',{scale:1/.9,normal:1,rough:[.3,.6]}],Bark:['bark',{scale:1/1.1,normal:1.4,rough:[.25,.7]}],
  PineLeaves:['needles',{scale:1/.9,normal:1.3,rough:[.3,.55],macro:.6}],Grass:['grass',{scale:1/1.6,normal:1,rough:[.2,.72]}],
  Moss:['grass',{scale:1/2.2,normal:1.1,rough:[.15,.8],macro:.6}],ToriiRed:['lacquer',{scale:1/.8,normal:.6,rough:[.55,.08],detail:.6,macro:.2}],
  ToriiBlack:['lacquer',{scale:1/.8,normal:.6,rough:[.6,.1],detail:.5,macro:.2}],ToriiPlaque:['wood',{scale:1/.6,normal:.8,rough:[.4,.4]}]};
// The shrine courtyard beyond the last gate (src/shrine.js): its own floating rock far out
// in the mist (z ~420). Only one area is shown at a time (`zone`); the inner torii on the
// island (gate B, z -60) and the shrine's arrival torii are the ways between them.
const REALM={realify,standardFrom}; // realistic materials for the code-built areas
const shrine=createShrine({inkify,inkTex,real:REALM});
shrine.zone.visible=false;scene.add(shrine.zone);noInk.push(...shrine.noInk);solids.push(...shrine.solids);
const GATE_B={z:-60,half:1.9,h:5.2};
const gatePortal=makePortal(3.8,GATE_B.h);gatePortal.position.set(0,8+GATE_B.h/2,GATE_B.z);scene.add(gatePortal);noInk.push(gatePortal);
// Ink seal: while any shade on the plateau still stands, a thin veil of ink (red 封) closes
// gate B and the ground behind it; killing the last one burns the seal away (sealCut 0 -> 1).
const gateSeal=makeSeal(4.0,GATE_B.h+.3);gateSeal.position.set(0,8+(GATE_B.h+.3)/2,GATE_B.z+.08);scene.add(gateSeal);noInk.push(gateSeal);
let gateSealed=true,sealCut=0;
// The Bamboo Grove (src/grove.js), the third area: through the small torii in the shrine's back
// fence, sealed the same way until the Oni falls (backSealed / backCut).
const grove=createGrove({inkify,inkTex,real:REALM});
grove.zone.visible=false;scene.add(grove.zone);noInk.push(...grove.noInk);solids.push(...grove.solids);
// Foliage + grass cards over the code-built areas (src/realism.js scatterCards, world space,
// re-parented under the area's mesh parent). Grass stays off walkable ground (a .6 m margin).
function areaCards(zoneRoot,area,list){
  zoneRoot.updateMatrixWorld(true);
  const off=p=>![[0,0],[.6,0],[-.6,0],[0,.6],[0,-.6]].some(([dx,dz])=>area.ok(p.x+dx,p.z+dz));
  const found=[];zoneRoot.traverse(o=>{if(o.isMesh)found.push(o);});
  for(const [name,tex,opt] of list){const m=found.find(o=>o.name===name);if(!m)continue;
    const c=scatterCards(m,tex,opt.mode==='ground'?{...opt,keep:off}:opt);
    c.applyMatrix4(m.parent.matrixWorld.clone().invert());m.parent.add(c);noInk.push(c);}
}
areaCards(shrine.zone,shrine,[['sh_sakura','blossomcard',{density:6,size:1.5,max:9000,seed:3}],
  ['sh_cedar','pinecard',{density:1.1,size:1.4,max:5000,seed:4}],
  ['sh_moss','grasscard',{mode:'ground',density:2,size:.6,max:6000,seed:5}]]);
areaCards(grove.zone,grove,[['gr_moss','grasscard',{mode:'ground',density:2.2,size:.6,max:7000,seed:6}]]);
const backPortal=makePortal(3.3,3.4);backPortal.position.set(shrine.back.x,shrine.back.y+1.7,shrine.back.z-.05);shrine.zone.add(backPortal);noInk.push(backPortal);
const backSeal=makeSeal(3.5,3.5);backSeal.position.set(shrine.back.x,shrine.back.y+1.72,shrine.back.z+.03);shrine.zone.add(backSeal);noInk.push(backSeal);
let backSealed=true,backCut=0,groveFoes=null,groveDone=false;
let world=null,zone='plateau';
new GLTFLoader().load('models/scene.glb',g=>{
  const far=/^M_(FarMountain|MidSpire)/,backdrop=[];world=g.scene;world.visible=zone==='plateau';
  g.scene.traverse(o=>{
    if(o.userData.col)solids.push({x:o.position.x,z:o.position.z,r:o.userData.col});
    if(!o.isMesh)return;
    const hasColors=!!o.geometry.attributes.color;if(hasColors)srgbColors(o.geometry);
    o.material=Array.isArray(o.material)?o.material.map(m=>sceneMaterial(m,hasColors)):sceneMaterial(o.material,hasColors);
    o.receiveShadow=true;o.castShadow=!far.test(o.name)&&!/GrassCard|Pebbles/.test(o.name);
    if(o.name==='Waterfall'||/Card/.test(o.name))noInk.push(o); // alpha cards would outline as solid quads
    if(far.test(o.name))backdrop.push(o);
  });
  backdrop.forEach(o=>{shrine.addBackdrop(o);grove.addBackdrop(o);}); // the same far ridges + spires behind the shrine
  scene.add(g.scene);
},undefined,e=>console.error('Failed to load scene.glb:',e));

// Mist sprites
const mc=document.createElement('canvas');mc.width=mc.height=128;const mx=mc.getContext('2d');
const gr=mx.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(255,255,255,.8)');gr.addColorStop(1,'rgba(255,255,255,0)');
mx.fillStyle=gr;mx.fillRect(0,0,128,128);const mt=new THREE.CanvasTexture(mc);
const mist=[];
for(let i=0;i<100;i++){
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:mt,transparent:true,opacity:r(.3,.55),depthWrite:false}));
  // Mist stays off the walkable plateau/island (a sprite around the camera veils the
  // whole frame): rings hugging the cliffs + a lower sea layer, slowly orbiting; the 4th
  // ring circles the shrine's rock.
  const k=i%5,c=k===0?{z:0,d:r(31,50),y:r(-2.5,1)}:k===1?{z:-50,d:r(18,34),y:r(3,7)}:k===2?{z:-25,d:r(10,75),y:r(-12,-3)}
    :k===3?{z:SHRINE.Z-6,d:r(32,50),y:r(SHRINE.Y-8,SHRINE.Y-1)}:{z:GROVE.Z-6,d:r(30,48),y:r(GROVE.Y-8,GROVE.Y-1)};
  const a=r(0,6.28);
  Object.assign(s.userData,{cz:c.z,d:c.d,a,sp:r(.2,.7)/c.d});
  s.position.set(Math.cos(a)*c.d,c.y,c.z+Math.sin(a)*c.d);
  s.scale.set(r(18,34),r(5,9),1);scene.add(s);mist.push(s);
}

// ---------------------------------------------------------------------------
// Player: Kachujin (Mixamo) with Walking + Fast_Run clips
// ---------------------------------------------------------------------------
const pl=new THREE.Group(),body=new THREE.Group();pl.add(body);scene.add(pl);pl.position.set(0,0,8);
body.rotation.order='YXZ'; // facing first, then the backward fall when defeated
let mixer,act,ract,iact,jact,sact,kact,pact,head,chest,charCfg=null;

// Mixamo clips move the hips forward; pin X/Z so the game controls movement.
function makeInPlace(clip){
  clip.tracks.forEach(t=>{
    if(/Hips\.position$/.test(t.name)){const v=t.values;for(let i=3;i<v.length;i+=3){v[i]=v[0];v[i+2]=v[2];}}
  });
  return clip;
}

// Retargeting clips made on one Mixamo character (src) to another (dst), see loadPlayer.
// Rest frames are read from the freshly loaded models (FBX bind = T-pose), relative to each
// model's root. Per bone: pre = Pdst⁻¹·Psrc, post = Wsrc⁻¹·Wdst (and postInv).
const rBoneName=(model,suffix)=>{let n=null;model.traverse(b=>{if(!n&&b.isBone&&b.name.endsWith(suffix))n=b.name;});return n;};
function restFrames(model){
  model.updateMatrixWorld(true);
  const inv=model.getWorldQuaternion(new THREE.Quaternion()).invert(),m={};
  model.traverse(b=>{if(!b.isBone)return;
    m[b.name]={w:b.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv),p:b.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv)};});
  return m;
}
function retargetMap(src,dst){
  const S=restFrames(src),D=restFrames(dst),out={};
  for(const n in D){const s=S[n];if(!s)continue;const d=D[n];
    const post=s.w.clone().invert().multiply(d.w);
    out[n]={pre:d.p.clone().invert().multiply(s.p),post,postInv:post.clone().invert()};}
  return out;
}
// posture: {boneSuffix: degrees} extra forward pitch (about the bone's local X) for a sculpt
// that differs from Kachujin's (Ch24's head is modelled chin-up).
function retargetClip(clip,RT,hk,posture){
  const q=new THREE.Quaternion(),v=new THREE.Vector3(),fix={};
  for(const k in posture||{})fix[k]=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),posture[k]*Math.PI/180);
  // drop tracks for bones this character doesn't have (Ch24 has 52 bones, Kachujin 65): r128's
  // PropertyBinding falls back to the ROOT for a missing node, so they tilted the whole model
  clip.tracks=clip.tracks.filter(t=>RT[t.name.slice(0,t.name.lastIndexOf('.'))]);
  for(const t of clip.tracks){
    const dot=t.name.lastIndexOf('.'),bone=t.name.slice(0,dot),prop=t.name.slice(dot+1),r=RT[bone];if(!r)continue;
    const a=t.values,fx=fix[bone.replace(/^mixamorig\d*:?/,'')];
    if(prop==='quaternion')for(let i=0;i<a.length;i+=4){q.fromArray(a,i);q.premultiply(r.pre).multiply(r.post);if(fx)q.multiply(fx);q.normalize().toArray(a,i);}
    else if(prop==='position'&&/Hips$/.test(bone))for(let i=0;i<a.length;i+=3){v.fromArray(a,i).applyQuaternion(r.pre).multiplyScalar(hk);v.toArray(a,i);}
  }
  return clip;
}

// Playable characters (Mixamo, same "mixamorig" skeleton, so every clip, the katana grip and
// the arm IK work on all of them). Chosen on the #select screen; the ink shades are always
// cloned from Kachujin, whoever the player is.
const FOE_FILE='models/Kachujin.fbx'; // the ink shades' body; every clip was made on her
const CHARS={
  // A man now (user's request): Ch24's body and his own walk, dressed by wanderer.js with the old
  // samurai's head + jingasa, a kosode and hakama. No posture fix: the new head is bound level.
  // passive (user's request): parry/dodge = chance that an enemy hit is turned away (playerAPI.hurt)
  wanderer:{file:'models/Ch24.fbx',hat:false,head:'models/WandererHead.glb',walk:'animations/Shinobi_Walking.fbx',passive:{parry:.3}},
  // Mixamo Ch24, hooded ninja. weapon 'shuriken': no katana and no skills, a click throws
  // walk: his own Mixamo walk, made on Ch24 itself (not retargeted; see nativeClip in loadPlayer)
  // His own hooded-ninja look (the user asked for it back). Optional `body`: a static model skinned onto
  // Ch24's skeleton instead (shinobi.js; 'models/ShinobiSamurai.glb' = the armoured samurai), which binds
  // the head level, so drop `posture` with it.
  shinobi:{file:'models/Ch24.fbx',hat:false,weapon:'shuriken',walk:'animations/Shinobi_Walking.fbx',twirl:'animations/Butterfly_Twirl.fbx',passive:{dodge:.3},
    posture:{Neck:5,Head:9}},  // his head is sculpted chin-up: level it
};
// Scale a loaded character to ~1.85 m and stand it on the ground.
function fitHeight(obj){
  obj.updateMatrixWorld(true);
  let bx=new THREE.Box3().setFromObject(obj);obj.scale.multiplyScalar(1.85/(bx.max.y-bx.min.y));obj.updateMatrixWorld(true);
  bx=new THREE.Box3().setFromObject(obj);obj.position.y-=bx.min.y;obj.updateMatrixWorld(true);
}
async function loadPlayer(who='wanderer'){
  const C=CHARS[who]||CHARS.wanderer;charCfg=C;
  if(C.weapon==='shuriken'){
    // button 1 becomes the Shuriken Tornado, button 2 the Ninja Clone
    const b1=document.getElementById('sk1');SKILLS.thrust.el=null;SKILLS.tornado.el=b1;
    if(b1){b1.title='Shuriken Tornado (1)';b1.innerHTML='旋<b>1</b><small>Shuriken Tornado</small>';}
    const b2=document.getElementById('sk2');SKILLS.spike.el=null;SKILLS.clone.el=b2;
    if(b2){b2.title='Ninja Clone (2)';b2.innerHTML='影<b>2</b><small>Ninja Clone</small>';}
    const hud=document.getElementById('hud');if(hud)hud.innerHTML=hud.innerHTML.replace(/click slash.*?Ink Spike/,'click throw shuriken (click fast to keep throwing) · 1 Shuriken Tornado · 2 Ninja Clone');
    const ta=document.getElementById('tAtk');if(ta)ta.innerHTML='手<small>Throw</small>';}
  // Textures were stripped out of the FBX files; point the loader at public/textures/.
  const mgr=new THREE.LoadingManager();
  mgr.setURLModifier(u=>{
    const name=u.split(/[\\/]/).pop().split('?')[0];
    return /\.(png|jpe?g|tga)$/i.test(name)?'textures/'+name:u;
  });
  const loader=new FBXLoader(mgr);
  const blankTex=new THREE.LoadingManager();blankTex.setURLModifier(u=>/\.(png|jpe?g|tga|tif)$/i.test(u.split('?')[0])?'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAACAkQBADs=':u);
  const [obj,walk,run,rjump,sjump,thrust,jatk,foeObj,samObj,turObj,ownWalk,bodyGlb,headGlb,twirl]=await Promise.all([
    loader.loadAsync(C.file),
    loader.loadAsync('animations/Walking.fbx'),
    loader.loadAsync('animations/Fast_Run.fbx'),
    loader.loadAsync('animations/Running_Jump.fbx'),
    loader.loadAsync('animations/Jump.fbx'),
    loader.loadAsync('animations/Thrust_Slash.fbx'),
    loader.loadAsync('animations/Jump_Attack.fbx'),
    C.file===FOE_FILE?null:loader.loadAsync(FOE_FILE), // the shades' body (Kachujin, whoever plays)
    // the Oni boss's body (static mesh, skinned in samurai.js); its textures come from textures/samurai/
    new FBXLoader(blankTex).loadAsync('models/Samurai.fbx').catch(e=>{console.warn('Samurai.fbx',e);return null;}),
    // the Turtle Warrior's body (static mesh, skinned in turtle.js); textures in textures/turtle/
    new FBXLoader(blankTex).loadAsync('models/Turtle.fbx').catch(e=>{console.warn('Turtle.fbx',e);return null;}),
    C.walk?new FBXLoader(blankTex).loadAsync(C.walk).catch(e=>{console.warn(C.walk,e);return null;}):null, // the character's own walk
    C.body?new GLTFLoader().loadAsync(C.body).catch(e=>{console.warn(C.body,e);return null;}):null, // static body to skin onto the rig
    C.head?new GLTFLoader().loadAsync(C.head).catch(e=>{console.warn(C.head,e);return null;}):null, // a new head (wanderer.js)
    C.twirl?new FBXLoader(blankTex).loadAsync(C.twirl).catch(e=>{console.warn(C.twirl,e);return null;}):null, // Shuriken Tornado clip
  ]);

  // Scale to ~1.85m tall and stand on the ground.
  body.add(obj);fitHeight(obj);
  if(bodyGlb)dressShinobi(obj,bodyGlb.scene); // before the mixer/retarget maps: it edits the rest skeleton
  const foeBase=foeObj||obj;if(foeObj)fitHeight(foeObj);

  obj.traverse(o=>{
    if(o.isMesh){
      o.castShadow=o.receiveShadow=true;o.frustumCulled=false;
      (Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{if(m.shininess!==undefined){m.shininess=8;m.specular.setScalar(.12);}});
    }
  });

  mixer=new THREE.AnimationMixer(obj);
  // The clips were downloaded on Kachujin: their rotations are relative to HER bones' rest
  // orientations and their Hips position is in her skeleton's units. Another Mixamo character
  // has the same bones but other rest orientations (copied as-is: head tipped back, body
  // leaning) and another size (feet float). So the player's copies are retargeted: each bone's
  // local rotation q becomes pre·q·post with pre = Pc⁻¹·Pk, post = Wk⁻¹·Wc (W = the bone's rest
  // world rotation, P = its parent's, k = Kachujin, c = this character), which gives every
  // bone the same WORLD rotation away from the T-pose as on Kachujin; the Hips track is also
  // scaled by the rest hip-height ratio. The shades keep the originals.
  const hipsOf=o=>{let h=null;o.traverse(b=>{if(!h&&b.isBone&&/Hips$/.test(b.name))h=b;});return h;};
  const HK=foeObj?hipsOf(obj).position.y/hipsOf(foeObj).position.y:1;
  const RT=foeObj?retargetMap(foeObj,obj):null;
  const fitHips=c=>{if(RT)retargetClip(c,RT,HK,C.posture);return c;};
  const own=c=>RT?fitHips(c.clone()):c;
  const walkClip=makeInPlace(walk.animations[0]),runClip=makeInPlace(run.animations[0]),idleClip=makeIdle(walkClip);
  act=mixer.clipAction(own(walkClip));walkOff=0;
  // A walk made on this character itself (the Shinobi's): no retargeting, only the dropped tracks
  // and posture (retargetClip with an identity map), made in-place. walkOff shifts its cycle so
  // its feet match the Kachujin walk's (which the run blend and the shared stride phase assume).
  if(ownWalk&&RT){
    const nat=makeInPlace(retargetClip(ownWalk.animations.find(a=>a.name==='mixamo.com')||ownWalk.animations[0],retargetMap(obj,obj),1,C.posture));
    const ref=act.getClip(),leg=n=>c=>c.tracks.find(t=>t.name.endsWith(n+'.quaternion'));
    const legs=['LeftUpLeg','RightUpLeg','LeftLeg','RightLeg'].map(n=>[leg(n)(nat),leg(n)(ref)]).filter(p=>p[0]&&p[1]);
    if(legs.length){const qa=new THREE.Quaternion(),qb=new THREE.Quaternion();let best=1e9;
      const I=legs.map(([a,b])=>[a.createInterpolant(),b.createInterpolant()]);
      for(let o=0;o<1;o+=.01){let s=0;
        for(let u=0;u<1;u+=1/24)for(const [ia,ib] of I){qa.fromArray(ia.evaluate(((u+o)%1)*nat.duration));qb.fromArray(ib.evaluate(u*ref.duration));s+=qa.angleTo(qb);}
        if(s<best){best=s;walkOff=o;}}}
    act=mixer.clipAction(nat);
  }
  ract=mixer.clipAction(own(runClip));
  iact=mixer.clipAction(own(idleClip));
  // Running jump: one-shot, hips Y kept from the clip (that's the visible hop, ~0.55 m).
  jact=mixer.clipAction(fitHips(makeInPlace(rjump.animations[0])));jact.setEffectiveWeight(0);
  // Normal (standing/walking) jump: crouch, ~0.6 s in the air, land, settle (2.17 s).
  sact=mixer.clipAction(fitHips(makeInPlace(sjump.animations[0])));sact.setEffectiveWeight(0);
  // Skill 1, Thrust Slash (3 s): NOT made in-place. Its hips lunge ~1.2 m forward and step
  // back to the start, so the lunge is visible while the player itself stays put.
  kact=mixer.clipAction(own(thrust.animations[0]));kact.setEffectiveWeight(0);
  // Skill 2, Ink Spike (Standing Melee Run Jump Attack): run-up, leap, smash. The hips' X/Z
  // travel becomes real root motion (SKILLS.spike.root, metres in model space) so the player
  // actually covers the ground and lands where the smash is; hips Y stays (the leap).
  const leapSrc=jatk.animations[0].clone(); // untouched copy (root motion intact) for the Oni boss's leap
  fitHips(jatk.animations[0]);
  {const clip=jatk.animations[0],tr=clip.tracks.find(t=>/Hips\.position$/.test(t.name));
    let hips;obj.traverse(o=>{if(!hips&&/Hips$/.test(o.name))hips=o;});
    const ws=new THREE.Vector3();hips.parent.getWorldScale(ws);
    const I=tr.clone().createInterpolant(),p0=I.evaluate(0).slice();
    SKILLS.spike.root=(t,out)=>{const v=I.evaluate(t);return out.set((v[0]-p0[0])*ws.x,0,(v[2]-p0[2])*ws.z);};
    makeInPlace(clip);pact=mixer.clipAction(clip);pact.setEffectiveWeight(0);}
  SKILLS.thrust.action=kact;SKILLS.spike.action=pact;
  // Shuriken Tornado (C.twirl, the Shinobi): Butterfly_Twirl was made on Ch24 itself, so it is not
  // retargeted (identity map: missing-bone filter + posture, like his walk). Its hips spin ~770°,
  // two turns and ~50° more: that extra is ramped out (in proportion to the spin so far) so he
  // ends facing where he started and the blend back to idle doesn't swing him round. Star
  // release times `rel` = where the (corrected) hips yaw passes each TORNADO.step degrees.
  // Hips X/Z travel (~2.4 m forward) = root motion, like Ink Spike.
  SKILLS.tornado.action=null;
  if(twirl&&RT){
    const clip=retargetClip(twirl.animations.find(a=>a.name==='mixamo.com')||twirl.animations[0],retargetMap(obj,obj),1,C.posture);
    const qt=clip.tracks.find(t=>/Hips\.quaternion$/.test(t.name)),pt=clip.tracks.find(t=>/Hips\.position$/.test(t.name));
    const q=new THREE.Quaternion(),f=new THREE.Vector3(),rq=new THREE.Quaternion(),Yx=new THREE.Vector3(0,1,0),yaw=[];
    let prev=null,acc=0;
    for(let i=0;i<qt.times.length;i++){q.fromArray(qt.values,i*4);f.set(0,0,1).applyQuaternion(q);const y=Math.atan2(f.x,f.z);
      if(prev!==null){let d=y-prev;acc+=Math.atan2(Math.sin(d),Math.cos(d));}prev=y;yaw.push(acc);}
    const total=acc,full=Math.round(total/(Math.PI*2))*Math.PI*2,k=total?full/total:1;
    for(let i=0;i<qt.times.length;i++){q.fromArray(qt.values,i*4);q.premultiply(rq.setFromAxisAngle(Yx,yaw[i]*(k-1)));q.toArray(qt.values,i*4);}
    const st=TORNADO.step*Math.PI/180,sg=Math.sign(full)||-1,end=Math.abs(full)-st*.4,rel=[];let lvl=st;
    for(let i=1;i<yaw.length;i++)while(lvl<end&&sg*yaw[i]*k>=lvl){rel.push(qt.times[i]);lvl+=st;}
    SKILLS.tornado.rel=rel;
    let hips;obj.traverse(o=>{if(!hips&&/Hips$/.test(o.name))hips=o;});
    const ws=new THREE.Vector3();hips.parent.getWorldScale(ws);
    const I=pt.clone().createInterpolant(),p0=I.evaluate(0).slice();
    SKILLS.tornado.root=(t,out)=>{const v=I.evaluate(t);return out.set((v[0]-p0[0])*ws.x,0,(v[2]-p0[2])*ws.z);};
    makeInPlace(clip);
    const tact=mixer.clipAction(clip);tact.setEffectiveWeight(0);tact.play();SKILLS.tornado.action=tact;
  }
  act.play();ract.play();iact.play();jact.play();sact.play();kact.play();pact.play();
  JUMPS.run.action=jact;JUMPS.stand.action=JUMPS.walk.action=sact;
  pDeath=createDeath(obj);pRoll=createRoll(obj);
  const decoys=()=>clones?clones.targets():[]; // the Shinobi's Ninja Clones draw the foes too
  // Enemies clone this model, so create them before the hat/katana go on its bones.
  enemies=createEnemies({scene,noInk,combat,model:foeBase,
    clips:{walk:walkClip,run:runClip,idle:idleClip,attack:thrust.animations[0]},
    attachKatana,addHat,ok,groundH,solids,player:playerAPI,decoys,spawns:FOE_SPAWNS});
  enemies.spawn(3);
  shrineFoes=createEnemies({scene,noInk,combat,model:foeBase,
    clips:{walk:walkClip,run:runClip,idle:idleClip,attack:thrust.animations[0],leap:leapSrc},
    attachKatana,addHat,ok,groundH,solids,player:playerAPI,decoys,spawns:shrine.spawns,bossFx,bodies:{samurai:samObj}});
  shrineFoes.spawn(shrine.spawns.length);
  groveFoes=createEnemies({scene,noInk,combat,model:foeBase,
    clips:{walk:walkClip,run:runClip,idle:idleClip,attack:thrust.animations[0]},
    attachKatana,addHat,ok,groundH,solids,player:playerAPI,decoys,spawns:grove.spawns,bossFx,bodies:{turtle:turObj}});
  groveFoes.spawn(grove.spawns.length);

  let hand;
  obj.traverse(o=>{if(o.isBone){if(/Head$/.test(o.name))head=o;if(/Spine2$/.test(o.name))chest=o;if(/RightHand$/.test(o.name))hand=o;
    if(/Spine$/.test(o.name))spine=o;if(/RightArm$/.test(o.name))uArm=o;if(/RightForeArm$/.test(o.name))fArm=o;
    if(/LeftArm$/.test(o.name))lArm=o;if(/LeftForeArm$/.test(o.name))lFore=o;if(/LeftHand$/.test(o.name))lHand=o;
    if(/Hips$/.test(o.name))hips=o;if(/Spine1$/.test(o.name))spine1=o;if(/Neck$/.test(o.name))neck=o;
    for(const s of['Right','Left'])for(const [k,re] of[['up','UpLeg'],['knee','Leg'],['foot','Foot']])if(o.name.endsWith(s+re))LEGS[s[0]][k]=o;}});
  rHand=hand;
  // ink style: drain the character's colours too (the red stays); enemies were cloned above
  obj.traverse(o=>{if(o.isMesh)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>inkGrade(m,.5));});
  // new head + shirt: after the shades were cloned (they share her geometry), before any frame
  if(headGlb){const w=dressWanderer(obj,headGlb.scene);w.mats.forEach(m=>inkGrade(m,.5));}
  if(head&&C.hat)addHat(head);
  if(RT){ // after the shades got their katanas: the grip and the relaxed hands are in
          // hand-bone space, so they get the same rest-orientation correction as the clips
    const h=RT[rBoneName(obj,'RightHand')];
    if(h)KATANA_GRIP.quat=h.postInv.clone().multiply(new THREE.Quaternion().fromArray(KATANA_GRIP.quat)).toArray();
    for(const [k,n] of[['R','RightHand'],['L','LeftHand']]){const r=RT[rBoneName(obj,n)];
      if(r&&ARM[k].hand0)ARM[k].hand0=r.pre.clone().multiply(ARM[k].hand0).multiply(r.post).normalize();}
  }
  if(hand&&C.weapon!=='shuriken')addKatana(hand); // the Shinobi fights with shuriken only
  // PBR pass (src/realism.js charify): Ch24's glossiness map as roughness, cloth weave on the
  // wanderer's kosode/hakama, skin a little sheen; shiny Phong parts (blade) turn metal
  const gloss=new THREE.TextureLoader().load('textures/Ch24_1001_Glossiness.png');
  charify(obj,{rough:.6},m=>/^wanderer(Shirt|Pants)$/.test(m.name)?{rough:.88,envI:.5,detailN:['cloth',36,.55]}
    :/Ch24/.test(m.name)?{gloss,normalScale:1}:null);
  // Ninja Clone (the Shinobi's skill 2): shadow copies of the finished model (after charify)
  if(C.weapon==='shuriken')clones=createClones({scene,model:obj,body,ok,groundH,combat});
  // online play (src/online.js): our pose goes out, the other players come in as avatars
  myWho=who;myBones=[];obj.traverse(o=>{if(o.isBone)myBones.push(o);});
  online=createOnline({scene,cam,makeAvatar,shuriken,labels:document.getElementById('ptags'),statusEl:document.getElementById('net'),
    local:()=>({who:myWho,name:myName(),zone,pos:pl.position,body,hips,bones:myBones,katana})});}
// Another player's character: loaded and dressed exactly like our own (same file -> same bone
// order, so their pose packets map bone for bone), katana flagged for online.js.
let online=null,myWho='wanderer',myBones=[];
const avatarMgr=new THREE.LoadingManager();
avatarMgr.setURLModifier(u=>{const n=u.split(/[\\/]/).pop().split('?')[0];return /\.(png|jpe?g|tga)$/i.test(n)?'textures/'+n:u;});
async function makeAvatar(who){
  const C=CHARS[who]||CHARS.wanderer;
  const [obj,headGlb]=await Promise.all([new FBXLoader(avatarMgr).loadAsync(C.file),C.head?new GLTFLoader().loadAsync(C.head):null]);
  new THREE.Group().add(obj);fitHeight(obj); // a parent like the player's body (dressWanderer works in parent space)
  obj.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;o.frustumCulled=false;
    (Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{if(m.shininess!==undefined){m.shininess=8;m.specular.setScalar(.12);}inkGrade(m,.5);});}});
  if(headGlb){const w=dressWanderer(obj,headGlb.scene);w.mats.forEach(m=>inkGrade(m,.5));}
  if(C.weapon!=='shuriken'){let hand=null;obj.traverse(o=>{if(!hand&&o.isBone&&/RightHand$/.test(o.name))hand=o;});
    if(hand){obj.updateMatrixWorld(true);const k=attachKatana(hand);k.userData.isKatana=true;}}
  const gloss=new THREE.TextureLoader().load('textures/Ch24_1001_Glossiness.png');
  charify(obj,{rough:.6},m=>/^wanderer(Shirt|Pants)$/.test(m.name)?{rough:.88,envI:.5,detailN:['cloth',36,.55]}
    :/Ch24/.test(m.name)?{gloss,normalScale:1}:null);
  return obj;
}
function myName(){const el=document.getElementById('pname');const v=(el&&el.value||'').trim().slice(0,16);return v||(myWho==='shinobi'?'Shinobi':'Wanderer');}
// every star we throw also goes to the other players (drawn there, harmless)
function starOut(p,d,att,speed){shuriken.throw(p,d,att,speed);online&&online.shot(p,d,speed);}

// No idle clip yet: build a static standing pose from the average of the walk cycle
// (legs together, arms down), then breathe procedurally in animate().
function makeIdle(src){
  const N=32,tracks=src.tracks.map(tr=>{
    const it=tr.createInterpolant(),n=tr.getValueSize(),acc=new Float32Array(n);
    const quat=n===4&&/quaternion$/.test(tr.name),ref=quat?it.evaluate(0).slice():null;
    for(let i=0;i<N;i++){
      const v=it.evaluate(src.duration*i/N);
      const sg=quat&&(v[0]*ref[0]+v[1]*ref[1]+v[2]*ref[2]+v[3]*ref[3])<0?-1:1;
      for(let k=0;k<n;k++)acc[k]+=v[k]*sg/N;
    }
    if(quat){const l=Math.hypot(...acc);for(let k=0;k<4;k++)acc[k]/=l;}
    const vals=new Float32Array(n*2);vals.set(acc);vals.set(acc,n);
    return new tr.constructor(tr.name,[0,1],vals);
  });
  return new THREE.AnimationClip('Idle',1,tracks);
}

// Straw kasa hat attached to the head bone (built in metres, undoing the rig's scale).
function addHat(bone,color=0xc4b18c,rimColor=0x5a4632){
  const straw=new THREE.MeshLambertMaterial({color,flatShading:true,side:THREE.DoubleSide}),dark=M(rimColor),hat=new THREE.Group();
  const cone=new THREE.Mesh(new THREE.ConeGeometry(.36,.19,24),straw);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.355,.008,4,32),dark);rim.rotation.x=Math.PI/2;rim.position.y=-.095;
  const knob=new THREE.Mesh(new THREE.SphereGeometry(.018,8,6),dark);knob.position.y=.095;
  for(const m of[cone,rim,knob]){m.castShadow=true;hat.add(m);}
  hat.position.y=.205;hat.rotation.x=-.08;
  bone.updateMatrixWorld(true);
  const ws=new THREE.Vector3();bone.getWorldScale(ws);
  const pivot=new THREE.Group();pivot.scale.set(1/ws.x,1/ws.y,1/ws.z);pivot.add(hat);bone.add(pivot);
}

// Katana, built in metres. Local frame: origin = grip point (just below the tsuba), +Y
// toward the tip, edge facing +Z, curvature (sori) bending back toward -Z.
function makeKatana(){
  const g=new THREE.Group();
  // Blade: 4-point diamond section (edge, ridge, spine, ridge) swept along a curve.
  const B0=.105,BL=.70,SORI=.02,N=40,pos=[],col=[],idx=[];
  for(let i=0;i<=N;i++){
    const u=i/N,y=B0+u*BL,zc=-SORI*u*u;
    const w0=.031*(1-.22*u);let w=w0,th=.0068*(1-.45*u);
    if(u>.9){const k=Math.sqrt(Math.max(0,(1-u)/.1));w*=k;th*=k;} // kissaki: edge curves up to meet the straight spine
    const off=-(w0-w)*.5,sec=[[0,w*.5,1],[th*.5,-w*.12,.78],[0,-w*.5,.62],[-th*.5,-w*.12,.78]];
    for(const [x,z,c] of sec){pos.push(x,y,zc+z+off);col.push(c,c,c*1.02);}
  }
  for(let i=0;i<N;i++)for(let k=0;k<4;k++){const a=i*4+k,b=i*4+(k+1)%4,c=a+4,d=b+4;idx.push(a,c,b,b,c,d);}
  idx.push(0,1,2,0,2,3); // base cap
  const bg=new THREE.BufferGeometry();
  bg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));bg.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  bg.setIndex(idx);bg.computeVertexNormals();
  const steel=new THREE.MeshPhongMaterial({color:0xd6dade,specular:0x9aa3a8,shininess:90,vertexColors:true,side:THREE.DoubleSide});
  g.add(new THREE.Mesh(bg,steel));
  // Habaki (brass collar), tsuba (black guard), seppa washers
  const brass=new THREE.MeshPhongMaterial({color:0xc9a24a,specular:0x665522,shininess:60});
  const black=new THREE.MeshPhongMaterial({color:0x1b1714,specular:0x333333,shininess:30});
  const hab=new THREE.Mesh(new THREE.BoxGeometry(.011,.032,.036),brass);hab.position.set(0,.09,0);g.add(hab);
  const tsuba=new THREE.Mesh(new THREE.CylinderGeometry(.043,.043,.008,24),black);tsuba.scale.set(.82,1,1);tsuba.position.y=.07;g.add(tsuba);
  for(const y of[.064,.076]){const s=new THREE.Mesh(new THREE.CylinderGeometry(.021,.021,.003,16),brass);s.scale.set(.7,1,1);s.position.y=y;g.add(s);}
  // Tsuka: brown silk ito wrapped over cream samegawa, the classic diamond (hishigami) pattern
  const tc=document.createElement('canvas');tc.width=64;tc.height=64;const tx=tc.getContext('2d');
  tx.fillStyle='#e9dcbc';tx.fillRect(0,0,64,64);
  tx.fillStyle='#6b3f22';tx.strokeStyle='#3a2212';tx.lineWidth=2;
  for(const s of[-1,1]){tx.beginPath();tx.moveTo(32+s*32,0);tx.lineTo(32+s*6,32);tx.lineTo(32+s*32,64);tx.lineTo(32+s*40,64);tx.lineTo(32+s*40,0);tx.closePath();tx.fill();tx.stroke();}
  tx.beginPath();tx.moveTo(0,30);tx.lineTo(64,34);tx.stroke();
  const tt=new THREE.CanvasTexture(tc);tt.wrapS=tt.wrapT=THREE.RepeatWrapping;tt.repeat.set(2,9);
  const tsuka=new THREE.Mesh(new THREE.CylinderGeometry(.0165,.0175,.27,14,1,true),new THREE.MeshLambertMaterial({map:tt}));
  tsuka.scale.set(.78,1,1);tsuka.position.y=.066-.135;g.add(tsuka);
  const fuchi=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,.014,14),black);fuchi.scale.set(.8,1,1);fuchi.position.y=.059;g.add(fuchi);
  const kash=new THREE.Mesh(new THREE.SphereGeometry(.019,14,8),black);kash.scale.set(.8,.9,1);kash.position.y=-.205;g.add(kash);
  g.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  return g;
}
// Held low in the right hand, blade forward-down, edge down (ronin stance). The grip centre
// comes from the hand's own bones: midway along the knuckle line (index1/pinky1), a little
// toward the fingertips where the curled fingers close. The rotation is in hand-bone space
// (solved once so that in the idle pose the blade points forward-down at ~25°, slightly
// outward), so it swings naturally with the arm in every clip.
const KATANA_GRIP={fingers:.035,palm:-.012,quat:[-0.3098,-0.3134,-0.0514,0.8962]};
let katana=null,katLift=0;
const _kp=new THREE.Quaternion(),_kr=new THREE.Quaternion(),_kg=new THREE.Vector3(),_kt=new THREE.Vector3(),_ka=new THREE.Vector3();
// Crouches (jump wind-up) swing the hand low enough to bury the tip; tilt the blade up about
// the grip just enough to keep the tip above the floor, easing back afterwards.
function updateKatana(dt){
  if(!katana)return;
  katana.quaternion.fromArray(KATANA_GRIP.quat);
  katana.updateWorldMatrix(true,false);
  katana.getWorldPosition(_kg);_kt.set(0,.8,0);katana.localToWorld(_kt);
  const v=_kt.sub(_kg),L=v.length(),floor=groundH(_kg.x+v.x,_kg.z+v.z)+.06;
  const need=Math.max(0,Math.asin(Math.max(-1,Math.min(1,(floor-_kg.y)/L)))-Math.asin(v.y/L));
  katLift=need>katLift?need:katLift+(need-katLift)*Math.min(1,dt*8); // lift at once, settle back gently
  if(katLift>1e-3){
    _ka.set(0,1,0).cross(v).negate().normalize(); // horizontal axis ⟂ blade: +angle lifts the tip
    katana.parent.getWorldQuaternion(_kp);
    _kr.setFromAxisAngle(_ka,katLift);
    katana.quaternion.premultiply(_kp).premultiply(_kr).premultiply(_kp.invert());
  }
}
// ---------------------------------------------------------------------------
// Sword swings (left click): procedural, no clip, a three-hit combo. Each swing drives the
// right arm with world-space two-bone IK (wrist target + elbow pole), turns the hand so the
// katana points along the cut with its edge leading, puts the left hand on the tsuka
// (two-handed), twists and leans the torso, steps in, and draws a trail. Blended against
// the clips with weight `w`; a click during a swing queues the next one, which starts from
// where this one finished.
// ---------------------------------------------------------------------------
let uArm,fArm,rHand,spine,slashT=-1,slashIdx=0,slashNext=false,slashFrom=null,slashPrevS=0;
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const _v=(a)=>new THREE.Vector3(...a);
// Body frame: +z forward, +y up, -x = character's right. Keys: wind-up, mid-cut, finish.
// hand = right wrist target (m), dir = blade direction, pole = elbow direction from the
// shoulder, twist = torso yaw (rad, + = turn left), bend = torso lean (+ = forward),
// lunge = step forward during the cut (m), t = wind-up end / cut end / hold end / done (s).
// Lower body: drop = how far the hips sink into the cut (m), lead = the foot that steps
// ('R'/'L', alternating through the combo), stride = how far it steps (m, a bit more than
// the body's lunge so the stance opens); the rear foot follows after the strike.
const SWINGS=[
  {name:'kesa-giri',   // high over the right shoulder, diagonally down to low left
    hand:[[-.30,1.60,-.04],[-.06,1.34,.50],[.30,.90,.40]],dir:[[-.22,.62,-.75],[-.15,.42,.90],[.62,-.48,.62]],
    pole:[-.8,-.45,-.55],twist:[-.5,.55],bend:[-.08,.3],lunge:.3,drop:.1,lead:'R',stride:.5,
    t:{wind:.15,strike:.3,hold:.38,dur:.66},dmg:[14,20]},
  {name:'gyaku-kesa',  // rising back: low left, up through the front, high right
    hand:[[.26,.95,.2],[-.02,1.2,.56],[-.34,1.58,.22]],dir:[[.6,-.4,-.7],[-.1,.35,.93],[-.5,.78,.38]],
    pole:[-.55,-.8,-.2],twist:[.5,-.5],bend:[.24,-.1],lunge:.28,drop:.08,lead:'L',stride:.46,
    t:{wind:.12,strike:.27,hold:.35,dur:.62},dmg:[14,20]},
  {name:'yoko-giri',   // finisher: wide horizontal cut right to left with a big step
    hand:[[-.40,1.32,-.08],[-.04,1.22,.58],[.40,1.16,.28]],dir:[[-.9,.12,-.4],[0,.06,1],[.95,.04,-.25]],
    pole:[-.7,-.6,-.35],twist:[-.75,.85],bend:[.02,.16],lunge:.55,drop:.16,lead:'R',stride:.8,
    t:{wind:.18,strike:.34,hold:.48,dur:.82},dmg:[24,32],big:true},
];
// Timing: the hand coils back COIL (fraction of the path) during the wind-up, the cut is a
// sharp cubic ease-in-out, and it follows through FOLLOW past the finish, settling by `hold`.
const COIL=.07,FOLLOW=.08,SPINE_SHARE=[.4,.35,.25],HIP_TWIST=.35,HEAD_KEEP=.55;
const cutEase=v=>{v=Math.max(0,Math.min(1,v));return v<.5?4*v*v*v:1-Math.pow(-2*v+2,3)/2;};
let hips=null,spine1=null,neck=null,hipScale=1;
const LEGS={R:{up:null,knee:null,foot:null},L:{up:null,knee:null,foot:null}};
for(const sw of SWINGS){sw.H=sw.hand.map(_v);sw.D=sw.dir.map(a=>_v(a).normalize());}
// Blade direction along the cut, s in 0..1 through wind-up -> mid -> finish (two slerps so
// the swing passes in front of the body, not the short way round behind it).
const _q1=new THREE.Quaternion(),_q2=new THREE.Quaternion();
function slashDir(sw,s,out){
  const D=sw.D,[a,b,i]=s<.5?[D[0],D[1],s*2]:[D[1],D[2],s*2-1];
  _q1.setFromUnitVectors(a,b);_q2.identity().slerp(_q1,i);return out.copy(a).applyQuaternion(_q2);
}
function slashHand(sw,s,out){ // quadratic Bezier through the mid key
  const H=sw.H,c=H[1].clone().multiplyScalar(2).sub(H[0].clone().add(H[2]).multiplyScalar(.5));
  const u=1-s;return out.copy(H[0]).multiplyScalar(u*u).addScaledVector(c,2*u*s).addScaledVector(H[2],s*s);
}
// Orientation (world) for the katana: +Y along the blade, +Z (edge) leading the motion.
const _d=new THREE.Vector3(),_d2=new THREE.Vector3(),_e=new THREE.Vector3(),_x=new THREE.Vector3(),_m4=new THREE.Matrix4();
function slashQuat(sw,s,bodyQ,out){
  slashDir(sw,s,_d).applyQuaternion(bodyQ);
  const s0=Math.min(s,.98);slashDir(sw,s0+.02,_d2).applyQuaternion(bodyQ);slashDir(sw,s0,_e).applyQuaternion(bodyQ);
  _e.subVectors(_d2,_e);_e.addScaledVector(_d,-_e.dot(_d)).normalize();
  _x.crossVectors(_d,_e);return out.setFromRotationMatrix(_m4.makeBasis(_x,_d,_e));
}
const _idQ=new THREE.Quaternion();
// Start swing i. Chained: the wind-up blends from the previous swing's finish pose.
function startSwing(i,chained){
  slashFrom=chained?{hand:slashLast.hand.clone(),q:slashLast.q.clone(),twist:slashLast.twist,bend:slashLast.bend,crouch:slashLast.crouch}:null;
  slashIdx=i;slashT=0;slashNext=false;slashPrevS=0;feetPlant=chained&&feetLast.ok?'last':'clip';
  const sw=SWINGS[i];slashAtt=combat.attack(sw.dmg,!!sw.big);
  if(mv<.3&&!shiftLock)aimAt(2.4);
}
// Rotate `bone` (world-space rotation r) keeping its parent fixed.
const _pq=new THREE.Quaternion(),_wq=new THREE.Quaternion();
function rotateWorld(bone,r){bone.parent.getWorldQuaternion(_pq);bone.getWorldQuaternion(_wq);bone.quaternion.copy(_pq.invert().multiply(r.clone().multiply(_wq)));bone.updateWorldMatrix(false,true);}
function setWorldQuat(bone,q){bone.parent.getWorldQuaternion(_pq);bone.quaternion.copy(_pq.invert().multiply(q));bone.updateWorldMatrix(false,true);}
// Bones touched by the slash get their clip pose restored before the next mixer.update
// (the r128 mixer skips bones whose blended value didn't change, see brA/lkA).
const slashSaved=[];
// Restored in reverse: a bone saved twice (carry, then slash) must end on its clip pose.
// An entry may carry a position too ([bone, quat, pos]): the hips drop.
function slashRestore(){for(let i=slashSaved.length-1;i>=0;i--){const e=slashSaved[i];e[0].quaternion.copy(e[1]);if(e[2])e[0].position.copy(e[2]);}slashSaved.length=0;}
const _S=new THREE.Vector3(),_E=new THREE.Vector3(),_H=new THREE.Vector3(),_T=new THREE.Vector3(),_P=new THREE.Vector3(),_bq=new THREE.Quaternion(),_ka2=new THREE.Quaternion(),_qa=new THREE.Quaternion(),_qt=new THREE.Quaternion();
// What the last frame's swing actually showed (body frame), so a chained swing can start
// from it without a pop even if the previous one had begun to blend out.
const slashLast={hand:new THREE.Vector3(),q:new THREE.Quaternion(),twist:0,bend:0,crouch:0};
const _X1=new THREE.Vector3(),_qb=new THREE.Quaternion(),_qc=new THREE.Quaternion();
// Feet: planted world positions/orientations at swing start (from the clip pose, or from
// where the previous swing of the combo left them), and what was shown last frame.
let feetPlant=null;
const feet={R:{p:new THREE.Vector3(),q:new THREE.Quaternion()},L:{p:new THREE.Vector3(),q:new THREE.Quaternion()}};
const feetLast={ok:false,R:{p:new THREE.Vector3(),q:new THREE.Quaternion()},L:{p:new THREE.Vector3(),q:new THREE.Quaternion()}};
const _fT=new THREE.Vector3(),_fP=new THREE.Vector3(),_fC=new THREE.Vector3(),_fq=new THREE.Quaternion(),_fwd=new THREE.Vector3(),_side=new THREE.Vector3();
function updateSlash(dt){
  if(slashT<0||!uArm||!katana){feetLast.ok=false;return;}
  slashT+=dt;
  let sw=SWINGS[slashIdx];
  // combo: a queued click chains into the next swing once this one's cut has landed
  if(slashNext&&slashIdx<SWINGS.length-1&&slashT>=sw.t.hold){startSwing(slashIdx+1,true);slashT=dt;sw=SWINGS[slashIdx];}
  if(slashT>=sw.t.dur){slashT=-1;slashIdx=0;slashNext=false;feetLast.ok=false;return;}
  const t=slashT,T=sw.t,F=slashFrom;
  const w=t<T.wind?(F?1:smooth(t/T.wind)):t<T.hold?1:1-smooth((t-T.hold)/(T.dur-T.hold));
  // path parameter: coil back in the wind-up, sharp cut, follow through past 1 and settle
  const s=t<T.wind?-COIL*smooth(t/T.wind)
    :t<T.strike?-COIL+(1+COIL+FOLLOW)*cutEase((t-T.wind)/(T.strike-T.wind))
    :1+FOLLOW*(1-smooth((t-T.strike)/(T.hold-T.strike)));
  const sc=Math.max(0,Math.min(1,s));
  const k=F&&t<T.wind?smooth(t/T.wind):1; // chained wind-up: blend from the last swing's end
  for(const b of[spine,spine1,chest,neck,uArm,fArm,rHand,lArm,lFore,lHand])if(b)slashSaved.push([b,b.quaternion.clone()]);
  body.getWorldQuaternion(_bq);
  _fwd.set(Math.sin(face),0,Math.cos(face));_side.set(Math.cos(face),0,-Math.sin(face)); // side = character's left
  // stance weight: full when standing, off while walking (the clip's legs are moving then)
  const wl=w*Math.max(0,1-mv*2);
  // --- hips: sink into the cut (deepest at the strike), carry part of the twist -----------
  let tw=sw.twist[0]+(sw.twist[1]-sw.twist[0])*sc,bd=sw.bend[0]+(sw.bend[1]-sw.bend[0])*sc;
  let cr=smooth(t/T.strike);
  if(k<1){tw=F.twist+(tw-F.twist)*k;bd=F.bend+(bd-F.bend)*k;cr=F.crouch+(cr-F.crouch)*k;}
  const drop=sw.drop*cr*wl;
  if(hips&&LEGS.R.up){
    slashSaved.push([hips,hips.quaternion.clone(),hips.position.clone()]);
    for(const L of[LEGS.R,LEGS.L])for(const b of[L.up,L.knee,L.foot])slashSaved.push([b,b.quaternion.clone()]);
    if(feetPlant){ // plant once, from bones that currently show the clip pose
      for(const sd of['R','L']){const f=feet[sd];
        if(feetPlant==='last'){f.p.copy(feetLast[sd].p);f.q.copy(feetLast[sd].q);}
        else{LEGS[sd].foot.getWorldPosition(f.p);LEGS[sd].foot.getWorldQuaternion(f.q);}}
      feetPlant=null;
    }
    hipScale=hips.parent.getWorldScale(_fC).y;
    hips.position.y-=drop/hipScale;hips.updateWorldMatrix(false,true);
    rotateWorld(hips,_qt.setFromAxisAngle(_Y,tw*HIP_TWIST*w));
    // --- legs: planted feet; the lead foot steps through with the cut, the rear follows ---
    const lead=sw.lead,rear=lead==='R'?'L':'R';
    // rear foot drags up behind the lunge (tsugi-ashi) from mid-cut until the hold, so the
    // stance is whole again by the time a combo chains into the next swing
    const sl=smooth((t-T.wind*.4)/(T.strike-T.wind*.4)),sm=T.wind+(T.strike-T.wind)*.6,sr=smooth((t-sm)/(T.hold-sm));
    for(const sd of['R','L']){
      const Lg=LEGS[sd],f=feet[sd],isLead=sd===lead;
      const u=isLead?sl:sr,dist=isLead?sw.stride:sw.lunge;
      _fT.copy(f.p).addScaledVector(_fwd,dist*u);_fT.y+=(isLead?.09:.05)*Math.sin(Math.PI*u);
      Lg.foot.getWorldPosition(_fC);
      // blending back to the clip's stance: a foot far from its clip spot is lifted, so the
      // return reads as a recovery step instead of a slide
      const back=t>T.hold?Math.min(.09,_fT.distanceTo(_fC)*.25)*Math.sin(Math.PI*(1-w)):0;
      _fT.lerp(_fC,1-wl);_fT.y+=back;
      Lg.knee.getWorldPosition(_fP);_fP.addScaledVector(_fwd,.6).addScaledVector(_side,sd==='R'?-.12:.12);
      Lg.foot.getWorldQuaternion(_fq).slerp(f.q,wl);
      ik2(Lg.up,Lg.knee,Lg.foot,_fT,_fP,ARM.leg,_fq,wl);
      feetLast[sd].p.copy(_fT);feetLast[sd].q.copy(_fq);
    }
    feetLast.ok=true;
  }
  // --- torso: the rest of the twist + the lean, spread up the spine ----------------------
  _X1.set(1,0,0).applyQuaternion(_bq);
  const twS=tw*(hips?1-HIP_TWIST:1);
  [spine,spine1,chest].forEach((b,i)=>{if(!b)return;const f=SPINE_SHARE[i];
    rotateWorld(b,_qt.setFromAxisAngle(_Y,twS*f*w).multiply(_qc.setFromAxisAngle(_X1,bd*f*w)));});
  // head keeps its eyes on the target instead of swinging round with the shoulders
  if(neck)rotateWorld(neck,_qt.setFromAxisAngle(_Y,-tw*HEAD_KEEP*w).multiply(_qc.setFromAxisAngle(_X1,-bd*.5*w)));
  // current (clip/carry) hand position + katana orientation, to blend from
  rHand.getWorldPosition(_H);
  katana.quaternion.fromArray(KATANA_GRIP.quat);katana.updateWorldMatrix(true,false);katana.getWorldQuaternion(_qa);
  slashHand(sw,s,_T);slashQuat(sw,Math.max(-COIL,s),_idQ,_qb);
  _T.y-=drop; // the hands ride down with the crouch
  if(k<1){_T.lerp(F.hand,1-k);_qb.copy(F.q).slerp(_qb,k);}
  slashLast.hand.copy(_T);slashLast.q.copy(_qb);slashLast.twist=tw*w;slashLast.bend=bd*w;slashLast.crouch=cr*w;
  body.localToWorld(_T);_T.lerp(_H,1-w);
  _qt.copy(_bq).multiply(_qb);_qa.slerp(_qt,w);
  // right arm: two-bone IK, elbow toward the pole (blended from the clip's elbow by w)
  uArm.getWorldPosition(_S);fArm.getWorldPosition(_E);
  _P.set(...sw.pole).applyQuaternion(_bq).add(_S).lerp(_E,1-w);
  // hand rotation so that katana world = _qa  (katana world = hand world * grip quat)
  ik2(uArm,fArm,rHand,_T,_P,ARM.R,_qa.multiply(_ka2.fromArray(KATANA_GRIP.quat).invert()),w);
  // both hands on the tsuka
  leftOnHilt(w,_bq);
  // step in with the cut (collision-checked like walking)
  const ds=(sc-slashPrevS)*sw.lunge;slashPrevS=sc;
  if(ds>0)step(Math.sin(face)*ds,Math.cos(face)*ds);
  if(t>T.wind-.02&&t<T.strike+.04){trailAdd();if(sw.big&&t>T.wind+.02)inkStroke.add(katana,.1,.86);}
}
// Anatomical two-bone arm IK (world space): wrist onto T, elbow toward point P.
// Mixamo elbows only ever bend about the forearm's local Z (measured from every clip; bone
// runs along local +Y), so the forearm gets a pure hinge bend and the whole rigid chain is
// then turned as one: the upper arm's roll is whatever puts the elbow toward P, never a
// twisted shortest-arc. Also:
//  - clavicle follows the reach a little (shrug overhead, round forward when reaching out)
//  - with a hand orientation `handQ`, part of the wrist's twist (relative to the clip's
//    relaxed hand, `arm.hand0`) goes into forearm roll, like a real radius/ulna, so the
//    wrist itself doesn't wring around
// w (0..1) scales the clavicle and twist share so a blended-out IK matches the clip.
// Every touched bone except the arm bones the caller saved is pushed to slashSaved here.
// Legs use the same solver: knees bend about the shin's local X (flex -1 both sides,
// measured from the clips), no clavicle, and the foot orientation is set as given.
const ARM={
  R:{flex:-1,axis:'z',hand0:new THREE.Quaternion(-0.001,-0.225,-0.095,0.97).normalize()},
  L:{flex:1,axis:'z',hand0:new THREE.Quaternion(0.066,0.26,0.072,0.961).normalize()},
  leg:{flex:-1,axis:'x',clav:false,hand0:null},
};
const IK={clav:.2,clavMax:.32,twist:.6,minBend:.08};
const _iS=new THREE.Vector3(),_iE=new THREE.Vector3(),_iH=new THREE.Vector3(),_iC=new THREE.Vector3(),_iq=new THREE.Quaternion(),_iq2=new THREE.Quaternion(),
  _ia=new THREE.Vector3(),_ib=new THREE.Vector3(),_iZ=new THREE.Vector3(0,0,1),_iX=new THREE.Vector3(1,0,0),_iY=new THREE.Vector3(0,1,0),_m0=new THREE.Matrix4(),_m1=new THREE.Matrix4(),
  _bx=new THREE.Vector3(),_by=new THREE.Vector3(),_bz=new THREE.Vector3();
// orthonormal frame: x along a, y = b's part perpendicular to a (fallback f if b is ~parallel)
function frame3(m,a,b,f){
  _bx.copy(a).normalize();_by.copy(b).addScaledVector(_bx,-_bx.dot(b));
  if(_by.lengthSq()<1e-8){_by.copy(f).addScaledVector(_bx,-_bx.dot(f));}
  _by.normalize();_bz.crossVectors(_bx,_by);return m.makeBasis(_bx,_by,_bz);
}
function ik2(up,fo,end,T,P,arm=ARM.R,handQ=null,w=1){
  // 0) clavicle
  const cl=up.parent;
  if(arm.clav!==false&&cl&&cl.isBone&&w>.01){
    slashSaved.push([cl,cl.quaternion.clone()]);
    cl.getWorldPosition(_iC);up.getWorldPosition(_iS);
    _iq.setFromUnitVectors(_ia.subVectors(_iS,_iC).normalize(),_ib.subVectors(T,_iC).normalize());
    const ang=2*Math.acos(Math.min(1,Math.abs(_iq.w)));
    const k=ang>1e-4?Math.min(IK.clav,IK.clavMax/ang)*w:0;
    if(k>0)rotateWorld(cl,_iq2.identity().slerp(_iq,k));
  }
  // 1) elbow: hinge bend from the triangle (never fully locked straight)
  up.getWorldPosition(_iS);fo.getWorldPosition(_iE);end.getWorldPosition(_iH);
  const a=_iS.distanceTo(_iE),b=_iE.distanceTo(_iH);
  const d=Math.min(a+b,Math.max(Math.abs(a-b)+1e-4,_ia.subVectors(T,_iS).length()));
  const cosE=Math.max(-1,Math.min(1,(a*a+b*b-d*d)/(2*a*b)));
  const bend=Math.max(IK.minBend,Math.PI-Math.acos(cosE));
  fo.quaternion.setFromAxisAngle(arm.axis==='x'?_iX:_iZ,arm.flex*bend);fo.updateWorldMatrix(false,true);
  // 2) turn the rigid chain: shoulder->wrist onto shoulder->T, elbow side toward P
  fo.getWorldPosition(_iE);end.getWorldPosition(_iH);
  frame3(_m0,_ia.subVectors(_iH,_iS),_ib.subVectors(_iE,_iS),_iY);
  const ex=_iC.subVectors(_iE,_iS); // current elbow side, fallback if P is on the line
  frame3(_m1,_ia.subVectors(T,_iS),_ib.subVectors(P,_iS),ex);
  rotateWorld(up,_iq.setFromRotationMatrix(_m1.multiply(_m0.transpose())));
  if(!handQ)return;
  if(!arm.hand0){setWorldQuat(end,handQ);return;}
  // 3) hand: share the twist with the forearm, then set the exact orientation
  fo.getWorldQuaternion(_iq);_iq.invert().multiply(handQ);          // hand local wanted
  _iq2.copy(arm.hand0).invert().multiply(_iq);                       // relative to relaxed
  let tw=2*Math.atan2(_iq2.y,_iq2.w);tw=Math.atan2(Math.sin(tw),Math.cos(tw));
  const roll=Math.max(-1.4,Math.min(1.4,tw*IK.twist*w));
  if(Math.abs(roll)>1e-4){fo.quaternion.multiply(_iq2.setFromAxisAngle(_iY,roll));fo.updateWorldMatrix(false,true);}
  setWorldQuat(end,handQ);
}

// ---------------------------------------------------------------------------
// Katana carry: the clips swing an empty right arm, so while moving the arms are posed
// with the same IK. Walk = two-handed ready guard (blade forward-up, left hand low on the
// tsuka), run and all jumps = right arm relaxed, hand by the hip, blade held in front pointing
// forward and down (the running jump keeps the run pose). Blended by the locomotion weights,
// off during the skill; the slash blends from whatever this produced.
// Body frame like SWINGS: +z forward, -x = character's right. hand = right wrist target.
// ---------------------------------------------------------------------------
let lArm,lFore,lHand;
const CARRY={
  walk:{hand:[-.13,1.08,.33],dir:[-.05,.45,.9],pole:[-.6,-.75,-.15]},
  // run + jumps: arm relaxed at the side, hand by the hip, blade held IN FRONT, pointing
  // forward and down (tip ahead of the feet, angled a little outward to clear the knees)
  run:{hand:[-.24,.92,.16],dir:[-.16,-.27,.95],pole:[-.4,-.2,-.9]},
  jump:{hand:[-.26,.94,.14],dir:[-.18,-.3,.94],pole:[-.45,-.2,-.85]},
  left:{grip:-.14,pole:[.6,-.75,-.15]}, // left hand on the tsuka (walk only)
  idle:{dir:[-.2,-.45,.87]}, // standing: blade forward-down, a little outward (hand where the clip has it)
  // passive parry, three keys (parryPose() runs through them by parryT, PARRY.keys):
  // guard = rising diagonal across the face, edge forward, meeting the blow;
  // recoil = the blow drives hand and tip back toward the shoulder;
  // sweep = he casts the enemy blade aside: hand out to his right and down, blade
  // forward-right, edge turned outward
  parry:[
    {hand:[-.16,1.3,.42],dir:[.55,.8,.22],pole:[-.75,-.35,-.25],edge:[0,0,1]},
    {hand:[-.13,1.36,.3],dir:[.42,.86,-.12],pole:[-.8,-.25,-.35],edge:[0,.25,1]},
    {hand:[-.36,1.08,.44],dir:[-.5,-.12,.86],pole:[-.85,-.35,-.05],edge:[-1,0,.25]},
  ],
};
const _cA=new THREE.Vector3(),_cB=new THREE.Vector3(),_cD=new THREE.Vector3(),_cP=new THREE.Vector3(),_cL=new THREE.Vector3(),_cq=new THREE.Quaternion();
// The poses are authored in the body frame, but are applied in a torso frame that follows
// the chest (Spine2): the clips raise/lower the hips a lot (running jump +0.4 m, jump crouch)
// and lean the torso, and a target pinned to the feet would yank the arm straight. The
// rest offset is captured once in the idle pose, so at rest the torso frame == body frame.
let torsoRest=null;const _tq=new THREE.Quaternion(),_tp=new THREE.Vector3(),_toff=new THREE.Vector3();
function captureTorsoRest(){
  body.getWorldQuaternion(_bq);chest.getWorldQuaternion(_tq);chest.getWorldPosition(_tp);
  torsoRest={q:_tq.clone().invert().multiply(_bq),p:body.worldToLocal(_tp.clone())};
}
// Position follows the chest fully; rotation only TORSO_ROT of the chest's lean/twist (the
// rest is the body's facing): Fast_Run leans ~25° and twists every stride, which at full
// strength tipped the trailing blade upright and swung it through the back.
const TORSO_ROT=.25,_tq2=new THREE.Quaternion();
function torsoFrame(){ // -> _tp (origin), _tq (rotation), _toff (body-frame offset of the origin)
  body.getWorldQuaternion(_tq);
  if(!torsoRest){body.getWorldPosition(_tp);_toff.set(0,0,0);return;}
  chest.getWorldPosition(_tp);_tq.slerp(chest.getWorldQuaternion(_tq2).multiply(torsoRest.q),TORSO_ROT);_toff.copy(torsoRest.p);
}
const toTorso=v=>v.sub(_toff).applyQuaternion(_tq).add(_tp);
function lerp3(a,b,c,rb,jp,out){for(let i=0;i<3;i++){out.setComponent(i,(a[i]+(b[i]-a[i])*rb)*(1-jp)+c[i]*jp);}return out;}
// Skills play the hand straight from their clips, which were tuned with the old grip (blade along
// the fingers): with the tsuka across the fist the Thrust Slash's thrust rose ~35° above level
// (the old grip had it ~25° below). The wrist turns SKILL_WRIST of the way back toward the old
// grip while a skill plays (weight kw), which levels the thrust; restored with slashSaved.
const SKILL_WRIST=.5,_swq=new THREE.Quaternion(),_swo=new THREE.Quaternion(),_swc=new THREE.Quaternion();
function skillWrist(kw){
  if(!katana||!rHand||kw<.01||!KATANA_GRIP.clipQuat)return;
  slashSaved.push([rHand,rHand.quaternion.clone()]);
  _swq.fromArray(KATANA_GRIP.quat);_swo.copy(_swq).slerp(_swc.fromArray(KATANA_GRIP.clipQuat),SKILL_WRIST);
  _swo.multiply(_swq.invert());rHand.quaternion.multiply(_swq.identity().slerp(_swo,kw));
}
function updateCarry(kw,jw){
  if(!uArm||!katana||!lArm||pDead>=0)return;
  const jp=jump&&jump!==JUMPS.run?jw:0;          // jump pose share (not for the running jump)
  const w=Math.max(mv,jp)*(1-kw);
  // standing: the arm stays as the idle clip has it (T = its wrist, pole = its elbow), only the
  // hand turns so the blade points CARRY.idle.dir (the tsuka runs across the fist now, which
  // left the hanging hand pointing it across the body): wo = orientation weight
  const wo=1-kw;
  if(wo<.01)return;
  for(const b of[uArm,fArm,rHand,lArm,lFore,lHand])slashSaved.push([b,b.quaternion.clone()]);
  torsoFrame();
  const W=CARRY.walk,R=CARRY.run,J=CARRY.jump,ph=phase*Math.PI*2;
  // right wrist target: blended pose + a little life (walk bob, run pump)
  lerp3(W.hand,R.hand,J.hand,rb,jp,_T);
  _T.y+=Math.sin(ph*2)*.012*(1-rb)*(1-jp);_T.z+=Math.sin(ph)*.05*rb*(1-jp);
  if(jump===JUMPS.run){_T.z+=.14*jw;_T.y+=.06*jw;} // the leap leans far forward: keep the elbow bent
  toTorso(_T);rHand.getWorldPosition(_H);_T.lerp(_H,1-w);
  if(parryW>0)_T.lerp(toTorso(_cB.copy(_pH)),parryW); // parry (passive): parryPose()
  // katana orientation: blade along dir, edge as close to straight down as it can be; in the
  // parry the edge follows the keys (forward into the blow, then outward on the sweep)
  lerp3(W.dir,R.dir,J.dir,rb,jp,_cD).normalize().lerp(_cA.fromArray(CARRY.idle.dir).normalize(),1-w)
    .lerp(_pD,parryW).normalize().applyQuaternion(_tq);
  _e.set(0,-1,0).lerp(_cB.copy(_pE).applyQuaternion(_tq),parryW);_e.addScaledVector(_cD,-_e.dot(_cD)).normalize();_x.crossVectors(_cD,_e);
  _qt.setFromRotationMatrix(_m4.makeBasis(_x,_cD,_e));
  katana.quaternion.fromArray(KATANA_GRIP.quat);katana.updateWorldMatrix(true,false);katana.getWorldQuaternion(_qa);
  _qa.slerp(_qt,wo);
  uArm.getWorldPosition(_S);fArm.getWorldPosition(_E);
  lerp3(W.pole,R.pole,J.pole,rb,jp,_cP).applyQuaternion(_tq).add(_S).lerp(_E,1-w);
  if(parryW>0)_cP.lerp(_cB.copy(_pP).applyQuaternion(_tq).add(_S),parryW);
  ik2(uArm,fArm,rHand,_T,_cP,ARM.R,_qa.multiply(_ka2.fromArray(KATANA_GRIP.quat).invert()),wo);
  // left hand on the tsuka (walk guard); during a swing the slash puts it there itself
  if(slashT<0)leftOnHilt(Math.max(w*(1-rb)*(1-jp),parryW),_tq);
}
// Left hand wrapped round the lower tsuka, CARRY.left.grip below the right hand. Its grip is
// the right hand's mirrored through the blade plane (katana local X flipped): Mixamo's left
// hand frame is the right one mirrored with local X negated, so the katana in left-hand space
// is KATANA_GRIP.quat conjugated by that reflection, (x,-y,-z,w), and the wrist sits at the
// mirrored offset. Elbow toward CARRY.left.pole in frame q. Blended from the clip by wl.
let leftGrip=null;const _lq=new THREE.Quaternion(),_lq2=new THREE.Quaternion();
function leftOnHilt(wl,q){
  if(wl<=.01||!lArm)return;
  if(!leftGrip){
    const kr=new THREE.Quaternion().fromArray(KATANA_GRIP.quat);
    const wr=katana.position.clone().negate().applyQuaternion(kr.clone().invert()); // right wrist in katana space
    leftGrip={wrist:new THREE.Vector3(-wr.x,wr.y,wr.z),q:new THREE.Quaternion(kr.x,-kr.y,-kr.z,kr.w).invert()};
  }
  katana.updateWorldMatrix(true,false);
  katana.localToWorld(_cL.copy(leftGrip.wrist).add(_cB.set(0,CARRY.left.grip,0)));
  lHand.getWorldPosition(_cB);_cL.lerp(_cB,1-wl);
  lArm.getWorldPosition(_cA);lFore.getWorldPosition(_cB);
  _cP.set(...CARRY.left.pole).applyQuaternion(q).add(_cA).lerp(_cB,1-wl);
  katana.getWorldQuaternion(_lq).multiply(leftGrip.q);lHand.getWorldQuaternion(_lq2).slerp(_lq,wl);
  ik2(lArm,lFore,lHand,_cL,_cP,ARM.L,_lq2,wl);
}
// Shuriken throw = the Shinobi's main (only) attack (CHARS weapon 'shuriken': no katana, no
// skills): every click is a quick backhand flick with the RIGHT hand. The hand coils up by
// the left shoulder while the chest winds left, then the arm whips out forward-right and
// releases THROW.count stars at THROW.rel (src/shuriken.js flies them). keys = [time, right-
// wrist target in the body frame (-x = character's right, applied in the torso frame like
// CARRY), chest twist about world up]. A click during a throw queues the next one (thrown as
// soon as this one ends, so clicking fast throws a stream). Works while walking, running and
// jumping. Under shift lock the stars fly at the crosshair (no aim assist).
const THROW={dur:.36,rel:.13,count:1,spread:.12,speed:28,range:22,cone:.75,dmg:[14,19],in:.06,out:.14,
  keys:[[0,[-.16,1.1,.2],0],[.08,[.1,1.44,.12],.32],[.13,[-.1,1.4,.52],-.12],[.2,[-.3,1.27,.48],-.22],[.36,[-.3,1.27,.48],-.22]],
  pole:[-.75,-.35,-.25]};
let throwT=-1,throwDone=false,throwTgt=null,throwReq=false,throwNext=false,rMid=null;
const _thA=new THREE.Vector3(),_thB=new THREE.Vector3(),_thQ=new THREE.Quaternion(),
  THROW_HOLD=new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.15,0,-.5));
function startThrow(){
  throwT=0;throwDone=false;throwNext=false;throwTgt=shiftLock?null:throwTarget();
  if(throwTgt&&!moving0&&jumpT<0)face=Math.atan2(throwTgt.pos.x-pl.position.x,throwTgt.pos.z-pl.position.z);
}
let moving0=false; // this frame's movement input (set in frame())
function throwKey(t,out){
  const K=THROW.keys;let i=0;while(i<K.length-2&&t>K[i+1][0])i++;
  const a=K[i],b=K[i+1],u=Math.max(0,Math.min(1,(t-a[0])/(b[0]-a[0]))),s=u*u*(3-2*u);
  for(let j=0;j<3;j++)out.setComponent(j,a[1][j]+(b[1][j]-a[1][j])*s);
  return a[2]+(b[2]-a[2])*s;
}
// best target in front (the camera's look direction under shift lock), enemies preferred
function throwTarget(){
  const a=shiftLock?yaw+Math.PI:face;let best=null,bs=Infinity;
  for(const t of combat.targets){
    if(!t.alive())continue;const dx=t.pos.x-pl.position.x,dz=t.pos.z-pl.position.z,d=Math.hypot(dx,dz);
    if(d>THROW.range||d<.3)continue;const da=Math.abs(wrapA(Math.atan2(dx,dz)-a));if(da>THROW.cone)continue;
    const s=d*(1+da*1.5)-(t.enemy?2:0);if(s<bs){bs=s;best=t;}
  }
  return best;
}
function throwRelease(p0){
  const p=p0.clone(),dir=new THREE.Vector3();
  if(throwTgt&&throwTgt.alive()){dir.copy(throwTgt.pos);dir.y+=(throwTgt.h[0]+throwTgt.h[1])*.5;dir.sub(p).normalize();}
  else if(shiftLock){cam.getWorldDirection(dir);dir.multiplyScalar(30).add(cam.position).sub(p).normalize();} // at the crosshair
  else dir.set(Math.sin(face),0,Math.cos(face));
  for(let i=0;i<THROW.count;i++){
    const d=dir.clone().applyAxisAngle(_Y,(i-(THROW.count-1)/2)*THROW.spread);
    starOut(p.clone().addScaledVector(d,.12),d,combat.attack(THROW.dmg,false),THROW.speed);
  }
  // his shadow clones throw too, a beat later, at the same target (or along their own facing,
  // turned like his throw was turned from his facing)
  if(clones&&clones.active()){const tg=throwTgt&&throwTgt.alive()?throwTgt:null,rel=wrapA(Math.atan2(dir.x,dir.z)-face),pt=dir.y;
    clones.echo(c=>cloneThrow(c,tg,rel,pt));}
}
function updateThrow(dt){
  if(throwT<0)return;
  throwT+=dt;
  if(throwT>=THROW.dur||pDead>=0||!uArm){throwT=-1;shuriken.held(null);if(throwNext&&pDead<0)startThrow();else return;}
  const T2=throwT,w=Math.max(0,Math.min(1,T2/THROW.in,(THROW.dur-T2)/THROW.out));
  for(const b of[chest,uArm,fArm,rHand])slashSaved.push([b,b.quaternion.clone()]);
  const tw=throwKey(T2,_thA);
  rotateWorld(chest,_thQ.setFromAxisAngle(_Y,tw*w)); // wind left, whip right
  torsoFrame();toTorso(_thA);rHand.getWorldPosition(_thB);_thA.lerp(_thB,1-w);
  uArm.getWorldPosition(_S);fArm.getWorldPosition(_E);
  _P.set(...THROW.pole).applyQuaternion(_tq).add(_S).lerp(_E,1-w);
  ik2(uArm,fArm,rHand,_thA,_P,ARM.R,null,w);
  if(!rMid)rHand.traverse(o=>{if(!rMid&&/RightHandMiddle1$/.test(o.name))rMid=o;});
  (rMid||rHand).getWorldPosition(_thB);const T=T2;
  if(T<THROW.rel)shuriken.held(_thB,body.getWorldQuaternion(_thQ).multiply(THROW_HOLD));
  else{shuriken.held(null);if(!throwDone){throwDone=true;throwRelease(_thB);}}
}
// Slash trail: a fading ribbon between the blade's mid and tip over the last ~0.15 s.
const TRAIL_N=18,trailPts=[]; // {b,t,age}
const trailGeo=new THREE.BufferGeometry();
trailGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(TRAIL_N*2*3),3));
trailGeo.setAttribute('a',new THREE.BufferAttribute(new Float32Array(TRAIL_N*2),1));
{const idx=[];for(let i=0;i<TRAIL_N-1;i++){const k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}trailGeo.setIndex(idx);}
const trail=new THREE.Mesh(trailGeo,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
  vertexShader:'attribute float a;varying float va;void main(){va=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying float va;void main(){gl_FragColor=vec4(1.,.97,.9,va*.75);}'}));
trail.frustumCulled=false;trail.visible=false;scene.add(trail);noInk.push(trail);
function trailAdd(){
  const b=new THREE.Vector3(0,.32,0),tp=new THREE.Vector3(0,.8,0);katana.updateWorldMatrix(true,false);
  trailPts.unshift({b:katana.localToWorld(b),t:katana.localToWorld(tp),age:0});
  if(trailPts.length>TRAIL_N)trailPts.pop();
}
const TRAIL_LIFE=.16;
function updateTrail(dt){
  for(const p of trailPts)p.age+=dt;
  while(trailPts.length&&trailPts[trailPts.length-1].age>TRAIL_LIFE)trailPts.pop();
  trail.visible=trailPts.length>1;if(!trail.visible)return;
  const P=trailGeo.attributes.position.array,A=trailGeo.attributes.a.array;
  for(let i=0;i<TRAIL_N;i++){
    const p=trailPts[Math.min(i,trailPts.length-1)],f=i<trailPts.length?Math.max(0,1-p.age/TRAIL_LIFE)*(1-i/TRAIL_N):0;
    P.set([p.b.x,p.b.y,p.b.z],i*6);P.set([p.t.x,p.t.y,p.t.z],i*6+3);A[i*2]=0;A[i*2+1]=f;
  }
  trailGeo.attributes.position.needsUpdate=trailGeo.attributes.a.needsUpdate=true;
}
function addKatana(bone){katana=attachKatana(bone);makeGrip();fitGrip(katana);return katana;}
// Seat the tsuka IN the fist (the user saw it lying under the fingertips, along the fingers): with
// the fingers curled (gripHands), each finger's 4 joints ring the handle, so the ring centres
// (index..pinky) give the line through the fist. The tsuka runs along it (+Y = pinky → index, so
// the blade leaves by the thumb), the index ring sits just under the fuchi (katana y GRIP_TOP),
// and the edge (+Z) faces the knuckles (the hand's wrist→knuckle direction, like a hammer's face).
// Replaces KATANA_GRIP.quat, so the carry/slash/left-hand code, which all aim the hand from that
// quat, follow. Hand-bone (pivot) space, measured on this body; run in the rest pose.
const GRIP_TOP=.038;
function fitGrip(k){
  gripHands();body.updateMatrixWorld(true);
  const pv=k.parent,find=n=>{let b=null;body.traverse(o=>{if(!b&&o.isBone&&o.name.endsWith(n))b=o;});return b;};
  const ring=f=>{const c=new THREE.Vector3();let n=0;for(let j=1;j<=4;j++){const b=find('RightHand'+f+j);if(b){c.add(pv.worldToLocal(b.getWorldPosition(new THREE.Vector3())));n++;}}return n>=3?c.divideScalar(n):null;};
  const R=['Index','Middle','Ring','Pinky'].map(ring);if(R.some(r=>!r))return;
  // least-squares-ish line: through the centroid, along index→pinky ends averaged with the inner pair
  const cen=R.reduce((a,r)=>a.add(r),new THREE.Vector3()).divideScalar(4);
  const A=R[0].clone().sub(R[3]).add(R[1].clone().sub(R[2])).normalize();
  const top=cen.clone().addScaledVector(A,R[0].clone().sub(cen).dot(A)); // the index ring on the line
  const Z=new THREE.Vector3(0,1,0);Z.addScaledVector(A,-Z.dot(A)).normalize();
  const X=new THREE.Vector3().crossVectors(A,Z);
  KATANA_GRIP.clipQuat=KATANA_GRIP.quat.slice(); // the old grip the skill clips were tuned with (skillWrist)
  KATANA_GRIP.quat=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X,A,Z)).toArray();
  k.quaternion.fromArray(KATANA_GRIP.quat);
  k.position.copy(top).addScaledVector(A,-GRIP_TOP);
}
// Fists round the tsuka: the clips leave the hands open (the katana looked like it floated by the
// palm), so after the mixer every frame the fingers of BOTH hands (the left one holds the tsuka in
// the walk guard and the cuts) are set to their REST rotation × a curl about the bone's local X
// (fingers lie along +Y and spread along X). Absolute values, so nothing accumulates even when the
// mixer doesn't rewrite a bone (the r128 gotcha). GRIP angles in degrees per joint 1..3.
// thumb: [x,y,z] per joint (y/z mirrored for the left hand); spread: knuckle fan about Z per finger
// thumb: solved (joint limits, no hyperextension) so it wraps over the tsuka and its tip rests on
// the outside of the index's middle joint; Mixamo thumb joints 2/3 flex about local Z
const GRIP={fingers:[62,88,58],spread:[3,1,-1,-3],thumb:[[10,11,-14],[0,0,41],[0,0,72]],sign:{Right:1,Left:1}};
let gripBones=[];
function makeGrip(){ // first call in the rest pose (it keeps each bone's rest rotation)
  gripBones=[];const D=Math.PI/180,e=new THREE.Euler();
  const find=n=>{let b=null;body.traverse(o=>{if(!b&&o.isBone&&o.name.endsWith(n))b=o;});return b;};
  const add=(b,x,y,z)=>{if(b)gripBones.push([b,(b.userData.rest||(b.userData.rest=b.quaternion.clone())).clone().multiply(new THREE.Quaternion().setFromEuler(e.set(x*D,y*D,z*D)))]);};
  for(const side of['Right','Left']){const sg=GRIP.sign[side],m=side==='Right'?1:-1;
    ['Index','Middle','Ring','Pinky'].forEach((f,fi)=>{for(let j=1;j<=3;j++)add(find(side+'Hand'+f+j),sg*GRIP.fingers[j-1],0,j===1?GRIP.spread[fi]*m:0);});
    for(let j=1;j<=3;j++){const a=GRIP.thumb[j-1];add(find(side+'HandThumb'+j),sg*a[0],a[1]*m,a[2]*m);}}
}
function gripHands(){if(!katana)return;for(const [b,q] of gripBones)b.quaternion.copy(q);}
function attachKatana(bone){
  const k=makeKatana();
  bone.updateMatrixWorld(true);
  const ws=new THREE.Vector3();bone.getWorldScale(ws);
  const pivot=new THREE.Group();pivot.scale.set(1/ws.x,1/ws.y,1/ws.z);bone.add(pivot);
  let idx,pinky;bone.traverse(o=>{if(/RightHandIndex1$/.test(o.name))idx=o;if(/RightHandPinky1$/.test(o.name))pinky=o;});
  const s=ws.x; // rig units -> metres
  const pi=idx.position.clone().multiplyScalar(s),pp=pinky.position.clone().multiplyScalar(s);
  const axis=pi.clone().sub(pp).normalize();
  const fing=new THREE.Vector3(0,1,0);fing.addScaledVector(axis,-fing.dot(axis)).normalize();
  const palm=new THREE.Vector3().crossVectors(axis,fing);
  k.position.copy(pi).add(pp).multiplyScalar(.5).addScaledVector(fing,KATANA_GRIP.fingers).addScaledVector(palm,KATANA_GRIP.palm);
  k.quaternion.fromArray(KATANA_GRIP.quat);
  pivot.add(k);
  return k;
}
// Character select (#select in index.html): pick with a click, or ←/→ + Enter; the last
// choice is remembered and pre-selected. The game loads the chosen character after.
function chooseCharacter(){
  const el=document.getElementById('select');
  if(!el)return Promise.resolve('wanderer');
  const cards=[...el.querySelectorAll('.card')];
  // localStorage may be missing or throw (sandboxed page): then nothing is remembered
  const ls={get:k=>{try{return localStorage.getItem(k);}catch{return null;}},set:(k,v)=>{try{localStorage.setItem(k,v);}catch{}}};
  let i=Math.max(0,cards.findIndex(c=>c.dataset.char===ls.get('mgChar')));
  const nm=document.getElementById('pname');if(nm){nm.value=ls.get('mgName')||'';nm.addEventListener('input',()=>ls.set('mgName',nm.value.trim().slice(0,16)));}
  const mark=()=>cards.forEach((c,k)=>c.classList.toggle('on',k===i));mark();
  el.classList.add('show');
  return new Promise(res=>{
    const pick=k=>{i=k;mark();const who=cards[i].dataset.char;ls.set('mgChar',who);
      removeEventListener('keydown',key,true);el.classList.remove('show');el.classList.add('gone');res(who);};
    const key=e=>{
      if(e.target&&e.target.tagName==='INPUT'&&e.code!=='Enter')return; // typing a name
      if(e.code==='ArrowLeft'||e.code==='KeyA'){i=(i+cards.length-1)%cards.length;mark();}
      else if(e.code==='ArrowRight'||e.code==='KeyD'){i=(i+1)%cards.length;mark();}
      else if(e.code==='Enter'||e.code==='Space')pick(i);
      else return;
      e.preventDefault();e.stopImmediatePropagation();};
    addEventListener('keydown',key,true);
    cards.forEach((c,k)=>{c.addEventListener('mouseenter',()=>{i=k;mark();});c.addEventListener('click',e=>{e.stopPropagation();pick(k);});});
  });
}
// "Change character" (the ⇄ button): back to the select screen
document.getElementById('swap')?.addEventListener('click',e=>{e.stopPropagation();location.reload();});
{const ld=document.getElementById('loading');
chooseCharacter().then(who=>{ld?.classList.add('show');return loadPlayer(who);})
  .then(()=>ld?.classList.remove('show'))
  .catch(e=>{console.error('Failed to load character:',e);if(ld)ld.textContent='Loading failed: reload the window (F5)';});}

// Walk/run share one normalised stride phase so feet stay in sync while blending.
let phase=0,rb=0,mv=0,jumpT=-1,jump=null,walkOff=0; // walkOff: own-walk cycle shift (loadPlayer)
// Jump kinds. Each plays clip time `from`..`to` (default the whole clip) at `rate`; `air`
// is the clip-time window where the player drifts with its take-off velocity (outside it
// the feet are planted). The walking jump is the middle of Jump.fbx (short dip -> hop ->
// landing) sped up, drifting the whole time so the walk never stops.
const JUMPS={
  run:{action:null,in:.08,out:.18,air:[0,Infinity]},
  stand:{action:null,in:.12,out:.25,air:[.75,1.38]},
  walk:{action:null,from:.4,to:1.6,rate:1.3,in:.1,out:.22,air:[0,Infinity]},
};
const jumpClipT=()=>(jump.from||0)+jumpT*(jump.rate||1);
function animate(moving,dt,run){
  if(!mixer)return;
  mv+=((moving?1:0)-mv)*Math.min(1,dt*8);
  rb+=((run?1:0)-rb)*Math.min(1,dt*6);
  const wd=act.getClip().duration,rd=ract.getClip().duration;
  // keeps ticking during a jump so the run resumes smoothly; walkDir -1 = backwards (shift lock)
  phase=((phase+walkDir*dt*mv*((1-rb)/wd+rb/rd))%1+1)%1;
  act.time=((phase+walkOff)%1)*wd;ract.time=phase*rd;
  let jw=0;
  if(jump){
    const a=jump.action,len=((jump.to??a.getClip().duration)-(jump.from||0))/(jump.rate||1);jumpT+=dt;
    if(jumpT>=len){jumpT=-1;jump=null;}
    else{a.time=jumpClipT();jw=Math.max(0,Math.min(1,jumpT/jump.in,(len-jumpT)/jump.out));}
  }
  // Skills: one-shots played by time like the jumps; never overlap a jump. Ink Spike also
  // moves the player by the clip's root motion.
  let kw=0;
  if(skillT>=0){
    const S=skill,len=(S.to??S.action.getClip().duration)/S.rate,c0=skillT*S.rate;skillT+=dt;
    if(skillT>=len){skillT=-1;}
    else{S.action.time=skillT*S.rate;kw=Math.max(0,Math.min(1,skillT/S.in,(len-skillT)/S.out));
      if(S.root)skillRoot(S,c0,skillT*S.rate);}
  }
  const lw=1-jw-kw;
  act.setEffectiveWeight((1-rb)*mv*lw);ract.setEffectiveWeight(rb*mv*lw);iact.setEffectiveWeight((1-mv)*lw);
  jact.setEffectiveWeight(jump&&jump.action===jact?jw:0);sact.setEffectiveWeight(jump&&jump.action===sact?jw:0);
  for(const k in SKILLS)SKILLS[k].action?.setEffectiveWeight(skillT>=0&&skill===SKILLS[k]?kw:0);
  // Idle breathing + a slow look-around, faded out while moving. The mixer only rewrites
  // a bone when its blended value changes (a static idle pose doesn't), so undo last
  // frame's offset first instead of letting it accumulate.
  if(pDeath)pDeath.undo(); // last frame's death pose came last, so it comes off first
  if(pRoll)pRoll.undo();
  slashRestore();
  if(chest)chest.quaternion.multiply(_q.setFromAxisAngle(_X,-brA));
  if(head)head.quaternion.multiply(_q.setFromAxisAngle(_Y,-lkA));
  mixer.update(0);
  const still=1-mv;brA=Math.sin(t*1.7)*.025*still;lkA=Math.sin(t*.35)*.18*still*still;
  if(chest)chest.quaternion.multiply(_q.setFromAxisAngle(_X,brA));
  if(head)head.quaternion.multiply(_q.setFromAxisAngle(_Y,lkA));
  if(!torsoRest&&chest&&mv<.01&&!jump&&slashT<0&&skillT<0)captureTorsoRest();
  parryBody();updateCarry(kw,jw);skillWrist(kw);
  updateThrow(dt);updateSeal(dt);
  if(skillT>=0&&skill===SKILLS.tornado&&pDead<0)updateTornado(dt);
  else inkTornado.update(dt,null,0);
  updateSlash(dt);
  gripHands();
  if(slashT<0&&pDead<0)updateKatana(dt);
  if(rollT>=0&&pRoll){pRoll.pose(rollT,body.rotation.y);
    const g=pRoll.ground(rollT);if(g>0){const fy=pRoll.footY()-pl.position.y+.045;/* toe bones stand at -.045 */if(fy>0){body.position.y-=fy*g;body.updateMatrixWorld(true);}}}
  if(pDead>=0&&pDeath)pDeath.pose(pDead,face);
  updateTrail(dt);
  // Damage: sweep the blade against the dummies while an attack's active window is open.
  if(katana){
    combat.trackBlade(katana);
    if(slashT>=0){const T=SWINGS[slashIdx].t;if(slashT>T.wind&&slashT<T.strike+.03&&slashAtt)combat.sweep(slashAtt);}
    if(skillT>=0&&skill===SKILLS.thrust){
      const S=skill,ct=skillT*S.rate;let stroke=false;
      S.hits.forEach((w,i)=>{if(ct>=w[0]&&ct<=w[1])combat.sweep(skillAtts[i],.08);if(ct>=w[0]-.08&&ct<=w[1]+.04)stroke=true;});
      if(stroke)inkStroke.add(katana,.1,.86);
    }
    if(skillT>=0&&skill===SKILLS.spike){
      const S=skill,ct=skillT*S.rate;
      if(ct>=S.swing[0]&&ct<=S.impact+.05){inkStroke.add(katana,.1,.86);combat.sweep(skillAtts[0],.08);}
      if(!spikeDone&&ct>=S.impact){spikeDone=true;
        // the blade's tip is where the smash lands; spikes race out along the facing
        katana.updateWorldMatrix(true,false);katana.localToWorld(_sp.set(0,.72,0));
        inkSpikes.burst(_sp.x,_sp.z,Math.sin(face),Math.cos(face),skillAtts[1]);
        hitStop=Math.max(hitStop,.1);shake=Math.max(shake,.32);
      }
    }
  }
  inkStroke.update(dt);inkSpikes.update(dt);
}
let brA=0,lkA=0;const _q=new THREE.Quaternion(),_X=new THREE.Vector3(1,0,0),_Y=new THREE.Vector3(0,1,0);

// Input
const keys={};let jumpReq=false;
addEventListener('keydown',e=>{keys[e.code]=1;if(e.code==='Space'){e.preventDefault();if(!e.repeat)jumpReq=true;}
  if((e.code==='Digit1'||e.code==='Numpad1')&&!e.repeat)skillReq='thrust';
  if((e.code==='Digit2'||e.code==='Numpad2')&&!e.repeat)skillReq='spike';});
let skillReq=null;
for(const [id,k] of[['sk1','thrust'],['sk2','spike']])
  document.getElementById(id)?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();skillReq=k;});
addEventListener('keyup',e=>keys[e.code]=0);
addEventListener('blur',()=>{for(const k in keys)keys[k]=0;}); // don't leave keys "held" after alt-tab
let yaw=0,pitch=.22,dist=8,drag=null,joy=null,jv={x:0,y:0},slashReq=false;
const cv=ren.domElement;
// Mouse: the first click locks the pointer (Pointer Lock API); while locked, moving the
// mouse turns the camera and a left click slashes at once. Esc frees the cursor. Without a
// lock (refused / unsupported) it falls back to drag-to-look, where a left click slashes on
// release only if the mouse barely moved. Touch: left half is the joystick, right half
// drags the camera and a quick tap there slashes.
cv.addEventListener('contextmenu',e=>e.preventDefault());
let locked=false;
const lockEl=document.getElementById('lock');
document.addEventListener('pointerlockchange',()=>{
  locked=document.pointerLockElement===cv;
  if(locked)drag=null;                     // the click that took the lock doesn't slash
  else if(shiftLock)setShiftLock(false);   // Esc (lock lost) also ends shift lock
  if(lockEl)lockEl.style.display=locked||shiftLock?'none':'';
});
// Shift lock (Ctrl toggles; Shift is already run): mouse locked, camera over the right
// shoulder, character always faces where the camera looks (strafe / walk backwards),
// attacks go where you aim (no aim assist). Ctrl again or Esc turns it off.
let shiftLock=false,slK=0,walkDir=1;
const wrapA=a=>Math.atan2(Math.sin(a),Math.cos(a));
const xhairEl=document.getElementById('xhair');
function setShiftLock(on){
  shiftLock=on;
  if(xhairEl)xhairEl.style.display=on?'block':'none';
  document.body.classList.toggle('sl',on); // hides the cursor even when the lock is refused
  if(lockEl)lockEl.style.display=on||locked?'none':'';
  if(on&&!locked&&cv.requestPointerLock){try{const p=cv.requestPointerLock();if(p&&p.catch)p.catch(()=>{});}catch{}}
  if(!on&&locked&&document.exitPointerLock)document.exitPointerLock();
}
addEventListener('keydown',e=>{if((e.code==='ControlLeft'||e.code==='ControlRight')&&!e.repeat){e.preventDefault();setShiftLock(!shiftLock);}});
const MOUSE_SENS={x:.0024,y:.0019};
cv.addEventListener('pointerdown',e=>{
  // locked, or in shift lock (where the lock may have been refused): click = slash at once
  if(e.pointerType==='mouse'&&(locked||shiftLock)){
    if(e.button===0)slashReq=true;
    if(!locked&&cv.requestPointerLock){try{const p=cv.requestPointerLock();if(p&&p.catch)p.catch(()=>{});}catch{}}
    return;
  }
  if(e.pointerType==='mouse'&&e.button===0&&cv.requestPointerLock){
    try{const p=cv.requestPointerLock();if(p&&p.catch)p.catch(()=>{});}catch{}
  }
  if(drag&&e.pointerType==='mouse')return; // already dragging with the other button
  if(e.pointerType==='touch'&&e.clientX<innerWidth/2){if(joy)return;joy={id:e.pointerId,x:e.clientX,y:e.clientY};joyShow(e.clientX,e.clientY,0,0);}
  else if(e.pointerType!=='mouse'||e.button===0||e.button===2)drag={id:e.pointerId,x:e.clientX,y:e.clientY,t0:performance.now(),moved:0,btn:e.button};
  else return;
  try{cv.setPointerCapture(e.pointerId);}catch{}
});
cv.addEventListener('pointermove',e=>{
  // locked, or shift lock without a lock: plain mouse movement turns the camera (no button)
  if((locked||shiftLock)&&e.pointerType==='mouse'){
    // ignore the occasional huge jump some browsers report right after locking
    const mx=Math.abs(e.movementX)>300?0:e.movementX,my=Math.abs(e.movementY)>300?0:e.movementY;
    yaw-=mx*MOUSE_SENS.x;pitch=Math.min(1.1,Math.max(.05,pitch+my*MOUSE_SENS.y));return;
  }
  if(drag&&e.pointerId===drag.id){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;yaw-=dx*.006;pitch=Math.min(1.1,Math.max(.05,pitch+dy*.005));drag.x=e.clientX;drag.y=e.clientY;drag.moved+=Math.abs(dx)+Math.abs(dy);}
  if(joy&&e.pointerId===joy.id){
    // stick: full speed at JOY.r px, pushed past JOY.run × r = run (the knob turns gold)
    const dx=e.clientX-joy.x,dy=e.clientY-joy.y,d=Math.hypot(dx,dy),k=d>JOY.r?JOY.r/d:1;
    jv.x=dx/JOY.r*k;jv.y=dy/JOY.r*k;joyRun=d>JOY.r*JOY.run;
    const c=Math.min(d,JOY.r*JOY.run)/(d||1);joyShow(joy.x,joy.y,dx*c,dy*c);}
});
// touch stick visuals (#joy, shown where the thumb lands)
const JOY={r:52,run:1.35};let joyRun=false;
const joyEl=document.getElementById('joy'),joyKnob=joyEl&&joyEl.firstElementChild;
function joyShow(x,y,dx,dy){if(!joyEl)return;joyEl.style.display='block';joyEl.style.transform=`translate(${x}px,${y}px)`;
  joyKnob.style.transform=`translate(${dx}px,${dy}px)`;joyEl.classList.toggle('run',joyRun);}
function joyHide(){joyRun=false;if(joyEl){joyEl.style.display='none';joyEl.classList.remove('run');}}
// touch buttons: attack (slash / throw) and jump
document.getElementById('tAtk')?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();slashReq=true;});
document.getElementById('tJump')?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();jumpReq=true;});
// pinch with two fingers on the right half = zoom
let pinch=null;const tpts=new Map();
cv.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'||e.clientX<innerWidth/2)return;tpts.set(e.pointerId,[e.clientX,e.clientY]);
  if(tpts.size===2){const [a,b]=[...tpts.values()];pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),dist};drag=null;}});
cv.addEventListener('pointermove',e=>{if(!tpts.has(e.pointerId))return;tpts.set(e.pointerId,[e.clientX,e.clientY]);
  if(pinch&&tpts.size===2){const [a,b]=[...tpts.values()];const d=Math.hypot(a[0]-b[0],a[1]-b[1]);dist=Math.min(16,Math.max(4,pinch.dist*pinch.d/Math.max(20,d)));}});
const tEnd=e=>{tpts.delete(e.pointerId);if(tpts.size<2)pinch=null;};
cv.addEventListener('pointerup',tEnd);cv.addEventListener('pointercancel',tEnd);
const up=e=>{
  if(drag&&e.pointerId===drag.id){
    if(e.pointerType==='touch'?drag.moved<12&&performance.now()-drag.t0<250:drag.btn===0&&drag.moved<6)slashReq=true;
    drag=null;}
  if(joy&&e.pointerId===joy.id){joy=null;jv={x:0,y:0};joyHide();}
};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
cv.addEventListener('wheel',e=>{dist=Math.min(16,Math.max(4,dist+e.deltaY*.01));},{passive:true});

const ok=(x,z)=>grove.inArea(x,z)?grove.ok(x,z):shrine.inArea(x,z)?(backSealed&&z<shrine.back.z+.6&&Math.abs(x-shrine.back.x)<3&&z>shrine.back.z-12?false:shrine.ok(x,z)):(gateSealed&&z<GATE_B.z+.7&&z>-70)?false:x*x+z*z<26*26||(Math.abs(x)<2.8&&z<-13&&z>-38.5)||x*x+(z+50)*(z+50)<14*14;
const groundH=(x,z)=>{
  if(grove.inArea(x,z))return grove.groundH(x,z);
  if(shrine.inArea(x,z))return shrine.groundH(x,z);
  if(x*x+(z+50)*(z+50)<14*14||z<-38)return 8;
  if(Math.abs(x)<2.8&&z<-14)return Math.min(STEPS,Math.ceil(-z-14))*8/STEPS;
  return 0;
};

// ---------------------------------------------------------------------------
// Combat (src/combat.js): targets with HP, damage numbers, ink effects. (combat.addDummy()
// can still place straw training dummies; none are placed any more.)
// Every attack sweeps the real katana blade against the targets during its active window.
// ---------------------------------------------------------------------------
// Skill 1 = Thrust Slash clip at 1.25x. hits = clip-time windows [from,to] (seconds of the
// original clip), each its own attack so a dummy can be hit once per window.
// Measured from the blade tip: thrust 0.6-0.86 (reaches ~2.4 m ahead), horizontal cut
// 0.96-1.2, high diagonal sweep 1.34-1.6.
// Skill 2 = Ink Spike (Jump_Attack.fbx): run-up, leap and a downward smash; at `impact`
// (clip time) ink spikes erupt where the blade lands (src/inkspike.js). swing = clip-time
// window of the downward cut (the blade itself also hits); spikes are a second, area attack.
const SKILLS={
  thrust:{rate:1.25,in:.15,out:.35,cd:4,hits:[[.6,.86],[.96,1.2],[1.34,1.6]],dmg:[30,38],el:'sk1',cdLeft:0,
    start(){skillAtts=this.hits.map(()=>combat.attack(this.dmg,true));if(!shiftLock)aimAt(3.6,.65);}},
  // measured: run-up 0-.5, leap .5-1.4 (hips +1.2 m, blade raised to 3.3 m), the blade hits
  // the ground at ~1.48 after travelling ~3.7 m; the long recovery is cut at `to`
  spike:{rate:1.1,to:2.6,in:.12,out:.4,cd:8,swing:[1.36,1.52],impact:1.48,reach:8,dmg:[24,30],spikeDmg:[44,58],el:'sk2',cdLeft:0,
    start(){skillAtts=[combat.attack(this.dmg,true),combat.attack(this.spikeDmg,true)];spikeDone=false;if(!shiftLock)aimAt(this.reach);}},
};
let skill=null,spikeDone=false;const _sp=new THREE.Vector3();
let skillT=-1,slashAtt=null,skillAtts=[],hitStop=0,shake=0;
const combat=createCombat({scene,noInk,cam,groundH,solids,
  onHit:(d,amt,big)=>{hitStop=Math.max(hitStop,big?.09:.045);shake=Math.max(shake,big?.12:.05);}});
const inkStroke=combat.makeStroke(26,.55);
for(const k in SKILLS)SKILLS[k].el=document.getElementById(SKILLS[k].el);
const inkSpikes=createInkSpikes({scene,noInk,groundH,ok:(x,z)=>ok(x,z),combat});
const shuriken=createShuriken({scene,noInk,combat,groundH,solids,size:96}); // room for the clones' stars too
const inkTornado=createInkTornado({scene,noInk});
// Shinobi Skill 1 = Shuriken Tornado: the Butterfly_Twirl clip (made on Ch24 itself; action set
// in loadPlayer, which also fills `rel` = clip times where the hips have turned another
// TORNADO.step degrees, and `root` = its forward hips travel as root motion). Each time the
// spin passes a step a star leaves one hand (alternating), outward from the body's centre and
// turned a little along the spin, alternately a bit up/down: they fan out on all sides, each
// its own attack. An ink whirlwind (src/inktornado.js) wraps him during `spin` (clip time); when
// the spin ends the ink bursts outward.
const TORNADO={step:24,dmg:[11,15],speed:24,lead:-.35};
let tornadoShot=0,tornadoBurst=false;const _tB=new THREE.Vector3(),_tC=new THREE.Vector3();
SKILLS.tornado={rate:1.15,in:.12,out:.3,cd:6,spin:[.3,1.86],rel:[],el:null,cdLeft:0,
  start(){throwT=-1;throwNext=false;shuriken.held(null);tornadoShot=0;tornadoBurst=false;
    inkTornado.start(pl.position);}};
function updateTornado(dt){
  const S=SKILLS.tornado,ct=skillT*S.rate;
  inkTornado.update(dt,pl.position,ct<S.spin[1]?Math.min(1,ct/S.spin[0]):0);
  if(!tornadoBurst&&ct>=S.spin[1]){tornadoBurst=true;tornadoEnd();}
  if(!rHand||!lHand)return;
  if(!rMid)rHand.traverse(o=>{if(!rMid&&/RightHandMiddle1$/.test(o.name))rMid=o;});
  while(tornadoShot<S.rel.length&&S.rel[tornadoShot]<=ct){
    const i=tornadoShot++,hand=i%2?lHand:(rMid||rHand);
    hand.getWorldPosition(_tB);chest.getWorldPosition(_tC);
    let a=Math.atan2(_tB.x-_tC.x,_tB.z-_tC.z);
    if(Math.hypot(_tB.x-_tC.x,_tB.z-_tC.z)<.12)a=face+i*2.4;           // hand tucked in: any way round
    a+=TORNADO.lead;                                                     // along the spin (to his right)
    const d=new THREE.Vector3(Math.sin(a),(i%3-1)*.09,Math.cos(a)).normalize();
    starOut(_tB.clone().addScaledVector(d,.15),d,combat.attack(TORNADO.dmg,false),TORNADO.speed);
    // clones spin with him (their pose is his, late): every other star, same angle off their facing
    if(clones&&clones.active()&&i%2===0){const rel=wrapA(a-face),pt=d.y;clones.echo(c=>cloneThrow(c,null,rel,pt,TORNADO.dmg,TORNADO.speed));}
  }
}
function tornadoEnd(){ // the whirlwind breaks: ink bursts out on all sides
  const p=pl.position,d=new THREE.Vector3();
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2;d.set(Math.sin(a),.45,Math.cos(a));
    combat.splatter(_tB.set(p.x+d.x*.6,p.y+1.1,p.z+d.z*.6),d,7,2.2);}
  combat.splash(p.x,p.z,3.2,4);shake=Math.max(shake,.18);
}
// Shinobi Skill 2 = Ninja Clone (src/clones.js): no clip, `instant` (no skillT, he keeps moving):
// a quick two-handed seal in front of the chest (`SEAL`, both arms by ik2, updateSeal() in
// animate()), at `SEAL.pop` the clones split off him in an ink burst. They throw a star whenever
// he does (throwRelease) and join the Shuriken Tornado (updateTornado), each with `CLONE_DMG` of
// his damage, from their own hand after their delay.
const SEAL={dur:.5,pop:.16,in:.08,out:.2,hand:[0,1.3,.3],poleR:[-.8,-.5,-.2],poleL:[.8,-.5,-.2]},CLONE_DMG=.6;
let clones=null,sealT=-1,sealPop=false;
SKILLS.clone={instant:true,cd:16,el:null,cdLeft:0,
  start(){if(!clones)return;throwT=-1;throwNext=false;shuriken.held(null);sealT=0;sealPop=false;}};
function updateSeal(dt){
  if(sealT<0)return;
  sealT+=dt;
  if(!sealPop&&sealT>=SEAL.pop){sealPop=true;clones.spawn(pl.position,face);shake=Math.max(shake,.1);}
  if(sealT>=SEAL.dur||pDead>=0||!uArm||!lArm){sealT=-1;return;}
  const w=Math.max(0,Math.min(1,sealT/SEAL.in,(SEAL.dur-sealT)/SEAL.out));
  for(const b of[uArm,fArm,rHand,lArm,lFore,lHand])slashSaved.push([b,b.quaternion.clone()]);
  torsoFrame();
  for(const [up,fo,hd,s,pole,arm] of[[uArm,fArm,rHand,-1,SEAL.poleR,ARM.R],[lArm,lFore,lHand,1,SEAL.poleL,ARM.L]]){
    _T.set(SEAL.hand[0]+s*.035,SEAL.hand[1],SEAL.hand[2]);toTorso(_T);hd.getWorldPosition(_H);_T.lerp(_H,1-w);
    up.getWorldPosition(_S);fo.getWorldPosition(_E);
    _P.set(...pole).applyQuaternion(_tq).add(_S).lerp(_E,1-w);
    ik2(up,fo,hd,_T,_P,arm,null,w);
  }
}
// a clone's star: from its hand, at `tgt` (a combat target) if alive, else `rel` rad off its facing
function cloneThrow(c,tgt,rel=0,pitch=0,dmg=THROW.dmg,speed=THROW.speed){
  const p=new THREE.Vector3();(c.hand||c.root).getWorldPosition(p);
  const d=new THREE.Vector3();
  if(tgt&&tgt.alive()){d.copy(tgt.pos);d.y+=(tgt.h[0]+tgt.h[1])*.5;d.sub(p).normalize();}
  else{const a=c.face+rel;d.set(Math.sin(a),pitch,Math.cos(a)).normalize();}
  starOut(p.addScaledVector(d,.12),d,combat.attack(dmg.map(x=>Math.round(x*CLONE_DMG)),false),speed);
}
// root motion between clip times a and b, turned into the body's facing
const _rm0=new THREE.Vector3(),_rm1=new THREE.Vector3();
function skillRoot(S,a,b){
  S.root(a,_rm0);S.root(b,_rm1);_rm1.sub(_rm0);
  const c=Math.cos(face),s=Math.sin(face);step(_rm1.x*c+_rm1.z*s,-_rm1.x*s+_rm1.z*c);
}
// --- Player health. Enemies (src/enemies.js) hit through playerAPI.hurt(). ---
const PHP=100;let php=PHP,pInv=0,pCalm=99,pDead=-1,hurtFlash=0,enemies=null,shrineFoes=null,pDeath=null,pLanded=false;
const pKnock=new THREE.Vector2();
let pRoll=null,rollT=-1,rollFace=0;const rollDir=new THREE.Vector2(); // dodge roll (roll.js)
const FOE_SPAWNS=[{x:-13,z:-3},{x:13,z:-2},{x:1,z:-10},{x:-9,z:-8}];
const phpEl=document.getElementById('php'),hurtEl=document.getElementById('hurt'),deadEl=document.getElementById('dead');
const playerAPI={pos:pl.position,alive:()=>pDead<0,
  hurt(amt,p,dir,src){
    if(pDead>=0||pInv>0)return;
    // passives (CHARS.*.passive): the Wanderer parries 30% of hits with the katana (not mid-skill,
    // the clip owns the arm), the Shinobi sidesteps 30% of them
    const PS=charCfg&&charCfg.passive||{};
    if(PS.parry&&katana&&skillT<0&&Math.random()<PS.parry){parryHit(p,dir,src);return;}
    if(PS.dodge&&Math.random()<PS.dodge){dodgeHit(p,src);return;}
    php=Math.max(0,php-amt);pInv=.35;pCalm=0;hurtFlash=1;
    const kx=pl.position.x-src.pos.x,kz=pl.position.z-src.pos.z,kl=Math.hypot(kx,kz)||1;
    pKnock.set(kx/kl,kz/kl).multiplyScalar(3.2);
    combat.number(p,amt,'hurt');combat.splatter(p,new THREE.Vector3(kx/kl,0,kz/kl),9,.9);
    hitStop=Math.max(hitStop,.07);shake=Math.max(shake,.15);
    if(php<=0){pDead=0;slashT=-1;skillT=-1;pLanded=false;endRoll();sealT=-1;clones&&clones.dismiss(); // knocked forward -> pitch onto the face, else fall back
      pDeath&&pDeath.start(kx/kl*Math.sin(face)+kz/kl*Math.cos(face)>.2?'fwd':'back');}
  }};
// --- Passives -----------------------------------------------------------------------------
// Parry (Wanderer): the blade snaps up into a horizontal guard across the face (CARRY.parry,
// blended into updateCarry by parryW over PARRY.pose s), sparks fly where the hit landed, short
// i-frames, a beat of hit stop; the attacker (if it has parried(): enemies.js) recoils, and
// staggers unless it is a boss (tough) or mid-skill. Dodge (Shinobi): a forward roll (roll.js,
// ROLL.dur) across the attack line and a little back, moved by step() so it collides, an ink
// puff left where he stood; he comes up facing the attacker. Mid-jump or mid-skill (the clip
// owns the body) it falls back to a quick sidestep (pKnock).
// Parry timeline (s): snap the guard in by `in`, the blow drives it back over `recoil`, then
// the sweep casts the enemy blade aside (`sweep`), held, and the carry takes over again by
// `pose`. The torso rocks back on the impact and turns into the sweep (`lean`/`twist`, rad);
// he is shoved back `shove` m/s. The snap runs on real time, the rest on dt, so the hit stop
// freezes the guard on contact.
const PARRY={inv:.5,pose:.62,in:.05,recoil:[.04,.13],sweep:[.17,.33],out:[.42,.62],lean:[-.16,.1],twist:-.32,shove:2.4},
  DODGE={inv:.5,side:9.5,back:3.2,rollBack:.35};
let parryT=-1,parryW=0,parrySrc=null;
const _pH=new THREE.Vector3(),_pD=new THREE.Vector3(),_pP=new THREE.Vector3(),_pE=new THREE.Vector3(),_pV=new THREE.Vector3();
const _sm=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const _cub=x=>{x=Math.max(0,Math.min(1,x));return x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;};
// body-frame hand / blade dir / pole / edge for parryT -> _pH/_pD/_pP/_pE, and the weight parryW
function parryPose(){
  if(parryT<0){parryW=0;return;}
  const P=PARRY,K=CARRY.parry,t=parryT;
  const r=_sm((t-P.recoil[0])/(P.recoil[1]-P.recoil[0])),s=_cub((t-P.sweep[0])/(P.sweep[1]-P.sweep[0]));
  const mix=(f,out)=>{out.fromArray(K[0][f]).lerp(_pV.fromArray(K[1][f]),r*(1-s)).lerp(_pV.fromArray(K[2][f]),s);return out;};
  mix('hand',_pH);mix('dir',_pD).normalize();mix('pole',_pP);mix('edge',_pE).normalize();
  _pH.y-=Math.sin(Math.min(1,t/P.sweep[1])*Math.PI)*.04; // a small dip of the arms with the knees
  parryW=Math.min(1,t/P.in)*(1-_sm((t-P.out[0])/(P.out[1]-P.out[0])));
}
// torso: rock back on the blow, then turn and lean into the sweep (before updateCarry, which
// works in the chest's frame); saved in slashSaved like the slash's spine
function parryBody(){
  if(parryW<=0||!spine||!chest)return;
  const P=PARRY,t=parryT;
  const back=Math.sin(Math.min(1,t/P.sweep[0])*Math.PI)*(1-_sm((t-P.sweep[0])/.08));
  const s=_cub((t-P.sweep[0])/(P.sweep[1]-P.sweep[0]))*(1-_sm((t-P.out[0])/(P.out[1]-P.out[0])));
  const bd=P.lean[0]*back+P.lean[1]*s,tw=P.twist*s;
  body.getWorldQuaternion(_bq);_X1.set(1,0,0).applyQuaternion(_bq);
  [spine,spine1,chest].forEach((b,i)=>{if(!b)return;const f=SPINE_SHARE[i];slashSaved.push([b,b.quaternion.clone()]);
    rotateWorld(b,_qt.setFromAxisAngle(_Y,tw*f).multiply(_qc.setFromAxisAngle(_X1,bd*f)));});
  if(neck){slashSaved.push([neck,neck.quaternion.clone()]);rotateWorld(neck,_qt.setFromAxisAngle(_Y,-tw*.6).multiply(_qc.setFromAxisAngle(_X1,-bd*.5)));}
}
function faceFrom(src){if(!src||!src.pos)return null;const dx=pl.position.x-src.pos.x,dz=pl.position.z-src.pos.z,l=Math.hypot(dx,dz);return l>1e-3?[dx/l,dz/l]:null;}
function parryHit(p,dir,src){
  pInv=PARRY.inv;parryT=0;parrySrc=null;
  const d=faceFrom(src);
  if(d&&slashT<0&&!shiftLock)face=Math.atan2(-d[0],-d[1]); // turn to meet the blade
  if(d)pKnock.set(d[0]*PARRY.shove,d[1]*PARRY.shove);       // the blow shoves him back a little
  // the clash: just in front of his guard, toward the attacker
  const sp=pl.position.clone();sp.y+=1.4;if(d){sp.x-=d[0]*.55;sp.z-=d[1]*.55;}
  const out=d?new THREE.Vector3(-d[0],.35,-d[1]):new THREE.Vector3(0,1,0);
  combat.number(sp.clone().setY(sp.y+.3),'PARRY','parry');sparks.burst(sp,out,30);sparks.flash(sp);
  parrySrc=sp;
  hitStop=Math.max(hitStop,.1);shake=Math.max(shake,.14);
  if(src&&src.parried)src.parried(d?new THREE.Vector3(-d[0],0,-d[1]):new THREE.Vector3(0,0,1),!!dir);
}
function dodgeHit(p,src){
  pInv=DODGE.inv;
  let d=faceFrom(src);if(!d)d=[-Math.sin(face),-Math.cos(face)];
  const s=Math.random()<.5?1:-1;
  const c=pl.position.clone();c.y+=1;combat.splatter(c,new THREE.Vector3(0,.4,0),8,.55);combat.splash(pl.position.x,pl.position.z,.7,2.5);
  if(pRoll&&jumpT<0&&skillT<0){ // roll across the attack line, a little away from it
    rollDir.set(-d[1]*s+d[0]*DODGE.rollBack,d[0]*s+d[1]*DODGE.rollBack).normalize();
    rollT=0;rollFace=Math.atan2(rollDir.x,rollDir.y);pInv=Math.max(pInv,ROLL.dur);
    slashT=-1;slashNext=false;throwNext=false;
    if(!shiftLock)face=Math.atan2(-d[0],-d[1]); // comes up facing the attacker
  }else pKnock.set(-d[1]*s*DODGE.side+d[0]*DODGE.back,d[0]*s*DODGE.side+d[1]*DODGE.back);
  const t=pl.position.clone();t.y+=1.5;combat.number(t,'DODGE','dodge');
}
function endRoll(){if(rollT<0)return;rollT=-1;body.rotation.x=0;body.position.set(0,0,0);}
// the roll each frame: move along rollDir, turn the body toward the roll then back to `face`,
// somersault the root (roll.js root()); input is ignored meanwhile
function updateRoll(dt){
  rollT+=dt;if(rollT>=ROLL.dur){endRoll();return;}
  const v=pRoll.speed(rollT);if(v>0)step(rollDir.x*v*dt,rollDir.y*v*dt);
  const into=Math.min(1,rollT/.07),out=Math.max(0,(rollT-ROLL.open[0])/(ROLL.dur-ROLL.open[0])),k=into*(1-out*out*(3-2*out));
  const yw=face+wrapA(rollFace-face)*k;
  const R=pRoll.root(rollT);
  body.rotation.y=yw;body.rotation.x=R.pitch;
  body.position.set(Math.sin(yw)*R.fwd,R.up,Math.cos(yw)*R.fwd);
}
// spark burst: pooled additive sprites, gravity, ~.35 s
const sparks=(()=>{
  const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d'),gr=g.createRadialGradient(16,16,0,16,16,16);
  gr.addColorStop(0,'rgba(255,255,240,1)');gr.addColorStop(.3,'rgba(255,214,120,.9)');gr.addColorStop(1,'rgba(255,150,40,0)');g.fillStyle=gr;g.fillRect(0,0,32,32);
  const tex=new THREE.CanvasTexture(c),pool=[];
  for(let i=0;i<40;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,color:0xffffff}));
    s.material.toneMapped=false;s.visible=false;s.userData={v:new THREE.Vector3(),age:0,life:0};scene.add(s);noInk.push(s);pool.push(s);}
  // the clash flash: a white-hot core and a thin ring that bursts outward (~.22 s)
  const rc=document.createElement('canvas');rc.width=rc.height=128;const rg=rc.getContext('2d');
  const rgr=rg.createRadialGradient(64,64,40,64,64,62);rgr.addColorStop(0,'rgba(255,240,200,0)');rgr.addColorStop(.55,'rgba(255,250,235,1)');rgr.addColorStop(1,'rgba(255,200,120,0)');
  rg.fillStyle=rgr;rg.fillRect(0,0,128,128);
  const mk=t=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,depthTest:false}));
    s.material.toneMapped=false;s.visible=false;s.renderOrder=5;scene.add(s);noInk.push(s);return s;};
  const ring=mk(new THREE.CanvasTexture(rc)),core=mk(tex);let fT=-1;
  let k=0;
  return{flash(p){fT=0;ring.position.copy(p);core.position.copy(p);ring.visible=core.visible=true;},
    burst(p,dir,n=26){for(let i=0;i<n;i++){const s=pool[k++%pool.length],u=s.userData;s.visible=true;s.position.copy(p);
      u.v.set(Math.random()-.5,Math.random()-.3,Math.random()-.5).multiplyScalar(5).addScaledVector(dir,2+Math.random()*3);u.age=0;u.life=.25+Math.random()*.25;s.scale.setScalar(.04+Math.random()*.05);}},
    update(dt){
      if(fT>=0){fT+=dt;const a=fT/.22;
        if(a>=1){fT=-1;ring.visible=core.visible=false;}
        else{ring.scale.setScalar(.25+1.5*(1-(1-a)*(1-a)));ring.material.opacity=(1-a)*(1-a);
          core.scale.setScalar(.9*(1-a*.5));core.material.opacity=Math.max(0,1-a*2.2);}}
      for(const s of pool){if(!s.visible)continue;const u=s.userData;u.age+=dt;if(u.age>=u.life){s.visible=false;continue;}
      u.v.y-=9*dt;s.position.addScaledVector(u.v,dt);s.material.opacity=1-u.age/u.life;}}};
})();
// Oni boss skill effects (src/bossfx.js): ground telegraphs + the leap's spike shockwave.
const bossFx=createBossFx({scene,noInk,combat,player:playerAPI,groundH,ok:(x,z)=>ok(x,z),
  onSlam:()=>{shake=Math.max(shake,.4);hitStop=Math.max(hitStop,.06);},
  onAwaken:e=>{shake=Math.max(shake,.3);const c=e.pos.clone();c.y+=1.6;combat.splatter(c,new THREE.Vector3(0,1,0),40,2.2);
    showArea(e.F.awake||'<small>鬼</small>The Oni awakens');}});
// Turn toward the nearest target in range when an attack starts (gentle aim assist).
// side = how far the blade line sits to the character's right (the thrust lands ~0.65 m
// right of centre), so the body turns a little left to put the point on the target.
function aimAt(range,side=0){
  const d=combat.nearest(pl.position.x,pl.position.z,range);if(!d)return;
  const dx=d.pos.x-pl.position.x,dz=d.pos.z-pl.position.z,L=Math.max(Math.hypot(dx,dz),side+.2);
  face=Math.atan2(dx,dz)+Math.atan2(side,Math.sqrt(L*L-side*side));
}
// ---------------------------------------------------------------------------
// Ink outlines: render normals + depth to a target, detect edges, then draw the
// edges as a translucent ink layer over the normal (antialiased) frame. O toggles.
// ---------------------------------------------------------------------------
const inkRT=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
inkRT.depthTexture=new THREE.DepthTexture();inkRT.depthTexture.type=THREE.UnsignedIntType;
// One program per material in three r128, so skinned meshes need their own normal
// materials (sharing one with static meshes compiles it without skinning).
const normMat=new THREE.MeshNormalMaterial(),normCache=new Map();
function normFor(m){
  let n=normCache.get(m);
  if(!n){
    n=new THREE.MeshNormalMaterial({skinning:true,side:m.side});
    if(m.alphaMap)n.alphaMap=m.alphaMap; // cut out alpha-hidden geometry like the real material does
    if(m.alphaMap)n.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <packing>','#include <packing>\nuniform sampler2D alphaMap;')
      .replace('gl_FragColor = vec4( packNormalToRGB','if(texture2D(alphaMap,vUv).g<.5)discard;\n\tgl_FragColor = vec4( packNormalToRGB');};
    normCache.set(m,n);
  }
  return n;
}
const swapped=[];
noInk.push(...mist); // transparent/background things that shouldn't get lines
const inkCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),inkScene=new THREE.Scene();
const inkMat=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,
  uniforms:{tN:{value:inkRT.texture},tD:{value:inkRT.depthTexture},px:{value:new THREE.Vector2()},
    near:{value:cam.near},far:{value:cam.far},ink:{value:new THREE.Color(0x15120f)},w:{value:1}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`#include <packing>
varying vec2 vUv;uniform sampler2D tN,tD;uniform vec2 px;uniform float near,far,w;uniform vec3 ink;
float D(vec2 u){return -perspectiveDepthToViewZ(texture2D(tD,u).x,near,far);}
vec3 N(vec2 u){return texture2D(tN,u).xyz*2.-1.;}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  // hand-drawn wobble: nudge the sample point by a slow, blotchy offset
  vec2 u=vUv+px*w*.7*vec2(sin(vUv.y*90.+vUv.x*13.),cos(vUv.x*80.-vUv.y*17.));
  float d0=D(u);vec3 n0=N(u);float de=0.,ne=0.;
  vec2 o[4];o[0]=vec2(px.x,0.);o[1]=vec2(-px.x,0.);o[2]=vec2(0.,px.y);o[3]=vec2(0.,-px.y);
  for(int i=0;i<4;i++){vec2 q=u+o[i]*w*1.3;float d=D(q);de+=max(d-d0,0.)/d0;ne+=1.-dot(n0,N(q));}
  float e=max(smoothstep(.04,.14,de),smoothstep(.5,1.3,ne));
  e*=1.-smoothstep(40.,190.,d0);        // thin out into the mist
  e*=.75+.25*h(floor(gl_FragCoord.xy/3.)); // dry-brush breakup
  gl_FragColor=vec4(ink,e*.85);
}`});
inkScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),inkMat));
// Default = the realistic look: ink outlines and ink textures/paper off (O / P bring them back).
let inkOn=false;inkUniforms.uInkOn.value=0;
addEventListener('keydown',e=>{if(e.code==='KeyO')inkOn=!inkOn;
  if(e.code==='KeyP'){inkUniforms.uInkOn.value=inkUniforms.uInkOn.value?0:1;setLook(!!inkUniforms.uInkOn.value);}}); // P: ink textures + paper + painted sky
const paper=paperPass();
function render(){
  prepMaterials(scene); // new materials: sRGB colour maps, unlit ones skip tone mapping (src/realism.js)
  if(inkOn){
    const vis=noInk.map(o=>o.visible);noInk.forEach(o=>o.visible=false);
    scene.traverseVisible(o=>{if(o.isMesh){swapped.push(o,o.material);o.material=!o.isSkinnedMesh?normMat:Array.isArray(o.material)?o.material.map(normFor):normFor(o.material);}});
    ren.shadowMap.autoUpdate=false;
    ren.setRenderTarget(inkRT);ren.render(scene,cam);ren.setRenderTarget(null);
    ren.shadowMap.autoUpdate=true;noInk.forEach((o,i)=>o.visible=vis[i]);
    for(let i=0;i<swapped.length;i+=2)swapped[i].material=swapped[i+1];swapped.length=0;
  }
  ren.render(scene,cam);
  ren.autoClear=false;
  if(inkOn)ren.render(inkScene,inkCam);
  if(inkUniforms.uInkOn.value)ren.render(paper.scene,paper.cam);
  ren.autoClear=true;
}

function resize(){
  ren.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();
  const pr=ren.getPixelRatio(),W=Math.floor(innerWidth*pr),H=Math.floor(innerHeight*pr);
  inkRT.setSize(W,H);inkMat.uniforms.px.value.set(1/W,1/H);inkMat.uniforms.w.value=Math.max(1,pr);paper.setSize(W,H);
}
addEventListener('resize',resize);resize();

// --- Travel between the areas (plateau/island <-> shrine): walking through a gate's portal
// starts an ink wipe; while the screen is black the player is moved, both areas' foes go
// back to their posts healed, and the area's name is shown.
const TRAVEL={swap:.6};let travelT=-1,travelTo=null;
const hintEl=document.getElementById('hint'),wipeEl=document.getElementById('wipe'),areaEl=document.getElementById('area'),bossEl=document.getElementById('boss');
const AREAS={plateau:'<small>霧の門</small>The Misty Gate',shrine:'<small>鳥居の先</small>Shrine of the Last Gate',grove:'<small>竹林</small>The Bamboo Grove'};
let areaTimer=0,bossWas=false;
function showArea(html){if(!areaEl)return;areaEl.innerHTML=html;areaEl.classList.add('show');clearTimeout(areaTimer);areaTimer=setTimeout(()=>areaEl.classList.remove('show'),3400);}
let travelAt=null;function travel(to,at){if(travelT<0){travelT=0;travelTo=to;travelAt=at||null;}}
function startPoint(z){return z==='shrine'?shrine.arrive:z==='grove'?grove.arrive:z==='shrine-back'?shrine.back.out:z==='plateau-gate'?{x:0,z:GATE_B.z+2.5,face:0}:{x:0,z:8,face:Math.PI};}
function arriveIn(to,at=to==='shrine'?'shrine':to==='grove'?'grove':'plateau-gate',revive=false){
  zone=to;if(world)world.visible=to==='plateau';shrine.zone.visible=to==='shrine';grove.zone.visible=to==='grove';
  const a=startPoint(at);pl.position.set(a.x,groundH(a.x,a.z),a.z);face=a.face;yaw=a.face+Math.PI;
  slashT=-1;slashIdx=0;slashNext=false;skillT=-1;jumpT=-1;jump=null;pKnock.set(0,0);endRoll();sealT=-1;clones&&clones.dismiss();throwT=-1;throwNext=false;shuriken.reset();inkTornado.reset();
  enemies&&enemies.reset(revive);shrineFoes&&shrineFoes.reset(revive);groveFoes&&groveFoes.reset(revive);bossFx.reset(); // slain foes stay gone for good
  document.getElementById('msg').style.opacity=0;
}
let t=0,last=performance.now(),face=0,shown=false;const jumpVel=new THREE.Vector2();let jumpSp=0;
// Move by (dx,dz) respecting walkable areas (sliding along edges) and circular blockers.
function step(dx,dz){
  let nx=pl.position.x+dx,nz=pl.position.z+dz;
  if(!ok(nx,nz)){if(ok(nx,pl.position.z))nz=pl.position.z;else if(ok(pl.position.x,nz))nx=pl.position.x;else{nx=pl.position.x;nz=pl.position.z;}}
  for(const o of solids){const ax=nx-o.x,az=nz-o.z,d=Math.hypot(ax,az),m=o.r+.5;if(d<m&&d>0){nx=o.x+ax/d*m;nz=o.z+az/d*m;}}
  pl.position.x=nx;pl.position.z=nz;
}
function frame(now){
  const rdt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;
  const px0=pl.position.x,pz0=pl.position.z;
  // hit stop: a hit freezes the action for a few frames (real time), which sells the impact
  let dt=rdt;if(hitStop>0){hitStop-=rdt;dt=rdt*.08;}
  t+=dt;
  let f=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-jv.y;
  let s=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+jv.x;
  const mx=-Math.sin(yaw)*f+Math.cos(yaw)*s,mz=-Math.cos(yaw)*f-Math.sin(yaw)*s;
  const len=Math.hypot(mx,mz);let moving=len>.1,running=moving&&!!(keys.ShiftLeft||keys.ShiftRight||joyRun);
  // Health: brief invulnerability after a hit, regen after 5 s out of harm's way. Dead =
  // fall back, ink-black screen, respawn at the start with the enemies sent back to post.
  pInv-=dt;pCalm+=dt;hurtFlash=Math.max(0,hurtFlash-rdt*2.5);
  if(parryT>=0){const t0=parryT;parryT+=parryT<PARRY.in?rdt:dt; // the snap beats the hit stop: guard up AT the clash
    // the sweep: the enemy blade screeches off along the edge, sparks thrown to his right
    if(t0<PARRY.sweep[0]+.05&&parryT>=PARRY.sweep[0]+.05&&katana){const m=katana.localToWorld(_pV.set(0,.45,0)).clone();
      sparks.burst(m,new THREE.Vector3(-Math.cos(face),.25,Math.sin(face)),16);}
    if(parryT>PARRY.pose||pDead>=0)parryT=-1;}
  parryPose();sparks.update(rdt);
  if(pDead<0&&pCalm>5)php=Math.min(PHP,php+6*dt);
  if(pDead>=0){
    pDead+=rdt;moving=running=false;jumpReq=slashReq=skillReq=false;
    if(pDeath){const R=pDeath.root(pDead),f=R.slide-R.drop*Math.sin(R.pitch); // death.js: the fall
      body.rotation.x=R.pitch;body.position.set(Math.sin(face)*f,-R.drop*Math.cos(R.pitch),Math.cos(face)*f);
      if(!pLanded&&pDead>=DEATH_LAND[pDeath.style]){pLanded=true;const d=pDeath.style==='fwd'?.9:-.9;
        combat.splash(pl.position.x+Math.sin(face)*d,pl.position.z+Math.cos(face)*d,1.5,6);shake=Math.max(shake,.12);}}
    if(pDead>3.6){pDead=-1;php=PHP;body.rotation.x=0;body.position.set(0,0,0);pDeath&&pDeath.undo(); // wake at the start of the area you fell in
      if(zone==='shrine'||zone==='grove')arriveIn(zone);else{const a=startPoint('plateau');pl.position.set(a.x,0,a.z);face=a.face;pKnock.set(0,0);enemies&&enemies.reset(false);}} // the slain stay dead
  }
  if(travelT>=0){
    const t0=travelT;travelT+=rdt;moving=running=false;jumpReq=slashReq=skillReq=false;
    if(t0<TRAVEL.swap&&travelT>=TRAVEL.swap){arriveIn(travelTo,travelAt||undefined);showArea(AREAS[travelTo]);}
    const k=travelT<TRAVEL.swap?smooth(travelT/TRAVEL.swap):1-smooth((travelT-TRAVEL.swap-.2)/.7);
    if(wipeEl){wipeEl.style.setProperty('--r',(k*100).toFixed(1)+'%');wipeEl.style.opacity=k>.002?1:0;}
    if(travelT>TRAVEL.swap+.9)travelT=-1;
  }
  if(rollT>=0){moving=running=false;jumpReq=slashReq=false;skillReq=null;}
  if(pKnock.lengthSq()>1e-4){step(pKnock.x*dt,pKnock.y*dt);pKnock.multiplyScalar(Math.exp(-8*dt));}
  if(phpEl){phpEl.firstChild.style.width=(php/PHP*100)+'%';phpEl.classList.toggle('low',php<30);}
  if(hurtEl)hurtEl.style.opacity=Math.max(hurtFlash*.9,pDead<0&&php<30?.35+.1*Math.sin(t*5):0);
  if(deadEl)deadEl.style.opacity=pDead>=0?Math.min(1,Math.max(0,(pDead-.6)/.8))*(pDead>3?Math.max(0,(3.6-pDead)/.6):1):0;
  // Space jumps from any state: running -> Running_Jump, walking -> quick hop (middle of
  // Jump), standing -> full Jump. Take-off speed comes from what you were doing (0 standing,
  // walk or run speed moving); in the air you can steer but not speed up.
  if(jumpReq&&jumpT<0&&slashT<0&&skillT<0&&jact&&sact){
    jump=running?JUMPS.run:moving?JUMPS.walk:JUMPS.stand;
    jumpT=0;jumpSp=moving?(running?7.5:3.6)*Math.min(1,len):0;
    jumpVel.set(Math.sin(face)*jumpSp,Math.cos(face)*jumpSp);
    if(moving)jumpVel.set(mx/len*jumpSp,mz/len*jumpSp);
  }
  jumpReq=false;
  // Left click slashes (not mid-jump); clicking again once the cut is under way queues the
  // next swing of the 3-hit combo. While slashing you can shuffle, slowly, but not run or jump.
  if(charCfg?.weapon==='shuriken'){ // no sword: a click throws; skill 1 = Shuriken Tornado, no skill 2
    if(slashReq&&skillT<0&&sealT<0)throwReq=true;slashReq=false;skillReq=skillReq==='thrust'?'tornado':skillReq==='spike'?'clone':null;}
  if(slashReq&&jumpT<0&&skillT<0&&katana&&pDead<0){
    if(slashT<0)startSwing(0,false);
    else if(slashT>SWINGS[slashIdx].t.wind*.5)slashNext=true;
  }
  slashReq=false;
  if(slashT>=0&&jumpT<0){running=false;}
  // Skill 1: rooted in place for the whole clip; 4 s cooldown.
  for(const k in SKILLS){const S=SKILLS[k];S.cdLeft=Math.max(0,S.cdLeft-dt);
    if(S.el){S.el.style.setProperty('--cd',S.cdLeft/S.cd);S.el.classList.toggle('ready',S.cdLeft<=0);}}
  if(skillReq&&jumpT<0&&slashT<0&&skillT<0){
    const S=SKILLS[skillReq];
    if(S.cdLeft<=0&&S.instant){if(sealT<0&&rollT<0){S.cdLeft=S.cd;S.start();}} // no clip, no skillT
    else if(S.cdLeft<=0&&S.action){skill=S;skillT=0;S.cdLeft=S.cd;S.start();}
  }
  skillReq=null;
  // Shuriken (the Shinobi's click): also on the move or in the air; standing still he turns to
  // face the target first; a click mid-throw queues the next.
  moving0=moving;
  if(throwReq&&pDead<0&&uArm){if(throwT<0)startThrow();else if(throwT>THROW.rel*.5)throwNext=true;}
  throwReq=false;
  if(skillT>=0){moving=running=false;}
  if(jumpT>=0){
    if(moving&&jumpSp>0){ // air control: turn the velocity toward the input, same speed
      const k=Math.min(1,dt*4);jumpVel.x+=(mx/len*jumpSp-jumpVel.x)*k;jumpVel.y+=(mz/len*jumpSp-jumpVel.y)*k;
      if(!shiftLock){const target=Math.atan2(jumpVel.x,jumpVel.y);let df=target-face;df=Math.atan2(Math.sin(df),Math.cos(df));face+=df*Math.min(1,dt*6);}
    }
    {const ct=jumpClipT();if(ct>=jump.air[0]&&ct<=jump.air[1])step(jumpVel.x*dt,jumpVel.y*dt);}
    moving=jumpSp>0;running=jumpSp>5; // what to blend back into when landing
  }
  else if(moving){
    const sp=(running?7.5:3.6)*Math.min(1,len)*(slashT>=0?.35:1);
    step(mx/len*sp*dt,mz/len*sp*dt);
    if(!shiftLock){walkDir=1;const target=Math.atan2(mx,mz);let df=target-face;df=Math.atan2(Math.sin(df),Math.cos(df));face+=df*Math.min(1,dt*10);}
  }
  // Shift lock: face the camera's look direction. Moving sideways turns the body up to ~40°
  // toward the step; moving backwards faces forward and plays the stride in reverse.
  if(shiftLock&&skillT<0&&pDead<0){
    const fwd=yaw+Math.PI;let target=fwd;walkDir=1;
    if(moving&&jumpT<0){
      let rel=wrapA(Math.atan2(mx,mz)-fwd);
      if(Math.abs(rel)>Math.PI/2+.2){rel=wrapA(rel-Math.PI);walkDir=-1;}
      target=fwd+Math.max(-.7,Math.min(.7,rel));
    }
    face+=wrapA(target-face)*Math.min(1,dt*14);
  }else if(!shiftLock)walkDir=1;
  slK+=((shiftLock?1:0)-slK)*Math.min(1,rdt*8);
  if(xhairEl)xhairEl.style.opacity=slK;
  pl.position.y+=(groundH(pl.position.x,pl.position.z)-pl.position.y)*Math.min(1,dt*14);
  body.rotation.y=face;
  if(rollT>=0&&pDead<0)updateRoll(dt);
  animate(moving,dt,running);
  // only the current area's foes act (the others wait at their posts, far off in the mist)
  {const foes=zone==='shrine'?shrineFoes:zone==='grove'?groveFoes:enemies;if(foes)foes.update(dt);}
  if(clones){clones.record(t);clones.update(dt,face);} // Ninja Clone: his final pose this frame -> history
  if(online)online.update(rdt); // our final pose out, the other players in
  // walking through a gate's portal: island gate B -> shrine, shrine arrival torii -> island
  if(travelT<0&&pDead<0){const p=pl.position;
    if(zone==='plateau'&&!gateSealed&&pz0>GATE_B.z&&p.z<=GATE_B.z&&Math.abs(p.x)<GATE_B.half)travel('shrine');
    else if(zone==='shrine'&&pz0<shrine.gate.z&&p.z>=shrine.gate.z&&Math.abs(p.x)<shrine.gate.half)travel('plateau');
    else if(zone==='shrine'&&!backSealed&&pz0>shrine.back.z&&p.z<=shrine.back.z&&Math.abs(p.x-shrine.back.x)<shrine.back.half)travel('grove');
    else if(zone==='grove'&&pz0<grove.gate.z&&p.z>=grove.gate.z&&Math.abs(p.x)<grove.gate.half)travel('shrine','shrine-back');}
  // the Shrine Guardian's health bar while it fights; a quiet moment when it falls
  {const foes=zone==='shrine'?shrineFoes:zone==='grove'?groveFoes:null,B=foes&&foes.list.find(e=>e.name),on=!!B&&B.alive()&&B.state!=='idle';
    if(bossEl){bossEl.style.opacity=on?1:0;if(B){bossEl.lastElementChild.firstElementChild.style.width=(B.hp/B.max*100)+'%';
      const ttl=B.F.title||'鬼 &nbsp;ONI OF THE LAST GATE';if(bossEl.dataset.t!==ttl){bossEl.dataset.t=ttl;bossEl.firstChild.textContent=ttl.replace('&nbsp;','\u00a0');}}}
    if(B){const al=B.alive();if(bossWas===B.name&&!al)showArea(B.F.fall||'<small>静寂</small>The Oni returns to ink');bossWas=al?B.name:false;}}
  const p=pl.position,cp=Math.cos(pitch);
  // shift lock shifts camera and aim point over the right shoulder (camera right = cos,-sin)
  const sox=Math.cos(yaw)*.85*slK,soz=-Math.sin(yaw)*.85*slK;
  cam.position.set(p.x+sox+Math.sin(yaw)*cp*dist,Math.max(p.y+.7,p.y+Math.sin(pitch)*dist+1),p.z+soz+Math.cos(yaw)*cp*dist);
  cam.lookAt(p.x+sox,p.y+1.6,p.z+soz);
  if(shake>0){shake=Math.max(0,shake-rdt*.6);cam.position.x+=(Math.random()-.5)*shake;cam.position.y+=(Math.random()-.5)*shake;}
  combat.update(dt);shuriken.update(dt);
  sky.position.copy(cam.position);realSky.position.copy(cam.position);realSky.userData.mat.uniforms.t.value=t;wind.value=t;
  sun.position.copy(p).addScaledVector(SUN_DIR,45);sun.target.position.copy(p);
  wt.offset.y-=dt*.9;
  gatePortal.userData.mat.uniforms.t.value=t;if(zone==='shrine')shrine.update(dt);if(zone==='grove')grove.update(dt);
  bossFx.update(dt);
  // the ink seal on gate B: holds while plateau shades live, burns away when the last falls
  {const left=enemies?enemies.list.filter(e=>e.state!=='dead').length:1;
    if(gateSealed&&enemies&&left===0){gateSealed=false;showArea('<small>封印解除</small>The ink seal breaks');shake=Math.max(shake,.2);}
    if(!gateSealed&&sealCut<1){sealCut=Math.min(1,sealCut+rdt/1.8);if(sealCut>=1)gateSeal.visible=false;}
    gateSeal.userData.mat.uniforms.t.value=t;gateSeal.userData.mat.uniforms.cut.value=sealCut;
    gatePortal.visible=!gateSealed||sealCut>0; // the swirl shows through as the seal burns
    const near=zone==='plateau'&&gateSealed&&Math.hypot(p.x,p.z-GATE_B.z)<7;
    if(hintEl){hintEl.style.opacity=near?1:0;if(near)hintEl.innerHTML='封 &nbsp;The last gate is sealed with ink<br><small>Defeat the shades on the plateau &mdash; '+left+' left</small>';}}
  // the shrine hall's doorway (the way to the grove): sealed while the Oni lives, burns open when it falls (for good)
  {const B=shrineFoes&&shrineFoes.list.find(e=>e.name),bossDead=!!B&&B.state==='dead';
    if(backSealed&&bossDead){backSealed=false;if(zone==='shrine')setTimeout(()=>showArea('<small>封印解除</small>The shrine hall opens'),3600);}
    if(!backSealed&&backCut<1){backCut=Math.min(1,backCut+rdt/1.8);if(backCut>=1)backSeal.visible=false;}
    backSeal.userData.mat.uniforms.t.value=t;backSeal.userData.mat.uniforms.cut.value=backCut;
    backPortal.visible=!backSealed||backCut>0;backPortal.userData.mat.uniforms.t.value=t;
    const nearB=zone==='shrine'&&backSealed&&Math.hypot(p.x-shrine.back.x,p.z-shrine.back.z)<6;
    if(nearB&&hintEl){hintEl.style.opacity=1;hintEl.innerHTML='封 &nbsp;The shrine hall is sealed with ink<br><small>Defeat the Oni of the Last Gate</small>';}
    // the grove cleared: a quiet card once its last shade falls
    if(groveFoes&&!groveDone&&zone==='grove'&&groveFoes.list.every(e=>e.state==='dead')){groveDone=true;setTimeout(()=>showArea('<small>静寂</small>The grove falls silent'),2500);}}
  for(const m of mist){const u=m.userData;u.a+=u.sp*dt;m.position.x=Math.cos(u.a)*u.d;m.position.z=u.cz+Math.sin(u.a)*u.d;}

  if(!shown&&Math.hypot(p.x,p.z+52)<4.5){shown=true;document.getElementById('msg').style.opacity=1;}
  render();requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
