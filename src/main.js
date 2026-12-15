import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useJsonModels } from './jsonmodels.js';
import { createCombat } from './combat.js';
import { createEnemies, setPostureMul, setSlowField } from './enemies.js';
import { makeInkTexture, inkify, inkGrade, inkUniforms, paperPass } from './inkstyle.js';
import { createInkSpikes } from './inkspike.js';
import { createBossFx, setTelegraphPattern } from './bossfx.js';
import { SET, onSettings, buildSettings } from './settings.js';
import { createCutscene, introOf, awakeOf, killShots } from './cutscene.js';
import { createDeath, DEATH_LAND } from './death.js';
import { createArchers, bowGeometry } from './archers.js';
import { createRoll, ROLL } from './roll.js';
import { createClones, CLONE } from './clones.js';
import { createOnline, DUEL } from './online.js';
import { createCoop } from './coop.js';
import { createRooms } from './rooms.js';
import { createShrine, makePortal, makeSeal, SHRINE } from './shrine.js';
import { createGrove, GROVE } from './grove.js';
import { createTakidera, TAKI } from './takidera.js';
import { createRaiden, RAIDEN } from './raiden.js';
import { createLake, LAKE } from './hyoketsu.js';
import { createYomi, YOMI } from './yomi.js';
import { createShuriken } from './shuriken.js';
import { createInkTornado } from './inktornado.js';
import { createKawarimi } from './kawarimi.js';
import { dressShinobi } from './shinobi.js';
import { dressWanderer } from './wanderer.js';
import { patchColorPipeline, prepMaterials, realify, standardFrom, makeSky, envFrom, SKY, SKY_NIGHT, cardMaterial, scatterCards, wind, charMaterial, charify } from './realism.js';
import { createScrolls, SCROLLS, SCROLL_FX } from './scrolls.js';
import { sfx } from './audio.js';
import { createKitsune, KI_PER, FOX_SPOTS } from './kitsune.js';
import { createMonks, MONK, MONK_SPOTS, BEAD_DMG } from './monk.js';
import { createHitodama, HITO } from './hitodama.js';
import { createEmaki, PAGES } from './emaki.js';
import { createTenarai, tenaraiDone, resetTenarai, TUT } from './tenarai.js';
import { createYumi, GRAV as GRAV_ARROW } from './yumi.js';
import { createOnmyoji, CRANE, KEKKAI } from './onmyoji.js';
import { createKageNui } from './kagenui.js';
import { DRESS, samuraiGear, rasetsuClub, clothFrame } from './onmyojidress.js';
import { CLUB, createRasetsu } from './rasetsu.js';
import { RINNE, CURSES, NUM, diff, cursed, beginCycle } from './rinne.js';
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
ren.setPixelRatio(Math.min(devicePixelRatio,TOUCH?1:2)); // (画質 applyGfx sets it again from the settings)
ren.shadowMap.enabled=true;ren.shadowMap.type=THREE.PCFSoftShadowMap;
ren.outputEncoding=THREE.sRGBEncoding;ren.toneMapping=THREE.ACESFilmicToneMapping;ren.toneMappingExposure=1.0;
document.body.prepend(ren.domElement);
document.getElementById('noload')?.remove(); // the "open it from the server" notice

// Sky: parchment that darkens to a dusty wash overhead, a red sun with a brushed smear
const sky=new THREE.Mesh(new THREE.SphereGeometry(450,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
uniforms:{sun:{value:new THREE.Vector3(.55,.22,-.8).normalize()},nt:{value:0},ec:{value:0},moon:{value:new THREE.Vector3()}},
vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
fragmentShader:`varying vec3 d;uniform vec3 sun,moon;uniform float nt,ec;
void main(){float h=clamp(d.y*1.5+.08,0.,1.);vec3 c=mix(vec3(.87,.83,.75),vec3(.62,.55,.48),pow(h,.8));
  vec3 sx=normalize(cross(sun,vec3(0.,1.,0.))),sy=cross(sx,sun);vec2 q=vec2(dot(d,sx),dot(d,sy));
  float br=.5+.5*sin(q.y*140.+sin(q.x*35.)*3.);                     // dry-brush bristle lines
  float sm=smoothstep(.22,.04,length(q*vec2(.55,1.5)))*(.55+.45*br);   // smear
  c=mix(c,vec3(.74,.27,.18),sm*.75);
  float s=dot(d,sun);c=mix(c,vec3(.72,.14,.1),smoothstep(.9935,.9945,s));
  // night (Taki-dera): an indigo-grey wash; the moon is left as bare paper inside a pale ink ring
  if(nt>0.){vec3 n=mix(vec3(.6,.61,.66),vec3(.36,.38,.45),pow(h,.8));
    vec3 mx=normalize(cross(moon,vec3(0.,1.,0.))),my=cross(mx,moon);vec2 m=vec2(dot(d,mx),dot(d,my));float r=length(m);
    float bb=.5+.5*sin(m.y*160.+sin(m.x*40.)*3.);
    float fr=step(0.,dot(d,moon)); // the moon side only (the projection also hits the opposite point)
    n=mix(n,vec3(.3,.31,.37),fr*smoothstep(.2,.09,r)*smoothstep(.065,.085,r)*(.35+.3*bb)); // the wash pooled round it
    n=mix(n,vec3(.95,.92,.85),fr*smoothstep(.074,.07,r));                             // bare paper
    n=mix(n,vec3(.25,.25,.3),fr*smoothstep(.006,0.,abs(r-.075))*.6);                 // its thin brushed edge
    n=mix(n,vec3(.1,.09,.12),fr*smoothstep(.074,.07,r)*ec);                            // eaten (phase 2): solid ink ...
    n=mix(n,vec3(.45,.32,.62),fr*smoothstep(.012,0.,abs(r-.078))*ec);                 // ... ringed in purple
    c=mix(c,n,nt);}
  gl_FragColor=vec4(c,1.);}`}));
scene.add(sky);sky.visible=false; // the INK look's sky
// the REAL look's sky: hazy, a low morning sun (same direction as the sun light), clouds
const SUN_DIR=new THREE.Vector3(.5,.42,-.76).normalize();
const realSky=makeSky(SUN_DIR);scene.add(realSky);
scene.environment=envFrom(ren,SUN_DIR); // image-based light for the PBR materials
// Night (Taki-dera): the moon takes the sun's place, over the temple hall (-z), high enough to
// clear the hall roof from the stage. The light and its shadows follow `lightDir`.
const MOON_DIR=new THREE.Vector3(.08,.44,-.89).normalize();
let lightDir=SUN_DIR,night=false,nightEnv=null,storm=false,stormEnv=null;
let snow=false,snowEnv=null,whiteout=0; // the Frozen Lake (setSnow); whiteout = the Crystal Beast's phase 2, 0..1
// Raiden-dake's storm: slate clouds, a dim veiled sun (realSky palette)
const SKY_STORM={horizon:new THREE.Color(0x4c525c),zenith:new THREE.Color(0x272b34),sun:new THREE.Color(0x8d929c)};
// the Frozen Lake: a pale overcast winter sky
const SKY_SNOW={horizon:new THREE.Color(0xc9d3de),zenith:new THREE.Color(0x8fa2b8),sun:new THREE.Color(0xf4f6fa)};
sky.material.uniforms.moon.value.copy(MOON_DIR);

// Lights (linear colours: the pipeline lights in linear space)
const lin=h=>new THREE.Color(h).convertSRGBToLinear();
const hemi=new THREE.HemisphereLight(lin(0xc9d6e6),lin(0x4a4438),.9);scene.add(hemi);
const sun=new THREE.DirectionalLight(lin(0xffe6c4),2.5);
sun.castShadow=true;sun.shadow.mapSize.set(TOUCH?1024:2048,TOUCH?1024:2048);sun.shadow.bias=-.0006;sun.shadow.normalBias=.06;
Object.assign(sun.shadow.camera,{left:-26,right:26,top:26,bottom:-26,near:1,far:110});
scene.add(sun,sun.target);
// switch between the two looks (P); `ink` = the sumi-e look. Each look has a day and a night
// mood (`night`, set per area in arriveIn: Taki-dera is night); applyLook() sets both.
const MOOD={
  day:  {real:{fog:FOG_REAL.getHex(),dens:.0068,exp:1,  hemi:[0xc9d6e6,0x4a4438,.9], sun:[0xffe6c4,2.5], sea:FOG_REAL.getHex(),mist:0xffffff},
         ink: {fog:FOG_INK.getHex(),dens:.009, hemi:[0xc9d6e6,0x4a4438,.95],sun:[0xffe6c4,1.6], sea:0xd6cebd,mist:0xffffff,paper:0xffffff}},
  // night brightened (user: "too dark"): more exposure, a brighter moon + sky fill, thinner bluer fog
  night:{real:{fog:0x2c3650,dens:.0082,exp:1.2,hemi:[0x6474a0,0x2e2822,1.35],sun:[0xc8d4f0,2.1], sea:0x222b3e,mist:0x56627e},
         ink: {fog:0xa2a6b2,dens:.009, hemi:[0xc4cbda,0x55555f,.95],sun:[0xdfe5f0,1.35],sea:0x8e929e,mist:0xb4b8c4,paper:0xcdd0d8}},
  // Raiden-dake: a storm by day (thick slate fog, flat cold light; lightning flashes add to hemi, see skyFlash)
  storm:{real:{fog:0x505762,dens:.0115,exp:1.15,hemi:[0x8a96aa,0x3a3a40,1.25],sun:[0xb8c0d0,1.1],sea:0x3e444e,mist:0x6c7380},
         ink: {fog:0xb0b2b8,dens:.011, hemi:[0xc4c8d2,0x55555f,1],  sun:[0xd8dce4,1],  sea:0x9a9ca4,mist:0xa8acb4,paper:0xd4d5d9}},
  // the Frozen Lake: bright, cold, a low winter sun through cloud; thick pale haze (more in the whiteout)
  snow: {real:{fog:0xc3cdd8,dens:.0105,exp:1.05,hemi:[0xdbe6f3,0x7d8898,1.25],sun:[0xeef2fb,1.7], sea:0x8f9cab,mist:0xe8eef6},
         ink: {fog:0xd6d8dc,dens:.011, hemi:[0xd4d8e0,0x6a6c74,1],  sun:[0xe8ebf0,1.2],  sea:0xb4b8c0,mist:0xe4e6ea,paper:0xe6e8ec}},
};
let inkLook=false;
function setLook(ink){inkLook=ink;applyLook(true);}
function applyLook(recompile){
  const ink=inkLook,M=MOOD[storm?'storm':snow?'snow':night?'night':'day'][ink?'ink':'real'];curMood=M;
  sky.visible=ink;realSky.visible=!ink;
  sky.material.uniforms.nt.value=night?1:0;
  const U=realSky.userData.mat.uniforms,P=night?SKY_NIGHT:storm?SKY_STORM:snow?SKY_SNOW:SKY;
  U.nt.value=night?1:0;U.sun.value=night?MOON_DIR:SUN_DIR;U.hz.value=P.horizon;U.zn.value=P.zenith;U.sc.value=P.sun;
  lightDir=night?MOON_DIR:SUN_DIR;
  scene.fog.color.set(M.fog);scene.fog.density=M.dens;
  ren.toneMapping=ink?THREE.NoToneMapping:THREE.ACESFilmicToneMapping;ren.toneMappingExposure=ink?1:M.exp;
  hemi.color.copy(lin(M.hemi[0]));hemi.groundColor.copy(lin(M.hemi[1]));hemi.intensity=M.hemi[2];
  sun.color.copy(lin(M.sun[0]));sun.intensity=M.sun[1];
  if(night&&!ink&&!nightEnv)nightEnv=envFrom(ren,MOON_DIR,{pal:SKY_NIGHT,ground:0x1c1c26,ball:[1.3,1.38,1.6]}); // brighter fill (night was too dark)
  if(storm&&!ink&&!stormEnv)stormEnv=envFrom(ren,SUN_DIR,{pal:SKY_STORM,ground:0x2a2b30,ball:[.7,.72,.78]});
  if(snow&&!ink&&!snowEnv)snowEnv=envFrom(ren,SUN_DIR,{pal:SKY_SNOW,ground:0xb8c2cc,ball:[1.1,1.12,1.16]});
  scene.environment=ink?null:night?nightEnv:storm?stormEnv:snow?snowEnv:realEnv;
  sea.material.color.set(M.sea);
  for(const s of mist)s.material.color.set(M.mist); // (only called after init: mist + paper exist)
  paper.setTint(M.paper||0xffffff);
  if(recompile)scene.traverse(o=>{const m=o.material;if(m)(Array.isArray(m)?m:[m]).forEach(x=>x.needsUpdate=true);}); // tone mapping is compiled in
  applyEclipse(); // (keeps phase 2's darker night when P is pressed mid-fight)
}
// The eclipse (Kage-Shogun phase 2, 0..1): the moon is eaten, the night darkens, the lanterns dim.
let eclipse=0;
function applyEclipse(){
  realSky.userData.mat.uniforms.ec.value=eclipse;sky.material.uniforms.ec.value=eclipse;taki.dim(eclipse);
  if(!night)return;const M=MOOD.night[inkLook?'ink':'real'];
  scene.fog.density=M.dens+.005*eclipse;if(!inkLook)ren.toneMappingExposure=M.exp-.3*eclipse;
  paper.setTint(new THREE.Color(M.paper||0xffffff).lerp(new THREE.Color(0x9a9ca6),inkLook?eclipse:0).getHex());
}
function setNight(n){if(n===night)return;night=n;applyLook(false);if(!n&&eclipse){eclipse=0;applyEclipse();}}
function setStorm(s){if(s===storm)return;storm=s;applyLook(false);rain.visible=s;}
function setSnow(s){if(s===snow)return;snow=s;if(!s)whiteout=0;applyLook(false);snowPts.visible=s;}
// 黄泉: the world there is only half painted, so the sumi-e look is forced on (and given back on leaving)
function setYomi(on){if(on){if(!inkLook){yomiForced=true;inkUniforms.uInkOn.value=1;setLook(true);}}else if(yomiForced){yomiForced=false;inkUniforms.uInkOn.value=0;setLook(false);}}
let curMood=null,flashK=0;
// lightning: the sky and the ambient light flare (k 0..1), decaying in frame(); a double flicker for the far ones
function skyFlash(k){flashK=Math.max(flashK,k*SET.flash);} // 設定: flashes scale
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
let backSealed=true,backCut=0,groveFoes=null,groveDone=false;let shrineDone=false;
// Taki-dera (src/takidera.js), the fourth area: through the moon gate at the back of the grove's
// clearing, sealed (red 月) until the Turtle Warrior falls (moonSealed / moonCut).
const taki=createTakidera({inkify,inkTex,real:REALM,lite:TOUCH});
taki.zone.visible=false;scene.add(taki.zone);noInk.push(...taki.noInk);solids.push(...taki.solids);
areaCards(taki.zone,{ok:(x,z)=>taki.ok(x,z)||taki.stream(x,z)},[['tk_moss','grasscard',{mode:'ground',density:1.8,size:.6,max:6000,seed:7}]]);
const moonPortal=makePortal(2*grove.moon.r,2*grove.moon.r);moonPortal.position.set(grove.moon.x,grove.moon.y,grove.moon.z-.05);grove.zone.add(moonPortal);noInk.push(moonPortal);
const moonSeal=makeSeal(2*grove.moon.r+.1,2*grove.moon.r+.1,'月');moonSeal.position.set(grove.moon.x,grove.moon.y,grove.moon.z);grove.zone.add(moonSeal);noInk.push(moonSeal);
let moonSealed=true,moonCut=0,takiFoes=null,takiDone=false;
// Raiden-dake (src/raiden.js), the fifth area: through the centre door of Taki-dera's main hall, sealed
// (雷) until the Kage-Shogun falls (raiSealed / raiCut). A storm: MOOD.storm, rain, lightning flashes.
const raiden=createRaiden({inkify,inkTex,real:REALM,lite:TOUCH});
raiden.zone.visible=false;scene.add(raiden.zone);noInk.push(...raiden.noInk);solids.push(...raiden.solids);
areaCards(raiden.zone,{ok:(x,z)=>raiden.ok(x,z)},[['rd_moss','grasscard',{mode:'ground',density:1.2,size:.5,max:3000,seed:11}]]);
const hallPortal=makePortal(2.1,2.6);hallPortal.position.set(taki.hall.x,taki.hall.y+1.3,taki.hall.z-.05);taki.zone.add(hallPortal);noInk.push(hallPortal);
const hallSeal=makeSeal(2.3,2.8,'雷');hallSeal.position.set(taki.hall.x,taki.hall.y+1.4,taki.hall.z+.06);taki.zone.add(hallSeal);noInk.push(hallSeal);
let raiSealed=true,raiCut=0,raiFoes=null,raiDone=false;
// 氷結湖 the Frozen Lake (src/hyoketsu.js), the sixth area: through the frost gate on Raiden-dake's west rim,
// sealed (氷) until Raijin falls (lakeSealed / lakeCut). Snow: MOOD.snow, falling flakes; the Crystal Beast's phase 2 = whiteout.
const lake=createLake({inkify,inkTex,real:REALM,lite:TOUCH});
lake.zone.visible=false;scene.add(lake.zone);noInk.push(...lake.noInk);solids.push(...lake.solids);
const frostPortal=makePortal(2.3,3);frostPortal.position.set(raiden.frost.x-.05,raiden.frost.y+1.5,raiden.frost.z);frostPortal.rotation.y=Math.PI/2;raiden.zone.add(frostPortal);noInk.push(frostPortal);
const frostSeal=makeSeal(2.5,3.1,'氷');frostSeal.position.set(raiden.frost.x+.06,raiden.frost.y+1.6,raiden.frost.z);frostSeal.rotation.y=Math.PI/2;raiden.zone.add(frostSeal);noInk.push(frostSeal);
let lakeSealed=true,lakeCut=0,lakeFoes=null,lakeDone=false;
// 黄泉 YOMI (yomi.js), the last area: through the Frozen Lake's half-sunken torii, sealed (冥) until the Crystal Beast falls.
// The sumi-e look is forced there (setYomi). Kagebōshi, your shadow, is its boss; its fall opens the ending scroll.
const yomi=createYomi({inkify,inkTex,real:REALM});
yomi.zone.visible=false;scene.add(yomi.zone);noInk.push(...yomi.noInk);solids.push(...yomi.solids);
const yomiPortal=makePortal(3.4,2.1);yomiPortal.position.set(lake.sunk.x,lake.sunk.y+1.05,lake.sunk.z);lake.zone.add(yomiPortal);noInk.push(yomiPortal);
const yomiSeal=makeSeal(3.7,2.3,'冥');yomiSeal.position.set(lake.sunk.x,lake.sunk.y+1.15,lake.sunk.z+.08);lake.zone.add(yomiSeal);noInk.push(yomiSeal);
let yomiSealed=true,yomiCut=0,yomiFoes=null,yomiDone=false,yomiForced=false;let hyakFoes=null; // 百鬼夜行 pool (HYAKKI)
// the Kage-Shogun's body (Taki-dera's boss, static glb skinned in kage.js) loads on demand: loadTaki() from
// arriveIn (grove or takidera), once; takiFoes stays null until it's in (every use checks)
let makeTakiFoes=null,takiLoad=null;
// 手習い lessons (tenarai.js): practice shades = their own createEnemies set, made on demand
let tutFoes=null,makeTutFoes=null;
const TUT_SPAWNS=[{x:TUT.x,z:TUT.z,kind:{tutor:true,hp:300,aggro:0,leash:14,posture:50,atk:{rate:.7,dmg:[2,3]}}},
  ...TUT.kata.map(p=>({x:p.x,z:p.z,kind:{kata:true,hp:50,aggro:0,leash:14,atk:{rate:.8,dmg:[2,3]}}}))];
const tut=createTenarai({scene,noInk,groundH:(x,z)=>groundH(x,z),touch:TOUCH,el:document.getElementById('tenarai'),
  onLesson(i){if(i===1){if(tutFoes)tutFoes.reset(true);else if(makeTutFoes)makeTutFoes();}
    if(i===4)ki=Math.max(ki,kiNeed());}, // a full gauge for the 奥義 lesson
  onFinish(){if(tutFoes)setTimeout(()=>{if(tutFoes&&!tut.active)tutFoes.dismiss();},1500);}});
addEventListener('mg-tenarai',()=>{resetTenarai();if(tut.active)return; // 設定: replay the lessons
  tutWant=true;if(zone!=='plateau')showArea('<small>手習い</small>The lessons begin on the plateau');});
addEventListener('keydown',e=>{if(e.code==='KeyN'&&!e.repeat&&tut.active&&!isPaused()&&!(e.target&&e.target.tagName==='INPUT'))tut.next();});
function loadTaki(){if(takiLoad||!makeTakiFoes)return takiLoad;
  takiLoad=new GLTFLoader().loadAsync('models/ShinobiSamurai.glb').catch(e=>{console.warn('ShinobiSamurai.glb',e);return null;})
    .then(g=>{makeTakiFoes(g);if(zone==='takidera')takiFoes.reset(false);return takiFoes;});
  return takiLoad;}
// the temple bell: E (touch: #tBell) near it rings it and wakes every shade; slay them all within BELL_T s for a card
const BELL_T=40;let bellReq=false,bellLeft=0,bellDone=false;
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
  backdrop.forEach(o=>{shrine.addBackdrop(o);grove.addBackdrop(o);taki.addBackdrop(o);raiden.addBackdrop(o);lake.addBackdrop(o);yomi.addBackdrop(o);}); // the same far ridges + spires behind the shrine
  scene.add(g.scene);
},undefined,e=>console.error('Failed to load scene.glb:',e));

// Mist sprites
const mc=document.createElement('canvas');mc.width=mc.height=128;const mx=mc.getContext('2d');
const gr=mx.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(255,255,255,.8)');gr.addColorStop(1,'rgba(255,255,255,0)');
mx.fillStyle=gr;mx.fillRect(0,0,128,128);const mt=new THREE.CanvasTexture(mc);
const mist=[];
for(let i=0;i<140;i++){
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:mt,transparent:true,opacity:r(.3,.55),depthWrite:false}));
  // Mist stays off the walkable plateau/island (a sprite around the camera veils the
  // whole frame): rings hugging the cliffs + a lower sea layer, slowly orbiting; the 4th-6th
  // rings circle the shrine's, the grove's and Taki-dera's rocks.
  const k=i%7,c=k===0?{z:0,d:r(31,50),y:r(-2.5,1)}:k===1?{z:-50,d:r(18,34),y:r(3,7)}:k===2?{z:-25,d:r(10,75),y:r(-12,-3)}
    :k===3?{z:SHRINE.Z-6,d:r(32,50),y:r(SHRINE.Y-8,SHRINE.Y-1)}:k===4?{z:GROVE.Z-6,d:r(30,48),y:r(GROVE.Y-8,GROVE.Y-1)}
    :k===5?{z:TAKI.Z+2,d:r(40,56),y:r(TAKI.Y-9,TAKI.Y-1.5)}:{z:RAIDEN.Z+8,d:r(46,62),y:r(RAIDEN.Y-10,RAIDEN.Y+2)}; // 7th: storm cloud round Raiden-dake
  const a=r(0,6.28);
  Object.assign(s.userData,{cz:c.z,d:c.d,a,sp:r(.2,.7)/c.d});
  s.position.set(Math.cos(a)*c.d,c.y,c.z+Math.sin(a)*c.d);
  s.scale.set(r(18,34),r(5,9),1);scene.add(s);mist.push(s);
}
// Rain (Raiden-dake only, setStorm): streaks in a box that rides with the camera, slanted by the wind; noInk
const RAIN={n:TOUCH?500:1400,box:20,y0:-8,y1:16,v:26,len:.85,wx:3.2,wz:-1.4};
const rainD=new Float32Array(RAIN.n*3),rainP=new Float32Array(RAIN.n*6),rainG=new THREE.BufferGeometry();
for(let i=0;i<RAIN.n;i++){rainD[i*3]=r(-RAIN.box,RAIN.box);rainD[i*3+1]=r(RAIN.y0,RAIN.y1);rainD[i*3+2]=r(-RAIN.box,RAIN.box);}
rainG.setAttribute('position',new THREE.BufferAttribute(rainP,3));
const rain=new THREE.LineSegments(rainG,new THREE.LineBasicMaterial({color:0xb8c0cf,transparent:true,opacity:.3,depthWrite:false}));
rain.frustumCulled=false;rain.visible=false;scene.add(rain);noInk.push(rain);
let stormT=3,flashDbl=0;
function updateStorm(rdt){
  const k=RAIN.len/RAIN.v;
  for(let i=0;i<Math.min(RAIN.n,rainG.drawRange.count/2);i++){let y=rainD[i*3+1]-=RAIN.v*rdt;if(y<RAIN.y0){y=rainD[i*3+1]+=RAIN.y1-RAIN.y0;}
    const x=rainD[i*3]+RAIN.wx*(y-RAIN.y0)/RAIN.v,z=rainD[i*3+2]+RAIN.wz*(y-RAIN.y0)/RAIN.v,j=i*6;
    rainP[j]=x;rainP[j+1]=y;rainP[j+2]=z;rainP[j+3]=x+RAIN.wx*k;rainP[j+4]=y+RAIN.len;rainP[j+5]=z+RAIN.wz*k;}
  rainG.attributes.position.needsUpdate=true;rain.position.copy(cam.position);
  // far lightning now and then (a double flicker), and the flash itself: hemi, exposure, a paler haze
  if((stormT-=rdt)<=0){stormT=r(5,12);sfx.play('thunder',{far:true,vol:.7});skyFlash(r(.35,.7));flashDbl=r(.08,.16);}
  if(flashDbl>0&&(flashDbl-=rdt)<=0)skyFlash(r(.4,.6));
  flashK=Math.max(0,flashK-rdt*3.2);const M=curMood;if(!M)return;
  hemi.intensity=M.hemi[2]+(inkLook?1.2:3)*flashK;if(!inkLook)ren.toneMappingExposure=M.exp+.45*flashK;
  scene.fog.color.set(M.fog).lerp(_flashCol,flashK*.35);
}
const _flashCol=new THREE.Color(0xdfe6f5);
// Snow (the Frozen Lake only, setSnow): flakes drifting in a box that rides with the camera (Points, noInk).
// The whiteout (the Crystal Beast's phase 2) thickens the haze, whitens it and drives the flakes sideways.
const SNOW={n:TOUCH?600:1600,box:22,y0:-6,y1:14,v:1.6};
const snowD=new Float32Array(SNOW.n*4),snowP=new Float32Array(SNOW.n*3),snowG=new THREE.BufferGeometry();
for(let i=0;i<SNOW.n;i++){snowD[i*4]=r(-SNOW.box,SNOW.box);snowD[i*4+1]=r(SNOW.y0,SNOW.y1);snowD[i*4+2]=r(-SNOW.box,SNOW.box);snowD[i*4+3]=r(0,6.28);}
snowG.setAttribute('position',new THREE.BufferAttribute(snowP,3));
const flakeTex=(()=>{const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d'),gr=g.createRadialGradient(16,16,0,16,16,16);
  gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.45,'rgba(255,255,255,.7)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,32,32);return new THREE.CanvasTexture(c);})();
const snowPts=new THREE.Points(snowG,new THREE.PointsMaterial({map:flakeTex,color:0xffffff,size:.11,transparent:true,opacity:.9,depthWrite:false}));
snowPts.frustumCulled=false;snowPts.visible=false;scene.add(snowPts);noInk.push(snowPts);
let snowT=0;
function updateSnow(rdt){snowT+=rdt;const wx=.4+5.5*whiteout,wz=-.3-2*whiteout,v=SNOW.v*(1+1.4*whiteout),B=SNOW.box;
  for(let i=0,n=Math.min(SNOW.n,snowG.drawRange.count);i<n;i++){const j=i*4;let y=snowD[j+1]-=v*rdt;if(y<SNOW.y0)y=snowD[j+1]+=SNOW.y1-SNOW.y0;
    let x=snowD[j]+=(wx+Math.sin(snowT*.9+snowD[j+3])*.35)*rdt,z=snowD[j+2]+=(wz+Math.cos(snowT*.7+snowD[j+3])*.3)*rdt;
    if(x>B)x=snowD[j]-=2*B;else if(x<-B)x=snowD[j]+=2*B;if(z>B)z=snowD[j+2]-=2*B;else if(z<-B)z=snowD[j+2]+=2*B;
    snowP[i*3]=x;snowP[i*3+1]=y;snowP[i*3+2]=z;}
  snowG.attributes.position.needsUpdate=true;snowPts.position.copy(cam.position);snowPts.material.size=.11+.05*whiteout;
  const M=curMood;if(!M)return;scene.fog.density=M.dens+.022*whiteout;scene.fog.color.set(M.fog).lerp(_whiteCol,whiteout*.6);
  if(!inkLook)ren.toneMappingExposure=M.exp+.12*whiteout;}
const _whiteCol=new THREE.Color(0xf2f5f9);

// ---------------------------------------------------------------------------
// Player: Kachujin (Mixamo) with Walking + Fast_Run clips
// ---------------------------------------------------------------------------
const pl=new THREE.Group(),body=new THREE.Group();pl.add(body);scene.add(pl);pl.position.set(0,0,8);
body.rotation.order='YXZ'; // facing first, then the backward fall when defeated
let mixer,act,ract,iact,jact,sact,kact,pact,head,chest,charCfg=null,realIdle=false; // realIdle: the Mixamo Idle clip loaded (no procedural breathing)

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
  // (b.parent.name===b.name: a duplicate bone some FBX files hang under the real one, e.g. Erika
  // Archer has 4 skeletons, one per mesh; same world pose, but its "parent" is the bone itself)
  model.traverse(b=>{if(!b.isBone||b.parent.name===b.name||m[b.name])return;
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
  // His look = the skull-faced hooded ninja (Yumitori.glb, onmyojidress.js, after the user's picture): the user had the
  // Shinobi's and the archer's bodies swapped. Its head is modelled level: no `posture`.
  shinobi:{file:'models/Ch24.fbx',body:'models/Yumitori.glb',dress:'skull',hat:false,weapon:'shuriken',walk:'animations/Shinobi_Walking.fbx',twirl:'animations/Butterfly_Twirl.fbx',passive:{dodge:.3}},
  // 弓取り Yumitori (the archer): Ch24's skeleton and clips under the samurai archer of the user's
  // character sheet (SamuraiArcher.glb, onmyojidress.js), his own recurve bow and arrows (yumi.js), no sword
  archer:{file:'models/Ch24.fbx',body:'models/SamuraiArcher.glb',dress:'samurai',hat:false,weapon:'bow',walk:'animations/Shinobi_Walking.fbx',passive:{dodge:.25}},
  // 陰陽師 Onmyōji: the user's Mixamo "Space Pirate" body (Onmyoji.fbx = her mesh + Standing 1H Magic Attack, her cast),
  // paper talismans (onmyoji.js), no sword; Kachujin's walk/run retargeted, her own clip not
  onmyoji:{file:'models/Onmyoji.fbx',body:'models/OnmyojiRobe.glb',hat:false,dress:'onmyoji',stand:true,weapon:'ofuda',passive:{dodge:.2}},
  // 羅刹 Rasetsu: a giant in a red oni mask (Rasetsu.glb over Ch24's skeleton) with an iron club, which takes the katana's
  // place in every carry / swing / guard (rasetsu.js CLUB). tall: metres (others 1.85); hp, speed: factors
  rasetsu:{file:'models/Ch24.fbx',body:'models/Rasetsu.glb',dress:'rasetsu',hat:false,weapon:'club',tall:2.04,hp:1.3,speed:.9,walk:'animations/Shinobi_Walking.fbx',passive:{iron:.35}},
};
// Scale a loaded character to ~1.85 m and stand it on the ground.
function fitHeight(obj,h=1.85){
  obj.updateMatrixWorld(true);
  let bx=new THREE.Box3().setFromObject(obj);obj.scale.multiplyScalar(h/(bx.max.y-bx.min.y));obj.updateMatrixWorld(true);
  bx=new THREE.Box3().setFromObject(obj);obj.position.y-=bx.min.y;obj.updateMatrixWorld(true);
}
const blankMgr=new THREE.LoadingManager();blankMgr.setURLModifier(u=>/\.(png|jpe?g|tga|tif)$/i.test(u.split('?')[0])?'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAACAkQBADs=':u); // FBX textures -> 1 px
async function loadPlayer(who='wanderer'){
  const C=CHARS[who]||CHARS.wanderer;charCfg=C;
  if(C.weapon==='shuriken'){
    // button 1 becomes the Shuriken Tornado, button 2 the Ninja Clone
    const b1=document.getElementById('sk1');SKILLS.thrust.el=null;SKILLS.tornado.el=b1;
    if(b1){b1.title='Shuriken Tornado (1)';b1.innerHTML='旋<b>1</b><small>Shuriken Tornado</small>';}
    const b2=document.getElementById('sk2');SKILLS.spike.el=null;SKILLS.clone.el=b2;
    if(b2){b2.title='Ninja Clone (2)';b2.innerHTML='影<b>2</b><small>Ninja Clone</small>';}
    const b3=document.getElementById('sk3');SKILLS.iai.el=null;SKILLS.kawa.el=b3; // button 3: Iai Counter -> Kawarimi
    if(b3){b3.title='Kawarimi (3)';b3.innerHTML='替<b>3</b><small>Kawarimi</small>';}
    const hud=document.getElementById('hud');if(hud)hud.innerHTML=hud.innerHTML.replace(/click slash.*?Iai Counter/,'click throw shuriken (click fast to keep throwing) · 1 Shuriken Tornado · 2 Ninja Clone · 3 Kawarimi');
    const ta=document.getElementById('tAtk');if(ta)ta.innerHTML='手<small>Throw</small>';}
  if(C.weapon==='bow'){ // 1 Rain of Arrows, 2 Kabura-ya, 3 Kage-nui
    const b1=document.getElementById('sk1');SKILLS.thrust.el=null;SKILLS.rain.el=b1;
    if(b1){b1.title='Rain of Arrows (1)';b1.innerHTML='雨<b>1</b><small>Rain of Arrows</small>';}
    const b2=document.getElementById('sk2');SKILLS.spike.el=null;SKILLS.kabura.el=b2;
    if(b2){b2.title='Kabura-ya, whistling arrow (2)';b2.innerHTML='鏑<b>2</b><small>Kabura-ya</small>';}
    const b3=document.getElementById('sk3');SKILLS.iai.el=null;SKILLS.nui.el=b3;
    if(b3){b3.title='Kage-nui, shadow stitch: leap back and pin their shadows (3)';b3.innerHTML='縫<b>3</b><small>Kage-nui</small>';}
    const hud=document.getElementById('hud');if(hud)hud.innerHTML=hud.innerHTML.replace(/click slash.*?Iai Counter/,'hold click to draw, release to loose (full draw pierces) · 1 Rain of Arrows · 2 Kabura-ya · 3 Kage-nui');
    const ta=document.getElementById('tAtk');if(ta)ta.innerHTML='射<small>Shoot</small>';}
  if(C.weapon==='ofuda'){ // 1 Bakuhatsu, 2 Kekkai, 3 Shikigami
    const b1=document.getElementById('sk1');SKILLS.thrust.el=null;SKILLS.baku.el=b1;
    if(b1){b1.title='Bakuhatsu: every stuck talisman bursts (1)';b1.innerHTML='爆<b>1</b><small>Bakuhatsu</small>';}
    const b2=document.getElementById('sk2');SKILLS.spike.el=null;SKILLS.kekkai.el=b2;
    if(b2){b2.title='Kekkai, a barrier that slows foes (2)';b2.innerHTML='結<b>2</b><small>Kekkai</small>';}
    const b3=document.getElementById('sk3');SKILLS.iai.el=null;SKILLS.shiki.el=b3;
    if(b3){b3.title='Shikigami, paper cranes (3)';b3.innerHTML='式<b>3</b><small>Shikigami</small>';}
    const hud=document.getElementById('hud');if(hud)hud.innerHTML=hud.innerHTML.replace(/click slash.*?Iai Counter/,'click throw a talisman (it sticks) · 1 Bakuhatsu (bursts them) · 2 Kekkai · 3 Shikigami');
    const ta=document.getElementById('tAtk');if(ta)ta.innerHTML='符<small>Charm</small>';}
  if(C.weapon==='club')clubSetup(); // 1 Senpu, 2 Brutal Smash, 3 Kikoku
  // Textures were stripped out of the FBX files; point the loader at public/textures/.
  const mgr=new THREE.LoadingManager();
  mgr.setURLModifier(u=>{
    const name=u.split(/[\\/]/).pop().split('?')[0];
    return /\.(png|jpe?g|tga)$/i.test(name)?'textures/'+name:u;
  });
  const loader=new FBXLoader(mgr);
  const blankTex=blankMgr;
  const [obj,walk,run,rjump,sjump,thrust,jatk,foeObj,samObj,turObj,ownWalk,bodyGlb,headGlb,twirl,idleFbx,bowFbx,beastGlb,kageboGlb]=await Promise.all([
    (C.dress?new FBXLoader(blankTex):loader).loadAsync(C.file), // a dressed character's own mesh is never drawn: skip its textures (13 MB for Ch24)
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
    new FBXLoader(blankTex).loadAsync('animations/Idle.fbx').catch(e=>{console.warn('Idle.fbx',e);return null;}), // Mixamo Idle (made on Erika Archer)
    new FBXLoader(blankTex).loadAsync('animations/Shooting_Arrow.fbx').catch(e=>{console.warn('Shooting_Arrow.fbx',e);return null;}), // the shadow archers' body + shot (Erika Archer)
    new GLTFLoader().loadAsync('models/CrystalBeast.glb').catch(e=>{console.warn('CrystalBeast.glb',e);return null;}), // the Frozen Lake's boss (crystal.js)
    new GLTFLoader().loadAsync('models/Kageboshi.glb').catch(e=>{console.warn('Kageboshi.glb',e);return null;}), // the last boss (kageboshi.js)
  ]);

  // Scale to ~1.85m tall and stand on the ground.
  body.add(obj);fitHeight(obj,C.tall);
  if(bodyGlb&&!C.dress)dressShinobi(obj,bodyGlb.scene); // before the mixer/retarget maps: it edits the rest skeleton
  if(C.dress)obj.traverse(o=>{if(o.isBone&&/RightHand(Index|Middle|Ring|Pinky|Thumb)/.test(o.name))o.userData.rest0=o.quaternion.clone();}); // for updateToin's fingers
  if(C.dress&&bodyGlb)DRESS[C.dress](obj,bodyGlb.scene); // his whole look, skinned onto this skeleton (onmyojidress.js), rest pose
  const foeBase=foeObj||obj;if(foeObj)fitHeight(foeObj);

  obj.traverse(o=>{
    if(o.isMesh){
      o.receiveShadow=true;o.castShadow=!o.userData.noShadow;o.frustumCulled=false;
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
  const walkClip=makeInPlace(walk.animations[0]),runClip=makeInPlace(run.animations[0]);
  // Idle = the Mixamo "Idle" clip, made on Erika Archer (idleFbx carries her skeleton): retargeted
  // from HER rest frames onto whoever plays it (same scheme as the Kachujin clips, hips scaled by
  // the rest hip-height ratio), in-place. idleClip = the shades' (Kachujin) copy, playerIdle the
  // player's. Without the file: the old averaged walk pose (makeIdle).
  const hipsOf0=o=>{let h=null;o.traverse(b=>{if(!h&&b.isBone&&/Hips$/.test(b.name))h=b;});return h;};
  const eIdle=idleFbx&&(idleFbx.animations.find(a=>a.name==='mixamo.com')||idleFbx.animations[0]);
  const fromErika=(clip,dst,posture)=>makeInPlace(retargetClip(clip.clone(),retargetMap(idleFbx,dst),
    hipsOf0(dst).position.y/hipsOf0(idleFbx).position.y,posture));
  realIdle=!!eIdle;
  const idleClip=eIdle?fromErika(eIdle,foeBase,null):makeIdle(walkClip);
  if(C.stand)realIdle=false; // the Onmyoji stands upright, feet together (updateToin poses his hands), not in the archer's wide idle
  const playerIdle=eIdle&&!C.stand?fromErika(eIdle,obj,C.posture):own(makeIdle(walkClip));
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
  iact=mixer.clipAction(playerIdle);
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
  pDeath=createDeath(obj);rescPose=createDeath(obj);rescPose.start('kneel');pRoll=createRoll(obj);
  const decoys=()=>clones?clones.targets():[]; // the Shinobi's Ninja Clones draw the foes too
  // 共闘: friends in a room share these foes (coop.js); every area's set gets its own `net`
  // Enemies clone this model, so create them before the hat/katana go on its bones.
  enemies=createEnemies({scene,noInk,combat,model:foeBase,
    clips:{walk:walkClip,run:runClip,idle:idleClip,attack:thrust.animations[0]},
    attachKatana,addHat,ok,groundH,solids,player:playerAPI,decoys,onDeathblow,net:coop.net('plateau'),spawns:FOE_SPAWNS});
  enemies.spawn(FOE_SPAWNS.length); // 3 shades + the elite (Hayate)
  shrineFoes=createEnemies({scene:shrine.zone,noInk,combat,model:foeBase,
    clips:{walk:walkClip,run:runClip,idle:idleClip,attack:thrust.animations[0],leap:leapSrc},
    attachKatana,addHat,ok,groundH,solids,player:playerAPI,decoys,onDeathblow,net:coop.net('shrine'),spawns:shrine.spawns,bossFx,bodies:{samurai:samObj}});
  shrineFoes.spawn(shrine.spawns.length);
  groveFoes=createEnemies({scene:grove.zone,noInk,combat,model:foeBase,
    clips:{walk:walkClip,run:runClip,idle:idleClip,attack:thrust.animations[0]},
    attachKatana,addHat,ok,groundH,solids,player:playerAPI,decoys,onDeathblow,net:coop.net('grove'),spawns:grove.spawns,bossFx,bodies:{turtle:turObj}});
  groveFoes.spawn(grove.spawns.length);
  // Taki-dera's foes wait for the Kage-Shogun's body (5 MB glb): loaded only once the player reaches
  // the grove (or Taki-dera itself), see loadTaki()
  makeTakiFoes=kageGlb=>{takiFoes=createEnemies({scene:taki.zone,noInk,combat,model:foeBase,
    clips:{walk:walkClip,run:runClip,idle:idleClip,attack:thrust.animations[0]},
    attachKatana,addHat,ok,groundH,solids,player:playerAPI,decoys,onDeathblow,net:coop.net('takidera'),spawns:taki.spawns,bossFx,bodies:{kage:kageGlb&&kageGlb.scene}});
    takiFoes.spawn(taki.spawns.length);};
  // Raiden-dake: four shades and Raijin (code armour, raijin.js; leap = the Oni's Jump_Attack)
  raiFoes=createEnemies({scene:raiden.zone,noInk,combat,model:foeBase,
    clips:{walk:walkClip,run:runClip,idle:idleClip,attack:thrust.animations[0],leap:leapSrc},
    attachKatana,addHat,ok,groundH,solids,player:playerAPI,decoys,onDeathblow,net:coop.net('raiden'),spawns:raiden.spawns,bossFx,bodies:{}});
  raiFoes.spawn(raiden.spawns.length);
  // the Frozen Lake: shades and the Crystal Beast (crystal.js; without its model the old snow woman, yuki.js)
  lakeFoes=createEnemies({scene:lake.zone,noInk,combat,model:foeBase,
    clips:{walk:walkClip,run:runClip,idle:idleClip,attack:thrust.animations[0],leap:leapSrc},
    attachKatana,addHat,ok,groundH,solids,player:playerAPI,decoys,onDeathblow,net:coop.net('lake'),spawns:lake.spawns,bossFx,bodies:{beast:beastGlb&&beastGlb.scene}});
  lakeFoes.spawn(lake.spawns.length);
  // 黄泉: three shades and Kagebōshi (+ its copies, hidden until a split)
  yomiFoes=createEnemies({scene:yomi.zone,noInk,combat,model:foeBase,
    clips:{walk:walkClip,run:runClip,idle:idleClip,attack:thrust.animations[0]},
    attachKatana,addHat,ok,groundH,solids,player:playerAPI,decoys,onDeathblow,net:coop.net('yomi'),spawns:yomi.spawns,bossFx,bodies:{kagebo:kageboGlb&&kageboGlb.scene}});
  yomiFoes.spawn(yomi.spawns.length);
  // 百鬼夜行: a pool of eight shades and the three elites, unseen until a wave calls them up (HYAKKI)
  const hsp=[...Array(8)].map((_,i)=>({x:i-4,z:yomi.arena.z})).concat(['swift','iron','ink'].map((el,i)=>({x:i-1,z:yomi.arena.z-2,elite:el})));
  hyakFoes=createEnemies({scene:yomi.zone,noInk,combat,model:foeBase,
    clips:{walk:walkClip,run:runClip,idle:idleClip,attack:thrust.animations[0]},
    attachKatana,addHat,ok,groundH,solids,player:playerAPI,decoys,onDeathblow,spawns:hsp,bossFx,bodies:{}});
  hyakFoes.spawn(hsp.length);for(const e of hyakFoes.list)hyakFoes.hide(e);
  // 手習い: the practice shades by the start (made only when the lessons run)
  makeTutFoes=()=>{if(tutFoes)return tutFoes;tutFoes=createEnemies({scene,noInk,combat,model:foeBase,
    clips:{walk:walkClip,run:runClip,idle:idleClip,attack:thrust.animations[0]},
    attachKatana,addHat,ok,groundH,solids,player:playerAPI,decoys,onDeathblow,spawns:TUT_SPAWNS});
    tutFoes.spawn(TUT_SPAWNS.length);for(const e of tutFoes.list)e.face=TUT.face;return tutFoes;};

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
  if(hand&&(!C.weapon||C.weapon==='club'))addKatana(hand,C.weapon==='club'&&bodyGlb?rasetsuClub(bodyGlb.scene):null); // the Shinobi fights with shuriken only, the archer with a bow
  // PBR pass (src/realism.js charify): Ch24's glossiness map as roughness, cloth weave on the
  // wanderer's kosode/hakama, skin a little sheen; shiny Phong parts (blade) turn metal
  const gloss=C.dress?null:new THREE.TextureLoader().load('textures/Ch24_1001_Glossiness.png');
  charify(obj,{rough:.6},m=>/^wanderer(Shirt|Pants)$/.test(m.name)?{rough:.88,envI:.5,detailN:['cloth',36,.55]}
    :/Ch24/.test(m.name)?{gloss,normalScale:1}:null);
  if(C.weapon==='bow'){yumi=createYumi({scene,noInk,combat,groundH,solids,gear:C.dress==='samurai'&&bodyGlb?samuraiGear(bodyGlb.scene):null});nuiFx=createKageNui({scene,noInk,groundH,arrow:yumi.nock.geometry,mat:yumi.nock.material});
    makeGrip();{const L=fistOf(body,'Left'),R=fistOf(body,'Right');if(L&&R)bowFist={L,R};}} // both fists closed: round the yumi, on the string
  if(C.weapon==='ofuda'){omy=createOnmyoji({scene,noInk,combat,groundH,solids});
    const cc=obj.animations.find(a=>a.name==='mixamo.com')||obj.animations[0]; // her cast: her own clip, not retargeted
    if(!cc)console.warn('Onmyoji.fbx has no clip: skill 1 is off');
    if(cc){const a=mixer.clipAction(makeInPlace(retargetClip(cc.clone(),retargetMap(obj,obj),1,C.posture)));a.setEffectiveWeight(0);a.play();SKILLS.baku.action=a;}}
  // Ninja Clone (the Shinobi's skill 2): shadow copies of the finished model (after charify)
  if(C.weapon==='shuriken')clones=createClones({scene,model:obj,body,ok,groundH,combat});
  // shadow archers (src/archers.js): Erika Archer's own body + clips (no retarget), on high ground
  if(bowFbx)archers=createArchers({scene,noInk,combat,src:bowFbx,idle:eIdle,addHat,groundH,ok,solids,player:playerAPI,decoys,onDeathblow,spawns:ARCHER_SPAWNS,charMaterial,createDeath,DEATH_LAND});
  if(archers)coop.archers(archers);
  // online play (src/online.js): our pose goes out, the other players come in as avatars
  myWho=who;myBones=[];obj.traverse(o=>{if(o.isBone)myBones.push(o);});
  online=createOnline({scene,cam,makeAvatar,shuriken,labels:document.getElementById('ptags'),statusEl:document.getElementById('net'),combat,onDuel,rooms,onFx:rsSeen,
    onDuelHit:(amt,big,dir,src)=>{if(duelQ.length<16)duelQ.push([amt,big,dir,src]);}, // applied one by one as i-frames allow (duelPump), so a pause or a burst doesn't swallow them
    local:out=>({who:myWho,name:myName(),zone,pos:pl.position,body,hips,bones:myBones,katana,x:out?coop.pack():0})});}
// Another player's character: loaded and dressed exactly like our own (same file -> same bone
// order, so their pose packets map bone for bone), katana flagged for online.js.
let online=null,myWho='wanderer',myBones=[];
const avatarMgr=new THREE.LoadingManager();
avatarMgr.setURLModifier(u=>{const n=u.split(/[\\/]/).pop().split('?')[0];return /\.(png|jpe?g|tga)$/i.test(n)?'textures/'+n:u;});
async function makeAvatar(who){
  const C=CHARS[who]||CHARS.wanderer;
  const [obj,headGlb,robeGlb]=await Promise.all([new FBXLoader(C.dress?blankMgr:avatarMgr).loadAsync(C.file),C.head?new GLTFLoader().loadAsync(C.head):null,C.dress?new GLTFLoader().loadAsync(C.body).catch(e=>{console.warn(C.body,e);return null;}):null]);
  new THREE.Group().add(obj);fitHeight(obj,C.tall); // a parent like the player's body (dressWanderer works in parent space)
  if(robeGlb)DRESS[C.dress](obj,robeGlb.scene);
  obj.traverse(o=>{if(o.isMesh){o.receiveShadow=true;o.castShadow=!o.userData.noShadow;o.frustumCulled=false;
    (Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{if(m.shininess!==undefined){m.shininess=8;m.specular.setScalar(.12);}inkGrade(m,.5);});}});
  if(headGlb){const w=dressWanderer(obj,headGlb.scene);w.mats.forEach(m=>inkGrade(m,.5));}
  if(!C.weapon||C.weapon==='club'){let hand=null;obj.traverse(o=>{if(!hand&&o.isBone&&/RightHand$/.test(o.name))hand=o;});
    if(hand){obj.updateMatrixWorld(true);const k=attachKatana(hand,C.weapon==='club'&&robeGlb?rasetsuClub(robeGlb.scene):undefined);k.userData.isKatana=true;}}
  // the archer: a yumi in the left fist (static: the draw is not sent)
  if(C.hat){let hd=null;obj.traverse(o=>{if(!hd&&o.isBone&&/Head$/.test(o.name))hd=o;});if(hd){obj.updateMatrixWorld(true);addHat(hd);}}
  if(C.weapon==='bow'){let lh=null;obj.traverse(o=>{if(!lh&&o.isBone&&/LeftHand$/.test(o.name))lh=o;});
    if(lh){obj.updateMatrixWorld(true);const pv=new THREE.Group(),s=new THREE.Vector3(),q=new THREE.Quaternion();const G=fistOf(obj,'Left');lh.getWorldScale(s);lh.getWorldQuaternion(q);
      pv.scale.set(1/s.x,1/s.y,1/s.z);pv.quaternion.copy(q.invert());if(G){pv.quaternion.copy(G.q);pv.position.copy(G.p);}{const g=C.dress==='samurai'&&robeGlb?samuraiGear(robeGlb.scene):null;pv.add(g?new THREE.Mesh(g.bow,g.mat):new THREE.Mesh(bowGeometry(),new THREE.MeshStandardMaterial({color:0x2a1410,roughness:.35})));}lh.add(pv);}}
  const gloss=C.dress?null:new THREE.TextureLoader().load('textures/Ch24_1001_Glossiness.png');
  charify(obj,{rough:.6},m=>/^wanderer(Shirt|Pants)$/.test(m.name)?{rough:.88,envI:.5,detailN:['cloth',36,.55]}
    :/Ch24/.test(m.name)?{gloss,normalScale:1}:null);
  return obj;
}
function myName(){const el=document.getElementById('pname');const v=(el&&el.value||'').trim().slice(0,16);return v||(myWho==='shinobi'?'Shinobi':myWho==='archer'?'Yumitori':myWho==='onmyoji'?'Onmyoji':myWho==='rasetsu'?'Rasetsu':'Wanderer');}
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
let katana=null,katLift=0,club=false,furyT=-1;const BLADE={tip:.8,trail:[.32,.8],ink:[.1,.86],smash:.72,fat:0}; // m from the grip (clubSetup: the kanabō's)
const _kp=new THREE.Quaternion(),_kr=new THREE.Quaternion(),_kg=new THREE.Vector3(),_kt=new THREE.Vector3(),_ka=new THREE.Vector3();
// Crouches (jump wind-up) swing the hand low enough to bury the tip; tilt the blade up about
// the grip just enough to keep the tip above the floor, easing back afterwards.
function updateKatana(dt){
  if(!katana)return;
  katana.quaternion.fromArray(KATANA_GRIP.quat);
  katana.updateWorldMatrix(true,false);
  katana.getWorldPosition(_kg);_kt.set(0,BLADE.tip,0);katana.localToWorld(_kt);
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
  // Iai Counter (Wanderer skill 3, IAI): the draw cut, NOT part of the click combo (COMBO).
  // Starts from the iai stance (hand at the left hip, blade back along the left side as if
  // sheathed), the blade comes out forward past the left side and sweeps out wide to the right.
  // noLegs: the body dashes metres during the cut, so no planted feet / hip drop.
  {name:'iai',
    hand:[[.2,.98,.2],[.02,1.22,.64],[-.55,1.3,.3]],dir:[[.7,-.12,-.7],[0,.05,1],[-.95,.06,-.25]],
    pole:[-.7,-.6,-.35],twist:[.35,-.9],bend:[.22,.08],lunge:0,drop:0,lead:'R',stride:0,noLegs:true,
    t:{wind:.05,strike:.17,hold:.42,dur:.72},dmg:[52,66],big:true},
];
const COMBO=3,IAI_SW=SWINGS[3]; // the click combo is SWINGS[0..2]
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
  const sw=SWINGS[i];slashAtt=combat.attack(sw.dmg,!!sw.big);if(sw.pst)slashAtt.pst=sw.pst*clubPst();clubHit=false;
  sfx.play('swish',{k:sw.big?1.5:1.1,pitch:sw.big?.85:1});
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
  if(slashNext&&slashIdx<COMBO-1&&slashT>=sw.t.hold){startSwing(slashIdx+1,true);slashT=dt;sw=SWINGS[slashIdx];}
  else if(brutalNext&&slashIdx>=BRUTAL&&slashIdx<BRUTAL+2&&slashT>=sw.t.hold){brutalNext=false;startSwing(slashIdx+1,true);slashT=dt;sw=SWINGS[slashIdx];} // Brutal Smash, pressed again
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
  if(hips&&LEGS.R.up&&!sw.noLegs){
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
  if(t>T.wind-.02&&t<T.strike+.04){trailAdd();if(sw.big&&t>T.wind+.02)inkStroke.add(katana,BLADE.ink[0],BLADE.ink[1]);}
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
  toTorso(_T);rHand.getWorldPosition(_H);
  const IH=CARRY.idle.hand; // the club stays on the shoulder while standing too
  if(IH)_H.lerp(toTorso(_cB.fromArray(IH)),1-kw);
  _T.lerp(_H,1-w);
  if(parryW>0)_T.lerp(toTorso(_cB.copy(_pH)),parryW); // parry (passive): parryPose()
  // katana orientation: blade along dir, edge as close to straight down as it can be; in the
  // parry the edge follows the keys (forward into the blow, then outward on the sweep)
  lerp3(W.dir,R.dir,J.dir,rb,jp,_cD).normalize().lerp(_cA.fromArray(CARRY.idle.dir).normalize(),1-w)
    .lerp(_pD,parryW).normalize().applyQuaternion(_tq);
  (CARRY.idle.edge?_e.fromArray(CARRY.idle.edge).applyQuaternion(_tq):_e.set(0,-1,0)).lerp(_cB.copy(_pE).applyQuaternion(_tq),parryW);_e.addScaledVector(_cD,-_e.dot(_cD)).normalize();_x.crossVectors(_cD,_e);
  _qt.setFromRotationMatrix(_m4.makeBasis(_x,_cD,_e));
  katana.quaternion.fromArray(KATANA_GRIP.quat);katana.updateWorldMatrix(true,false);katana.getWorldQuaternion(_qa);
  _qa.slerp(_qt,wo);
  uArm.getWorldPosition(_S);fArm.getWorldPosition(_E);if(IH)_E.lerp(_cB.fromArray(CARRY.idle.pole).applyQuaternion(_tq).add(_S),1-kw);
  lerp3(W.pole,R.pole,J.pole,rb,jp,_cP).applyQuaternion(_tq).add(_S).lerp(_E,1-w);
  if(parryW>0)_cP.lerp(_cB.copy(_pP).applyQuaternion(_tq).add(_S),parryW);
  ik2(uArm,fArm,rHand,_T,_cP,ARM.R,_qa.multiply(_ka2.fromArray(KATANA_GRIP.quat).invert()),wo);
  // left hand on the tsuka (walk guard); during a swing the slash puts it there itself
  if(slashT<0)leftOnHilt(club?(rs&&rs.k==='roar'?0:parryW):Math.max(w*(1-rb)*(1-jp),parryW),_tq);
}
// Left hand wrapped round the lower tsuka, CARRY.left.grip below the right hand. Its grip is
// the right hand's mirrored through the blade plane (katana local X flipped): Mixamo's left
// hand frame is the right one mirrored with local X negated, so the katana in left-hand space
// is KATANA_GRIP.quat conjugated by that reflection, (x,-y,-z,w), and the wrist sits at the
// mirrored offset. Elbow toward CARRY.left.pole in frame q. Blended from the clip by wl.
let leftGrip=null;const _lq=new THREE.Quaternion(),_lq2=new THREE.Quaternion();
function leftOnHilt(wl,q,grip=CARRY.left.grip){ // grip: m along the blade from the right hand (iai stance: + = the saya mouth)
  if(wl<=.01||!lArm)return;
  if(!leftGrip){
    const kr=new THREE.Quaternion().fromArray(KATANA_GRIP.quat);
    const wr=katana.position.clone().negate().applyQuaternion(kr.clone().invert()); // right wrist in katana space
    leftGrip={wrist:new THREE.Vector3(-wr.x,wr.y,wr.z),q:new THREE.Quaternion(kr.x,-kr.y,-kr.z,kr.w).invert()};
  }
  katana.updateWorldMatrix(true,false);
  katana.localToWorld(_cL.copy(leftGrip.wrist).add(_cB.set(0,grip,0)));
  lHand.getWorldPosition(_cB);_cL.lerp(_cB,1-wl);
  lArm.getWorldPosition(_cA);lFore.getWorldPosition(_cB);
  _cP.set(...CARRY.left.pole).applyQuaternion(q).add(_cA).lerp(_cB,1-wl);
  katana.getWorldQuaternion(_lq).multiply(leftGrip.q);lHand.getWorldQuaternion(_lq2).slerp(_lq,wl);
  ik2(lArm,lFore,lHand,_cL,_cP,ARM.L,_lq2,wl);
}
// Iai Counter (居合, the Wanderer's skill 3, idea-scout #4): `instant`. He sinks into the iai
// stance for IAI.window s, rooted: knees bent (hips down IAI.drop, feet kept where the clip has
// them by leg IK), shoulders turned and leaning in, right hand on the tsuka at his left hip with
// the blade back along his side (IAI_SW's first key), left hand at the saya mouth. A hit in that
// window (playerAPI.hurt, before the passives) is the trigger: no damage, i-frames, a frozen
// beat, then he dashes up to IAI.reach m along the line to the attacker and IAI.past m beyond
// it (ok() ground only; solids ignored until the end) while the draw cut (IAI_SW, chained from
// the stance pose via slashLast) sweeps; everything within IAI.width of the dash line is hit
// once by the same attack as the blade. Nothing comes: he rises, the cooldown wasted.
const IAI={cd:9,window:1.6,in:.14,out:.22,drop:.13,twist:.32,bend:.2,saya:.13,inv:.6,reach:6,past:1.3,width:.85,d0:.05,dash:.13,freeze:.11};
let iaiT=-1,iaiW=0,iaiDash=null;
function updateIai(){
  if(iaiW<=0||!uArm||!katana||!lArm)return;
  const w=smooth(iaiW);
  for(const b of[spine,spine1,chest,neck,uArm,fArm,rHand,lArm,lFore,lHand])if(b)slashSaved.push([b,b.quaternion.clone()]);
  body.getWorldQuaternion(_bq);
  _fwd.set(Math.sin(face),0,Math.cos(face));_side.set(Math.cos(face),0,-Math.sin(face));
  // knees: hips down, feet held where the clip put them
  if(hips&&LEGS.R.up){
    slashSaved.push([hips,hips.quaternion.clone(),hips.position.clone()]);
    for(const L of[LEGS.R,LEGS.L])for(const b of[L.up,L.knee,L.foot])slashSaved.push([b,b.quaternion.clone()]);
    for(const sd of['R','L']){LEGS[sd].foot.getWorldPosition(feet[sd].p);LEGS[sd].foot.getWorldQuaternion(feet[sd].q);}
    hipScale=hips.parent.getWorldScale(_fC).y;
    hips.position.y-=IAI.drop*w/hipScale;hips.updateWorldMatrix(false,true);
    rotateWorld(hips,_qt.setFromAxisAngle(_Y,IAI.twist*HIP_TWIST*w));
    for(const sd of['R','L']){const Lg=LEGS[sd];
      Lg.knee.getWorldPosition(_fP);_fP.addScaledVector(_fwd,.6).addScaledVector(_side,sd==='R'?-.12:.12);
      ik2(Lg.up,Lg.knee,Lg.foot,feet[sd].p,_fP,ARM.leg,feet[sd].q,w);}
  }
  _X1.set(1,0,0).applyQuaternion(_bq);
  const twS=IAI.twist*(hips?1-HIP_TWIST:1);
  [spine,spine1,chest].forEach((b,i)=>{if(!b)return;const f=SPINE_SHARE[i];
    rotateWorld(b,_qt.setFromAxisAngle(_Y,twS*f*w).multiply(_qc.setFromAxisAngle(_X1,IAI.bend*f*w)));});
  if(neck)rotateWorld(neck,_qt.setFromAxisAngle(_Y,-IAI.twist*HEAD_KEEP*w).multiply(_qc.setFromAxisAngle(_X1,-IAI.bend*.5*w)));
  // right hand on the tsuka at the left hip: the draw cut's first key (so the cut chains from it)
  _T.copy(IAI_SW.H[0]);_T.y-=IAI.drop;slashQuat(IAI_SW,0,_idQ,_qb);
  slashLast.hand.copy(_T);slashLast.q.copy(_qb);slashLast.twist=IAI.twist*w;slashLast.bend=IAI.bend*w;slashLast.crouch=0;
  body.localToWorld(_T);rHand.getWorldPosition(_H);_T.lerp(_H,1-w);
  katana.quaternion.fromArray(KATANA_GRIP.quat);katana.updateWorldMatrix(true,false);katana.getWorldQuaternion(_qa);
  _qt.copy(_bq).multiply(_qb);_qa.slerp(_qt,w);
  uArm.getWorldPosition(_S);fArm.getWorldPosition(_E);
  _P.set(...IAI_SW.pole).applyQuaternion(_bq).add(_S).lerp(_E,1-w);
  ik2(uArm,fArm,rHand,_T,_P,ARM.R,_qa.multiply(_ka2.fromArray(KATANA_GRIP.quat).invert()),w);
  leftOnHilt(w,_bq,IAI.saya);
}
// the trigger: called from playerAPI.hurt while the stance is up
function iaiHit(p,src,label='居合'){
  sfx.play('clang',{pitch:.8});sfx.play('zan',{vol:.6,delay:.1});
  iaiT=-1;iaiW=0;pInv=Math.max(pInv,IAI.inv,IAI.freeze+IAI.d0+IAI.dash+.15);
  const P=pl.position;
  let dx=Math.sin(face),dz=Math.cos(face),len=IAI.reach*.6;
  if(src&&src.pos){const ax=src.pos.x-P.x,az=src.pos.z-P.z,l=Math.hypot(ax,az);
    if(l>1e-3){dx=ax/l;dz=az/l;len=Math.min(IAI.reach,l+(src.r||.4)+IAI.past);}}
  face=Math.atan2(dx,dz);body.rotation.y=face;body.updateMatrixWorld(true);
  _cA.set(P.x+dx*.5,P.y+1.3,P.z+dz*.5);
  combat.number(_cA.clone().setY(_cA.y+.4),label,'parry');sparks.burst(_cA,new THREE.Vector3(dx,.4,dz),24);sparks.flash(_cA);
  hitStop=Math.max(hitStop,IAI.freeze);shake=Math.max(shake,.12);
  startSwing(3,true);face=Math.atan2(dx,dz); // (startSwing may aimAt someone else)
  iaiDash={t:0,x0:P.x,z0:P.z,dx,dz,len,u:0,stop:false,done:false,att:slashAtt};
}
// the dash (frame(), after normal movement): eased out, along ok() ground, hits along the line
const _iaP=new THREE.Vector3(),_iaD=new THREE.Vector3();
function updateIaiDash(dt){
  const D=iaiDash;D.t+=dt;
  const P=pl.position,u=Math.max(0,Math.min(1,(D.t-IAI.d0)/IAI.dash)),e=1-Math.pow(1-u,3);
  if(!D.stop&&e>D.u){
    const ox=P.x,oz=P.z;
    for(let i=1;i<=4;i++){const ei=D.u+(e-D.u)*i/4,sx=D.x0+D.dx*D.len*ei,sz=D.z0+D.dz*D.len*ei; // sub-steps: a fast frame can't hop a gap
      if(ok(sx,sz)){P.x=sx;P.z=sz;}else{D.stop=true;break;}}
    D.u=e;
    // everything near this frame's stretch of the line is cut (once: the blade's own attack)
    for(const t of combat.targets){
      if(!t.alive()||D.att.hit.has(t)||Math.abs(t.pos.y-P.y)>2)continue;
      const vx=P.x-ox,vz=P.z-oz,L2=vx*vx+vz*vz,k=L2>1e-8?Math.max(0,Math.min(1,((t.pos.x-ox)*vx+(t.pos.z-oz)*vz)/L2)):0;
      if(Math.hypot(t.pos.x-ox-vx*k,t.pos.z-oz-vz*k)<t.r+IAI.width){
        _iaP.set(t.pos.x,t.pos.y+(t.h[0]+t.h[1])*.5,t.pos.z);_iaD.set(D.dx,0,D.dz);combat.hit(D.att,t,_iaP.clone(),_iaD.clone());}
    }
    combat.splatter(_iaP.set(ox,P.y+.9,oz),_iaD.set(-D.dx,.3,-D.dz),2,1.2);
  }
  if(!D.done&&(u>=1||D.stop)){D.done=true;step(0,0); // out of any blocker he ended inside
    combat.splash(P.x,P.z,1.4,4);combat.splash(D.x0+(P.x-D.x0)*.5,D.z0+(P.z-D.z0)*.5,1.1,4);}
  if(D.t>IAI_SW.t.dur)iaiDash=null;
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
function throwTarget(range=THROW.range){
  if(lockT&&lockT.alive()&&Math.hypot(lockT.pos.x-pl.position.x,lockT.pos.z-pl.position.z)<range)return lockT;
  const a=shiftLock?yaw+Math.PI:face;let best=null,bs=Infinity;
  for(const t of combat.targets){
    if(!t.alive())continue;const dx=t.pos.x-pl.position.x,dz=t.pos.z-pl.position.z,d=Math.hypot(dx,dz);
    if(d>range||d<.3)continue;const da=Math.abs(wrapA(Math.atan2(dx,dz)-a));if(da>THROW.cone)continue;
    const s=d*(1+da*1.5)-(t.enemy?2:0);if(s<bs){bs=s;best=t;}
  }
  return best;
}
function throwRelease(p0){
  sfx.play('throw');
  const p=p0.clone(),dir=new THREE.Vector3();
  if(throwTgt&&throwTgt.alive()){dir.copy(throwTgt.pos);dir.y+=(throwTgt.h[0]+throwTgt.h[1])*.5;dir.sub(p).normalize();}
  else if(shiftLock){cam.getWorldDirection(dir);dir.multiplyScalar(30).add(cam.position).sub(p).normalize();} // at the crosshair
  else dir.set(Math.sin(face),0,Math.cos(face));
  if(omy){omy.shoot(p.addScaledVector(dir,.12),dir,combat.attack(THROW.dmg,false),throwTgt);return;} // a talisman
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
  if(throwT>=THROW.dur||pDead>=0||!uArm){throwT=-1;(omy||shuriken).held(null);if(throwNext&&pDead<0)startThrow();else return;}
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
  if(T<THROW.rel)(omy||shuriken).held(_thB,body.getWorldQuaternion(_thQ).multiply(THROW_HOLD));
  else{(omy||shuriken).held(null);if(!throwDone){throwDone=true;throwRelease(_thB);}}
}
// Slash trail: a fading ribbon between the blade's mid and tip over the last ~0.15 s.
const TRAIL_N=18,trailPts=[]; // {b,t,age}
const trailGeo=new THREE.BufferGeometry();
trailGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(TRAIL_N*2*3),3));
trailGeo.setAttribute('a',new THREE.BufferAttribute(new Float32Array(TRAIL_N*2),1));
{const idx=[];for(let i=0;i<TRAIL_N-1;i++){const k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}trailGeo.setIndex(idx);}
const trail=new THREE.Mesh(trailGeo,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
  vertexShader:'attribute float a;varying float va;void main(){va=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  uniforms:{col:{value:new THREE.Vector3(1,.97,.9)}}, // 朱の軌跡 (emaki complete) turns it vermilion
  fragmentShader:'uniform vec3 col;varying float va;void main(){gl_FragColor=vec4(col,va*.75);}'}));
trail.frustumCulled=false;trail.visible=false;scene.add(trail);noInk.push(trail);
function trailAdd(){
  const b=new THREE.Vector3(0,BLADE.trail[0],0),tp=new THREE.Vector3(0,BLADE.trail[1],0);katana.updateWorldMatrix(true,false);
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
function addKatana(bone,mesh){katana=attachKatana(bone,mesh||undefined);makeGrip();fitGrip(katana);return katana;}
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
// The yumi's grip: where a closed fist holds a pole, in the hand bone's own space. p = the middle of the finger rings,
// a = along the pole (pinky -> index), f = square to it, toward the knuckles (an aimed bow points that way). Rest pose.
function fistOf(root,side){
  const b={},D=Math.PI/180,e=new THREE.Euler(),keep=[];root.traverse(o=>{const m=o.isBone&&/(Right|Left)Hand((?:Index|Middle|Ring|Pinky)\d)?$/.exec(o.name);if(m&&m[1]===side&&!b[m[2]||'hand'])b[m[2]||'hand']=o;});
  const F=['Index','Middle','Ring','Pinky'];if(!b.hand||F.some(f=>!b[f+4]))return null;
  for(const f of F)for(let j=1;j<=3;j++){const o=b[f+j];keep.push([o,o.quaternion.clone()]);if(o.userData.rest)o.quaternion.copy(o.userData.rest);
    o.quaternion.multiply(new THREE.Quaternion().setFromEuler(e.set(GRIP.sign[side]*GRIP.fingers[j-1]*D,0,0)));}
  root.updateMatrixWorld(true);
  const R=F.map(f=>{const c=new THREE.Vector3(),v=new THREE.Vector3();for(let j=1;j<=4;j++)c.add(b.hand.worldToLocal(b[f+j].getWorldPosition(v)));return c.multiplyScalar(.25);});
  for(const[o,q]of keep)o.quaternion.copy(q);root.updateMatrixWorld(true);
  const p=R.reduce((s,r)=>s.add(r),new THREE.Vector3()).multiplyScalar(.25),a=R[0].clone().sub(R[3]).normalize(),f=new THREE.Vector3(0,1,0);f.addScaledVector(a,-f.dot(a)).normalize();
  return{p,a,f,q:new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(a,f),a,f))};} // q: the bow in the hand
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
function gripHands(){if(!katana&&!bowFist)return;for(const [b,q] of gripBones)b.quaternion.copy(q);}
function attachKatana(bone,k=makeKatana()){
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
      removeEventListener('keydown',key,true);{const r=document.getElementById('room');if(r){r.classList.add('float');document.body.appendChild(r);}}el.classList.remove('show');el.classList.add('gone');res(who);};
    const key=e=>{
      if(e.target&&e.target.closest&&e.target.closest('#room'))return; // the friends room panel has its own keys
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
// Play with friends (src/rooms.js): one #room panel, on the select screen first, then under the #net pill.
const rooms=createRooms();
{const el=document.getElementById('room'),$=q=>el.querySelector(q),net=document.getElementById('net');
  if(!rooms.ok)el.remove();
  else{
    net.classList.add('btn');
    const MSG={broker:'Cannot reach the meeting server, trying again…',nohost:'No one is in that room yet. Waiting for the host…',lost:'Connection lost, getting you back in…',heir:'You keep the room open now. Friends join with the same link or code.',blocked:'Your networks block a direct connection. Try the same Wi-Fi or another network.',full:'That room is full.'};
    const draw=()=>{const s=rooms.state,off=s==='off';el.dataset.s=s;$('.out').hidden=!off;$('.in').hidden=off;{const b=$('.back'),c=rooms.last;b.hidden=!c;b.textContent='Rejoin room '+c;}
      $('.code').textContent=rooms.code;$('.say').textContent=MSG[rooms.msg]||(off?'':s==='joining'?(rooms.role==='host'?'Opening the room…':'Joining…'):rooms.role==='host'?'Send the link or the code to your friends. Keep this page open.':'You are in.');};
    rooms.onChange(draw);
    const join=()=>{if(!rooms.join($('input').value))$('.say').textContent='The code has 5 letters.';};
    $('.make').addEventListener('click',()=>rooms.host());$('.back').addEventListener('click',()=>rooms.rejoin());$('.join').addEventListener('click',join);$('.leave').addEventListener('click',()=>rooms.leave());
    $('.copy').addEventListener('click',async()=>{const b=$('.copy');try{await navigator.clipboard.writeText(rooms.link);b.textContent='Copied';}catch{prompt('Invite link',rooms.link);}setTimeout(()=>b.textContent='Copy invite link',1600);});
    for(const ev of ['keydown','keyup'])el.addEventListener(ev,e=>{if(e.code==='Escape')el.classList.remove('open');if(ev==='keydown'&&e.code==='Enter'&&e.target.tagName==='INPUT')join();e.stopPropagation();});
    for(const ev of ['pointerdown','mousedown'])for(const x of [el,net])x.addEventListener(ev,e=>e.stopPropagation());
    net.addEventListener('click',()=>{el.classList.toggle('open');roomList(true);if(document.exitPointerLock)document.exitPointerLock();});
    rooms.resume();draw();}}
// who is here and where; "Go" = travel to a friend's area (their seals are not ours, so this is the way to meet)
let roomT=0,roomSig='';
function roomList(now){const el=document.getElementById('room');if(!el||!online||!el.classList.contains('open'))return;
  if(!now&&performance.now()-roomT<500)return;roomT=performance.now();
  const ps=[...online.peers.values()].filter(P=>P.state).map(P=>[String(P.state.name||'Player').slice(0,16),Object.prototype.hasOwnProperty.call(AREAS,P.state.zone)?P.state.zone:'']);
  const sig=JSON.stringify([zone,ps]);if(sig===roomSig)return;roomSig=sig;
  const ul=el.querySelector('.who');ul.textContent='';
  for(const [n,z] of ps){const li=document.createElement('div'),s=document.createElement('span');s.textContent=n+' · '+(z===zone?'here':z?AREAS[z].replace(/<small>.*?<\/small>/,''):'…');li.appendChild(s);
    if(z&&z!==zone){const b=document.createElement('button');b.textContent='Go';b.addEventListener('click',()=>goTo(z));li.appendChild(b);}ul.appendChild(li);}}
function goTo(z){if(!mixer||pDead>=0||travelT>=0||intro||hy||isPaused()||online&&online.duel.st||document.body.classList.contains('bossfight'))return;
  document.getElementById('room').classList.remove('open');travel(z,z==='plateau'?'plateau-start':z);}
// "Change character" (the ⇄ button): back to the select screen
document.getElementById('swap')?.addEventListener('click',e=>{e.stopPropagation();location.reload();});
{const ld=document.getElementById('loading');
chooseCharacter().then(who=>{ld?.classList.add('show');return loadPlayer(who);})
  .then(()=>ld?.classList.remove('show'))
  .catch(e=>{console.error('Failed to load character:',e);if(ld)ld.textContent='Loading failed: reload the window (F5)';});}

// Walk/run share one normalised stride phase so feet stay in sync while blending.
let phase=0,rb=0,mv=0,jumpT=-1,jump=null,walkOff=0;let stepH=0; // walkOff: own-walk cycle shift (loadPlayer)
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
  {const h=Math.floor(phase*2);if(h!==stepH){stepH=h;if(mv>.5&&!jump&&pDead<0)sfx.play('step',{vol:.45+.45*rb,soft:zone==='grove'||zone==='shrine'});}}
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
  if(rescPose)rescPose.undo();if(pDeath)pDeath.undo(); // last frame's death pose came last, so it comes off first
  if(pRoll)pRoll.undo();
  slashRestore();
  if(chest)chest.quaternion.multiply(_q.setFromAxisAngle(_X,-brA));
  if(head)head.quaternion.multiply(_q.setFromAxisAngle(_Y,-lkA));
  mixer.update(0);
  const still=1-mv;brA=realIdle?0:Math.sin(t*1.7)*.025*still;lkA=Math.sin(t*.35)*(realIdle?.08:.18)*still*still; // the real idle breathes by itself
  if(chest)chest.quaternion.multiply(_q.setFromAxisAngle(_X,brA));
  if(head)head.quaternion.multiply(_q.setFromAxisAngle(_Y,lkA));
  if(!torsoRest&&chest&&mv<.01&&!jump&&slashT<0&&skillT<0)captureTorsoRest();
  parryBody();if(rs)rsBody();updateCarry(kw,jw);if(rs&&rs.k==='senpu'&&rs.w>.9)trailAdd();skillWrist(kw);updateIai();
  updateToin(dt);updateThrow(dt);updateSeal(dt);poseNui();poseBow(dt);
  if(skillT>=0&&skill===SKILLS.baku&&!skill.done&&skillT*skill.rate>=skill.rel&&pDead<0){skill.done=true;bakuRelease();}
  if(skillT>=0&&skill===SKILLS.tornado&&pDead<0)updateTornado(dt);
  else inkTornado.update(dt,null,0);
  updateSlash(dt);
  gripHands();
  if(slashT<0&&pDead<0)updateKatana(dt);
  if(rollT>=0&&pRoll){pRoll.pose(rollT,body.rotation.y);
    const g=pRoll.ground(rollT);if(g>0){const fy=pRoll.footY()-pl.position.y+.045;/* toe bones stand at -.045 */if(fy>0){body.position.y-=fy*g;body.updateMatrixWorld(true);}}}
  if(pDead>=0&&pDeath)pDeath.pose(pDead,face);else if(rescW>0&&rescPose)rescPose.pose(rescW*.95,face,1); // on one knee beside a fallen friend
  poseYumi();
  updateTrail(dt);
  // Damage: sweep the blade against the dummies while an attack's active window is open.
  if(katana){
    combat.trackBlade(katana);
    if(slashT>=0){const T=SWINGS[slashIdx].t;if(slashT>T.wind&&slashT<T.strike+.03&&slashAtt)combat.sweep(slashAtt,BLADE.fat);
      if(club&&!clubHit&&slashT>=T.strike){clubHit=true;const sw=SWINGS[slashIdx];if(sw.quake)clubSmash(sw.quake,slashAtt,slashIdx-BRUTAL);}}
    if(skillT>=0&&skill===SKILLS.thrust){
      const S=skill,ct=skillT*S.rate;let stroke=false;
      S.hits.forEach((w,i)=>{if(ct>=w[0]&&ct<=w[1])combat.sweep(skillAtts[i],.08);if(ct>=w[0]-.08&&ct<=w[1]+.04)stroke=true;});
      if(stroke)inkStroke.add(katana,BLADE.ink[0],BLADE.ink[1]);
    }
    if(skillT>=0&&skill===SKILLS.spike){
      const S=skill,ct=skillT*S.rate;
      if(ct>=S.swing[0]&&ct<=S.impact+.05){inkStroke.add(katana,BLADE.ink[0],BLADE.ink[1]);combat.sweep(skillAtts[0],.08);}
      if(!spikeDone&&ct>=S.impact){spikeDone=true;
        // the blade's tip is where the smash lands; spikes race out along the facing
        katana.updateWorldMatrix(true,false);katana.localToWorld(_sp.set(0,BLADE.smash,0));
        sfx.play('slam',{pitch:1.15});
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
  if(e.code==='KeyE'&&!e.repeat){bellReq=true;foxReq=true;}
  if((e.code==='Digit1'||e.code==='Numpad1')&&!e.repeat)skillReq='thrust';
  if((e.code==='Digit2'||e.code==='Numpad2')&&!e.repeat)skillReq='spike';
  if((e.code==='Digit3'||e.code==='Numpad3')&&!e.repeat)skillReq='kawa';
  if((e.code==='Digit4'||e.code==='Numpad4')&&!e.repeat)skillReq='ougi';});
let skillReq=null;
for(const [id,k] of[['sk1','thrust'],['sk2','spike'],['sk3','kawa'],['sk4','ougi']])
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
  // the archer: draw on PRESS (held = charge) even without the pointer lock; dragging away cancels a fresh draw
  if(drag&&drag.id===e.pointerId&&charCfg?.weapon==='bow'&&drag.btn!==2){drag.bow=true;slashReq=true;atkHeld=true;}
  try{cv.setPointerCapture(e.pointerId);}catch{}
});
cv.addEventListener('pointermove',e=>{
  // locked, or shift lock without a lock: plain mouse movement turns the camera (no button)
  if((locked||shiftLock)&&e.pointerType==='mouse'){
    // ignore the occasional huge jump some browsers report right after locking
    const mx=Math.abs(e.movementX)>300?0:e.movementX,my=Math.abs(e.movementY)>300?0:e.movementY;
    yaw-=mx*MOUSE_SENS.x*SET.sens;pitch=Math.min(1.1,Math.max(.05,pitch+my*MOUSE_SENS.y*SET.sens*(SET.invY?-1:1)));return;
  }
  if(drag&&e.pointerId===drag.id){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;yaw-=dx*.006*SET.sens;pitch=Math.min(1.1,Math.max(.05,pitch+dy*.005*SET.sens*(SET.invY?-1:1)));drag.x=e.clientX;drag.y=e.clientY;drag.moved+=Math.abs(dx)+Math.abs(dy);if(drag.bow&&drag.moved>(e.pointerType==='touch'?12:6)){drag.bow=false;atkHeld=false;if(bowT>=0&&bowT<BOWC.min)bowT=-1;}}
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
const bellBtn=document.getElementById('tBell');bellBtn?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();bellReq=true;});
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
    if(drag.bow){atkHeld=false;} // the archer drew on press: releasing looses
    else if(charCfg?.weapon==='bow'){}
    else     if(e.pointerType==='touch'?drag.moved<12&&performance.now()-drag.t0<250:drag.btn===0&&drag.moved<6)slashReq=true;
    drag=null;}
  if(joy&&e.pointerId===joy.id){joy=null;jv={x:0,y:0};joyHide();}
};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
cv.addEventListener('wheel',e=>{dist=Math.min(16,Math.max(4,dist+e.deltaY*.01));},{passive:true});

const ok=(x,z)=>yomi.inArea(x,z)?yomi.ok(x,z):lake.inArea(x,z)?(yomiSealed&&Math.abs(x-lake.sunk.x)<2.6&&z<lake.sunk.z+.8&&z>lake.sunk.z-1.5?false:lake.ok(x,z)):raiden.inArea(x,z)?(lakeSealed&&x<raiden.frost.x+.8&&Math.abs(z-raiden.frost.z)<3?false:raiden.ok(x,z)):taki.inArea(x,z)?(raiSealed&&z<taki.hall.z+.8&&z>taki.hall.z-6&&Math.abs(x-taki.hall.x)<3?false:taki.ok(x,z)):grove.inArea(x,z)?(moonSealed&&z<grove.moon.z+1&&Math.abs(x-grove.moon.x)<3?false:grove.ok(x,z)):shrine.inArea(x,z)?(backSealed&&z<shrine.back.z+.6&&Math.abs(x-shrine.back.x)<3&&z>shrine.back.z-12?false:shrine.ok(x,z)):(gateSealed&&z<GATE_B.z+.7&&z>-70)?false:x*x+z*z<26*26||(Math.abs(x)<2.8&&z<-13&&z>-38.5)||x*x+(z+50)*(z+50)<14*14;
const groundH=(x,z)=>{
  if(yomi.inArea(x,z))return yomi.groundH(x,z);
  if(lake.inArea(x,z))return lake.groundH(x,z);
  if(raiden.inArea(x,z))return raiden.groundH(x,z);
  if(taki.inArea(x,z))return taki.groundH(x,z);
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
  onHit:(d,amt,big)=>{if(d.F0&&(d.F0.tutor||d.F0.kata))tut.ev('hit');if(d.enemy&&!d.duel&&!(d.F0&&d.F0.fake))kiAdd(big?KI.big:KI.hit);hitStop=Math.max(hitStop,big?.09:.045);sfx.play('hit',{big,at:d.pos,vol:.9});shake=Math.max(shake,big?.12:.05);
    if(!thunderBusy&&d.enemy&&scrolls.has('raijin')&&++thunderN>=SCROLL_FX.thunderEvery&&t-thunderCd>.3){thunderN=0;thunderCd=t;thunderStrike(d);}},
  onKill:onSlain}); // 亀 Jade Shell
// a foe falls to us (combat), or to a friend in the same area (coop.js)
function onSlain(t){if(t&&t.F0&&t.F0.fake)return; // Shadow Split copies pay nothing
    emaki.kill(t);
    kiAdd(KI.kill);if(cursed('hunger')&&pDead<0&&php<PHP){const a=Math.min(8,PHP-php);php+=a;combat.number(pl.position.clone().setY(pl.position.y+2.1),'+'+Math.round(a),'heal');}if(t&&t.F&&t.F.elite&&!(hy&&hy.foes.includes(t)))eliteSlain(t); /* 百鬼夜行 elites pay no bounty */if(scrolls.has('turtle')&&pDead<0&&php<PHP){const a=Math.min(SCROLL_FX.heal,PHP-php);php+=a;combat.number(pl.position.clone().setY(pl.position.y+2.1),'+'+Math.round(a),'heal');}}
setSlowField((x,z,e)=>Math.min(omy?omy.slowAt(x,z):1,nuiFx?nuiFx.slowAt(x,z,e):1,coop.slowAt(x,z))); // 結界 Kekkai, 影縫い pins: our own, or a friend's
// 共闘 co-op (coop.js): friends in a room fight the same foes
const coop=createCoop({cycle:RINNE.cycle,online:()=>online,kekkai:KEKKAI,
  zones:{plateau:()=>enemies,shrine:()=>shrineFoes,grove:()=>groveFoes,takidera:()=>takiFoes,raiden:()=>raiFoes,lake:()=>lakeFoes,yomi:()=>yomiFoes},
  me:()=>({zone,alive:pDead<0&&travelT<0&&!intro,away:isPaused(),kf:omy?omy.fieldAt:0,kp:nuiFx?nuiFx.list():0,
    up:(pDead<0||rising)&&travelT<0,dn:downT>0&&!rising?Math.max(.1,Math.round(downT*10)/10):0,rv:resc?[resc.id,Math.min(1,Math.round(resc.t/RESCUE.hold*100)/100)]:0}),
  onHurt:(amt,dir,src)=>{if(!isPaused()&&travelT<0)playerAPI.hurt(amt,pl.position.clone().setY(pl.position.y+1.15),dir,src);},
  onSlain,onDeathblow:(e,k,d)=>onDeathblow(e,k,d),
  onGift:(e,z)=>{const id=scrollOf(e);if(id)scrolls.drop(id,e.pos.x,e.pos.z,z);}, // a boss slain while we were elsewhere: its scroll waits there
  onTogether:()=>showArea('<small>共闘</small>You fight side by side')});
// Ink scrolls (scrolls.js): bosses drop them, two can be equipped; I or the 巻 button opens the panel
// 旅の僧: the wandering monk (monk.js); created before applyScrolls first runs (his 数珠 beads add damage)
const monk=createMonks({scene,noInk,groundH:(x,z)=>groundH(x,z)});for(const z in MONK_SPOTS)solids.push({x:MONK_SPOTS[z].x,z:MONK_SPOTS[z].z,r:.55});
const scrolls=createScrolls({scene,noInk,groundH:(x,z)=>groundH(x,z),btn:document.getElementById('scrBtn'),panel:document.getElementById('scrolls'),
  onPick:(id,eq)=>{applyScrolls();if(id)sfx.play('chime');if(id)showArea('<small>巻物 &nbsp;'+SCROLLS[id].k+'</small>'+SCROLLS[id].name+'<br><span style="font-size:17px;letter-spacing:.08em">'+SCROLLS[id].desc+(eq?'':' &middot; press I to equip')+'</span>');}});
function applyScrolls(){combat.setMul((scrolls.has('oni')?SCROLL_FX.dmg:1)*(1+BEAD_DMG*monk.beads())*(furyT>0?CLUB.roar.dmg:1));setPostureMul(scrolls.has('yuki')?SCROLL_FX.pst:1);}
const clubPst=()=>scrolls.has('yuki')?SCROLL_FX.pst:1;
const cdMul=()=>(scrolls.has('kage')?SCROLL_FX.cd:1)*(cursed('wither')?1.4:1); // 影 Moon Shadow; 枯 Wither (輪廻 curse)
applyScrolls();
// Sound (audio.js): unlocked by the first gesture (browsers start audio suspended); M or the 音 button mutes
{const sb=document.getElementById('snd'),upd=()=>sb&&sb.classList.toggle('off',sfx.muted);upd();
  const un=()=>sfx.unlock();addEventListener('pointerdown',un,true);addEventListener('keydown',un,true);addEventListener('touchend',un,true);addEventListener('click',un,true);
  if(sb)sb.addEventListener('click',e=>{e.stopPropagation();sfx.unlock();sfx.toggle();upd();sb.blur();});
  addEventListener('keydown',e=>{if(e.code==='KeyM'&&!e.repeat&&!(e.target&&e.target.tagName==='INPUT')){sfx.toggle();upd();}});}
addEventListener('keydown',e=>{if(e.code==='KeyI'&&!e.repeat&&!monkOpen&&!(e.target&&e.target.tagName==='INPUT')){scrolls.show();if(scrolls.isOpen()&&document.exitPointerLock)document.exitPointerLock();}
  else if(e.code==='Escape'&&scrolls.isOpen())scrolls.show(false);});
// KI (気) + OUGI (奥義): your hits, kills and saved blows (parry, dodge, Kawarimi, Iai) fill the gauge
// under the HP bar; full, key 4 / the 奥 button unleashes the character's ultimate. Wanderer 一閃 Issen:
// an Iai dash at the nearest foe (iaiHit), then a wave that cuts every foe within OUGI.r. Shinobi 千本
// Senbon: his clones appear and OUGI.waves rings of OUGI.stars shuriken fly out on all sides.
// The glyph lands through #zan (zanGlyph). Gauge lost on death.
const KI={max:100,hit:3,big:6,kill:10,save:12};
const OUGI={r:8.5,dmg:[70,90],wave:.5,waves:3,stars:18,gap:.16,starDmg:[20,26],bowR:22,bowMax:8,bowGap:.12};
let ki=0,ougi=null;
const kiEl=document.getElementById('ki'),sk4=document.getElementById('sk4');
const kiNeed=()=>cursed('wither')?70:KI.max; // 枯 Wither: Ougi for 70
function kiAdd(n){if(pDead>=0||ougi||duelSrc)return; /* duels pay no Ki */n*=1+KI_PER*fox.count();/* 狐火 blessings */if(cursed('brittle'))n*=1.5;const was=ki;ki=Math.min(KI.max,ki+n);if(was<kiNeed()&&ki>=kiNeed()){sfx.play('chime',{pitch:.75,vol:.6});buzz(30);}}
let kiShown=-1;
function kiShow(){if(ki===kiShown)return;kiShown=ki;if(kiEl){kiEl.firstChild.style.width=(ki/KI.max*100)+'%';kiEl.classList.toggle('full',ki>=kiNeed());}if(sk4){sk4.classList.toggle('ready',ki>=kiNeed());sk4.style.setProperty('--cd',Math.max(0,1-ki/kiNeed()));}}
function zanGlyph(g){const z=document.getElementById('zan');if(!z)return;z.querySelector('b').textContent=g;z.classList.remove('on');void z.offsetWidth;z.classList.add('on');}
function startOugi(){
  const ki0=ki;  ki=0;ougi={t:0,n:0,hit:false,att:null};pInv=Math.max(pInv,1.6);slowT=Math.max(slowT,.9);shake=Math.max(shake,.2);
  sfx.play('gong');buzz([20,30,60]);const P=pl.position;
  if(club)startNaraku();
  else if(katana){zanGlyph('閃');let best=null,bd=OUGI.r*1.4;
    for(const t of combat.targets)if(t.enemy&&t.alive()){const d=Math.hypot(t.pos.x-P.x,t.pos.z-P.z);if(d<bd){bd=d;best=t;}}
    iaiHit(P,best,'一閃');ougi.att=combat.attack(OUGI.dmg,true);}
  else if(omy){zanGlyph('封');omy.pentagram(P.x,P.z,OMY.starR);ougi.att=combat.attack(OUGI.dmg,true);ougi.star={x:P.x,z:P.z}; /* hits where it was drawn */sfx.play('seal');}
  else if(yumi&&!combat.targets.some(t=>t.enemy&&t.alive()&&Math.hypot(t.pos.x-P.x,t.pos.z-P.z)<OUGI.bowR)){ki=ki0;ougi=null;pInv=0;slowT=0;showArea('<small>天弓</small>No foe within reach');return;} // keep the Ki
  else if(yumi){zanGlyph('弓');bowT=-1; // 天弓: an arrow from the sky for every foe in reach, nearest first
    ougi.list=combat.targets.filter(t=>t.enemy&&t.alive()&&Math.hypot(t.pos.x-P.x,t.pos.z-P.z)<OUGI.bowR).sort((a,b)=>Math.hypot(a.pos.x-P.x,a.pos.z-P.z)-Math.hypot(b.pos.x-P.x,b.pos.z-P.z)).slice(0,OUGI.bowMax);}
  else{zanGlyph('千');clones&&clones.spawn(P,face);sfx.play('poof');}
  tut.ev('ougi');}
function updateOugi(dt){
  const o=ougi;o.t+=dt;const P=pl.position;
  if(o.naraku){updateNaraku(o,P);return;}
  if(o.star){ // 五芒星: everything inside the star is struck once, its posture loaded
    if(!o.hit&&o.t>=OMY.starHit){o.hit=true;sfx.play('zan');shake=Math.max(shake,.35);
      const S=o.star;for(const t of combat.targets)if(t.enemy&&t.alive()&&Math.hypot(t.pos.x-S.x,t.pos.z-S.z)<OMY.starR+(t.r||.4)&&Math.abs(t.pos.y-P.y)<3){
        combat.hit(o.att,t,t.pos.clone().setY(t.pos.y+1.2),new THREE.Vector3(t.pos.x-S.x,0,t.pos.z-S.z).normalize());if(t.alive()&&t.addPosture)t.addPosture(OMY.starPst);omy.burst(t.pos.clone().setY(t.pos.y+1),1.4);}}
    if(o.t>OMY.starHit+.5)ougi=null;return;}
  if(o.list){ // 天弓
    while(o.n<o.list.length&&o.t>=.25+o.n*OUGI.bowGap){const t=o.list[o.n++];if(!t.alive())continue;
      const tp=t.pos.clone();tp.y+=(t.h[0]+t.h[1])*.5;const p=tp.clone().add(new THREE.Vector3(1.5,16,.8));
      yumi.shoot(p,tp.clone().sub(p),combat.attack(OUGI.dmg,true),{speed:60,grav:0,life:1,red:true,scale:1.3});sfx.play('twang',{pitch:.7+o.n*.05});}
    if(o.t>.6+o.list.length*OUGI.bowGap)ougi=null;return;}
  if(katana){
    if(!o.hit&&o.t>=OUGI.wave){o.hit=true;sfx.play('zan');shake=Math.max(shake,.35);
      for(let i=0;i<16;i++){const a=i/16*Math.PI*2;combat.splash(P.x+Math.sin(a)*OUGI.r*.6,P.z+Math.cos(a)*OUGI.r*.6,1.2,6);}
      for(const t of combat.targets)if(t.enemy&&t.alive()&&Math.hypot(t.pos.x-P.x,t.pos.z-P.z)<OUGI.r+(t.r||.4)&&Math.abs(t.pos.y-P.y)<3)
        combat.hit(o.att,t,t.pos.clone().setY(t.pos.y+1.2),new THREE.Vector3(t.pos.x-P.x,0,t.pos.z-P.z).normalize());}
    if(o.t>OUGI.wave+.3)ougi=null;}
  else{
    while(o.n<OUGI.waves&&o.t>=.15+o.n*OUGI.gap){const att=combat.attack(OUGI.starDmg,false),p=P.clone();p.y+=1.2;
      for(let i=0;i<OUGI.stars;i++){const a=i/OUGI.stars*Math.PI*2+o.n*.17;starOut(p.clone(),new THREE.Vector3(Math.sin(a),-.02,Math.cos(a)),att,THROW.speed);}
      sfx.play('throw',{pitch:.8+o.n*.15});o.n++;}
    if(o.n>=OUGI.waves)ougi=null;}}
// 雷 Thunder Seal (scrolls.js): every 3rd hit on a foe calls a bolt down on it and on up to two more
// foes within thunderR of it (one attack: each struck once; no chain reaction while it runs)
let thunderN=0,thunderBusy=false,thunderCd=0; // thunderCd: at most one strike every .3 s (Tornado + clone stars hit fast)
function thunderStrike(t0){
  thunderBusy=true;const att=combat.attack(SCROLL_FX.thunderDmg,false),P=pl.position;att.auto=true; // auto: never a deathblow
  const hit=combat.targets.filter(t=>t.enemy&&(t===t0||t.alive())&&Math.hypot(t.pos.x-t0.pos.x,t.pos.z-t0.pos.z)<SCROLL_FX.thunderR)
    .sort((a,b)=>(a===t0?-1:b===t0?1:Math.hypot(a.pos.x-t0.pos.x,a.pos.z-t0.pos.z)-Math.hypot(b.pos.x-t0.pos.x,b.pos.z-t0.pos.z))).slice(0,3);
  for(const t of hit){bossFx.bolt(t.pos.x,t.pos.z,null);sfx.play('thunder',{at:t.pos,vol:.5});
    if(t.alive())combat.hit(att,t,t.pos.clone().setY(t.pos.y+1.2),new THREE.Vector3(t.pos.x-P.x,0,t.pos.z-P.z).normalize());}
  thunderBusy=false;
}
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
  sfx.play('slam',{vol:.6,pitch:1.3});sfx.play('whoosh',{k:1.5});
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
  if(!sealPop&&sealT>=SEAL.pop){sealPop=true;clones.spawn(pl.position,face);sfx.play('poof');shake=Math.max(shake,.1);}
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
// 羅刹 RASETSU (CHARS.rasetsu, weapon 'club'; numbers and effects in rasetsu.js). `katana` is his kanabō, so carry, swings,
// guard and parry are the Wanderer's with CLUB's poses: clubSetup() (from loadPlayer, before the body is dressed) swaps
// SWINGS[0..2], CARRY and BLADE. `rs` = what his own skills are doing: 'senpu' (key 1: whirls `turns` times, each turn its
// own attack, can walk) or 'roar' (key 3: foes in r reel and lose posture, then `furyT` s of fury), w = pose weight
// (parryPose takes the arms from it). Key 2 = Brutal Smash: SWINGS[BRUTAL..+2], rooted; pressing
// 2 again (`brutalNext`) chains the next one, the third opens a `rift` (its own attack, run by updateRs). Ougi 奈落 Naraku: he leaps, SWINGS[4] comes down and
// a wave runs out to CLUB.ougi.r. Passive `iron`: that share of blows does 40% and does not move him.
let rs=null,rsFx=null,clubHit=false,brutalNext=false,rift=null;const BRUTAL=5,brutalOn=()=>club&&slashT>=0&&slashIdx>=BRUTAL;
function clubSetup(){
  club=true;CLUB.swings.forEach((sw,i)=>SWINGS[i]=sw);SWINGS[4]=CLUB.naraku;CLUB.brutal.swings.forEach((sw,i)=>SWINGS[BRUTAL+i]=sw);for(const sw of[...CLUB.swings,CLUB.naraku,...CLUB.brutal.swings]){sw.H=sw.hand.map(_v);sw.D=sw.dir.map(a=>_v(a).normalize());}
  Object.assign(CARRY,CLUB.carry);Object.assign(BLADE,{tip:CLUB.len,trail:[.45,CLUB.len],ink:[.35,CLUB.len],smash:.95,fat:CLUB.fat});
  PHP=hitoMax();php=PHP;rsFx=createRasetsu({scene,noInk,groundH,ok,combat});
  const set=(id,k,t,h)=>{const b=document.getElementById(id);k.el=b;if(b){b.title=t;b.innerHTML=h;}};SKILLS.thrust.el=SKILLS.spike.el=SKILLS.iai.el=null;
  set('sk1',SKILLS.senpu,'Senpu, the whirlwind (1)','旋<b>1</b><small>Senpu</small>');set('sk2',SKILLS.brutal,'Brutal Smash (2): press again for a second and a third smash','猛<b>2</b><small>Brutal Smash</small>');
  set('sk3',SKILLS.roar,'Kikoku, the oni roar: foes reel, then 8 s of fury (3)','哭<b>3</b><small>Kikoku</small>');
  const hud=document.getElementById('hud');if(hud)hud.innerHTML=hud.innerHTML.replace(/click slash.*?Iai Counter/,'click swing the club (×3, the third shakes the ground) · 1 Senpu (whirl) · 2 Brutal Smash (press again: ×3, the third splits the floor) · 3 Kikoku (roar)');
  const ta=document.getElementById('tAtk');if(ta)ta.innerHTML='砕<small>Smash</small>';}
SKILLS.senpu={instant:true,cd:CLUB.senpu.cd,el:null,cdLeft:0,start(){rs={k:'senpu',t:0,w:0,n:-1,att:null,yaw:0};}};
SKILLS.roar={instant:true,cd:CLUB.roar.cd,el:null,cdLeft:0,start(){rs={k:'roar',t:0,w:0,done:false};}};
SKILLS.brutal={instant:true,cd:CLUB.brutal.cd,el:null,cdLeft:0,start(){brutalNext=false;startSwing(BRUTAL,false);}};
// 羅刹 effects for the friends: rsSend() lists one in our next packets, rsSeen() draws a friend's on our own copy of the
// effects (rsView, made on the first one; visual only, no attack). q quake, r rift, w whirl dust, o roar, n Naraku, f fury.
let rsView=null,rsVR=null,rsWT=0;const rsFury=new Map();
function rsSend(k,...a){online&&online.fx(k,a);}
function rsSeen(k,a,P){
  const fin=v=>Number.isFinite(v)&&Math.abs(v)<1e5,[x,y,z]=a;if(!a.slice(0,3).every(fin)||!P.root)return;
  if(Math.hypot(x-P.root.position.x,z-P.root.position.z)>12)return; // only next to them
  if(!rsView)rsView=createRasetsu({scene,noInk,groundH,ok,combat});const V=rsView,cl=(v,a,b)=>Math.max(a,Math.min(b,fin(v)?v:a));
  if(k==='q'){V.quake(x,z,cl(y,.5,6),a[3]>0?1:0);sfx.play('slam',{at:new THREE.Vector3(x,P.root.position.y,z),pitch:.9});}
  else if(k==='r'){const l=Math.hypot(a[1],a[3]);if(!(l>.01))return;const fx=a[1]/l,fz=a[3]/l;V.riftFrom(x,z,fx,fz,CLUB.brutal.rift.len);rsVR={d:0};
    V.spikes.burst(x,z,fx,fz,{hit:new Set()},{lanes:[-.30,.30],tall:.62});}
  else if(k==='w')V.swirl(x,z,1.6);
  else if(k==='o')V.shout(x,y,z,cl(a[3],1,8));
  else if(k==='n'){V.quake(x,z,5.2,1);V.spikes.ring(x,z,{hit:new Set()},{waves:5,first:1.5,gap:1.75,speed:CLUB.ougi.speed,h:[1.1,1.7],r:[.2,.3]});}
  else if(k==='f')rsFury.set(P,performance.now()/1000+cl(a[3],0,20));}
function rsViewTick(dt){
  if(!rsView)return;const now=performance.now()/1000;let fp=null,fk=0;
  for(const[P,u]of rsFury){if(u<now||!P.root||!P.root.visible){rsFury.delete(P);continue;}fp=P.root.position;fk=Math.min(1,(u-now)/.6);break;}
  if(rsVR){rsVR.d+=CLUB.brutal.rift.speed*dt;rsView.riftTo(Math.min(CLUB.brutal.rift.len,rsVR.d));if(rsVR.d>=CLUB.brutal.rift.len)rsVR=null;}
  rsView.update(dt,fp||_v0,fk,now);}
const _v0=new THREE.Vector3();
function endRs(all){brutalNext=false;if(all)rift=null;if(rs&&rs.k==='senpu')body.rotation.y=face;rs=null;if(ougi&&ougi.naraku){body.position.y=0;ougi=null;}if(all){if(furyT>0){furyT=-1;applyScrolls();}rsFx&&rsFx.reset();}}
// the ground under the club's head gives way: whatever the blow itself missed within r is caught by it
function clubSmash(r,att,n=-1){ // n: 0..2 = Brutal Smash, louder each time
  katana.updateWorldMatrix(true,false);katana.localToWorld(_sp.set(0,BLADE.smash,0));if(!ok(_sp.x,_sp.z))_sp.lerp(pl.position,.5);
  rsFx.quake(_sp.x,_sp.z,r,n>0?1:0);rsSend('q',_sp.x,r,_sp.z,n>0?1:0);sfx.play('slam',{pitch:n<0?1.05:.95-.12*n});combat.area(att,_sp.x,_sp.z,r);
  shake=Math.max(shake,n<0?.3:.36+.14*n);hitStop=Math.max(hitStop,n<0?.06:.07+.03*n);buzz(n<0?25:30+20*n);
  if(n>=0&&SWINGS[BRUTAL+n].rift){const G=CLUB.brutal.rift,fx=Math.sin(face),fz=Math.cos(face);
    rift={x:_sp.x,z:_sp.z,y:pl.position.y,fx,fz,d:0,att:combat.attack(G.dmg,true)};rift.att.pst=G.pst*clubPst();rift.att.auto=true; /* never a deathblow: the smashes are */
    rsFx.riftFrom(_sp.x,_sp.z,fx,fz,G.len);rsSend('r',_sp.x,fx,_sp.z,fz);rsFx.spikes.burst(_sp.x,_sp.z,fx,fz,{hit:new Set()},{lanes:[-.30,.30],tall:.62});sfx.play('thunder',{vol:.45,pitch:.8});}}
function updateRift(dt){ // it tears forward; each foe is struck once, when it gets there
  const G=CLUB.brutal.rift,o=rift;o.d=Math.min(G.len,o.d+G.speed*dt);rsFx.riftTo(o.d);
  for(const e of combat.targets)if(e.enemy&&e.alive()&&!o.att.hit.has(e)&&Math.abs(e.pos.y-o.y)<2.5){
    const x=e.pos.x-o.x,z=e.pos.z-o.z,f=x*o.fx+z*o.fz,s=Math.abs(x*o.fz-z*o.fx),r=e.r||.4;
    if(f>-.3&&f<o.d+r&&s<G.w+G.grow*Math.max(0,f)+r)combat.hit(o.att,e,e.pos.clone().setY(e.pos.y+1.1),new THREE.Vector3(o.fx,0,o.fz));}
  if(o.d>=G.len)rift=null;}
function clubHurt(amt,p,src,iron){
  if(furyT>0)amt*=CLUB.roar.hurt;
  if(iron){amt*=.4;combat.number(p.clone().setY(p.y+.4),'鉄','dodge');sfx.play('clang',{pitch:.55,vol:.6});sparks.burst(p,new THREE.Vector3(0,1,0),10);src&&src.addPosture&&src.addPosture(6);}
  return Math.max(1,Math.round(amt));}
function rsBody(){ // the spine's share: leaning back to roar, hunched into the whirl
  const b=rs.k==='roar'?-.36*rs.w+.10*rs.w*Math.sin(rs.t*46)*.25:.22*rs.w;body.getWorldQuaternion(_bq);_X1.set(1,0,0).applyQuaternion(_bq);
  [spine,spine1,chest].forEach((q,i)=>{if(!q)return;slashSaved.push([q,q.quaternion.clone()]);rotateWorld(q,_qt.setFromAxisAngle(_X1,b*SPINE_SHARE[i]));});
  if(neck){slashSaved.push([neck,neck.quaternion.clone()]);rotateWorld(neck,_qt.setFromAxisAngle(_X1,rs.k==='roar'?-.22*rs.w:-.5*b));}}
function updateRs(dt){
  const P=pl.position;
  if(rs){const C=CLUB[rs.k];rs.t+=dt;const T=rs.t;
    if(T>=C.dur+(C.out||.3)||pDead>=0)endRs();
    else{rs.w=_sm(T/(C.in||.16))*(1-_sm((T-C.dur)/(C.out||.3)));
      if(rs.k==='senpu'){const u=Math.max(0,Math.min(1,(T-C.in*.6)/(C.dur-C.in*.6+.12))),e=u<.12?u*u/.24:u>.88?1-(1-u)*(1-u)/.24*.88/.88:u; // spun up, even, spun down
        rs.yaw=Math.min(1,e)*C.turns*Math.PI*2;body.rotation.y=face+rs.yaw;
        const n=Math.min(C.turns-1,Math.floor(rs.yaw/(Math.PI*2)));
        if(u>0&&u<1){if(n>rs.n){rs.n=n;rs.att=combat.attack(C.dmg,n===C.turns-1);rs.att.pst=C.pst*clubPst();sfx.play('swish',{k:1.6,pitch:.62+.06*n});sfx.play('whoosh',{pitch:.7,vol:.5});}
          if(dt>0){combat.area(rs.att,P.x,P.z,C.r);rsFx.swirl(P.x,P.z,1.6);if((rsWT-=dt)<=0){rsWT=.1;rsSend('w',P.x,0,P.z);}}}}
      else if(!rs.done&&T>=C.at){rs.done=true;furyT=C.fury;applyScrolls();
        sfx.play('roar',{pitch:1.25});sfx.play('gong',{pitch:.8,vol:.5});shake=Math.max(shake,.4);buzz([40,30,60]);rsFx.shout(P.x,P.y,P.z,C.r*.5);rsSend('o',P.x,P.y,P.z,C.r*.5,C.fury);rsSend('f',P.x,P.y,P.z,C.fury);combat.number(P.clone().setY(P.y+2.5),'鬼哭','hurt');
        for(const e of combat.targets)if(e.enemy&&!e.duel&&e.alive()&&Math.hypot(e.pos.x-P.x,e.pos.z-P.z)<C.r&&Math.abs(e.pos.y-P.y)<3){
          e.addPosture&&e.addPosture(C.posture);const d=new THREE.Vector3(e.pos.x-P.x,0,e.pos.z-P.z);if(d.lengthSq()<1e-4)d.set(0,0,1);if(e.alive())e.parried&&e.parried(d.normalize(),true);}}}}
  if(furyT>0){furyT-=dt;if(furyT<=0){furyT=-1;applyScrolls();sfx.play('poof',{vol:.4});}}
  if(rift&&dt>0)updateRift(dt);
  SKILLS.roar.el?.classList.toggle('armed',furyT>0);SKILLS.brutal.el?.classList.toggle('armed',brutalOn()&&(brutalNext||slashIdx<BRUTAL+2&&slashT>SWINGS[slashIdx].t.wind));
  rsFx.update(dt,P,furyT>0?Math.min(1,furyT/.6):0,t);}
function startNaraku(){zanGlyph('落');endRs();startSwing(4,false);ougi.naraku=true;ougi.r=0;ougi.att=combat.attack(CLUB.ougi.dmg,true);slashAtt=null;sfx.play('roar',{pitch:1.1,vol:.7});} // (the wave does the damage, not the club)
function updateNaraku(o,P){
  const T=CLUB.naraku.t,O=CLUB.ougi,s=slashT<0?9:slashT;
  body.position.y=s<T.strike?O.leap*Math.sin(Math.PI*Math.min(1,Math.pow(s/T.strike,.8)))**.9:0;
  if(s<T.strike)return;
  if(!o.hit){o.hit=true;o.t0=o.t;body.position.y=0;katana.updateWorldMatrix(true,false);katana.localToWorld(_sp.set(0,BLADE.smash,0));if(!ok(_sp.x,_sp.z))_sp.copy(P);o.x=_sp.x;o.z=_sp.z;
    rsSend('n',o.x,0,o.z);rsFx.quake(o.x,o.z,5.2,1);rsFx.spikes.ring(o.x,o.z,{hit:new Set()},{waves:5,first:1.5,gap:1.75,speed:O.speed,h:[1.1,1.7],r:[.2,.3]});
    sfx.play('slam',{pitch:.7});sfx.play('thunder',{vol:.5});sfx.play('zan');shake=Math.max(shake,.7);hitStop=Math.max(hitStop,.16);buzz([60,30,90]);}
  o.r=Math.min(O.r,(o.t-o.t0)*O.speed+1.6); // the wave runs out; each foe is struck once, when it gets there
  for(const e of combat.targets)if(e.enemy&&e.alive()&&!o.att.hit.has(e)&&Math.abs(e.pos.y-P.y)<3&&Math.hypot(e.pos.x-o.x,e.pos.z-o.z)<o.r+(e.r||.4)){
    const d=new THREE.Vector3(e.pos.x-o.x,0,e.pos.z-o.z);if(d.lengthSq()<1e-4)d.set(0,0,1);combat.hit(o.att,e,e.pos.clone().setY(e.pos.y+1.2),d.normalize());if(e.alive()&&e.addPosture)e.addPosture(CLUB.ougi.posture);}
  if(o.r>=O.r&&slashT<0)ougi=null;}
// 弓取り YUMITORI (CHARS.archer, weapon 'bow'): no katana. Press the attack to draw, HOLD to charge, let go to
// loose (yumi.js arrows). BOWC.min s is the quickest shot; at BOWC.full s the draw is full (gold flash): the arrow
// pierces and hits big. Walks (no run) at BOWC.slow while drawing; aims like the shuriken (lock-on, then the best
// target in the cone, under shift lock the crosshair). Pose: both arms by ik2 in the torso frame (left = the bow
// arm out toward the aim, right = the draw hand, nock → cheek by the draw), the bow posed from both hands.
// Skill 1 矢の雨 Rain of Arrows (`SKILLS.rain`): an arrow shot skyward, then RAIN.n arrows fall in a gold circle on
// the target spot, one attack per RAIN.wave s. Skill 2 鏑矢 Kabura-ya (`SKILLS.kabura`): a quick whistling red
// arrow; where it hits, a shriek: every foe within KABURA.r takes posture and is caught out (parried()).
// Skill 3 影縫い Kage-nui (`SKILLS.nui`): he leaps back NUI.dist m (safe in the air) and at the top looses up to three
// arrows at once, at his mark and the foes nearest it; a foe hit has its shadow stitched to the ground (kagenui.js):
// NUI.pin = [seconds, share of time it keeps] for a shade / an elite / a boss (a blow already telegraphed still lands).
// Ougi 天弓 (startOugi bow branch): one red arrow from the sky to each foe within OUGI.bowR, OUGI.bowGap apart.
const _bqi=new THREE.Quaternion(),_bAt=new THREE.Vector3();
const BOWC={tip:.35,min:.32,full:1.05,slow:.5,rec:.28,dmg:[11,15],fullDmg:[30,38],range:30,
  L:[.12,1.42,.6],Lup:[.1,1.85,.42],R0:[.06,1.4,.5],R1:[-.08,1.56,.02],poleL:[.7,-.6,-.1],poleR:[-.9,.2,-.6]};
const ARAIN={cd:10,up:.35,fall:.75,dur:1.3,n:30,r:3.4,wave:.26,dmg:[8,11],h:14},
  KABURA={cd:7,draw:.42,dmg:[22,28],r:6,pst:30},
  NUI={cd:9,dur:.62,rel:.30,dist:4.6,h:1.05,inv:.6,dmg:[16,21],n:3,range:20,near:8,cone:1.0,fan:.2,pin:{shade:[3.2,.1],elite:[2.6,.25],boss:[2.2,.5]}};
let yumi=null,bowT=-1,bowRec=0,bowW=0,bowK=0,bowFull=false,atkHeld=false,drawReq=false,bowTgt=null,bowUp=0;
let nui=null,nuiFx=null;const _nA=new THREE.Vector3(),_nP=new THREE.Vector3(),_nT=new THREE.Vector3(); // nui: {t,dir,shot,tg}
let arain=null,kabura=null,bowFist=null; // bowFist: {L,R} fistOf() both hands
const _bU=new THREE.Vector3(),_bF=new THREE.Vector3(),_bC=new THREE.Vector3(),_bQ=new THREE.Quaternion(),_bQ2=new THREE.Quaternion(),_bM=new THREE.Matrix4(),_bUP=new THREE.Vector3(0,1,0);
const _bL=new THREE.Vector3(),_bR=new THREE.Vector3(),_bA=new THREE.Vector3(),_bT=new THREE.Vector3();
addEventListener('mousedown',e=>{if(e.button===0)atkHeld=true;});
addEventListener('mouseup',e=>{if(e.button===0)atkHeld=false;});
addEventListener('blur',()=>{atkHeld=false;});
{const ta=document.getElementById('tAtk');if(ta){ta.addEventListener('pointerdown',()=>{atkHeld=true;});
  for(const ev of['pointerup','pointercancel','pointerleave'])ta.addEventListener(ev,()=>{atkHeld=false;});}}
// where an arrow goes: the target's chest, the crosshair under shift lock, else straight ahead
function bowDir(from,out){const t=bowTgt&&bowTgt.alive()?bowTgt:null;
  if(t){out.copy(t.pos);out.y+=t.h[0]+(t.h[1]-t.h[0])*.6;out.sub(from);const d=Math.hypot(out.x,out.z),sp=bowT>=BOWC.full?56:44;
    out.y+=.5*GRAV_ARROW*(d/sp)**2;out.normalize();} /* chest high, lifted by the arrow's drop */
  else if(shiftLock){cam.getWorldDirection(out);out.multiplyScalar(30).add(cam.position).sub(from).normalize();}
  else out.set(Math.sin(face),0,Math.cos(face));return out;}
function bowOrigin(out){if(rHand){rHand.getWorldPosition(out);}else{out.copy(pl.position);out.y+=1.5;}return out;}
function loose(){
  const full=bowT>=BOWC.full;bowOrigin(_bR);bowDir(_bR,_bA);
  const att=combat.attack(full?BOWC.fullDmg:BOWC.dmg,full);
  yumi.shoot(_bR.clone().addScaledVector(_bA,.3),_bA,att,{pierce:full,speed:full?56:44});
  sfx.play('twang',{pitch:full?.85:1.1,vol:full?1:.8});if(full){shake=Math.max(shake,.06);}
  bowT=-1;bowRec=BOWC.rec;bowFull=false;}
// logic (frame()): draw / charge / loose, facing
function updateBow(dt){
  if(!yumi)return;yumi.update(dt);nuiFx.update(dt);if(dt<=0)return; // paused (photo / settings / emaki): no draw, no loose, no turning
  if(drawReq&&bowT<0&&bowRec<=0&&!(arain&&!arain.shot)&&!kabura&&!nui&&pDead<0&&rollT<0){bowT=0;bowFull=false;sfx.play('creak',{vol:.6});}
  drawReq=false;
  if(bowRec>0)bowRec-=dt;
  if(bowT>=0){
    if(pDead>=0||rollT>=0||skillT>=0){bowT=-1;}
    else{bowT+=dt;bowTgt=bowRange();
      if(!bowFull&&bowT>=BOWC.full){bowFull=true;sfx.play('chime',{pitch:1.6,vol:.5});const c=pl.position.clone();c.y+=1.5;sparks.flash(c);}
      if(bowTgt&&!shiftLock){face=Math.atan2(bowTgt.pos.x-pl.position.x,bowTgt.pos.z-pl.position.z);}
      if(!atkHeld&&bowT>=BOWC.min)loose();}}
  updateRain(dt);updateKabura(dt);}
function bowRange(){return throwTarget(BOWC.range);}
// pose (animate(), after the mixer): IK both arms, then the bow from the hands
function poseBow(dt){
  if(!yumi)return;
  const drawing=bowT>=0||(arain&&arain.t<ARAIN.up+.15)||(kabura&&kabura.t<KABURA.draw+.1)||(nui&&nui.t<NUI.rel+.12);
  bowW+=((drawing?1:0)-bowW)*Math.min(1,dt*(drawing?14:7));
  const want=bowT>=0?Math.min(1,bowT/.3):arain?Math.min(1,arain.t/ARAIN.up):kabura?Math.min(1,kabura.t/KABURA.draw):nui&&!nui.shot?Math.min(1,nui.t/(NUI.rel*.8)):0;
  bowK+=(want-bowK)*Math.min(1,dt*(want>bowK?18:30));
  bowUp+=((arain&&arain.t<ARAIN.up+.15?1:0)-bowUp)*Math.min(1,dt*10);
  if(bowW>.01&&uArm&&lArm&&pDead<0){
    for(const b of[uArm,fArm,rHand,lArm,lFore,lHand])slashSaved.push([b,b.quaternion.clone()]);
    torsoFrame();
    // the fist round the grip: its pole axis up, its knuckles toward the aim
    let hq=null;if(bowFist){lHand.getWorldPosition(_bL);bowAim(_bL,_bA);_bU.copy(_bUP).addScaledVector(_bA,-_bA.y);if(_bU.lengthSq()<1e-3)_bU.set(-Math.sin(face),0,-Math.cos(face));_bU.normalize();
      hq=_bQ.setFromRotationMatrix(_bM.makeBasis(_bC.crossVectors(_bU,_bA),_bU,_bA)).multiply(_bqi.copy(bowFist.L.q).invert());}
    // left (bow) arm: out toward the aim; right: from the nock to the cheek
    _T.fromArray(BOWC.L).lerp(_bT.fromArray(BOWC.Lup),bowUp);toTorso(_T);lHand.getWorldPosition(_H);_T.lerp(_H,1-bowW);
    lArm.getWorldPosition(_S);lFore.getWorldPosition(_E);_P.set(...BOWC.poleL).applyQuaternion(_tq).add(_S).lerp(_E,1-bowW);
    if(hq)hq=_bQ.copy(lHand.getWorldQuaternion(_bQ2).slerp(hq,bowW)); // ik2 sets the hand's turn at full strength: eased in here
    ik2(lArm,lFore,lHand,_T,_P,ARM.L,hq,bowW);
    _T.fromArray(BOWC.R0).lerp(_bT.fromArray(BOWC.R1),bowK);if(bowUp>0)_T.y+=.25*bowUp;toTorso(_T);rHand.getWorldPosition(_H);_T.lerp(_H,1-bowW);
    uArm.getWorldPosition(_S);fArm.getWorldPosition(_E);_P.set(...BOWC.poleR).applyQuaternion(_tq).add(_S).lerp(_E,1-bowW);
    ik2(uArm,fArm,rHand,_T,_P,ARM.R,null,bowW);}}
// the bow itself, from the hands as they end up (after the roll's and the death's poses, before rendering)
function poseYumi(){
  if(!yumi)return;body.updateMatrixWorld(true);
  lHand.getWorldPosition(_bL);rHand.getWorldPosition(_bR);
  bowAim(_bL,_bA);let up=null;
  if(bowFist){ // in the fist: carried along it (tipped up a little), swinging upright and onto the aim as he draws
    const L=bowFist.L;_bL.copy(L.p).applyMatrix4(lHand.matrixWorld);_bR.copy(bowFist.R.p).applyMatrix4(rHand.matrixWorld);lHand.getWorldQuaternion(_bQ);
    _bU.copy(L.a).applyQuaternion(_bQ);_bU.y+=BOWC.tip;_bU.normalize();_bF.copy(L.f).applyQuaternion(_bQ);
    _bU.lerp(_bUP,bowW).normalize();_bA.lerp(_bF,1-bowW);if(_bA.lengthSq()<1e-3)_bA.copy(_bF);_bA.addScaledVector(_bU,-_bA.dot(_bU)*(1-bowW)).normalize();up=_bU;}
  yumi.pose(_bL,_bR,_bA,bowW>.3?bowK:0,up);}
function bowAim(from,out){ // straight ahead at rest, onto the target as he draws, skyward for the rain (bowUp); blended, so the wrist never jumps
  out.set(Math.sin(face),0,Math.cos(face));if(bowW>.01){_bAt.copy(out);bowDir(from,out);out.lerp(_bAt,1-bowW).normalize();}
  if(bowUp>.001)out.lerp(_bAt.set(Math.sin(face)*.35,1,Math.cos(face)*.35).normalize(),bowUp).normalize();return out;}
// 矢の雨 Rain of Arrows
SKILLS.rain={instant:true,cd:ARAIN.cd,el:null,cdLeft:0,
  start(){bowT=-1;const t=lockT&&lockT.alive()?lockT:bowRange();
    const c=t?t.pos.clone():pl.position.clone().add(new THREE.Vector3(Math.sin(face)*8,0,Math.cos(face)*8));
    if(t&&!shiftLock)face=Math.atan2(t.pos.x-pl.position.x,t.pos.z-pl.position.z);
    arain={t:0,c,tgt:t,shot:false,n:0,att:null,wave:-1,ring:bossFx.circle(c.x,c.z,ARAIN.r,ARAIN.fall+.2,[.85,.68,.25])};}};
function updateRain(dt){
  if(!arain)return;const R=arain;R.t+=dt;
  if(R.t<ARAIN.fall&&R.tgt&&R.tgt.alive()){R.c.x+=(R.tgt.pos.x-R.c.x)*Math.min(1,dt*6);R.c.z+=(R.tgt.pos.z-R.c.z)*Math.min(1,dt*6);R.ring&&R.ring.move(R.c.x,R.c.z);} // the circle follows its mark until the arrows fall
  if(!R.shot&&R.t>=ARAIN.up){R.shot=true;bowOrigin(_bR);sfx.play('twang',{pitch:.7});
    yumi.shoot(_bR.clone(),new THREE.Vector3(Math.sin(face)*.25,1,Math.cos(face)*.25),null,{speed:34,grav:0,life:.7,red:true});}
  const ft=R.t-ARAIN.fall;
  if(ft>=0){const want=Math.min(ARAIN.n,Math.floor(ft/ARAIN.dur*ARAIN.n));
    while(R.n<want){const wv=Math.floor(ft/ARAIN.wave);if(wv!==R.wave){R.wave=wv;R.att=combat.attack(ARAIN.dmg,false);}
      const a=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*ARAIN.r,x=R.c.x+Math.cos(a)*r,z=R.c.z+Math.sin(a)*r;
      const p=new THREE.Vector3(x+1.2,groundH(x,z)+ARAIN.h,z+.6);
      yumi.shoot(p,new THREE.Vector3(-1.2,-ARAIN.h,-.6),R.att,{speed:36,grav:0,life:1});R.n++;
      if(R.n%5===0)sfx.play('whoosh',{at:p.setY(groundH(x,z)+1),vol:.5,pitch:1.4});}}
  if(ft>ARAIN.dur+.3||pDead>=0){R.ring&&R.ring.end&&R.ring.end();arain=null;}}
// 鏑矢 Kabura-ya
SKILLS.kabura={instant:true,cd:KABURA.cd,el:null,cdLeft:0,
  start(){bowT=-1;bowTgt=lockT&&lockT.alive()?lockT:bowRange();
    if(bowTgt&&!shiftLock)face=Math.atan2(bowTgt.pos.x-pl.position.x,bowTgt.pos.z-pl.position.z);kabura={t:0};}};
function updateKabura(dt){
  if(!kabura)return;kabura.t+=dt;
  if(kabura.t>=KABURA.draw){kabura=null;if(pDead>=0)return;bowOrigin(_bR);bowDir(_bR,_bA);
    sfx.play('twang',{pitch:.8});sfx.play('charge',{pitch:2.4,vol:.7,dur:.6}); // the whistle
    yumi.shoot(_bR.clone().addScaledVector(_bA,.3),_bA,combat.attack(KABURA.dmg,true),{speed:38,red:true,scale:1.2,onHit:kaburaShriek});}}
// 影縫い Kage-nui
SKILLS.nui={instant:true,cd:NUI.cd,el:null,cdLeft:0,
  start(){bowT=-1;bowFull=false;const P=pl.position;bowTgt=nuiMark();
    if(bowTgt&&!shiftLock)face=Math.atan2(bowTgt.pos.x-P.x,bowTgt.pos.z-P.z);
    nui={t:0,x:-Math.sin(face),z:-Math.cos(face),shot:false,s:0};pInv=Math.max(pInv,NUI.inv);pKnock.set(0,0);
    sfx.play('jump');combat.splash(P.x,P.z,.9,3);}};
// away from the nearest threat, also one behind him (under shift lock: the crosshair's way)
function nuiMark(){
  if(shiftLock||lockT&&lockT.alive())return bowRange();let b=null,bd=NUI.near;
  for(const t of combat.targets){if(!t.enemy||!t.alive()||Math.abs(t.pos.y-pl.position.y)>2.5)continue;const d=Math.hypot(t.pos.x-pl.position.x,t.pos.z-pl.position.z);if(d<bd){bd=d;b=t;}}
  return b||bowRange();}
function endNui(){if(!nui)return;nui=null;body.rotation.x=0;body.position.set(0,0,0);}
// each frame after the body is turned: the leap back (eased), its arc, the shot at the top
function updateNui(dt){
  nui.t+=dt;const u=Math.min(1,nui.t/NUI.dur),s=1-(1-u)*(1-u);
  step(nui.x*NUI.dist*(s-nui.s),nui.z*NUI.dist*(s-nui.s));nui.s=s;
  body.position.y=NUI.h*4*u*(1-u);body.rotation.x=-.22*Math.sin(Math.PI*u);
  if(!nui.shot&&nui.t>=NUI.rel){nui.shot=true;nuiShoot();}
  if(u>=1){endNui();sfx.play('step');combat.splash(pl.position.x,pl.position.z,.8,3);}}
function nuiShoot(){
  bowOrigin(_bR);bowDir(_bR,_bA);const base=Math.atan2(_bA.x,_bA.z),att=combat.attack(NUI.dmg,true),P=pl.position,m=bowTgt&&bowTgt.alive()?bowTgt:null;
  const L=m?[m]:[];
  L.push(...combat.targets.filter(t=>t.enemy&&t!==m&&t.alive()&&Math.hypot(t.pos.x-P.x,t.pos.z-P.z)<NUI.range&&Math.abs(wrapA(Math.atan2(t.pos.x-P.x,t.pos.z-P.z)-base))<NUI.cone)
    .sort((a,b)=>a.pos.distanceToSquared(m?m.pos:P)-b.pos.distanceToSquared(m?m.pos:P)).slice(0,NUI.n-L.length));
  for(let i=0;i<NUI.n;i++){const t=L[i];
    if(t){_nA.copy(t.pos);_nA.y+=t.h[0]+(t.h[1]-t.h[0])*.55;_nA.sub(_bR).normalize();}
    else{const a=base+(m?[0,1,-1][i]:i-1)*NUI.fan;_nA.set(Math.sin(a),_bA.y,Math.cos(a)).normalize();} // nobody left for it: a fan
    yumi.shoot(_nP.copy(_bR).addScaledVector(_nA,.3),_nA,att,{speed:52,grav:0,red:true,onHit:nuiPin});}
  sfx.play('twang',{pitch:1.25});sfx.play('twang',{pitch:.95,delay:.04});shake=Math.max(shake,.07);}
function nuiPin(t){
  if(!t||!t.F||!t.alive()||t.duel)return; // the ground, a shadow archer, another player: only an arrow
  const K=t.name?'boss':t.F.elite?'elite':'shade';nuiFx.pin(t,...NUI.pin[K]);
  _nT.copy(t.pos);_nT.y+=t.h[1]+.25;combat.number(_nT,'影縫','parry');sfx.play('seal',{at:t.pos,vol:.6,pitch:1.5});}
// his legs in the air: one knee drawn up, the other trailing (animate(), with the bow's pose)
function poseNui(){
  if(!nui||!hips||!LEGS.R.up||pDead>=0)return;const w=Math.sin(Math.PI*Math.min(1,nui.t/NUI.dur));if(w<=.01)return;
  body.updateMatrixWorld(true);
  _fwd.set(Math.sin(face),0,Math.cos(face));_side.set(Math.cos(face),0,-Math.sin(face));
  for(const sd of['R','L']){const Lg=LEGS[sd],f=sd==='L';for(const b of[Lg.up,Lg.knee,Lg.foot])slashSaved.push([b,b.quaternion.clone()]);
    Lg.foot.getWorldPosition(feet[sd].p);Lg.foot.getWorldQuaternion(feet[sd].q);
    feet[sd].p.addScaledVector(_fwd,(f?.18:-.22)*w);feet[sd].p.y+=(f?.42:.20)*w;
    Lg.knee.getWorldPosition(_fP);_fP.addScaledVector(_fwd,.6).addScaledVector(_side,f?.12:-.12);
    ik2(Lg.up,Lg.knee,Lg.foot,feet[sd].p,_fP,ARM.leg,feet[sd].q,w);}}
function kaburaShriek(t,p){
  sfx.play('bell',{at:p,pitch:2.2,vol:.8});shake=Math.max(shake,.12);sparks.flash(p);
  for(let i=0;i<10;i++){const a=i/10*Math.PI*2;combat.splash(p.x+Math.sin(a)*KABURA.r*.5,p.z+Math.cos(a)*KABURA.r*.5,.8,5);}
  for(const e of combat.targets)if(e.enemy&&e.alive()&&Math.hypot(e.pos.x-p.x,e.pos.z-p.z)<KABURA.r){
    e.addPosture&&e.addPosture(KABURA.pst);const d=new THREE.Vector3(e.pos.x-p.x,0,e.pos.z-p.z);if(d.lengthSq()<1e-4)d.set(0,0,1);
    e.parried&&e.parried(d.normalize(),true);}}
// Shinobi Skill 3 = Kawarimi (変わり身, substitution): `instant`, it ARMS for KAWA.window s (a dashed
// ring turns at his feet, the button glows). The next hit that reaches playerAPI.hurt (before the
// passives, any attack: blade, leap, dash, wave) is taken by a log instead: smoke, the log topples
// where he stood (src/kawarimi.js), and he reappears KAWA.behind m BEHIND the attacker (its own
// facing; else round it, only onto ok() ground clear of solids), facing its back, camera behind
// him; the attacker is caught out (parried(): normal shades stagger, bosses rock). i-frames KAWA.inv.
// Unused, it lapses with a small puff. Cooldown counts from arming.
SKILLS.iai={instant:true,cd:IAI.cd,el:document.getElementById('sk3'),cdLeft:0,
  start(){if(!katana||pDead>=0){this.cdLeft=0;return;}iaiT=0;slashT=-1;slashNext=false;}};
const KAWA={cd:14,window:6,inv:.8,behind:1.5};
let kawaT=-1;
const kawa=createKawarimi({scene,noInk,groundH:(x,z)=>groundH(x,z)});
// 陰陽師 ONMYŌJI (onmyoji.js; the 4th character, weapon 'ofuda'): a click throws a talisman with the shuriken's flick
// (THROW), homing onto throwTarget and sticking where it hits. 1 爆 Bakuhatsu = her own Mixamo clip (Standing 1H Magic
// Attack, inside Onmyoji.fbx): at `rel` every stuck talisman bursts (one attack each; none stuck: a fan of OMY.fan flies
// instead). 2 結界 Kekkai: a barrier circle (on the target, else ahead) that slows the foes in it (enemies.js
// setSlowField). 3 式神 Shikigami: paper cranes dart at the foes nearest them. Ougi 五芒星: Seimei's star under her,
// every foe inside struck hard and its posture loaded.
let omy=null;
// 刀印 Toin: how he stands (the user's picture): right hand before the chin, index and middle finger up, the others
// folded; the left hand held off his side with a charm. Standing still only; walking, casting, throwing let it go.
// Body frame (metres, +x his left); finger = curl in degrees per joint (local X), 4th = sideways at the knuckle, thumb as GRIP.thumb.
const TOIN={R:[-.10,1.365,.25],poleR:[-.95,-.55,.05],L:[.40,1.02,.17],poleL:[.8,-.1,-.6],up:[.10,1,-.10],side:[.62,0,-.78],
  finger:{Index:[3,2,0,6],Middle:[3,3,0,-5],Ring:[78,95,55],Pinky:[82,95,55]},thumb:[[18,-10,38],[0,0,30],[0,0,40]],in:5,out:12};
let toinW=0,toinB=null;
const _toA=new THREE.Vector3(),_toB=new THREE.Vector3(),_toC=new THREE.Vector3(),_toQ=new THREE.Quaternion(),_toQ2=new THREE.Quaternion(),_toM=new THREE.Matrix4(),_toM2=new THREE.Matrix4();
function toinSetup(){ // the hand's own axes (fingers, pinky to index) and the folded fingers, from the rest pose
  const F={},D=Math.PI/180,e=new THREE.Euler();rHand.traverse(b=>{const m=/RightHand(\w+?)(\d)$/.exec(b.name);if(m)F[m[1]+m[2]]=b;});
  if(!F.Index1||!F.Middle1||!F.Pinky1||!F.Index1.userData.rest0)return toinB={f:[]};
  _toA.copy(F.Middle1.position).normalize();_toB.copy(F.Index1.position).sub(F.Pinky1.position);
  const q=new THREE.Quaternion().setFromRotationMatrix(frame3(new THREE.Matrix4(),_toA,_toB,_toB)).invert(),f=[];
  for(const n in TOIN.finger){const S=TOIN.finger[n];for(let j=0;j<3;j++){const b=F[n+(j+1)];if(b)f.push([b,b.userData.rest0.clone().multiply(new THREE.Quaternion().setFromEuler(e.set(S[j]*D,0,j?0:(S[3]||0)*D)))]);}};
  TOIN.thumb.forEach((a,j)=>{const b=F['Thumb'+(j+1)];if(b)f.push([b,b.userData.rest0.clone().multiply(new THREE.Quaternion().setFromEuler(e.set(a[0]*D,a[1]*D,a[2]*D)))]);});
  return toinB={q,f};}
function updateToin(dt){
  if(!omy||!uArm||!lArm||!rHand)return;
  const want=mv<.25&&!jump&&skillT<0&&throwT<0&&rollT<0&&pDead<0&&!ougi?1:0;
  toinW+=(want-toinW)*Math.min(1,dt*(want?TOIN.in:TOIN.out));if(toinW<.01)return;
  const B=toinB||toinSetup(),w=toinW;if(!B.q)return;
  for(const b of[uArm,fArm,rHand,lArm,lFore,lHand])slashSaved.push([b,b.quaternion.clone()]);
  torsoFrame();
  _T.fromArray(TOIN.R);_T.y+=Math.sin(t*1.7)*.006;toTorso(_T);rHand.getWorldPosition(_H);_T.lerp(_H,1-w);
  uArm.getWorldPosition(_S);fArm.getWorldPosition(_E);_P.set(...TOIN.poleR).applyQuaternion(_tq).add(_S).lerp(_E,1-w);
  _toA.fromArray(TOIN.up).normalize().applyQuaternion(_tq);_toB.fromArray(TOIN.side).applyQuaternion(_tq);
  _toQ.setFromRotationMatrix(frame3(_toM,_toA,_toB,_toB)).multiply(B.q);rHand.getWorldQuaternion(_toQ2).slerp(_toQ,w);_toQ.copy(_toQ2);
  ik2(uArm,fArm,rHand,_T,_P,ARM.R,_toQ,w);
  for(const[b,q]of B.f){slashSaved.push([b,b.quaternion.clone()]);b.quaternion.slerp(q,w);}
  _T.fromArray(TOIN.L);toTorso(_T);lHand.getWorldPosition(_H);_T.lerp(_H,1-w);
  lArm.getWorldPosition(_S);lFore.getWorldPosition(_E);_P.set(...TOIN.poleL).applyQuaternion(_tq).add(_S).lerp(_E,1-w);
  ik2(lArm,lFore,lHand,_T,_P,ARM.L,null,w);
  rHand.updateWorldMatrix(false,true);}
const OMY={burst:[18,24],fan:5,fanSpread:.17,kekkaiAt:12,starR:9,starHit:.75,starPst:60};
SKILLS.baku={rate:1.15,to:1.9,in:.12,out:.35,cd:6,rel:.88, /* measured: the right hand thrusts out .46 -> .88 */el:null,cdLeft:0,action:null,done:false,
  start(){this.done=false;const tg=throwTarget(18);if(tg&&!shiftLock)face=Math.atan2(tg.pos.x-pl.position.x,tg.pos.z-pl.position.z);}};
SKILLS.kekkai={instant:true,cd:12,el:null,cdLeft:0,
  start(){const P=pl.position,tg=throwTarget(OMY.kekkaiAt);let x=P.x+Math.sin(face)*3,z=P.z+Math.cos(face)*3;
    if(tg){x=tg.pos.x;z=tg.pos.z;}if(!ok(x,z)){x=P.x;z=P.z;}omy.kekkai(x,z);sfx.play('seal');}};
SKILLS.shiki={instant:true,cd:15,el:null,cdLeft:0,start(){omy.cranes(pl.position,face,crPick);sfx.play('whoosh',{pitch:1.5});}};
function crPick(p){let best=null,bd=1e9;const P=pl.position; // the living foe nearest the crane, within reach of her
  for(const t of combat.targets)if(t.enemy&&t.alive()&&Math.hypot(t.pos.x-P.x,t.pos.z-P.z)<CRANE.range){const d=Math.hypot(t.pos.x-p.x,t.pos.z-p.z);if(d<bd){bd=d;best=t;}}
  return best;}
function bakuRelease(){
  // the talismans on one foe burst as ONE blow (their damage summed): one posture load, at most one break per cast
  const P=pl.position,per=new Map();let n=omy.detonate((t,p)=>{const o=per.get(t);if(o)o.n++;else per.set(t,{n:1,p});});
  for(const [t,o] of per){const d=new THREE.Vector3(t.pos.x-P.x,0,t.pos.z-P.z).normalize();
    combat.hit(combat.attack([OMY.burst[0]*o.n,OMY.burst[1]*o.n],true),t,o.p,d);combat.splash(t.pos.x,t.pos.z,.9+.15*Math.min(o.n,6),5);}
  if(n){sfx.play('slam',{pitch:1.4});shake=Math.max(shake,.25);hitStop=Math.max(hitStop,.08);return;}
  // nothing armed: a fan of talismans leaves her hand instead
  rHand.getWorldPosition(_thB);const tg=throwTarget(18),dir=new THREE.Vector3(Math.sin(face),0,Math.cos(face));
  for(let i=0;i<OMY.fan;i++){const d=dir.clone().applyAxisAngle(_Y,(i-(OMY.fan-1)/2)*OMY.fanSpread);omy.shoot(_thB.clone(),d,combat.attack(THROW.dmg,false),i===(OMY.fan-1)/2?tg:null);}
  sfx.play('throw',{pitch:.8});}
SKILLS.kawa={instant:true,cd:KAWA.cd,el:null,cdLeft:0,
  start(){kawaT=0;const p=pl.position;kawa.puff(p,5,.3);}};
const _kw=new THREE.Vector3();
function kawaHit(src){
  kiAdd(KI.save);
  sfx.play('poof');sfx.play('knock',{delay:.05});
  kawaT=-1;pInv=KAWA.inv;
  const p0=pl.position.clone();
  kawa.log(p0,face);kawa.puff(p0,12,.45);combat.splash(p0.x,p0.z,.6,2);
  _kw.copy(p0);_kw.y+=1.6;combat.number(_kw,'変わり身','dodge');
  slashT=-1;slashNext=false;throwT=-1;throwNext=false;shuriken.held(null);endRoll();pKnock.set(0,0);
  if(skillT>=0){skillT=-1;inkTornado.reset();}if(jumpT>=0){jumpT=-1;jump=null;}
  if(!src||!src.pos)return; // nobody to get behind (shouldn't happen): just the log
  // where: behind the attacker by its facing first, then round it
  const sx=src.pos.x,sz=src.pos.z,R=(src.r||.4)+KAWA.behind;
  const back=src.face!==undefined?src.face+Math.PI:Math.atan2(sx-p0.x,sz-p0.z);
  let hit=null;
  for(const da of[0,.5,-.5,1,-1,1.6,-1.6,Math.PI]){
    const a=back+da,x=sx+Math.sin(a)*R,z=sz+Math.cos(a)*R;
    if(!ok(x,z))continue;
    if(solids.some(o=>o.r&&o!==src.solid&&Math.hypot(x-o.x,z-o.z)<o.r+.5))continue;
    hit=[x,z];break;}
  if(!hit)return;
  pl.position.set(hit[0],groundH(hit[0],hit[1]),hit[1]);
  face=Math.atan2(sx-hit[0],sz-hit[1]);yaw=face+Math.PI;
  kawa.puff(pl.position,10,.4);shake=Math.max(shake,.08);hitStop=Math.max(hitStop,.05);
  const d=new THREE.Vector3(Math.sin(face),0,Math.cos(face));
  src.parried&&src.parried(d,true); // caught looking the wrong way
}
// a clone's star: from its hand, at `tgt` (a combat target) if alive, else `rel` rad off its facing
function cloneThrow(c,tgt,rel=0,pitch=0,dmg=THROW.dmg,speed=THROW.speed){
  const p=new THREE.Vector3();(c.hand||c.root).getWorldPosition(p);
  const d=new THREE.Vector3();
  if(tgt&&tgt.alive()){d.copy(tgt.pos);d.y+=(tgt.h[0]+tgt.h[1])*.5;d.sub(p).normalize();}
  else{const a=c.face+rel;d.set(Math.sin(a),pitch,Math.cos(a)).normalize();}
  {const a=combat.attack(dmg.map(x=>Math.round(x*CLONE_DMG)),false);a.auto=true;starOut(p.addScaledVector(d,.12),d,a,speed);}
}
// root motion between clip times a and b, turned into the body's facing
const _rm0=new THREE.Vector3(),_rm1=new THREE.Vector3();
function skillRoot(S,a,b){
  S.root(a,_rm0);S.root(b,_rm1);_rm1.sub(_rm0);
  const c=Math.cos(face),s=Math.sin(face);step(_rm1.x*c+_rm1.z*s,-_rm1.x*s+_rm1.z*c);
}
// --- Player health. Enemies (src/enemies.js) hit through playerAPI.hurt(). ---
const DMG_IN=diff().dmg*(cursed('brittle')?1.35:1); // 輪廻: damage taken
let mirrorUsed=false; // 鏡 Mirror Shadow (Kagebōshi's scroll): spent until the next area / respawn
let PHP=100;let php=PHP,pInv=0,pCalm=99,pDead=-1,hurtFlash=0,enemies=null,shrineFoes=null,pDeath=null,pLanded=false;
// Shadow archers (src/archers.js): on high ground over a climb. Plateau: the island rim at the top
// of the stairs; Taki-dera: the front of the stage, over the courtyard. face 0 = +z.
const ARCHER_SPAWNS=[{x:-4.5,z:-40.5,zone:"plateau",face:0},{x:4.5,z:-40.5,zone:"plateau",face:0},
  {x:-6.5,z:1246,zone:"takidera",face:0},{x:6.5,z:1246,zone:"takidera",face:0}];
let archers=null;
const pKnock=new THREE.Vector2();
let pRoll=null,rollT=-1,rollFace=0;const rollDir=new THREE.Vector2(); // dodge roll (roll.js)
const FOE_SPAWNS=[{x:-13,z:-3},{x:13,z:-2},{x:1,z:-10},{x:-9,z:-8,elite:'swift'}];
// one ELITE shade per area (enemies.js ELITES): the plateau's is above, the others are marked here
shrine.spawns[1].elite='iron';grove.spawns[3].elite='ink';taki.spawns[2].elite='swift';raiden.spawns[2].elite='iron';lake.spawns[3].elite='swift';
const phpEl=document.getElementById('php'),hurtEl=document.getElementById('hurt'),deadEl=document.getElementById('dead');
// GOD MODE (F8, testing, LOCALHOST ONLY): the player takes no damage; toggled by the key, gold HP bar + label (body.god)
let godMode=false;
if(/^(localhost|127.0.0.1)$/.test(location.hostname))addEventListener('keydown',e=>{if(e.code!=='F8'||e.repeat)return;e.preventDefault();godMode=!godMode;
  document.body.classList.toggle('god',godMode);if(godMode)php=PHP;});
let chillT=0;const frostEl=document.getElementById('frost'); // 凍え chilled (Frozen Lake): move × CHILL_SLOW
const CHILL_SLOW=.6;
const playerAPI={pos:pl.position,alive:()=>pDead<0,
  hurt(amt,p,dir,src){
    if(pDead>=0||pInv>0)return;
    const pool=src&&src.pool; // an ink puddle (enemies.js) is not a blow to answer
    if(iaiT>=0&&!pool&&dir){iaiHit(p,src);kiAdd(KI.save);return;}  // Iai stance: the blow is the cue to draw
    if(kawaT>=0&&!pool){kawaHit(src);return;} // Kawarimi armed: a log takes the hit
    // passives (CHARS.*.passive): the Wanderer parries 30% of hits with the katana (not mid-skill,
    // the clip owns the arm), the Shinobi sidesteps 30% of them
    // only real blows (they carry a dir): bolts, chains and ground waves pass null and can't be deflected or blocked
    const blow=!pool&&!!dir;
    if(blow&&mikiriWin()&&skillT<0&&rollT<0){mikiriHit(p,dir,src);return;} // 見切り: a perfect deflect
    {const d=blow&&guardW>.5&&guarding()?faceFrom(src):null; // a held guard takes the edge off, from the front only
      if(d&&-(d[0]*Math.sin(face)+d[1]*Math.cos(face))>.3)amt=blockHit(amt,p,src);}
    const PS=charCfg&&charCfg.passive||{};
    if(!pool&&PS.parry&&katana&&skillT<0&&Math.random()<PS.parry){parryHit(p,dir,src);return;}
    if(!pool&&PS.dodge&&Math.random()<PS.dodge){dodgeHit(p,src);return;}
    const iron=!pool&&PS.iron&&Math.random()<PS.iron;if(club)amt=clubHurt(amt,p,src,iron); // 鉄: he shrugs it off
    if(src&&src.duel){ // 決闘: another player's blow comes off the duel HP only (no 輪廻 scaling, no death)
      online&&online.duelDamage(amt);pInv=.12;hurtFlash=.7;sfx.play('hurt');combat.number(p,amt,'hurt');
      const kx=pl.position.x-src.pos.x,kz=pl.position.z-src.pos.z,kl=Math.hypot(kx,kz)||1;pKnock.set(kx/kl,kz/kl).multiplyScalar(2.6);
      hitStop=Math.max(hitStop,big0(amt));shake=Math.max(shake,.1);buzz(30);return;}
    amt=Math.round(amt*DMG_IN); // 輪廻: foes hit harder each cycle, 脆 Brittle more
    if(src&&src.F0&&src.F0.chill&&amt>0&&mFight)mFight.chill=true; // 旅の僧 (lake): her cold touched you
    if(src&&src.F0&&src.F0.chill&&amt>0)chillT=Math.max(chillT,src.F0.chill); // the Crystal Beast's blows chill: slower for a while
    let inv=.35;
    if(!godMode&&php-amt<=0&&php>1&&scrolls.has('kagebo')&&!mirrorUsed){ // 鏡 Mirror Shadow: your shadow takes the killing blow, once per area
      mirrorUsed=true;amt=Math.round(php-1);combat.number(p.clone().setY(p.y+.4),'鏡','parry');sfx.play('gong',{pitch:1.4});
      combat.splatter(p,new THREE.Vector3(0,1,0),14,1.1);inv=1.2;}
    if(mFight&&amt>0)mFight.hit=true; // 旅の僧 (shrine): struck in the fight
    php=Math.max(0,php-(godMode?0:amt));ast(zone).lost+=godMode||tut.active||hy?0:amt;buzz(amt>18?60:30);pInv=inv;pCalm=0;hurtFlash=1; // god mode (F8): hits still land and show, HP stays
    const kx=pl.position.x-src.pos.x,kz=pl.position.z-src.pos.z,kl=Math.hypot(kx,kz)||1;
    pKnock.set(kx/kl,kz/kl).multiplyScalar(iron?0:club?1.8:3.2);
    sfx.play('hurt');combat.number(p,amt,'hurt');combat.splatter(p,new THREE.Vector3(kx/kl,0,kz/kl),9,.9);
    hitStop=Math.max(hitStop,.07);shake=Math.max(shake,.15);if(resc&&!resc.done)resc.t=Math.max(0,resc.t-RESCUE.slip);
    if(php<=0){pDead=0;downT=RESCUE.wait;rising=false;endRescue();omy&&omy.reset();online&&online.duelForfeit();duelQ.length=0;slashT=-1;skillT=-1;bowT=-1;chillT=0;arain=null;kabura=null;endRs(true);endNui();nuiFx&&nuiFx.reset();pLanded=false;endRoll();sealT=-1;kawaT=-1;iaiT=-1;iaiW=0;iaiDash=null;clones&&clones.dismiss(); // knocked forward -> pitch onto the face, else fall back
      sfx.play('death');
      if(!hy)ast(zone).deaths++;mFight=null;if(zone==='raiden')monkFail('raiden');ki=0;ougi=null;
      pDeath&&pDeath.start(kx/kl*Math.sin(face)+kz/kl*Math.cos(face)>.2?'fwd':'back');}
  }};
// 助け起こし RESCUE (co-op, coop.js): while a friend in the same area is still on their feet, the fallen lie where they fell
// for `wait` s instead of waking at the arrival. A friend within `r` m who holds E (touch: #tRes) for `hold` s kneels and lifts
// them: up again on the spot with `hp` of their HP and `inv` s of safety. A blow costs the helper `slip` s of it. R (touch: the
// same button) gives up the wait. Everything is state in the packets (`up`, `dn`, `rv`), so a lost one costs nothing.
const RESCUE={wait:20,r:2.2,hold:2.4,hp:.4,inv:2,slip:.8,ki:15,rise:.85};
let downT=-1,rising=false,resc=null,rescNear=null,rescW=0,rescPose=null,resHeld=false,giveUp=false,lifted=0;const rescSeen=new Set(),beams=new Map();
const resBtn=document.getElementById('tRes');
resBtn?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();resHeld=true;if(pDead>=0)giveUp=true;});
for(const n of['pointerup','pointercancel'])addEventListener(n,()=>{resHeld=false;});
addEventListener('keydown',e=>{if(e.code==='KeyR'&&!e.repeat&&pDead>=0&&!(e.target&&e.target.tagName==='INPUT'))giveUp=true;});
const endRescue=()=>{resc=null;resHeld=false;};
// lying fallen (pDead>=0): hold the fall while someone can still come, or get up again
function updateDown(rdt){
  if(rising){pDead-=rdt*1.3/RESCUE.rise;if(pDead>0)return;
    pDead=-1;downT=-1;rising=false;pInv=RESCUE.inv;pCalm=0;body.rotation.x=0;body.position.set(0,0,0);pKnock.set(0,0);return;}
  if(downT<=0){giveUp=false;return;}
  lifted=pDead>1.4?coop.lifted(online&&online.myId,pl.position):0;
  if(lifted>=1){rising=true;lifted=0;pDead=Math.min(pDead,1.3);php=Math.max(1,Math.round(PHP*RESCUE.hp));sfx.play('chime',{pitch:1.1});sfx.play('bell',{pitch:1.5,vol:.4});buzz([30,40,60]);
    combat.number(pl.position.clone().setY(pl.position.y+1.6),'助','heal');sparks.flash(pl.position.clone().setY(pl.position.y+.6));}
  else if(!coop.standing()||giveUp&&pDead>1){downT=-1;lifted=0;} // nobody left to come: the old way, back to the arrival
  else{if(!isPaused()&&!lifted)downT-=rdt;pDead=Math.min(pDead,2.6);}
  giveUp=false;}
// our side: hold E beside a fallen friend
function updateRescue(rdt){
  const P=pl.position,list=coop.fallen();let d0=RESCUE.r;rescNear=null;
  if(pDead<0&&travelT<0&&!intro&&!isPaused())for(const f of list){const d=f.pos.distanceTo(P);if(d<d0){d0=d;rescNear=f;}}
  for(const f of list)if(!rescSeen.has(f.id)){rescSeen.add(f.id);sfx.play('gong',{pitch:1.5,vol:.5});buzz([40,60,40]);}
  for(const id of rescSeen)if(!list.some(f=>f.id===id))rescSeen.delete(id);
  const want=rescNear&&(keys.KeyE||resHeld)&&rollT<0&&jumpT<0&&skillT<0&&slashT<0&&!nui&&!iaiDash;
  if(resc&&resc.done){resc.hold-=rdt;if(resc.hold<=0||!list.some(f=>f.id===resc.id))endRescue();} // the packet stays until they are up
  else if(!want)resc=null;
  else{if(!resc||resc.id!==rescNear.id)resc={id:rescNear.id,name:rescNear.name,t:0,hold:1.5,done:false};
    const a=Math.atan2(rescNear.pos.x-P.x,rescNear.pos.z-P.z);if(d0>.3)face+=Math.atan2(Math.sin(a-face),Math.cos(a-face))*Math.min(1,rdt*8);
    resc.t+=rdt;if(resc.t>=RESCUE.hold){resc.done=true;kiAdd(RESCUE.ki);sfx.play('chime',{pitch:1.1});
      showArea('<small>助け起こし</small>'+esc(resc.name)+' stands again');}}
  const w0=rescW;rescW+=((resc&&pDead<0?1:0)-rescW)*Math.min(1,rdt*9);if(rescW<.02)rescW=0;
  if(pDead<0&&rollT<0&&!nui&&(rescW>0||w0>0))body.position.y=rescW>0&&rescPose?-rescPose.root(rescW*.95).drop:0;
  for(const [id,b] of beams)if(!list.some(f=>f.id===id)){scene.remove(b);noInk.splice(noInk.indexOf(b),1);b.material.dispose();beams.delete(id);}
  for(const f of list){let b=beams.get(f.id);if(!b){b=new THREE.Mesh(beamGeo(),new THREE.MeshBasicMaterial({color:0xffc46a,map:beamTex(),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,fog:false}));scene.add(b);noInk.push(b);beams.set(f.id,b);}
    b.position.set(f.pos.x,f.pos.y+2.5,f.pos.z);b.material.opacity=(.2+.06*Math.sin(t*4))*Math.max(0,Math.min(1,(f.pos.distanceTo(P)-1.5)/4));} // a mark to find them by, gone once you are there
  if(resBtn){const own=pDead>=0&&downT>0&&!rising;resBtn.classList.toggle('on',!!rescNear||own);resBtn.lastChild.textContent=own?'Give up':'Lift';}
  if(deadEl){const on=pDead>=0&&downT>0&&!rising;deadEl.classList.toggle('down',on);
    const h=on?'You have fallen<small>'+(lifted?'A friend is lifting you &middot; '+Math.round(lifted*100)+'%':'A friend can lift you &middot; '+Math.ceil(downT)+' s'+(TOUCH?'':'<br>R &nbsp;give up'))+'</small>':'You have fallen';
    if(!rising&&deadEl._h!==h)deadEl.innerHTML=deadEl._h=h;}}
const esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
let _bg=null,_bt=null;const beamGeo=()=>_bg||(_bg=new THREE.CylinderGeometry(.34,.5,5,20,1,true));
function beamTex(){if(_bt)return _bt;const c=document.createElement('canvas');c.width=4;c.height=64;const g=c.getContext('2d'),l=g.createLinearGradient(0,0,0,64);l.addColorStop(0,'#000');l.addColorStop(1,'#fff');g.fillStyle=l;g.fillRect(0,0,4,64);return _bt=new THREE.CanvasTexture(c);}
function rescueHint(P){if(!hintEl||pDead>=0)return;const f=resc||rescNear;
  if(f){hintEl.style.opacity=1;hintEl.innerHTML='助 &nbsp;'+(resc?'Lifting '+esc(f.name)+' &middot; '+Math.round(Math.min(1,resc.t/RESCUE.hold)*100)+'%':'Hold '+(TOUCH?'助':'[E]')+' to lift '+esc(f.name));return;}
  const l=coop.fallen();if(!l.length)return;l.sort((a,b)=>a.left-b.left);hintEl.style.opacity=1;
  hintEl.innerHTML='助 &nbsp;'+esc(l[0].name)+' has fallen<br><small>'+Math.round(l[0].pos.distanceTo(P))+' m away &mdash; '+Math.ceil(l[0].left)+' s</small>';}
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
  const P=PARRY,K=CARRY.parry,t=parryT;
  if(rs){const p=CLUB[rs.k].pose;_pH.fromArray(p.hand);_pD.fromArray(p.dir).normalize();_pP.fromArray(p.pole);_pE.fromArray(p.edge);parryW=rs.w;return;}
  if(parryT<0){parryW=guardW; // 見切り: a held guard = the parry's first key, held
    if(guardW>0){_pH.fromArray(K[0].hand);_pD.fromArray(K[0].dir).normalize();_pP.fromArray(K[0].pole);_pE.fromArray(K[0].edge).normalize();}return;}
  const r=_sm((t-P.recoil[0])/(P.recoil[1]-P.recoil[0])),s=_cub((t-P.sweep[0])/(P.sweep[1]-P.sweep[0]));
  const mix=(f,out)=>{out.fromArray(K[0][f]).lerp(_pV.fromArray(K[1][f]),r*(1-s)).lerp(_pV.fromArray(K[2][f]),s);return out;};
  mix('hand',_pH);mix('dir',_pD).normalize();mix('pole',_pP);mix('edge',_pE).normalize();
  _pH.y-=Math.sin(Math.min(1,t/P.sweep[1])*Math.PI)*.04; // a small dip of the arms with the knees
  parryW=Math.min(1,t/P.in)*(1-_sm((t-P.out[0])/(P.out[1]-P.out[0])));
}
// torso: rock back on the blow, then turn and lean into the sweep (before updateCarry, which
// works in the chest's frame); saved in slashSaved like the slash's spine
function parryBody(){
  if(parryW<=0||parryT<0||!spine||!chest)return;
  const P=PARRY,t=parryT;
  const back=Math.sin(Math.min(1,t/P.sweep[0])*Math.PI)*(1-_sm((t-P.sweep[0])/.08));
  const s=_cub((t-P.sweep[0])/(P.sweep[1]-P.sweep[0]))*(1-_sm((t-P.out[0])/(P.out[1]-P.out[0])));
  const bd=P.lean[0]*back+P.lean[1]*s,tw=P.twist*s;
  body.getWorldQuaternion(_bq);_X1.set(1,0,0).applyQuaternion(_bq);
  [spine,spine1,chest].forEach((b,i)=>{if(!b)return;const f=SPINE_SHARE[i];slashSaved.push([b,b.quaternion.clone()]);
    rotateWorld(b,_qt.setFromAxisAngle(_Y,tw*f).multiply(_qc.setFromAxisAngle(_X1,bd*f)));});
  if(neck){slashSaved.push([neck,neck.quaternion.clone()]);rotateWorld(neck,_qt.setFromAxisAngle(_Y,-tw*.6).multiply(_qc.setFromAxisAngle(_X1,-bd*.5)));}
}
// 体幹 deathblow (enemies.js calls it when a broken foe is struck): the 斬 lands, hit stop, Ki
function onDeathblow(e,killed,dmg){
  if(e.F0&&e.F0.tutor)tut.ev('deathblow');
  if(!(killed&&e.name)){zanGlyph('斬');sfx.play('zan');} // a slain boss gets bossFinish's 斬
  hitStop=Math.max(hitStop,.2);shake=Math.max(shake,.3);buzz([20,30,50]);kiAdd(15);
  const c=e.pos.clone();c.y+=1.6*e.S;combat.number(c,killed?'斬殺':String(dmg),killed?'parry':'big');
  combat.splatter(c,new THREE.Vector3(0,1,0),36,1.8);combat.splash(e.pos.x,e.pos.z,2*e.S,9);}
// 見切り MIKIRI (guard): F / touch 守 / right button under pointer lock or shift lock. A blow that lands within
// MIKIRI.win s of the PRESS is a perfect deflect (Wanderer: the parry motion + "見切り"; Shinobi: the dodge roll),
// no damage, and fills the attacker's 体幹 posture (enemies.js addPosture) + Ki. Pressing again within
// MIKIRI.rearm s of the last press opens no window (no mashing). Holding the guard (Wanderer only) blocks:
// MIKIRI.block of the damage, the guard pose held (guardW -> parryPose). Ink puddles ignore all of it.
const MIKIRI={win:.2,rearm:.8,slow:.5,pst:38,pstDodge:24,ki:8,block:.4,blockPst:6};
let guardDown=false,guardAt=-9,guardOpen=false,guardW=0,guardMiss=-9;
// a window that closes unused locks the next one out for MIKIRI.rearm s (no rhythmic mashing); a deflect clears it
function guardPress(){if(guardDown)return;guardDown=true;const now=performance.now()/1000;guardOpen=now-guardMiss>MIKIRI.rearm;guardAt=now;if(guardOpen)guardMiss=now+MIKIRI.win;}
const guarding=()=>guardDown&&katana&&!rs&&slashT<0&&skillT<0&&iaiT<0&&pDead<0&&rollT<0&&!ougi;
function guardRelease(){guardDown=false;}
addEventListener('keydown',e=>{if(e.code==='KeyF'&&!e.repeat&&!(e.target&&e.target.tagName==='INPUT'))guardPress();});
addEventListener('keyup',e=>{if(e.code==='KeyF')guardRelease();});
addEventListener('mousedown',e=>{if(e.button===2&&(document.pointerLockElement||shiftLock))guardPress();});
addEventListener('mouseup',e=>{if(e.button===2)guardRelease();});
addEventListener('blur',guardRelease);
{const gb=document.getElementById('tGuard');if(gb){gb.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();guardPress();});
  for(const ev of['pointerup','pointercancel','pointerleave'])gb.addEventListener(ev,guardRelease);}}
const mikiriWin=()=>guardOpen&&performance.now()/1000-guardAt<MIKIRI.win;
function mikiriHit(p,dir,src){
  tut.ev('mikiri');if(mFight&&src===mFight.B)mFight.mik++;
  guardOpen=false;guardMiss=-9;
  if(katana)parryHit(p,dir,src,'見切り');else dodgeHit(p,src,'見切り');
  sfx.play('clang',{pitch:1.35,vol:.7,delay:.03});hitStop=Math.max(hitStop,.14);buzz(25);
  kiAdd(MIKIRI.ki);if(src&&src.addPosture)src.addPosture(katana?MIKIRI.pst:MIKIRI.pstDodge);}
// held guard: returns the damage still taken
function blockHit(amt,p,src){
  const d=faceFrom(src),sp=pl.position.clone();sp.y+=1.35;if(d){sp.x-=d[0]*.5;sp.z-=d[1]*.5;pKnock.set(d[0]*1.6,d[1]*1.6);}
  sparks.burst(sp,d?new THREE.Vector3(-d[0],.4,-d[1]):new THREE.Vector3(0,1,0),12);sfx.play('clang',{pitch:.7,vol:.5});
  combat.number(sp.clone().setY(sp.y+.35),'GUARD','dodge');if(src&&src.addPosture)src.addPosture(MIKIRI.blockPst);
  return Math.max(1,Math.round(amt*MIKIRI.block));}
function faceFrom(src){if(!src||!src.pos)return null;const dx=pl.position.x-src.pos.x,dz=pl.position.z-src.pos.z,l=Math.hypot(dx,dz);return l>1e-3?[dx/l,dz/l]:null;}
function parryHit(p,dir,src,label='PARRY'){
  kiAdd(KI.save);
  sfx.play('clang');
  pInv=PARRY.inv;parryT=0;parrySrc=null;
  const d=faceFrom(src);
  if(d&&slashT<0&&!shiftLock)face=Math.atan2(-d[0],-d[1]); // turn to meet the blade
  if(d)pKnock.set(d[0]*PARRY.shove,d[1]*PARRY.shove);       // the blow shoves him back a little
  // the clash: just in front of his guard, toward the attacker
  const sp=pl.position.clone();sp.y+=1.4;if(d){sp.x-=d[0]*.55;sp.z-=d[1]*.55;}
  const out=d?new THREE.Vector3(-d[0],.35,-d[1]):new THREE.Vector3(0,1,0);
  combat.number(sp.clone().setY(sp.y+.3),label,'parry');sparks.burst(sp,out,30);sparks.flash(sp);
  parrySrc=sp;
  hitStop=Math.max(hitStop,.1);shake=Math.max(shake,.14);
  if(src&&src.parried)src.parried(d?new THREE.Vector3(-d[0],0,-d[1]):new THREE.Vector3(0,0,1),!!dir);
}
function dodgeHit(p,src,label='DODGE'){
  kiAdd(KI.save);
  sfx.play('whoosh',{k:.8,pitch:1.4});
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
  const t=pl.position.clone();t.y+=1.5;combat.number(t,label,'dodge');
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
  onSlam:()=>{sfx.play('slam');shake=Math.max(shake,.4);hitStop=Math.max(hitStop,.06);},
  onBolt:(x,z,e)=>{if(Math.hypot(x-pl.position.x,z-pl.position.z)<6)buzz(50);sfx.play('thunder',{at:{x,y:groundH(x,z),z},vol:e?1:.6});shake=Math.max(shake,e?.3:.1);if(storm)skyFlash(e?.9:.4);}, // Raijin's bolts (and the Thunder Seal's)
  onPosts:(pair,k)=>{for(let i=0;i<4;i++)raiden.charge(i,pair&&pair.includes(i)?k:0);},
  onAwaken:e=>{sfx.play('roar',{at:e.pos});sfx.play('gong',{delay:.2});shake=Math.max(shake,.3);const c=e.pos.clone();c.y+=1.6;combat.splatter(c,new THREE.Vector3(0,1,0),40,2.2);
    showArea(e.F.awake||'<small>鬼</small>The Oni awakens');startAwake(e);}});
// Turn toward the nearest target in range when an attack starts (gentle aim assist).
// side = how far the blade line sits to the character's right (the thrust lands ~0.65 m
// right of centre), so the body turns a little left to put the point on the target.
function aimAt(range,side=0){
  const d=lockT&&lockT.alive()&&lockT.pos.distanceTo(pl.position)<range+4?lockT:combat.nearest(pl.position.x,pl.position.z,range);if(!d)return;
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
  if(e.code==='KeyP'){yomiForced=false;/* the player's choice wins over the Yomi default */inkUniforms.uInkOn.value=inkUniforms.uInkOn.value?0:1;setLook(!!inkUniforms.uInkOn.value);}}); // P: ink textures + paper + painted sky
const paper=paperPass();
function render(){clothFrame.n++;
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
// 画質 GRAPHICS QUALITY (設定 SET.gfx: auto | low | medium | high). A level sets the pixel ratio, the sun's shadow map
// (low = no shadows: every material recompiles once) and how much rain / snow is drawn. 'auto' starts at medium on phones,
// high elsewhere, and drops a level while the frame rate stays under GFX_AUTO.fps (never raises it: no flip-flopping).
const GFX={low:{pr:.75,sh:0,fx:.35},medium:{pr:TOUCH?1.25:1,sh:1024,fx:.6},high:{pr:2,sh:2048,fx:1}},GFX_ORD=['low','medium','high'];
const GFX_AUTO={fps:38,win:4,wait:3};let gfxLv=null;let devStep=false;const gfxA={t:0,n:0,wait:GFX_AUTO.wait};
function applyGfx(lv){if(lv===gfxLv||!GFX[lv])return;const G=GFX[lv];gfxLv=lv;
  ren.setPixelRatio(Math.min(devicePixelRatio,G.pr));resize();
  const on=G.sh>0;if(on!==ren.shadowMap.enabled){ren.shadowMap.enabled=on;scene.traverse(o=>{const m=o.material;if(m)(Array.isArray(m)?m:[m]).forEach(x=>x.needsUpdate=true);});}
  if(on&&sun.shadow.mapSize.x!==G.sh){sun.shadow.mapSize.set(G.sh,G.sh);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}}
  rainG.setDrawRange(0,Math.round(RAIN.n*G.fx)*2);snowG.setDrawRange(0,Math.round(SNOW.n*G.fx));}
function gfxWant(){return SET.gfx==='auto'?(gfxLv&&gfxA.auto?gfxA.pending||gfxLv:TOUCH?'medium':'high'):SET.gfx;}
// called every frame with the raw frame time (ms); only counts while the game really runs
function gfxTick(ms,live){if(SET.gfx!=='auto'||!live||devStep||ms<=0||ms>250)return; // > 250 ms = a hitch (loading, compiles, a throttled tab), not load
  if(gfxA.wait>0){gfxA.wait-=ms/1000;return;} // load hitches, a level change's recompile
  gfxA.t+=ms/1000;gfxA.n++;if(gfxA.t<GFX_AUTO.win)return;
  const fps=gfxA.n/gfxA.t;gfxA.t=0;gfxA.n=0;gfxA.best=Math.max(gfxA.best||0,fps);const i=GFX_ORD.indexOf(gfxLv);
  // only when it once ran faster: a screen held at 30 Hz (battery saver) is a cap, not load. The drop waits for the
  // next travel wipe (arriveIn): turning shadows off recompiles every material, a freeze mid-fight
  if(fps<GFX_AUTO.fps&&gfxA.best>45&&i>0&&!gfxA.pending){gfxA.auto=true;gfxA.pending=GFX_ORD[i-1];}}

// --- Travel between the areas (plateau/island <-> shrine): walking through a gate's portal
// starts an ink wipe; while the screen is black the player is moved, both areas' foes go
// back to their posts healed, and the area's name is shown.
const TRAVEL={swap:.6};let travelT=-1,travelTo=null;
const hintEl=document.getElementById('hint'),wipeEl=document.getElementById('wipe'),areaEl=document.getElementById('area'),bossEl=document.getElementById('boss'),bpipsEl=document.getElementById('bpips');
const AREAS={plateau:'<small>霧の門</small>The Misty Gate',shrine:'<small>鳥居の先</small>Shrine of the Last Gate',grove:'<small>竹林</small>The Bamboo Grove',
  raiden:'<small>雷山</small>Raiden-dake <span style="font-size:.6em;opacity:.8">&middot; The Thunder Peak</span>',
  lake:'<small>氷結湖</small>Hyōketsu-ko <span style="font-size:.6em;opacity:.8">&middot; The Frozen Lake</span>',
  takidera:'<small>滝寺</small>Taki-dera <span style="font-size:.6em;opacity:.8">&middot; Temple of the Falling Moon</span>',
  yomi:'<small>黄泉の門</small>Yomi-no-Mon <span style="font-size:.6em;opacity:.8">&middot; The Gate of Yomi</span>'};
let areaTimer=0,bossWas=false;
// A boss falls: the world slows to SLOW.k for SLOW.dur s (real time, easing back over the last
// SLOW.ease), a brushed 斬 lands mid-screen (#zan, CSS animation), then the boss's card.
const SLOW={k:.22,dur:1.3,ease:.4,card:1.5};let slowT=0;
// CUTSCENES (src/cutscene.js = the camera director, shot lists per boss). `intro` = the running scene (any kind):
// the player is held and can't be hurt, the HUD steps aside (body.cine). Space / Enter / a click / a tap skips.
//   boss    the first time you come near a boss that is still idle (per page load): its shots, line and name
//   awake   at half health, a push in on the face while the world almost stops (not in co-op: others fight on)
//   kill    bossFinish: side-on under 斬, the bowed head, the burst into ink
//   arrive  the first time you set foot in an area: a crane shot over the way ahead that settles behind you
const INTRO={near:4};let intro=null;const introSeen=new Set(),areaSeen=new Set();
const cut=createCutscene({cam,el:document.getElementById('cine'),groundH:(x,z)=>groundH(x,z),solids});
const duelling=()=>!!online&&['count','on'].includes(online.duel.st); // a duel goes on: never take the controls away
const cineOn=()=>SET.cine&&pDead<0&&!photo&&!isPaused()&&!duelling();
const bossKey=B=>scrollOf(B),cardOf=B=>{const [k,e]=(B.F.title||'鬼 &nbsp;ONI OF THE LAST GATE').split('&nbsp;');return '<small>'+k.trim()+'</small>'+(e||B.name).trim();};
// what the cues of a shot may do: visual effects round the boss (dx to its left, dz ahead of it, metres × its scale)
function cineCtx(B){const at=(dx,dz)=>{const f=B.face,s=B.S||1;return[B.pos.x+(Math.cos(f)*dx+Math.sin(f)*dz)*s,B.pos.z+(-Math.sin(f)*dx+Math.cos(f)*dz)*s];};
  return{B,sfx,shake:k=>{shake=Math.max(shake,k);},
    title:()=>{const [k,e]=(B.F.title||'鬼 &nbsp;ONI OF THE LAST GATE').split('&nbsp;');cut.showTitle(k.trim(),(e||B.name).trim());sfx.play('gong');sfx.play('card');},
    burst:n=>{const c=B.pos.clone();c.y+=1.2*B.S;combat.splatter(c,new THREE.Vector3(0,1,0),n,1.8);combat.splash(B.pos.x,B.pos.z,2.2*B.S,6);},
    ring:(col,r)=>{bossFx.flash(B.pos.x,B.pos.z,r,.7,col);bossFx.flash(B.pos.x,B.pos.z,r*.6,.45,col);},
    orb:k=>B.oni&&B.oni.charge&&B.oni.charge(k,false),arc:()=>bossFx.crescent(B.pos.x,B.pos.z,B.face,4.2,2,B),
    drum:()=>{B.pul=1;sfx.play('drum',{at:B.pos});shake=Math.max(shake,.08);},bolt:(x,z)=>bossFx.bolt(...at(x,z),B),
    ice:(x,z)=>bossFx.ice(...at(x,z),1.2,B),ink:(x,z)=>bossFx.inkStep(...at(x,z),1.2)};}
const nearB=B=>combat.targets.filter(o=>o!==B&&o.enemy&&o.root&&o.root.visible&&o.state==='idle'&&o.pos.distanceTo(B.pos)<6);
function startIntro(B){introSeen.add(B.name);if(!cineOn()){sfx.play('gong');showArea(cardOf(B));return;}const I=introOf(bossKey(B)),dx=B.pos.x-pl.position.x,dz=B.pos.z-pl.position.z;
  sfx.play('whoosh',{k:1.6,pitch:.7});sfx.play('drum',{delay:.15});
  face=Math.atan2(dx,dz);if(!coop.shared)B.face=Math.atan2(-dx,-dz); // you face each other
  intro=cut.play({kind:'boss',B,face:B.face,shots:I.shots,line:I.line,key:bossKey(B),hide:nearB(B),ctx:cineCtx(B),yaw:Math.atan2(-dx,-dz),onEnd:()=>{B.oni&&B.oni.charge&&B.oni.charge(0,B.p2);}});}
function startAwake(B){if(!cineOn()||coop.shared||intro||B.hp<=0||B.pos.distanceTo(pl.position)>30)return;
  intro=cut.play({kind:'awake',B,face:B.face,shots:awakeOf(bossKey(B)),ctx:cineCtx(B),key:bossKey(B),slow:.1,in:.22,out:.4});}
function startKill(B){if(!cineOn()||B.pos.distanceTo(pl.position)>30)return;const dx=B.pos.x-pl.position.x,dz=B.pos.z-pl.position.z;
  if(!coop.shared)for(const o of combat.targets)if(o!==B&&o.enemy&&o.knock&&o.alive()&&o.pos.distanceTo(pl.position)<9){ // the others reel back from their lord's fall
    const a=Math.atan2(o.pos.x-pl.position.x,o.pos.z-pl.position.z);o.parried&&o.parried(new THREE.Vector3(Math.sin(a),0,Math.cos(a)),true);o.knock.set(Math.sin(a)*13,Math.cos(a)*13);o.cd=Math.max(o.cd,3.5);}
  intro=cut.play({kind:'kill',B,face:B.face,shots:killShots(Math.atan2(dx,dz)+Math.PI/2),other:pl.position.clone(),onEnd:()=>{pInv=Math.max(pInv,.9);}, // a breath before the rest of them
    key:bossKey(B),ctx:cineCtx(B),in:.12});}
function startArrive(z){if(areaSeen.has(z))return;areaSeen.add(z);if(!SET.cine||pDead>=0||photo||hy||duelling())return;
  const p=pl.position,fx=-Math.sin(yaw),fz=-Math.cos(yaw),C=ARRIVE[z]||ARRIVE.def,v=(f,s,y)=>new THREE.Vector3(p.x+fx*f+fz*s,p.y+y,p.z+fz*f-fx*s);
  intro=cut.play({kind:'arrive',dur:C.dur||4.6,out:.6,path:{from:v(...C.from),to:v(...C.to),look:v(...C.look)}});}
// the crane shot, from the arrival point: [metres ahead, to the side, up]
const ARRIVE={def:{from:[16,7,11],to:[-1,1.5,5],look:[42,0,3]},plateau:{dur:5.2,from:[26,9,13],to:[-1,1.5,4.5],look:[58,0,11]}};
// bodies right in front of the lens are left out of that frame (restored before the next one)
const lensHid=[];function lensClear(on){for(const o of lensHid)o.visible=true;lensHid.length=0;if(!on||intro.kind==='arrive')return;
  const near=(p,r)=>Math.hypot(p.x-cam.position.x,p.z-cam.position.z)<r&&Math.abs(p.y+1-cam.position.y)<2,hide=o=>{if(o.visible){o.visible=false;lensHid.push(o);}},
    B=intro.B,bx=B?B.pos.x-cam.position.x:0,bz=B?B.pos.z-cam.position.z:0,b2=bx*bx+bz*bz,
    inWay=p=>{if(!b2)return false;const x=p.x-cam.position.x,z=p.z-cam.position.z,u=(x*bx+z*bz)/b2;return u>0&&u<.95&&Math.hypot(x-bx*u,z-bz*u)<.75;}; // between the lens and the boss
  if(near(pl.position,1.1)){hide(body);if(yumi)yumi.parts.forEach(hide);}
  for(const o of combat.targets)if(o!==intro.B&&o.root&&o.enemy&&(near(o.pos,intro.kind==='kill'?2.8:1.2)||inWay(o.pos))&&o.root.visible){hide(o.root);(o.eyes||[]).forEach(hide);for(const k of ['bow','string','nock','line'])if(o[k]&&o[k].isObject3D)hide(o[k]);}}
function cineSkip(){if(intro&&!isPaused()&&cut.skip())sfx.play('ui');}
document.querySelector('#cine .cs')?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();cineSkip();});
addEventListener('keydown',e=>{if(intro&&!e.repeat&&(e.code==='Enter'||e.code==='NumpadEnter'))cineSkip();});
const scrollOf=B=>B.F0.page==='kagebo'?'kagebo':['turtle','kage','raijin','yuki'].includes(B.F0.body)?B.F0.body:'oni';
function bossFinish(card,B){if(B)startKill(B);sfx.play('zan');buzz([30,40,90]);slowT=SLOW.dur;shake=Math.max(shake,.25);hitStop=Math.max(hitStop,.12);
  zanGlyph('斬');
  setTimeout(()=>showArea(card),SLOW.card*1000);}
// LOCK-ON (照準; idea-scout #7): Q or middle click, or the touch 的 button, locks the best living foe within
// LOCK.range (near and in front of the camera); the camera eases round to keep it ahead (yaw toward the line
// player -> foe), slashes/skills (aimAt) and throws (throwTarget) go at it, a red reticle marks it (#lockMark).
// Breaks when it dies, gets past LOCK.drop, under shift lock, or on a second press (which, with another foe
// near, switches to it instead).
const LOCK={range:18,drop:26,turn:4.5,hold:.7};let lockT=null,lockYaw=null,lockManual=0;
const lockMk=document.getElementById('lockMark'),lockBtn=document.getElementById('tLock'),_lkV=new THREE.Vector3();
function lockPick(skip){let best=null,bs=Infinity;const P=pl.position,a=yaw+Math.PI;
  for(const t of combat.targets){if(!t.enemy||!t.alive()||t===skip)continue;const dx=t.pos.x-P.x,dz=t.pos.z-P.z,d=Math.hypot(dx,dz);
    if(d>LOCK.range)continue;const s=d*(1+Math.abs(wrapA(Math.atan2(dx,dz)-a))*1.2)*((t.name||t.F&&t.F.elite)?.7:1);if(s<bs){bs=s;best=t;}}
  return best;}
function setLock(t){lockT=t||null;lockYaw=null;lockBtn&&lockBtn.classList.toggle('on',!!lockT);if(lockMk&&!lockT)lockMk.style.display='none';}
function lockPress(){if(shiftLock)return;if(!lockT){const t=lockPick();setLock(t);sfx.play('ui',{pitch:t?1:.6});return;}
  const n=lockPick(lockT);setLock(n);sfx.play('ui',{pitch:n?1.2:.7});}
addEventListener('keydown',e=>{if(e.code==='KeyQ'&&!e.repeat&&!(e.target&&e.target.tagName==='INPUT'))lockPress();});
// 決闘 duels (online.js): G near another player = challenge / accept / withdraw
addEventListener('keydown',e=>{if(e.code==='KeyG'&&!e.repeat&&!(e.target&&e.target.tagName==='INPUT')&&!isPaused()&&pDead<0)duelKey();});
const duelBtn=document.getElementById('tDuel');
duelBtn&&duelBtn.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(!isPaused()&&pDead<0)duelKey();});
function duelKey(){const r=online?online.duelAsk():'none-online';
  if(r==='none-online'||r==='offline')showArea('<small>決闘</small>Duels need another player online');
  else if(r==='busy')showArea('<small>決闘</small>Already in a duel');}
const big0=a=>a>30?.09:.05;
// duel blows: queued, one per frame once the i-frames are over and the game isn't paused; while one is
// being applied `duelSrc` is set so parry/dodge/Iai/Kawarimi/Mikiri pay no Ki
const duelQ=[];let duelSrc=false;
function duelPump(){if(!duelQ.length)return;if(!online||online.duel.st!=='on'||pDead>=0){duelQ.length=0;return;}
  if(isPaused()||pInv>0)return;const [amt,big,dir,src]=duelQ.shift();
  duelSrc=true;try{playerAPI.hurt(amt,pl.position.clone().setY(pl.position.y+1.2),dir,src);}finally{duelSrc=false;}}
const duelEl=document.getElementById('duel');
const duelLogA=[];
function onDuel(ev,name=''){duelLogA.push(ev);const N=String(name).replace(/[<>&"]/g,'');
  if(ev==='ask')showArea('<small>決闘</small>You challenge '+N+'<br><span style="font-size:17px">they press G to accept · G again to withdraw</span>');
  else if(ev==='asked'){showArea('<small>決闘</small>'+N+' challenges you<br><span style="font-size:17px">stand close and press G to accept</span>');sfx.play('gong',{vol:.5});}
  else if(ev==='none')showArea('<small>決闘</small>Stand close to another player to challenge them');
  else if(ev==='withdraw')showArea('<small>決闘</small>Challenge withdrawn');
  else if(ev==='count'){duelEl&&duelEl.classList.add('on');duelName=N;sfx.play('drum',{vol:.9});}
  else if(ev==='start'){zanGlyph('決');sfx.play('gong');}
  else if(ev==='draw'){duelDraw=true;}
  else if(ev==='win'||ev==='lose'){duelDraw=false;zanGlyph(ev==='win'?'勝':'敗');sfx.play(ev==='win'?'chime':'death');
    setTimeout(()=>showArea(duelDraw?'<small>引き分け</small>You and '+duelName+' fall together: a draw':ev==='win'?'<small>勝利</small>You defeated '+duelName:'<small>敗北</small>'+duelName+' wins the duel'),1400);duelEl&&duelEl.classList.remove('on');}
  else if(ev==='abandon'){showArea('<small>決闘</small>The duel is abandoned');duelEl&&duelEl.classList.remove('on');}}
let duelName='',duelShown='',duelDraw=false;
function drawDuel(){if(!online||!duelEl)return;if(duelBtn)duelBtn.classList.toggle('on',online.canDuel());const d=online.duel;if(d.st!=='count'&&d.st!=='on')return;
  const s=d.st==='count'?Math.ceil(d.t)+'|':'',k=s+Math.round(d.hp)+'|'+Math.round(d.foeHp);if(k===duelShown)return;duelShown=k;
  duelEl.innerHTML='<b>決闘</b><div class="dr"><span>You</span><i><u style="width:'+(d.hp/DUEL.hp*100).toFixed(1)+'%"></u></i></div><div class="dr"><span>'+duelName+'</span><i><u style="width:'+(d.foeHp/DUEL.hp*100).toFixed(1)+'%"></u></i></div>'+(d.st==='count'?'<em>'+Math.ceil(d.t)+'</em>':'');}
addEventListener('mousedown',e=>{if(e.button===1){e.preventDefault();lockPress();}});
lockBtn?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();lockPress();});
// frame(): before the camera is placed
function updateLock(rdt){
  if(!lockT)return;const P=pl.position,dx=lockT.pos.x-P.x,dz=lockT.pos.z-P.z,d=Math.hypot(dx,dz);
  if(!lockT.alive()||d>LOCK.drop||shiftLock||pDead>=0||lockT.pos.y<P.y-20){setLock(null);return;}
  // your own camera turn (mouse / drag) wins: hold the pull for LOCK.hold s after yaw moved by itself
  const now=performance.now();if(lockYaw!==null&&Math.abs(wrapA(yaw-lockYaw))>1e-4)lockManual=now;
  if(d>.8&&!intro&&now-lockManual>LOCK.hold*1000)yaw+=wrapA(Math.atan2(-dx,-dz)-yaw)*Math.min(1,rdt*LOCK.turn);
  lockYaw=yaw;}
// after the camera: the reticle over its chest
function drawLock(){
  if(!lockT||!lockMk)return;_lkV.copy(lockT.pos);_lkV.y+=(lockT.h[0]+lockT.h[1])*.55;_lkV.project(cam);
  const on=_lkV.z<1&&Math.abs(_lkV.x)<1.1&&Math.abs(_lkV.y)<1.1;lockMk.style.display=on?'block':'none';
  if(on)lockMk.style.transform='translate('+((_lkV.x+1)/2*innerWidth)+'px,'+((1-_lkV.y)/2*innerHeight)+'px) translate(-50%,-50%)';}
// 輪廻 RINNE panel (rinne.js): offered from the ending scroll (Kagebōshi falls), and from the 輪 button once the lake is cleared.
// Pick a curse -> the next cycle begins at once (page reload: the world starts fresh, foes stronger).
const rinEl=document.getElementById('rinne'),rinBtn=document.getElementById('rinBtn'),cycEl=document.getElementById('cycle');
if(cycEl&&RINNE.cycle){const C=CURSES[RINNE.curse];cycEl.textContent='輪廻 '+NUM[RINNE.cycle]+(C?' · '+C.k+' '+C.name:'');cycEl.classList.add('on');}
function showRinne(on=true){if(!rinEl)return;rinEl.classList.toggle('open',on);if(!on)return;
  if(document.exitPointerLock)document.exitPointerLock();const D=diff(RINNE.cycle+1);
  rinEl.querySelector('.cnt').innerHTML='Cycle '+NUM[RINNE.cycle+1]+' &middot; foes '+D.hp.toFixed(1)+'× HP, '+D.dmg.toFixed(2)+'× damage';
  const L=rinEl.querySelector('.list');L.innerHTML='<p>Begin again from the plateau. Every seal closes and every foe returns, stronger. Choose the curse you carry:</p>';
  for(const id in CURSES){const C=CURSES[id],b=document.createElement('button');b.className='scr';
    b.innerHTML='<b>'+C.k+'</b><span>'+C.name+'<small>'+C.desc+'</small></span>';
    b.addEventListener('click',e=>{e.stopPropagation();beginCycle(id);sfx.play('gong');rinEl.classList.remove('open');
      const w=document.getElementById('wipe');if(w){w.style.transition='--r .8s';w.style.opacity=1;w.style.setProperty('--r','130%');}setTimeout(()=>location.reload(),900);});L.appendChild(b);}}
rinEl?.querySelector('.close').addEventListener('click',e=>{e.stopPropagation();showRinne(false);});
rinBtn?.addEventListener('click',e=>{e.stopPropagation();showRinne(true);});
addEventListener('keydown',e=>{if(e.code==='Escape'&&rinEl&&rinEl.classList.contains('open'))showRinne(false);});
// 写真 PHOTO MODE (F9): the world freezes (game dt = 0, input dropped), the HUD hides (body.photo), the
// camera still orbits (drag / mouse) and zooms (wheel) round the player. Enter saves a PNG with the area's
// red hanko in the corner (rendered and read back in the same task, so no preserveDrawingBuffer); F9 / Esc exits.
const PHOTO_SEAL={plateau:'霧',shrine:'社',grove:'竹',takidera:'月',raiden:'雷',lake:'氷',yomi:'冥'};
let photo=false;
// 黄泉 the ending (Kagebōshi falls): a scroll with the journey's tally; 輪廻 begins again, or stay and wander.
// Seen once per cycle is enough to unlock the 輪 button (it stays on); localStorage mgEnd counts the endings.
let endOpen=false,endShown=false,endSeen=false;const endEl=document.getElementById('ending');
function showEnding(on){if(!endEl)return;endOpen=on;if(on)endSeen=true;endEl.classList.toggle('open',on);if(!on)return;
  if(document.pointerLockElement)document.exitPointerLock();sfx.play('gong',{pitch:.8});
  let n=0;try{n=(+localStorage.getItem('mgEnd')||0)+1;localStorage.setItem('mgEnd',n);}catch(e){}
  let ranks={};try{ranks=JSON.parse(localStorage.getItem('mgRanks'))||{};}catch(e){}
  let T=0,D=0;for(const z in AST){T+=AST[z].t;D+=AST[z].deaths;}
  const mm=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
  const rk=['plateau','shrine','grove','takidera','raiden','lake','yomi'].map(z=>ranks[z]||'・').join('');
  endEl.querySelector('.txt').innerHTML='<p>The shadow lies down again at your feet. Beyond the last gate there is only paper, '+
    'and the road you painted to reach it.</p><table>'+
    '<tr><td>Journey</td><td>'+mm(T)+(D?' &middot; '+D+' death'+(D>1?'s':''):' &middot; no deaths')+'</td></tr>'+
    '<tr><td>絵巻</td><td>'+emaki.seen()+' pages</td></tr>'+
    '<tr><td>人魂</td><td>'+hito.count()+' / '+hito.total()+' souls</td></tr>'+
    '<tr><td>狐火</td><td>'+fox.count()+' shrines blessed</td></tr>'+
    '<tr><td>数珠</td><td>'+monk.beads()+' / 7 beads</td></tr>'+
    '<tr><td>Ranks</td><td class="rk">'+rk+'</td></tr>'+
    (RINNE.cycle?'<tr><td>輪廻</td><td>cycle '+RINNE.cycle+'</td></tr>':'')+
    (n>1?'<tr><td>Endings</td><td>'+n+'</td></tr>':'')+'</table>';}
endEl?.querySelector('.go').addEventListener('click',e=>{e.stopPropagation();showEnding(false);showRinne(true);});
endEl?.querySelector('.stay').addEventListener('click',e=>{e.stopPropagation();showEnding(false);});
addEventListener('keydown',e=>{if(endOpen&&e.code==='Escape')showEnding(false);});
const isPaused=()=>photo||setOpen||endOpen||monkOpen||(typeof emaki!=='undefined'&&emaki.open); // the game stands still: real-time timers wait too
function setPhoto(on){photo=on;document.body.classList.toggle('photo',on);sfx.play('ui',{pitch:on?1.2:.8});
  if(on){slashT<0&&(slashReq=false);setLock(null);}}
function savePhoto(){
  render();const src=ren.domElement,w=src.width,h=src.height,c=document.createElement('canvas');c.width=w;c.height=h;
  const g=c.getContext('2d');g.drawImage(src,0,0);
  const s=Math.round(Math.min(w,h)*.11),x=w-s-Math.round(s*.4),y=h-s-Math.round(s*.4);
  g.save();g.globalAlpha=.88;g.strokeStyle='#b3261e';g.lineWidth=Math.max(3,s*.07);g.fillStyle='rgba(243,233,214,.55)';
  g.beginPath();g.roundRect?g.roundRect(x,y,s,s,s*.12):g.rect(x,y,s,s);g.fill();g.stroke();
  g.fillStyle='#b3261e';g.font='900 '+Math.round(s*.68)+'px "Yu Mincho","MS Mincho",serif';g.textAlign='center';g.textBaseline='middle';
  g.fillText(PHOTO_SEAL[zone]||'霧',x+s/2,y+s*.53);g.restore();
  g.font=Math.round(s*.16)+'px Georgia,serif';g.fillStyle='rgba(255,243,220,.8)';g.textAlign='right';g.textBaseline='alphabetic';
  g.fillText('Wanderer of the Misty Gate',x-s*.15,y+s*.95);
  const a=document.createElement('a');a.download='misty-gate-'+zone+'-'+Date.now()+'.png';a.href=c.toDataURL('image/png');a.click();
  const f=document.getElementById('shutter');if(f){f.classList.remove('on');void f.offsetWidth;f.classList.add('on');}sfx.play('knock',{pitch:1.6});}
addEventListener('keydown',e=>{if(e.target&&e.target.tagName==='INPUT')return;
  if(e.code==='F9'&&!e.repeat){e.preventDefault();if(photo||mixer&&pDead<0&&travelT<0&&!intro&&!setOpen&&!endOpen&&!monkOpen&&!emaki.open)setPhoto(!photo);}
  else if(photo&&e.code==='Enter'&&!e.repeat){e.preventDefault();savePhoto();}
  else if(photo&&e.code==='Escape')setPhoto(false);});
// 設定 SETTINGS panel (settings.js): F10 / #setBtn; the game pauses (dt 0) while it is open
let setOpen=false;
const setEl=document.getElementById('settings');
const setSync=setEl?buildSettings(setEl,()=>showSettings(false)):()=>{};
function showSettings(on){if(!setEl)return;setOpen=on;setEl.classList.toggle('open',on);if(on){setSync();if(document.pointerLockElement)document.exitPointerLock();}sfx.play('ui',{pitch:on?1.1:.85});}
document.getElementById('setBtn')?.addEventListener('click',e=>{e.stopPropagation();showSettings(!setOpen);});
// i: the controls in a panel (built from #hud's text each time, so the character's own keys show)
const infoEl=document.getElementById('info'),infoBtn=document.getElementById('infoBtn');
function showInfo(on){if(!infoEl)return;infoEl.classList.toggle('open',on);infoBtn&&infoBtn.classList.toggle('on',on);if(!on)return;
  const hud=document.getElementById('hud'),sp=hud&&hud.querySelector(TOUCH?'.tkeys':'.keys'),goal=hud?hud.lastChild.textContent.trim():'',
    esc=s=>s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]);
  const row=s=>{const k=TOUCH?null:s.match(/^(WASD \/ arrows|hold click|click|scroll|mouse|[A-Z][A-Za-z0-9]*|[0-9])\s+(.*)$/); // the key in bold
    return '<li>'+(k?'<b>'+esc(k[1])+'</b>'+esc(k[2]):esc(s))+'</li>';};
  infoEl.innerHTML='<h4>操作 Controls</h4><ul>'+(sp?sp.textContent.split(' · ').map(row).join(''):'')+'</ul>'+(goal?'<p>'+esc(goal)+'</p>':'');}
infoBtn&&infoBtn.addEventListener('click',e=>{e.stopPropagation();showInfo(!infoEl.classList.contains('open'));});
infoEl&&infoEl.addEventListener('pointerdown',e=>e.stopPropagation());
addEventListener('pointerdown',e=>{if(infoEl&&infoEl.classList.contains('open')&&e.target!==infoBtn)showInfo(false);});
addEventListener('keydown',e=>{if(e.code==='Escape'&&infoEl&&infoEl.classList.contains('open'))showInfo(false);
  else if(e.code==='KeyH'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName||'')&&infoEl&&getComputedStyle(infoBtn).display!=="none"&&document.getElementById("select")?.classList.contains("gone"))showInfo(!infoEl.classList.contains('open'));}); // H = the same as the i button
addEventListener('keydown',e=>{if(e.code==='F10'){e.preventDefault();if(!photo&&!endOpen&&!monkOpen&&!emaki.open)showSettings(!setOpen);}else if(setOpen&&e.code==='Escape')showSettings(false);});
onSettings((S,k)=>{if(k==='gfx'){gfxA.auto=false;gfxA.pending=null;gfxA.best=0;gfxA.t=gfxA.n=0;gfxA.wait=GFX_AUTO.wait;}applyGfx(gfxWant());});
onSettings(S=>{sfx.setVolumes({master:S.master,music:S.music,sfx:S.sfx,amb:S.amb});setTelegraphPattern(S.pattern);});
// 狐火 KITSUNEBI (kitsune.js): a hidden fox shrine per area; clearing the area wakes fox-fires that lead to it
const fox=createKitsune({scene,noInk,groundH});solids.push(...fox.solids);
// 人魂 HITODAMA (hitodama.js): 5 lost souls hidden per area; each full set = +HITO.hp max HP for good
const hito=createHitodama({scene,noInk,groundH});
const hitoMax=()=>Math.round(100*(1+HITO.hp*hito.sets())*(charCfg&&charCfg.hp||1)); // 羅刹 has morePHP=hitoMax();php=PHP;
function hitoGot(h){
  sfx.play('chime',{pitch:1.6,vol:.6});sfx.play('chime',{pitch:2.1,vol:.35,delay:.12});buzz(15);
  combat.number(pl.position.clone().setY(pl.position.y+2.2),'魂 '+h.n+'/5','heal');
  if(h.set){const add=hitoMax()-PHP;PHP=hitoMax();php=Math.min(PHP,php+add);sfx.play('bell',{pitch:1.8,vol:.4,delay:.3});
    showArea('<small>人魂 &middot; '+hito.count()+' / '+hito.total()+'</small>Five souls at rest<br><small>max HP +'+Math.round(HITO.hp*100)+'% for good ('+PHP+')</small>');}}
// 百鬼夜行 HYAKKI YAKŌ, the night parade (a challenge once Kagebōshi has fallen this session): a black stone with a red 百
// in the middle of Yomi's arena; E (touch #tHyak) starts ten waves out of the ink. Each wave calls up `HYAKKI.waves[i]`
// shades + elites from the hidden pool `hyakFoes` round the arena, away from you; from wave 3 a random curse (`HY_CURSE`)
// is laid on that wave: 疾 haste, 怒 fury (harder blows), 鉄 iron (more HP). Between waves +`heal` of max HP and `gap` s.
// Falling or leaving Yomi ends the run (the wave reached is kept); all ten = a hanko with the time, best in
// localStorage mgHyakki {best (s), wave}.
const HYAKKI={waves:[[3],[4],[3,'swift'],[5],[4,'iron'],[5,'ink'],[6,'swift'],[5,'iron','ink'],[7,'swift','iron'],[8,'swift','iron','ink']],
  gap:4,heal:.2,ring:[7,12.5],near:2.6};
const HY_CURSE={haste:{k:'疾',name:'Haste'},fury:{k:'怒',name:'Fury'},iron:{k:'鉄',name:'Iron'}};
const WAVE_NUM=['一','二','三','四','五','六','七','八','九','十'];
let hy=null,hyReq=false;let hyBest={};try{hyBest=JSON.parse(localStorage.getItem('mgHyakki'))||{};}catch(e){}
const hyEl=document.getElementById('hyakki'),hyBtn=document.getElementById('tHyak');
hyBtn?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();hyReq=true;});
addEventListener('keydown',e=>{if(e.code==='KeyE'&&!e.repeat)hyReq=true;});
const hyStone=(()=>{const g=new THREE.Group(),c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
  x.fillStyle='#b8291c';x.font='900 100px "Yu Mincho","MS Mincho",serif';x.textAlign='center';x.textBaseline='middle';x.fillText('百',64,70);
  const st=new THREE.Mesh(new THREE.CylinderGeometry(.34,.5,2.2,7),new THREE.MeshLambertMaterial({color:0x151212}));st.position.y=1.1;st.castShadow=true;
  const gl=new THREE.Mesh(new THREE.PlaneGeometry(.62,.62),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false}));gl.position.set(0,1.45,.42);
  g.add(st,gl);g.position.set(0,YOMI.Y,yomi.arena.z);g.visible=false;yomi.zone.add(g);noInk.push(gl);return g;})();
const hySolid={x:0,z:yomi.arena.z,r:0};solids.push(hySolid);
function hyOpen(){const B=yomiFoes&&yomiFoes.list.find(e=>e.name);return !!B&&B.state==='dead'&&endSeen&&!endOpen;} // after the ending scroll has had its turn
function hyWave(){const W=HYAKKI.waves[hy.w],P=pl.position,pick=[];
  const plain=hyakFoes.list.filter(e=>!e.F0.elite),el=id=>hyakFoes.list.find(e=>e.F0.elite&&e.F0.elite.id===id);
  for(let i=0;i<W[0];i++)pick.push(plain[i]);for(const id of W.slice(1))pick.push(el(id));
  const cs=Object.keys(HY_CURSE);hy.curse=hy.w>=2?cs[Math.random()*cs.length|0]:null;
  const a0=Math.random()*6.28;let n=0;
  for(const e of pick){let x=0,z=yomi.arena.z;
    for(let t=0;t<24;t++){const a=a0+(n+t*.37)*2.39996,d=HYAKKI.ring[0]+Math.random()*(HYAKKI.ring[1]-HYAKKI.ring[0]);x=Math.sin(a)*d;z=yomi.arena.z+Math.cos(a)*d;
      if(ok(x,z)&&Math.hypot(x-P.x,z-P.z)>5)break;}
    hyakFoes.rise(e,x,z);n++;
    if(hy.curse==='haste')e.F={...e.F0,walk:e.F0.walk*1.3,run:e.F0.run*1.3,atk:{...e.F0.atk,rate:e.F0.atk.rate*1.3}};
    else if(hy.curse==='fury')e.F={...e.F0,atk:{...e.F0.atk,dmg:e.F0.atk.dmg.map(v=>Math.round(v*1.35))}};
    else if(hy.curse==='iron'){e.max=Math.round(e.F0.hp*1.6);e.hp=e.max;}
    if(hy.curse!=='iron'){e.max=e.F0.hp;e.hp=e.max;}}
  hy.foes=pick;hy.state='fight';
  showArea('<small>百鬼夜行 &middot; 第'+WAVE_NUM[hy.w]+'波</small>Wave '+(hy.w+1)+' of 10'+(hy.curse?'<br><span style="font-size:17px">'+HY_CURSE[hy.curse].k+' '+HY_CURSE[hy.curse].name+'</span>':''));
  sfx.play('drum',{vol:1.2});shake=Math.max(shake,.12);}
function hyEnd(won){if(!hy)return;const T=hy.t,w=hy.w+(won?1:0);
  for(const e of hyakFoes.list)if(e.state!=='hidden')hyakFoes.hide(e);hyakFoes.clearInk();
  hy=null;hyEl&&hyEl.classList.remove('on');
  const better=won&&(!hyBest.best||T<hyBest.best),deeper=w>(hyBest.wave||0); // wave = waves cleared
  if(better)hyBest.best=T;if(deeper)hyBest.wave=w;if(better||deeper)try{localStorage.setItem('mgHyakki',JSON.stringify(hyBest));}catch(e){}
  const mm=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
  if(won)monkTask('yomi');
  if(won){zanGlyph('百');sfx.play('gong');showArea('<small>百鬼夜行 &middot; '+mm(T)+(better?' &middot; best':'')+'</small>The parade has passed');}
  else if(zone==='yomi')showArea('<small>百鬼夜行</small>The parade ends at wave '+(w+1)+'<br><small>'+w+' cleared'+(deeper?' &middot; furthest yet':'')+'</small>');} // (leaving Yomi: the new area keeps its title)
function updateHyakki(dt,p){
  const open=zone==='yomi'&&(hyOpen()||!!hy);hyStone.visible=open;hySolid.r=open?.55:0;
  const near=open&&!hy&&pDead<0&&travelT<0&&!isPaused()&&!intro&&Math.hypot(p.x-hyStone.position.x,p.z-hyStone.position.z)<HYAKKI.near;
  if(hyBtn)hyBtn.classList.toggle('on',near);
  if(near&&hintEl){hintEl.style.opacity=1;hintEl.innerHTML='百 &nbsp;Hyakki Yakō, the night parade '+(TOUCH?'':'[E]')+
    '<br><small>ten waves'+(hyBest.best?' &middot; best '+Math.floor(hyBest.best/60)+':'+String(Math.floor(hyBest.best%60)).padStart(2,'0'):hyBest.wave?' &middot; best '+hyBest.wave+' cleared':'')+'</small>';}
  if(hyReq){hyReq=false;if(near){hy={w:0,t:0,state:'gap',gt:1.2,foes:[],curse:null};sfx.play('bell',{pitch:.8});}}
  if(!hy)return;
  if(zone!=='yomi'||pDead>=0){hyEnd(false);return;}
  hy.t+=dt;
  if(hy.state==='fight')for(const e of hy.foes)if(e.alive())e.provoked=Math.max(e.provoked||0,1); // they never give up the hunt (no leash home)
  if(hy.state==='gap'){if((hy.gt-=dt)<=0)hyWave();}
  else if(hy.foes.every(e=>e.state==='dead'||e.state==='hidden')){
    if(hy.w>=HYAKKI.waves.length-1){hyEnd(true);return;}
    hy.w++;hy.state='gap';hy.gt=HYAKKI.gap;php=Math.min(PHP,php+PHP*HYAKKI.heal);}
  if(hyEl){const left=hy.foes.filter(e=>e.state!=='dead'&&e.state!=='hidden').length,
    s='<b>百</b>'+(hy.w+1)+' / 10'+(hy.curse&&hy.state==='fight'?'<i>'+HY_CURSE[hy.curse].k+'</i>':' ')+' &middot; '+Math.floor(hy.t/60)+':'+String(Math.floor(hy.t%60)).padStart(2,'0')+(hy.state==='fight'?' &middot; '+left+' left':'');
    if(hyEl._s!==s){hyEl._s=s;hyEl.innerHTML=s;}hyEl.classList.add('on');}
}
// 旅の僧 TABI NO SŌ (monk.js): the monk's panel and his tasks. `mFight` = the current boss fight (set while the boss bar
// shows, cleared in arriveIn and on death): hit (struck at all), chill (the Crystal Beast's cold), mik (見切り on the boss).
let mFight=null,monkOpen=false,monkReq=false;
const monkEl=document.getElementById('monk'),monkBtn=document.getElementById('tMonk');
monkBtn?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();monkReq=true;});
addEventListener('keydown',e=>{if(e.code==='KeyE'&&!e.repeat)monkReq=true;else if(monkOpen&&e.code==='Escape')showMonk(false);});
monkEl?.querySelector('.close').addEventListener('click',e=>{e.stopPropagation();showMonk(false);});
// done before you met him there: credited when you do (monkEarly). Failed in a way this session can't retry (the seal
// already broken, a fall on the peak, the boss already slain): monkLost, he says so.
const monkEarly=new Set(),monkLost=new Set();
function monkTask(z){monkLost.delete(z);if(!monk.st.met.includes(z)){monkEarly.add(z);return;}if(!monk.finish(z))return;
  sfx.play('chime',{pitch:.9});setTimeout(()=>showArea('<small>旅の僧 &middot; 第'+MONK[z].ch+'</small>The monk\'s task is done<br><small>speak to him again</small>'),5200);} // after the fall / bell cards
function monkFail(z){if(!monk.st.done.includes(z)&&!monkEarly.has(z))monkLost.add(z);}
function monkBossDown(B){const f=mFight;mFight=null;if(!f||f.B!==B||pDead>=0)return;const z=f.zone;
  const ok=z==='shrine'?!f.hit:z==='grove'?f.mik>=3:z==='lake'?!f.chill:z==='raiden'?!ast(z).deaths:null;
  if(ok===true)monkTask(z);else if(ok===false)monkFail(z);}
function showMonk(on){if(!monkEl)return;monkOpen=on;monkEl.classList.toggle('open',on);if(!on)return;
  if(document.pointerLockElement)document.exitPointerLock();
  const z=zone,M=MONK[z],first=!monk.st.met.includes(z);monk.met(z);if(monkEarly.has(z)){monkEarly.delete(z);monk.finish(z);}
  const paid=monk.pay(z);if(paid){applyScrolls();sfx.play('gong',{pitch:1.3});}else sfx.play('ui',{pitch:.9});
  const done=monk.st.done.includes(z),n=monk.beads();
  monkEl.querySelector('h4').textContent='第'+M.ch+'章 · '+M.title;
  monkEl.querySelector('.txt').innerHTML='<p>'+M.tale+'</p>'+
    (paid?'<p class="gift">He presses a bead of his rosary into your hand. 数珠 '+n+' / 7 &middot; your blows +'+Math.round(n*BEAD_DMG*100)+'%</p>':
     done?'<p class="done">"You did what I asked. The road is lighter for it."</p>':
     monkLost.has(z)?'<p class="done">"Not this time, traveller. The world will begin again; ask me then." <small>('+M.task+')</small></p>':
     '<p class="task"><b>'+(first?'His request':'Still he asks')+'</b>'+M.task+'</p>')+
    '<p class="beads">数珠 '+'●'.repeat(n)+'○'.repeat(7-n)+'</p>';}
function updateMonk(dt,p){monk.update(dt,zone,p);
  const near=!!MONK[zone]&&monk.near(zone,p)&&pDead<0&&travelT<0&&!isPaused()&&!intro&&!scrolls.isOpen()&&!(rinEl&&rinEl.classList.contains('open'));
  if(monkBtn)monkBtn.classList.toggle('on',near);
  if(near&&hintEl){hintEl.style.opacity=1;hintEl.innerHTML='僧 &nbsp;The wandering monk '+(TOUCH?'':'[E]')+
    (monk.st.done.includes(zone)&&!monk.st.paid.includes(zone)?'<br><small>he is waiting for you</small>':'');}
  if(monkReq){monkReq=false;if(near)showMonk(true);}}
let foxReq=false;const foxBtn=document.getElementById('tFox');
foxBtn?.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();foxReq=true;});
function foxWake(z,delay){if(fox.wake(z,pl.position))setTimeout(()=>{if(zone===z)showArea('<small>狐火</small>Fox-fires gather &mdash; follow them');},delay+3800);}
function foxPray(){
  const n0=fox.count();if(!fox.bless(zone))return;const n=n0+1,s=fox.spot(zone);
  php=PHP;ki=Math.max(ki,KI.max);sfx.play('chime',{pitch:1.25});sfx.play('bell',{pitch:1.6,vol:.4,delay:.15});buzz([20,40,20]);
  sparks.flash(new THREE.Vector3(s.x,groundH(s.x,s.z)+.8,s.z));
  showArea('<small>狐の加護</small>The fox\'s blessing &middot; '+n+' / '+Object.keys(FOX_SPOTS).length+'<br><small>気 gain +'+Math.round(n*KI_PER*100)+'% for good</small>');}
function updateFox(dt,p){
  fox.update(dt,zone,p);
  {const h=hito.update(dt,zone,p,pDead<0&&travelT<0);if(h)hitoGot(h);}
  const near=pDead<0&&fox.near(zone,p);if(foxBtn)foxBtn.classList.toggle('on',near&&!fox.has(zone));
  if(foxReq){foxReq=false;if(near){if(fox.has(zone))showArea('<small>狐</small>This shrine has already blessed you');
    else if(fox.awake(zone))foxPray();else showArea('<small>狐</small>The fox sleeps &mdash; clear the area first');}}
  if(near&&hintEl){hintEl.style.opacity=1;hintEl.innerHTML='狐 &nbsp;Fox shrine'+(fox.has(zone)?'<br><small>blessed</small>':
    fox.awake(zone)?' '+(TOUCH?'':'[E] pray'):'<br><small>the fox sleeps</small>');}}
// 妖怪絵巻 EMAKI (emaki.js): first kill of each foe kind paints a page; B / the 絵 button opens the scroll
const TRAIL_RED=[1,.3,.16];let emQ=0;
const emaki=createEmaki({panel:document.getElementById('emaki'),btn:document.getElementById('emBtn'),
  onNew:(p,n)=>{const now=performance.now(),at=Math.max(now+900,emQ);emQ=at+2600; // several pages at once: one card after another
    setTimeout(()=>showArea('<small>絵巻 &middot; '+n+' / '+PAGES.length+'</small>'+p.g+' &nbsp;'+p.name+'<br><small>a new page is painted (B)</small>'),at-now);sfx.play('chime',{pitch:.9,delay:.9});},
  extra:()=>'人魂 Hitodama &middot; '+hito.count()+' / '+hito.total()+' souls laid to rest'+(hito.sets()?' &middot; max HP +'+Math.round(hito.sets()*HITO.hp*100)+'%':''),
  onComplete:()=>{setTimeout(()=>showArea('<small>朱の軌跡</small>The scroll is whole<br><small>your blade leaves a vermilion trail</small>'),5200);trailTint();}});
function trailTint(){if(emaki.complete())trail.material.uniforms.col.value.set(...TRAIL_RED);}
trailTint();
addEventListener('keydown',e=>{if(e.target&&e.target.tagName==='INPUT')return;
  if(e.code==='KeyB'&&!e.repeat&&!photo&&!setOpen&&!endOpen&&!monkOpen){emaki.show(!emaki.open);if(emaki.open&&document.pointerLockElement)document.exitPointerLock();}
  else if(e.code==='Escape'&&emaki.open)emaki.show(false);});
// AREA RANK (評): each area keeps its own clock (only while you are in it and alive), HP lost and
// deaths there; when it is cleared a red hanko stamp grades it 秀 / 優 / 良 against `RANK.par` s.
// Best grade per area in localStorage 'mgRanks'.
const RANK={par:{plateau:150,shrine:200,grove:200,takidera:260,raiden:240,lake:250,yomi:220},lost:60,delay:2600};
const AST={};const ast=z=>AST[z]||(AST[z]={t:0,lost:0,deaths:0,done:false});
function rankStamp(z,delay=RANK.delay){const s=ast(z);if(s.done)return;const gift=coop.gifted(z);if(z==='plateau'&&!gift)s.deaths?monkFail(z):monkTask(z);s.done=true;foxWake(z,delay);if(gift)return; /* friends cleared (part of) it without us: no grade */const par=RANK.par[z]||200;
  const g=s.deaths===0&&s.lost<=RANK.lost&&s.t<=par?'秀':s.deaths<=1&&s.t<=par*1.6?'優':'良',word={秀:'Masterful',優:'Excellent',良:'Good'}[g];
  let best={};try{best=JSON.parse(localStorage.getItem('mgRanks'))||{};}catch(e){}
  const ord='良優秀',nb=!best[z]||ord.indexOf(g)>ord.indexOf(best[z]);if(nb){best[z]=g;localStorage.setItem('mgRanks',JSON.stringify(best));}
  const el=document.getElementById('rank');if(!el)return;const mm=Math.floor(s.t/60),ss=String(Math.floor(s.t%60)).padStart(2,'0');
  setTimeout(()=>{if(zone!==z)return;el.innerHTML='<b>'+g+'</b><span>'+word+(nb?' &middot; <em>new best</em>':'')+'<br>時 '+mm+':'+ss+' &nbsp; 傷 '+Math.round(s.lost)+' &nbsp; 死 '+s.deaths+'</span>';
    el.classList.remove('on');void el.offsetWidth;el.classList.add('on');sfx.play('knock',{pitch:.6});sfx.play('drum',{delay:.05});buzz(40);},delay);}
// an ELITE shade falls (combat onKill): a burst of Ki, some HP back, a small card
const ELITE_REW={ki:35,heal:25};
function eliteSlain(t){const E=t.F.elite;if(pDead<0){const was=ki;ki=Math.min(KI.max,ki+ELITE_REW.ki);if(was<kiNeed()&&ki>=kiNeed())sfx.play('chime',{pitch:.75,vol:.6});}
  if(pDead<0&&php<PHP){const a=Math.min(ELITE_REW.heal,PHP-php);php+=a;combat.number(pl.position.clone().setY(pl.position.y+2.1),'+'+Math.round(a),'heal');}
  sfx.play('gong',{pitch:1.4,vol:.7});buzz(40);shake=Math.max(shake,.15);
  setTimeout(()=>showArea('<small>討伐 &nbsp;'+E.k+'</small>'+E.name+' is slain<br><span style="font-size:17px;letter-spacing:.08em">+'+ELITE_REW.ki+' 気 &middot; +'+ELITE_REW.heal+' HP</span>'),700);}
// phones: a short buzz on the big moments (hurt, 斬, bolts close by, the stamp)
const buzz=p=>{if(TOUCH&&navigator.vibrate)try{navigator.vibrate(p);}catch(e){}};
function showArea(html){if(!areaEl)return;sfx.play(/封印解除|月門|雷門|氷門|冥門/.test(html)?'seal':'card');areaEl.innerHTML=html;areaEl.classList.add('show');clearTimeout(areaTimer);areaTimer=setTimeout(()=>areaEl.classList.remove('show'),3400);}
let travelAt=null;function travel(to,at){if(travelT<0){sfx.play('whoosh',{k:2.4,pitch:.6});travelT=0;travelTo=to;travelAt=at||null;}}
function startPoint(z){return z==='yomi'?yomi.arrive:z==='yomi-arena'?{x:0,z:yomi.arena.z+9,face:Math.PI}:z==='lake-sunk'?lake.sunk.out:z==='lake'?lake.arrive:z==='lake-ice'?{x:0,z:lake.ice.z+9,face:Math.PI}:z==='raiden-frost'?raiden.frost.out:z==='raiden'?raiden.arrive:z==='raiden-arena'?{x:0,z:RAIDEN.Z+4,face:Math.PI}:z==='takidera-hall'?taki.hall.out:z==='shrine'?shrine.arrive:z==='grove'?grove.arrive:z==='takidera'?taki.arrive:z==='takidera-stage'?{x:0,z:TAKI.Z-14.5,face:Math.PI}:z==='grove-moon'?grove.moon.out:z==='shrine-back'?shrine.back.out:z==='plateau-gate'?{x:0,z:GATE_B.z+2.5,face:0}:{x:0,z:8,face:Math.PI};}
function arriveIn(to,at=to==='shrine'||to==='grove'||to==='takidera'||to==='raiden'||to==='lake'||to==='yomi'?to:'plateau-gate',revive=false){
  const stay=to===zone&&coop.busy(); // co-op: a friend fights on here, leave the foes and their telegraphs alone
  zone=to;raiden.zone.visible=to==='raiden';lake.zone.visible=to==='lake';yomi.zone.visible=to==='yomi';if(world)world.visible=to==='plateau';shrine.zone.visible=to==='shrine';grove.zone.visible=to==='grove';taki.zone.visible=to==='takidera';
  setNight(to==='takidera');setStorm(to==='raiden');setSnow(to==='lake');setYomi(to==='yomi'); // Taki-dera is the night temple, Raiden-dake a storm, the lake snow
  taki.bell.reset();bellLeft=0;ougi=null;setLock(null);mirrorUsed=false;gfxA.wait=GFX_AUTO.wait;mFight=null;if(gfxA.pending){applyGfx(gfxA.pending);gfxA.pending=null;}
  if(to==='grove'||to==='takidera')loadTaki(); // the next area's boss streams in while you're in the grove
  const a=startPoint(at);pl.position.set(a.x,groundH(a.x,a.z),a.z);face=a.face;yaw=a.face+Math.PI;
  endRs(true);slashT=-1;slashIdx=0;slashNext=false;skillT=-1;jumpT=-1;jump=null;pKnock.set(0,0);endRoll();sealT=-1;clones&&clones.dismiss();throwT=-1;throwNext=false;shuriken.reset();omy&&omy.reset();inkTornado.reset();kawaT=-1;kawa.reset();iaiT=-1;iaiW=0;iaiDash=null;bowT=-1;arain=null;kabura=null;endNui();yumi&&yumi.reset();nuiFx&&nuiFx.reset();chillT=0;
  enemies&&enemies.reset(revive);shrineFoes&&shrineFoes.reset(revive);groveFoes&&groveFoes.reset(revive);takiFoes&&takiFoes.reset(revive);raiFoes&&raiFoes.reset(revive);lakeFoes&&lakeFoes.reset(revive);yomiFoes&&yomiFoes.reset(revive);if(!stay){archers&&archers.reset();bossFx.reset();} // slain foes stay gone for good
  document.getElementById('msg').style.opacity=0;
}
let t=0,last=performance.now(),face=0,shown=false;const jumpVel=new THREE.Vector2();let jumpSp=0;
// Move by (dx,dz) respecting walkable areas and circular blockers. Never leaves the player
// wedged: a blocked move slides along the edge (each axis, then the move turned up to ±60°),
// blockers push out only onto walkable ground (else round the blocker's rim, else not at all),
// and if the player ever stands off the walkable area (pushed by a foe, a knockback) they are
// eased back to the nearest walkable spot instead of every move being refused.
const SLIDE=[.35,-.35,.7,-.7,1.05,-1.05];
function tryMove(x,z,dx,dz){
  if(ok(x+dx,z+dz))return[x+dx,z+dz];
  const l=Math.hypot(dx,dz);if(l<1e-6)return[x,z];
  // the axis slides (old behaviour), only when that axis carries a real part of the move
  if(Math.abs(dx)>l*.2&&ok(x+dx,z))return[x+dx,z];
  if(Math.abs(dz)>l*.2&&ok(x,z+dz))return[x,z+dz];
  for(const a of SLIDE){const c=Math.cos(a),s=Math.sin(a),k=c; // turned and shortened by cos: the part of the move along it
    const rx=(dx*c-dz*s)*k,rz=(dx*s+dz*c)*k;if(ok(x+rx,z+rz))return[x+rx,z+rz];}
  return[x,z];
}
function rescue(x,z){ // nearest walkable spot within 2.5 m (null if none)
  for(let r=.15;r<=2.5;r+=.15)for(let i=0;i<16;i++){const a=i/16*Math.PI*2,px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;if(ok(px,pz))return[px,pz];}
  return null;
}
function step(dx,dz){
  const x0=pl.position.x,z0=pl.position.z;
  let nx,nz;
  if(!ok(x0,z0)){ // off the walkable area: allow the move if it lands on it, else ease toward the nearest spot
    if(ok(x0+dx,z0+dz)){nx=x0+dx;nz=z0+dz;}
    else{const p=rescue(x0,z0);if(!p){nx=x0+dx;nz=z0+dz;}else{const ex=p[0]-x0,ez=p[1]-z0,el=Math.hypot(ex,ez),m=Math.min(el,Math.max(.06,Math.hypot(dx,dz)));nx=x0+ex/el*m;nz=z0+ez/el*m;}}
  }else[nx,nz]=tryMove(x0,z0,dx,dz);
  // blockers: a few passes so a corner between two of them settles
  for(let pass=0;pass<3;pass++){let moved=false;
    for(const o of solids){if(!o.r)continue;const ax=nx-o.x,az=nz-o.z,d=Math.hypot(ax,az),m=o.r+.5;if(d>=m)continue;
      let a=d>1e-6?Math.atan2(az,ax):Math.atan2(z0-o.z,x0-o.x),done=false;
      for(const da of[0,.3,-.3,.6,-.6,.9,-.9,1.3,-1.3]){const px=o.x+Math.cos(a+da)*m,pz=o.z+Math.sin(a+da)*m; // out along the rim, the nearest walkable way
        if(ok(px,pz)){nx=px;nz=pz;done=true;break;}}
      if(!done)continue; // nowhere walkable round it: stay overlapping rather than be pushed off the edge
      moved=true;}
    if(!moved)break;}
  pl.position.x=nx;pl.position.z=nz;
}
// Dev only (localhost): ?area=shrine|grove|grove-moon|takidera|takidera-stage starts in that area once the player is loaded.
let devArea=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?new URLSearchParams(location.search).get('area'):null;
let tutWant=!devArea; // 手習い: a first play starts the lessons (not when a dev ?area= jumps away)
if(/^(localhost|127.0.0.1)$/.test(location.hostname))window.__mg={scene,coop,CLUB,CARRY,SWINGS,get rsv(){return{view:rsView,rift:rsVR,fury:rsFury.size};},get rs(){return{rs,furyT,fx:rsFx,slashT,slashIdx,ougi};},press(k){k==='slash'?slashReq=true:skillReq=k;},get resc(){return{downT,rising,resc,near:rescNear,w:rescW,pDead,php,beams:beams.size,hint:hintEl&&hintEl.textContent,dead:deadEl&&deadEl.textContent};},RESCUE,keys,cine:{cut,intro:startIntro,awake:startAwake,kill:startKill,arrive:z=>{areaSeen.delete(z);startArrive(z);},get on(){return intro;}},step:(dx,dz)=>step(dx,dz),tut,hito,get PHP(){return PHP;},get php(){return php;},get tutFoes(){return tutFoes;},get online(){return online;},get duelLog(){return duelLogA;},get wx(){return{chill:chillT,white:whiteout,snow,dens:scene.fog.density,lakeSealed,zone};},get lake(){return lakeFoes;},get yomi(){return yomiFoes;},sp:z=>startPoint(z),get yaw(){return yaw;},set yaw(v){yaw=v;},set dist(v){dist=v;},set pitch(v){pitch=v;},get omy(){return omy;},get throwT(){return throwT;},get monk(){return monk;},get mFight(){return mFight;},get hy(){return hy;},get hyakFoes(){return hyakFoes;},get gfx(){return{lv:gfxLv,a:gfxA,apply:applyGfx,tick:gfxTick};},get mirror(){return mirrorUsed;},get end(){return{show:showEnding,get open(){return endOpen;}};},solids,fox,emaki,trail,bow:{get t(){return bowT;},draw(){drawReq=true;},set held(v){atkHeld=v;},get yumi(){return yumi;},skill(k){skillReq=k;},get rain(){return arain;},get nui(){return nui;},get pins(){return nuiFx&&nuiFx.list();},get face(){return face;}},get taki(){return takiFoes;},get rai(){return raiFoes;},scrolls:()=>scrolls,sfx,get ki(){return ki;},set ki(v){ki=v;},get ougi(){return ougi;},get lockT(){return lockT;},combat,get foes(){return enemies;},get shrineFoes(){return shrineFoes;},get groveFoes(){return groveFoes;},get archers(){return archers;},ok:(x,z)=>ok(x,z),groundH:(x,z)=>groundH(x,z),player:playerAPI,pl,body,get katana(){return katana;},SKILLS,TOIN,retoin:()=>{toinB=null;},frame:n=>{devStep=true;try{frame(n);}finally{devStep=false;}}}; // frame(now): step it by hand in a background tab
function frame(now){
  gfxTick(now-last,!!mixer&&!!enemies&&!isPaused()&&travelT<0&&document.visibilityState==='visible');
  const rdt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;
  if(devArea&&makeTakiFoes){const a=devArea;devArea=null;if(a==='grove-moon')arriveIn('grove',a);else if(a==='takidera-stage')arriveIn('takidera',a);else if(a==='raiden-arena')arriveIn('raiden',a);else if(a==='lake-ice')arriveIn('lake',a);else if(a==='yomi-arena')arriveIn('yomi',a);else if(AREAS[a]&&a!=='plateau'){arriveIn(a);showArea(AREAS[a]);}}
  if(tutWant&&makeTakiFoes&&zone==='plateau'&&travelT<0&&pDead<0){tutWant=false;startArrive('plateau');if(!tenaraiDone())tut.start(charCfg.weapon||null);}
  const px0=pl.position.x,pz0=pl.position.z;
  // hit stop: a hit freezes the action for a few frames (real time), which sells the impact
  if(!SET.hitstop)hitStop=0; // 設定: hit stop off
  let dt=rdt;if(hitStop>0){hitStop-=rdt;dt=rdt*.08;}
  if(photo||setOpen||endOpen||monkOpen||emaki.open){dt=0;jumpReq=slashReq=bellReq=foxReq=hyReq=monkReq=false;skillReq=null;} // 写真: frozen
  if(chillT>0||frostEl&&frostEl._k){chillT=Math.max(0,chillT-dt);const k=Math.min(1,chillT/.6);if(frostEl&&frostEl._k!==k){frostEl._k=k;frostEl.style.opacity=k*SET.flash;}}
  if(slowT>0&&!isPaused()){slowT-=rdt;dt*=SLOW.k+(1-SLOW.k)*Math.max(0,1-slowT/SLOW.ease);} // boss kill slow-mo (bossFinish), eases back at the end
  if(intro&&intro.slow&&!isPaused())dt*=intro.slow+(1-intro.slow)*Math.max(0,1-(intro.dur-intro.t)/.4);
  t+=dt;
  if(enemies&&mixer&&pDead<0&&travelT<0&&!intro&&!tut.active&&!hy)ast(zone).t+=dt; /* 手習い lessons do not count */ // not on the select screen / while loading
  let f=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-jv.y;
  let s=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+jv.x;
  const mx=-Math.sin(yaw)*f+Math.cos(yaw)*s,mz=-Math.cos(yaw)*f-Math.sin(yaw)*s;
  const len=Math.hypot(mx,mz);let moving=len>.1,running=moving&&!!(keys.ShiftLeft||keys.ShiftRight||joyRun);
  if(bowT>=0||(guardDown&&katana))running=false; // drawing a bow / holding the guard: walk only
  // Health: brief invulnerability after a hit, regen after 5 s out of harm's way. Dead =
  // fall back, ink-black screen, respawn at the start with the enemies sent back to post.
  pInv-=dt;pCalm+=dt;hurtFlash=Math.max(0,hurtFlash-rdt*2.5);
  guardW+=((guarding()?1:0)-guardW)*Math.min(1,rdt*14);if(guardW<.01)guardW=0;
  if(parryT>=0){const t0=parryT;parryT+=parryT<PARRY.in?rdt:dt; // the snap beats the hit stop: guard up AT the clash
    // the sweep: the enemy blade screeches off along the edge, sparks thrown to his right
    if(t0<PARRY.sweep[0]+.05&&parryT>=PARRY.sweep[0]+.05&&katana){const m=katana.localToWorld(_pV.set(0,.45,0)).clone();
      sparks.burst(m,new THREE.Vector3(-Math.cos(face),.25,Math.sin(face)),16);}
    if(parryT>PARRY.pose||pDead>=0)parryT=-1;}
  parryPose();sparks.update(rdt);
  if(pDead<0&&pCalm>5&&!cursed('hunger'))php=Math.min(PHP,php+6*dt); // 飢 Hunger: no regen
  if(pDead>=0){
    pDead+=isPaused()||rising?0:rdt;updateDown(rdt);moving=running=false;jumpReq=slashReq=skillReq=false;
    if(pDeath){const R=pDeath.root(pDead),f=R.slide-R.drop*Math.sin(R.pitch); // death.js: the fall
      body.rotation.x=R.pitch;body.position.set(Math.sin(face)*f,-R.drop*Math.cos(R.pitch),Math.cos(face)*f);
      if(!pLanded&&pDead>=DEATH_LAND[pDeath.style]){pLanded=true;const d=pDeath.style==='fwd'?.9:-.9;
        combat.splash(pl.position.x+Math.sin(face)*d,pl.position.z+Math.cos(face)*d,1.5,6);shake=Math.max(shake,.12);}}
    if(pDead>3.6){pDead=-1;downT=-1;php=PHP;bellLeft=0;mirrorUsed=false;body.rotation.x=0;body.position.set(0,0,0);pDeath&&pDeath.undo(); // wake at the start of the area you fell in
      if(zone==='shrine'||zone==='grove'||zone==='takidera'||zone==='raiden'||zone==='lake'||zone==='yomi')arriveIn(zone);else{const a=startPoint('plateau');pl.position.set(a.x,0,a.z);face=a.face;pKnock.set(0,0);enemies&&enemies.reset(false);archers&&archers.reset();}} // the slain stay dead
  }
  if(travelT>=0){
    const t0=travelT;travelT+=rdt;moving=running=false;jumpReq=slashReq=skillReq=false;
    if(t0<TRAVEL.swap&&travelT>=TRAVEL.swap){arriveIn(travelTo,travelAt||undefined);showArea(AREAS[travelTo]);startArrive(travelTo);}
    const k=travelT<TRAVEL.swap?smooth(travelT/TRAVEL.swap):1-smooth((travelT-TRAVEL.swap-.2)/.7);
    if(wipeEl){wipeEl.style.setProperty('--r',(k*100).toFixed(1)+'%');wipeEl.style.opacity=k>.002?1:0;}
    if(travelT>TRAVEL.swap+.9)travelT=-1;
  }
  if(lensHid.length)lensClear(false);
  if(intro){const B=intro.B; // a cutscene: the player is held and safe; attack / jump = skip
    if(jumpReq||slashReq&&(intro.kind==='arrive'||intro.kind==='boss'&&intro.t>1.6))cineSkip(); // (a combo still being clicked must not skip)
    moving=running=false;jumpReq=slashReq=drawReq=false;skillReq=null;pInv=Math.max(pInv,.35);if(bowT>=0&&intro.kind==='boss')bowT=-1;
    if(!isPaused())cut.update(rdt);
    if(cut.on&&intro.kind==='boss'&&intro.t>.5){yaw=intro.yaw;if(B.state!=='idle'&&!intro.skipped)cut.skip();} // a friend struck first
    if(pDead>=0||travelT>=0&&intro&&intro.kind!=='arrive')cut.end();
    intro=cut.on;}
  updateRescue(rdt);if(resc){moving=running=false;jumpReq=slashReq=false;skillReq=null;}
  if(rollT>=0||nui){moving=running=false;jumpReq=slashReq=false;skillReq=null;}
  if(rs){jumpReq=slashReq=false;skillReq=null;running=false;if(rs.k==='roar')moving=false;}
  if(ougi&&ougi.naraku){moving=running=false;jumpReq=slashReq=false;}
  if(pKnock.lengthSq()>1e-4){step(pKnock.x*dt,pKnock.y*dt);pKnock.multiplyScalar(Math.exp(-8*dt));}
  if(phpEl){phpEl.firstChild.style.width=(php/PHP*100)+'%';phpEl.classList.toggle('low',php<30);}
  if(hurtEl)hurtEl.style.opacity=Math.max(hurtFlash*.9*(.35+.65*SET.flash),pDead<0&&php<30?.35+.1*Math.sin(t*5):0);
  if(deadEl)deadEl.style.opacity=rising?Math.min(1,pDead):pDead>=0?Math.min(1,Math.max(0,(pDead-.6)/.8))*(pDead>3?Math.max(0,(3.6-pDead)/.6):1):0;
  // Space jumps from any state: running -> Running_Jump, walking -> quick hop (middle of
  // Jump), standing -> full Jump. Take-off speed comes from what you were doing (0 standing,
  // walk or run speed moving); in the air you can steer but not speed up.
  if(jumpReq&&jumpT<0&&slashT<0&&skillT<0&&iaiT<0&&jact&&sact){
    jump=running?JUMPS.run:moving?JUMPS.walk:JUMPS.stand;
    sfx.play('jump');
    jumpT=0;jumpSp=moving?(running?7.5:3.6)*Math.min(1,len):0;
    jumpVel.set(Math.sin(face)*jumpSp,Math.cos(face)*jumpSp);
    if(moving)jumpVel.set(mx/len*jumpSp,mz/len*jumpSp);
  }
  jumpReq=false;
  // Left click slashes (not mid-jump); clicking again once the cut is under way queues the
  // next swing of the 3-hit combo. While slashing you can shuffle, slowly, but not run or jump.
  if(charCfg?.weapon==='shuriken'){ // no sword: a click throws; skill 1 = Shuriken Tornado, no skill 2
    if(slashReq&&skillT<0&&sealT<0)throwReq=true;slashReq=false;skillReq=skillReq==='thrust'?'tornado':skillReq==='spike'?'clone':skillReq==='kawa'?'kawa':skillReq==='ougi'?'ougi':null;}
  else if(charCfg?.weapon==='ofuda'){ // the Onmyōji: a click throws a talisman; 1 burst, 2 barrier, 3 cranes
    if(slashReq&&skillT<0)throwReq=true;slashReq=false;skillReq=skillReq==='thrust'?'baku':skillReq==='spike'?'kekkai':skillReq==='kawa'?'shiki':skillReq==='ougi'?'ougi':null;}
  else if(charCfg?.weapon==='bow'){ // the archer: a click draws (held = charge); 1 rain, 2 kabura-ya, 3 kage-nui (not in the middle of another shot)
    if(slashReq&&skillT<0)drawReq=true;slashReq=false;skillReq=skillReq==='thrust'?'rain':skillReq==='spike'?'kabura':skillReq==='kawa'&&!kabura&&!(arain&&!arain.shot)?'nui':skillReq==='ougi'?'ougi':null;}
  else if(club){skillReq=skillReq==='thrust'?'senpu':skillReq==='spike'?'brutal':skillReq==='kawa'?'roar':skillReq; // 羅刹: 1 Senpu, 2 Brutal Smash, 3 Kikoku
    if(brutalOn()){moving=running=false;if(skillReq==='brutal'&&slashT>.12)brutalNext=true;skillReq=null;}} // rooted; 2 again = the next smash
  else if(skillReq==='kawa')skillReq=katana?'iai':null; // key 3: Kawarimi for the Shinobi, Iai Counter with a sword
  if(slashReq&&jumpT<0&&skillT<0&&iaiT<0&&katana&&pDead<0){
    if(slashT<0)startSwing(0,false);
    else if(slashT>SWINGS[slashIdx].t.wind*.5)slashNext=true;
  }
  slashReq=false;
  if(slashT>=0&&jumpT<0){running=false;}
  // Skill 1: rooted in place for the whole clip; 4 s cooldown.
  for(const k in SKILLS){const S=SKILLS[k];S.cdLeft=Math.max(0,S.cdLeft-dt);
    if(S.el){S.el.style.setProperty('--cd',S.cdLeft/(S.cdMax||S.cd));S.el.classList.toggle('ready',S.cdLeft<=0);}}
  if(skillReq==='ougi'){if(ki>=kiNeed()&&!ougi&&pDead<0&&jumpT<0&&slashT<0&&skillT<0&&iaiT<0&&rollT<0&&sealT<0&&!iaiDash)startOugi();skillReq=null;}
  if(ougi)updateOugi(dt);kiShow();
  if(skillReq&&jumpT<0&&slashT<0&&skillT<0&&iaiT<0){
    const S=SKILLS[skillReq];
    if(S.cdLeft<=0&&S.instant){if(sealT<0&&rollT<0){S.cdLeft=S.cdMax=S.cd*cdMul();S.start();sfx.play('whoosh',{pitch:1.2});}} // no clip, no skillT
    else if(S.cdLeft<=0&&S.action){skill=S;skillT=0;S.cdLeft=S.cdMax=S.cd*cdMul();S.start();sfx.play('charge',{dur:.5});}
  }
  skillReq=null;
  updateBow(dt); // the archer (弓取り)
  // Shuriken (the Shinobi's click): also on the move or in the air; standing still he turns to
  // face the target first; a click mid-throw queues the next.
  moving0=moving;
  if(throwReq&&pDead<0&&uArm){if(throwT<0)startThrow();else if(throwT>THROW.rel*.5)throwNext=true;}
  throwReq=false;
  if(skillT>=0||iaiT>=0||iaiDash){moving=running=false;}
  if(jumpT>=0){
    if(moving&&jumpSp>0){ // air control: turn the velocity toward the input, same speed
      const k=Math.min(1,dt*4);jumpVel.x+=(mx/len*jumpSp-jumpVel.x)*k;jumpVel.y+=(mz/len*jumpSp-jumpVel.y)*k;
      if(!shiftLock){const target=Math.atan2(jumpVel.x,jumpVel.y);let df=target-face;df=Math.atan2(Math.sin(df),Math.cos(df));face+=df*Math.min(1,dt*6);}
    }
    {const ct=jumpClipT();if(ct>=jump.air[0]&&ct<=jump.air[1])step(jumpVel.x*dt,jumpVel.y*dt);}
    moving=jumpSp>0;running=jumpSp>5; // what to blend back into when landing
  }
  else if(moving){
    const sp=(running?7.5:3.6)*(charCfg?.speed||1)*(rs?CLUB.senpu.speed:1)*Math.min(1,len)*(slashT>=0?.35:1)*(1-MIKIRI.slow*guardW)*(bowT>=0?BOWC.slow:1)*(chillT>0?CHILL_SLOW:1); // guarding: a slow walk
    step(mx/len*sp*dt,mz/len*sp*dt);
    if(!shiftLock){walkDir=1;const target=Math.atan2(mx,mz);let df=target-face;df=Math.atan2(Math.sin(df),Math.cos(df));face+=df*Math.min(1,dt*10);}
  }
  // Shift lock: face the camera's look direction. Moving sideways turns the body up to ~40°
  // toward the step; moving backwards faces forward and plays the stride in reverse.
  if(shiftLock&&skillT<0&&pDead<0&&!iaiDash){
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
  if(nui&&dt>0)updateNui(dt);
  if(rsFx)updateRs(dt);
  // Kawarimi: armed for KAWA.window s, the ring at his feet; lapses with a small puff
  // Iai stance: held IAI.window s (rooted), eased in/out by iaiW; the counter dash moves him
  if(iaiT>=0){iaiT+=dt;if(iaiT>=IAI.window||pDead>=0)iaiT=-1;}
  iaiW=iaiT>=0?Math.min(1,iaiW+dt/IAI.in):Math.max(0,iaiW-dt/IAI.out);
  if(iaiDash)updateIaiDash(dt);
  if(kawaT>=0){kawaT+=dt;if(kawaT>=KAWA.window){kawaT=-1;kawa.puff(pl.position,4,.3);}}
  kawa.aura(pl.position,kawaT>=0?Math.min(1,kawaT/.15,(KAWA.window-kawaT)/.4):0,t);kawa.update(dt);
  SKILLS.kawa.el?.classList.toggle('armed',kawaT>=0);SKILLS.iai.el?.classList.toggle('armed',iaiT>=0);
  animate(moving||!!rs&&rs.k==='senpu',dt,running); // (his feet step round while he whirls)
  // only the current area's foes act (the others wait at their posts, far off in the mist)
  {const foes=zone==='shrine'?shrineFoes:zone==='grove'?groveFoes:zone==='takidera'?takiFoes:zone==='raiden'?raiFoes:zone==='lake'?lakeFoes:zone==='yomi'?yomiFoes:enemies;if(mixer&&online)coop.update(rdt);if(foes)foes.update(foes.follow&&isPaused()?rdt:dt);if(zone==='yomi'&&hyakFoes)hyakFoes.update(dt);}
  if(archers)archers.update(dt,zone); // they only act (and show) in their own zone
  if(tutFoes&&zone==='plateau')tutFoes.update(dt); // 手習い practice shades
  if(tut.lesson===4&&ki<kiNeed()&&!ougi&&pDead<0)ki=kiNeed(); // 奥義 lesson: the gauge stays full (death empties it)
  // 見切り/崩 lessons: the practice shade comes at you while you are near its circle (aggro 0 otherwise; leash 14)
  if(tutFoes&&(tut.lesson===2||tut.lesson===3)&&pDead<0)tutFoes.alarm(e=>e.F0.tutor&&e.state==='idle'&&Math.hypot(e.pos.x-pl.position.x,e.pos.z-pl.position.z)<9,1);
  tut.update(rdt,pl.position,zone==='plateau'&&pDead<0&&!intro&&!isPaused()&&travelT<0);
  if(clones){clones.record(t);clones.update(dt,face);} // Ninja Clone: his final pose this frame -> history
  if(online){online.update(rdt);rsViewTick(rdt);roomList();duelPump();drawDuel();} // our final pose out, the other players in
  // walking through a gate's portal: island gate B -> shrine, shrine arrival torii -> island
  if(travelT<0&&pDead<0){const p=pl.position;
    if(zone==='plateau'&&!gateSealed&&pz0>GATE_B.z&&p.z<=GATE_B.z&&Math.abs(p.x)<GATE_B.half)travel('shrine');
    else if(zone==='shrine'&&pz0<shrine.gate.z&&p.z>=shrine.gate.z&&Math.abs(p.x)<shrine.gate.half)travel('plateau');
    else if(zone==='shrine'&&!backSealed&&pz0>shrine.back.z&&p.z<=shrine.back.z&&Math.abs(p.x-shrine.back.x)<shrine.back.half)travel('grove');
    else if(zone==='grove'&&pz0<grove.gate.z&&p.z>=grove.gate.z&&Math.abs(p.x)<grove.gate.half)travel('shrine','shrine-back');
    else if(zone==='grove'&&!moonSealed&&pz0>grove.moon.z&&p.z<=grove.moon.z&&Math.abs(p.x-grove.moon.x)<grove.moon.half)travel('takidera');
    else if(zone==='takidera'&&pz0<taki.gate.z&&p.z>=taki.gate.z&&Math.abs(p.x)<taki.gate.half)travel('grove','grove-moon');
    else if(zone==='takidera'&&!raiSealed&&pz0>taki.hall.z&&p.z<=taki.hall.z&&Math.abs(p.x-taki.hall.x)<taki.hall.half)travel('raiden');
    else if(zone==='raiden'&&pz0<raiden.gate.z&&p.z>=raiden.gate.z&&Math.abs(p.x)<raiden.gate.half)travel('takidera','takidera-hall');
    else if(zone==='raiden'&&!lakeSealed&&px0>raiden.frost.x&&p.x<=raiden.frost.x+.2&&Math.abs(p.z-raiden.frost.z)<raiden.frost.half)travel('lake');
    else if(zone==='lake'&&!yomiSealed&&pz0>lake.sunk.z&&p.z<=lake.sunk.z&&Math.abs(p.x-lake.sunk.x)<lake.sunk.half)travel('yomi');
    else if(zone==='lake'&&pz0<lake.gate.z&&p.z>=lake.gate.z&&Math.abs(p.x)<lake.gate.half)travel('raiden','raiden-frost');
    else if(zone==='yomi'&&pz0<yomi.gate.z&&p.z>=yomi.gate.z&&Math.abs(p.x)<yomi.gate.half)travel('lake','lake-sunk');}
  // the Shrine Guardian's health bar while it fights; a quiet moment when it falls
  {const foes=zone==='shrine'?shrineFoes:zone==='grove'?groveFoes:zone==='takidera'?takiFoes:zone==='raiden'?raiFoes:zone==='lake'?lakeFoes:zone==='yomi'?yomiFoes:null,B=foes&&foes.list.find(e=>e.name),on=!!B&&B.state!=='dead'&&B.state!=='hidden'&&(B.state!=='idle'||B.hp<B.max); // stays up while he sinks and rises in a Shadow Split
    if(bossEl){bossEl.style.opacity=on?1:0;if(document.body.classList.contains('bossfight')!==on)document.body.classList.toggle('bossfight',on);if(B){bossEl.lastElementChild.firstElementChild.style.width=(B.hp/B.max*100)+'%';
      const ttl=B.F.title||'鬼 &nbsp;ONI OF THE LAST GATE';if(bossEl.dataset.t!==ttl){bossEl.dataset.t=ttl;bossEl.firstChild.textContent=ttl.replace('&nbsp;','\u00a0');}
      const k=B.F0.body||'';if(bossEl.dataset.k!==k)bossEl.dataset.k=k; // per-boss theme (index.html: kage)
      if(bossEl.classList.contains('p2')!==!!B.p2){bossEl.classList.toggle('p2',!!B.p2);
        if(B.p2){bossEl.classList.remove('flash');void bossEl.offsetWidth;bossEl.classList.add('flash');}} // the rim flashes once on awakening
      // Shadow Split: one pip per body that rose (● standing, ○ a copy you broke)
      const sp=B.state==='split'||B.splitOn,n=sp&&B.pools?B.pools.length:0;
      const up=B.state==='split'?n:n?1+foes.list.filter(o=>o.F0.fake&&o.state!=='hidden'&&o.state!=='dead').length:0;
      const pips=n?'●'.repeat(Math.min(n,up))+'○'.repeat(Math.max(0,n-up)):'';
      if(bpipsEl.dataset.v!==pips){bpipsEl.dataset.v=pips;bpipsEl.textContent=pips;bpipsEl.classList.toggle('on',!!pips);}}}
    if(B&&!intro&&B.state==='idle'&&!introSeen.has(B.name)&&pDead<0&&travelT<0&&B.pos.distanceTo(pl.position)<(B.F.aggro||12)+INTRO.near)startIntro(B);
    if(on&&pDead<0&&(!mFight||mFight.B!==B))mFight={B,zone,hit:false,chill:false,mik:0}; // 旅の僧: what happened in this boss fight
    if(B){const al=B.state!=='dead';if(bossWas===B.name&&!al){monkBossDown(B);bossFinish(B.F.fall||'<small>静寂</small>The Oni returns to ink',B);
      const id=scrollOf(B),x=B.pos.x,z=B.pos.z,zn=zone;if(id)setTimeout(()=>scrolls.drop(id,x,z,zn),intro&&intro.kind==='kill'?3900:1600);} // its ink scroll lands where it fell
    bossWas=al?B.name:false;}}
  updateLock(rdt);
  const p=pl.position,cp=Math.cos(pitch);
  // shift lock shifts camera and aim point over the right shoulder (camera right = cos,-sin)
  const sox=Math.cos(yaw)*.85*slK,soz=-Math.sin(yaw)*.85*slK;
  cam.position.set(p.x+sox+Math.sin(yaw)*cp*dist,Math.max(p.y+.7,p.y+Math.sin(pitch)*dist+1),p.z+soz+Math.cos(yaw)*cp*dist);
  cam.lookAt(p.x+sox,p.y+1.6,p.z+soz);
  drawLock();
  sfx.listen(p,Math.cos(yaw),-Math.sin(yaw));sfx.update(rdt,{zone,night,storm,boss:document.body.classList.contains('bossfight')&&pDead<0});
  if(intro){cut.camera();lensClear(true);}else if(lensHid.length)lensClear(false);
  if(shake>0){shake=Math.max(0,shake-rdt*.6);cam.position.x+=(Math.random()-.5)*shake*SET.shake;cam.position.y+=(Math.random()-.5)*shake*SET.shake;}
  combat.update(dt);shuriken.update(dt);omy&&omy.update(dt,pl.position);scrolls.update(dt,pl.position,zone,pDead<0&&travelT<0);
  sky.position.copy(cam.position);realSky.position.copy(cam.position);realSky.userData.mat.uniforms.t.value=t;wind.value=t;
  sun.position.copy(p).addScaledVector(lightDir,45);sun.target.position.copy(p);
  wt.offset.y-=dt*.9;
  gatePortal.userData.mat.uniforms.t.value=t;if(zone==='shrine')shrine.update(dt);if(zone==='grove')grove.update(dt);if(zone==='takidera')taki.update(dt);if(zone==='raiden')raiden.update(dt);if(zone==='lake')lake.update(dt);if(zone==='yomi')yomi.update(dt);if(snow)updateSnow(rdt);if(storm)updateStorm(rdt);
  bossFx.update(dt);
  {const K=zone==='takidera'&&takiFoes&&takiFoes.list.find(e=>e.name),want=K&&K.p2&&K.state!=='dead'?1:0; // the moon is eaten while the awakened Kage lives
    if(eclipse!==want){eclipse=want>eclipse?Math.min(1,eclipse+rdt/2):Math.max(0,eclipse-rdt/2.5);applyEclipse();}}
  {const Y=zone==='lake'&&lakeFoes&&lakeFoes.list.find(e=>e.name),want=Y&&Y.p2&&Y.state!=='dead'?1:0; // the whiteout while the awakened Crystal Beast lives
    if(whiteout!==want)whiteout=want>whiteout?Math.min(1,whiteout+rdt/2.5):Math.max(0,whiteout-rdt/3);}
  // the ink seal on gate B: holds while plateau shades live, burns away when the last falls
  {const left=enemies?enemies.list.filter(e=>e.state!=='dead').length:1;
    if(gateSealed&&enemies&&left===0){gateSealed=false;if(zone==='plateau'){showArea('<small>封印解除</small>The ink seal breaks');shake=Math.max(shake,.2);}rankStamp('plateau');}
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
    if(shrineFoes&&!shrineDone&&zone==='shrine'&&shrineFoes.list.every(e=>e.state==='dead')){shrineDone=true;rankStamp('shrine',6000);
      setTimeout(()=>{if(zone==='shrine')showArea('<small>静寂</small>The courtyard falls silent');},5400);}
    // the grove cleared: a quiet card once its last shade falls
    if(groveFoes&&!groveDone&&zone==='grove'&&groveFoes.list.every(e=>e.state==='dead')){groveDone=true;setTimeout(()=>showArea('<small>静寂</small>The grove falls silent'),2500);rankStamp('grove');}}
  // the moon gate at the back of the grove (the way to Taki-dera): sealed (月) while the Turtle Warrior lives
  {const B=groveFoes&&groveFoes.list.find(e=>e.name),bossDead=!!B&&B.state==='dead';
    if(moonSealed&&bossDead){moonSealed=false;if(zone==='grove')setTimeout(()=>{if(zone==='grove')showArea('<small>月門</small>The moon gate opens');},6000);}
    if(!moonSealed&&moonCut<1){moonCut=Math.min(1,moonCut+rdt/1.8);if(moonCut>=1)moonSeal.visible=false;}
    moonSeal.userData.mat.uniforms.t.value=t;moonSeal.userData.mat.uniforms.cut.value=moonCut;
    moonPortal.visible=!moonSealed||moonCut>0;moonPortal.userData.mat.uniforms.t.value=t;
    const nearM=zone==='grove'&&moonSealed&&Math.hypot(p.x-grove.moon.x,p.z-grove.moon.z)<6;
    if(nearM&&hintEl){hintEl.style.opacity=1;hintEl.innerHTML='月 &nbsp;The moon gate is sealed with ink<br><small>Defeat the Turtle Warrior</small>';}
    if(takiFoes&&!takiDone&&zone==='takidera'&&takiFoes.list.every(e=>e.state==='dead'||e.F0.fake)){takiDone=true;rankStamp('takidera');setTimeout(()=>{if(zone==='takidera')showArea('<small>静寂</small>The temple falls silent');},2500);}}
  // the main hall's centre door (the way up to Raiden-dake): sealed (雷) while the Kage-Shogun lives
  {const B=takiFoes&&takiFoes.list.find(e=>e.name),bossDead=!!B&&B.state==='dead';
    if(raiSealed&&bossDead){raiSealed=false;if(zone==='takidera')setTimeout(()=>{if(zone==='takidera')showArea('<small>雷門</small>The hall door opens');},6500);}
    if(!raiSealed&&raiCut<1){raiCut=Math.min(1,raiCut+rdt/1.8);if(raiCut>=1)hallSeal.visible=false;}
    hallSeal.userData.mat.uniforms.t.value=t;hallSeal.userData.mat.uniforms.cut.value=raiCut;
    hallPortal.visible=!raiSealed||raiCut>0;hallPortal.userData.mat.uniforms.t.value=t;
    const nearH=zone==='takidera'&&raiSealed&&Math.hypot(p.x-taki.hall.x,p.z-taki.hall.z)<5;
    if(nearH&&hintEl){hintEl.style.opacity=1;hintEl.innerHTML='雷 &nbsp;The hall door is sealed with ink<br><small>Defeat the Kage-Shogun</small>';}
    if(raiFoes&&!raiDone&&zone==='raiden'&&raiFoes.list.every(e=>e.state==='dead')){raiDone=true;rankStamp('raiden');setTimeout(()=>{if(zone==='raiden')showArea('<small>静寂</small>The peak falls silent');},2500);}}
  {const B=raiFoes&&raiFoes.list.find(e=>e.name),bossDead=!!B&&B.state==='dead'; // the frost gate opens when Raijin falls
    if(lakeSealed&&bossDead){lakeSealed=false;if(zone==='raiden')setTimeout(()=>{if(zone==='raiden')showArea('<small>氷門</small>The frost gate opens');},9000);}
    if(!lakeSealed&&lakeCut<1){lakeCut=Math.min(1,lakeCut+rdt/1.8);if(lakeCut>=1)frostSeal.visible=false;}
    frostSeal.userData.mat.uniforms.t.value=t;frostSeal.userData.mat.uniforms.cut.value=lakeCut;
    frostPortal.visible=!lakeSealed||lakeCut>0;frostPortal.userData.mat.uniforms.t.value=t;
    const nearF=zone==='raiden'&&lakeSealed&&Math.hypot(p.x-raiden.frost.x,p.z-raiden.frost.z)<5;
    if(nearF&&hintEl){hintEl.style.opacity=1;hintEl.innerHTML='氷 &nbsp;The frost gate is sealed with ink<br><small>Defeat Raijin</small>';}
    if(lakeFoes&&!lakeDone&&zone==='lake'&&lakeFoes.list.every(e=>e.state==='dead')){lakeDone=true;rankStamp('lake');setTimeout(()=>{if(zone==='lake')showArea('<small>静寂</small>The lake lies still');},2500);
      setTimeout(()=>{rinBtn&&rinBtn.classList.add('on');},7500);}
    if(yomiSealed&&lakeFoes&&lakeFoes.list.some(e=>e.name&&e.state==='dead')){yomiSealed=false;if(zone==='lake')setTimeout(()=>{if(zone==='lake')showArea('<small>冥門</small>The sunken torii opens');},9000);}
    if(!yomiSealed&&yomiCut<1){yomiCut=Math.min(1,yomiCut+rdt/1.8);if(yomiCut>=1)yomiSeal.visible=false;}
    yomiSeal.userData.mat.uniforms.t.value=t;yomiSeal.userData.mat.uniforms.cut.value=yomiCut;
    yomiPortal.visible=!yomiSealed||yomiCut>0;yomiPortal.userData.mat.uniforms.t.value=t;
    const nearY=zone==='lake'&&yomiSealed&&Math.hypot(p.x-lake.sunk.x,p.z-lake.sunk.z)<5;
    if(nearY&&hintEl){hintEl.style.opacity=1;hintEl.innerHTML='冥 &nbsp;The sunken torii is sealed with ink<br><small>Defeat the Crystal Beast</small>';}}
  {const B=yomiFoes&&yomiFoes.list.find(e=>e.name); // 黄泉: when its shadow falls, the ending scroll
    if(yomiFoes&&!yomiDone&&zone==='yomi'&&yomiFoes.list.every(e=>e.state==='dead'||e.F0.fake)){yomiDone=true;rankStamp('yomi');}
    if(B&&B.state==='dead'&&!endShown&&zone==='yomi'){endShown=true; // the ending follows its shadow's fall (shades left standing don't matter)
      setTimeout(()=>{rinBtn&&rinBtn.classList.add('on');if(zone==='yomi'&&pDead<0&&!isPaused()&&!hy)showEnding(true);else endShown=false;},6500);}}
  if(rescNear)monkReq=foxReq=bellReq=hyReq=false; // E belongs to the fallen friend
  updateFox(dt,p);if(hyakFoes)updateHyakki(dt,p);updateMonk(dt,p);
  rescueHint(p);
  // the temple bell: ring it near the tower and every shade still standing (not the boss) comes at once
  {const bl=taki.bell,isShade=e=>!e.F0.fake&&!e.name,near=zone==='takidera'&&pDead<0&&Math.hypot(p.x-bl.x,p.z-bl.z)<3.6;
    const left=takiFoes?takiFoes.list.filter(e=>isShade(e)&&e.state!=='dead').length:0;
    if(bellBtn){bellBtn.classList.toggle('on',near);bellBtn.style.opacity=bl.busy()?.4:1;}
    if(bellReq){bellReq=false;
      if(near&&takiFoes)bl.ring(()=>{if(zone!=='takidera')return;sfx.play('bell',{at:{x:bl.x,y:pl.position.y+3,z:bl.z}});shake=Math.max(shake,.25);
        const n=takiFoes.alarm(isShade,10); // they hear it from anywhere in the temple
        if(n&&!bellDone)bellLeft=BELL_T;});}
    if(bellLeft>0&&zone==='takidera'&&!isPaused()&&!intro){bellLeft-=rdt;
      if(bellLeft<=0&&left>0)showArea('<small>鐘</small>The bell falls silent'); // too slow: ring it again to retry
      if(left===0){bellLeft=0;bellDone=true;monkTask('takidera');setTimeout(()=>{if(zone==='takidera')showArea('<small>静寂</small>Silence of the bell');},1200);}
      else if(hintEl&&!near){hintEl.style.opacity=1;hintEl.innerHTML='鐘 &nbsp;The bell has woken them<br><small>'+left+' left &mdash; '+Math.ceil(Math.max(0,bellLeft))+' s</small>';}}
    if(near&&hintEl){hintEl.style.opacity=1;hintEl.innerHTML=(bl.busy()?'鐘 &nbsp;The bell is still sounding':'鐘 &nbsp;Ring the bell '+(TOUCH?'':'[E]'))+'<br><small>'+(left?'Every shade in the temple will come &mdash; '+left+' left':'The temple is quiet')+'</small>';}}
  for(const m of mist){const u=m.userData;u.a+=u.sp*dt;m.position.x=Math.cos(u.a)*u.d;m.position.z=u.cz+Math.sin(u.a)*u.d;}

  if(!shown&&Math.hypot(p.x,p.z+52)<4.5){shown=true;document.getElementById('msg').style.opacity=1;}
  render();requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
