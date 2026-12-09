// Realistic look (default; the sumi-e ink look is still there on P / O):
//  - colour pipeline: linear lighting, sRGB output, ACES tone mapping. Every colour in the game
//    was authored in sRGB for r128's old "no encoding" setup, so instead of converting hundreds
//    of hex values, three's shader CHUNKS are patched once (before anything compiles): material
//    and vertex colours and emissive are linearised in the shader, colour maps are flagged
//    sRGB by prepMaterials(). Custom ShaderMaterials (sky, FX, portals) don't include those
//    chunks and keep writing their sRGB colours straight to the screen, untouched.
//  - realify(mat,set,opts): turns a Lambert scenery material into a MeshStandardMaterial with
//    a tileable PBR set (public/textures/pbr, made by blender/make_pbr_textures.py) mapped
//    TRIPLANAR in world space (no UVs needed): albedo detail divided by the set's mean colour
//    (so the material's own colour stays the average), a second, larger-scale sample to break
//    the tiling, whiteout-blended normal maps, roughness. An inkify() patch on the material is
//    kept and chained (P still switches the ink look on).
//  - makeSky(sunDir): hazy atmospheric sky with a sun, glow and drifting clouds;
//    envFrom(ren,sky) bakes it into a PMREM environment for the PBR materials.
import * as THREE from 'three';

const LIN='vec3 mgLin(vec3 c){return pow(max(c,vec3(0.)),vec3(2.2));}\n';
let patched=false;
export function patchColorPipeline(){
  if(patched)return;patched=true;
  const C=THREE.ShaderChunk;
  C.common=C.common+'\n'+LIN;
  C.map_fragment='diffuseColor.rgb=mgLin(diffuseColor.rgb);\n'+C.map_fragment;
  C.map_particle_fragment='diffuseColor.rgb=mgLin(diffuseColor.rgb);\n'+C.map_particle_fragment;
  C.color_fragment=C.color_fragment.replace('diffuseColor.rgb *= vColor;','diffuseColor.rgb *= mgLin(vColor);')
    .replace('diffuseColor *= vColor;','diffuseColor *= vec4(mgLin(vColor.rgb),vColor.a);');
  C.emissivemap_fragment='totalEmissiveRadiance=mgLin(totalEmissiveRadiance);\n'+C.emissivemap_fragment;
}

// once per material: colour maps are sRGB images; unlit things (lights, FX sprites) skip the
// tone mapping so they keep their exact colour
const UNLIT=m=>m.isMeshBasicMaterial||m.isSpriteMaterial||m.isPointsMaterial||m.isLineBasicMaterial;
function prep(m){
  if(m.userData.mgPrep)return;m.userData.mgPrep=true;let ch=false;
  for(const k of['map','emissiveMap'])if(m[k]&&m[k].encoding!==THREE.sRGBEncoding){m[k].encoding=THREE.sRGBEncoding;m[k].needsUpdate=true;ch=true;}
  if(UNLIT(m)&&m.toneMapped){m.toneMapped=false;ch=true;}
  if(ch)m.needsUpdate=true;
}
export function prepMaterials(root){
  root.traverse(o=>{const m=o.material;if(!m)return;if(Array.isArray(m))m.forEach(prep);else prep(m);});
}

// --- PBR texture sets ------------------------------------------------------------------
const tl=new THREE.TextureLoader(),sets={};let manifest=null;
const manifestP=fetch('textures/pbr/manifest.json').then(r=>r.json()).then(j=>manifest=j).catch(()=>manifest={});
function loadSet(name){
  if(sets[name])return sets[name];
  const ld=k=>{const t=tl.load(`textures/pbr/${name}_${k}.jpg`);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t;};
  const mean=new THREE.Vector3(.25,.25,.25);
  manifestP.then(()=>{const m=manifest[name];if(m)mean.set(m[0],m[1],m[2]);});
  return sets[name]={c:ld('c'),n:ld('n'),r:ld('r'),mean};
}

const TRI=`
vec4 mgTri(sampler2D t,vec3 p,vec3 b,float s){
  return texture2D(t,p.zy*s)*b.x+texture2D(t,p.xz*s)*b.y+texture2D(t,p.xy*s)*b.z;}
vec3 mgBlend(vec3 n){vec3 b=pow(abs(n),vec3(4.));return b/(b.x+b.y+b.z);}
`;
// opts: scale (tiles per metre), normal (strength), rough [mul, add], metal, macro (0..1, how
// much the large-scale sample varies the colour), detail (0..1 albedo detail strength)
export function realify(src,setName,{scale=.25,normal=1,rough=[1,0],metal=0,macro=.5,detail=1,envI=1,tint=1}={}){
  const S=loadSet(setName);
  const m=new THREE.MeshStandardMaterial({color:src.color.clone().multiplyScalar(tint),vertexColors:src.vertexColors,side:src.side,
    map:src.map||null,transparent:src.transparent,opacity:src.opacity,fog:src.fog,metalness:metal,roughness:1,envMapIntensity:envI});
  m.name=src.name;
  const prev=src.onBeforeCompile&&src.onBeforeCompile!==THREE.Material.prototype.onBeforeCompile?src.onBeforeCompile:null;
  const u={tMgC:{value:S.c},tMgN:{value:S.n},tMgR:{value:S.r},uMgMean:{value:S.mean},
    uMgP:{value:new THREE.Vector4(scale,normal,rough[0],rough[1])},uMgQ:{value:new THREE.Vector2(macro,detail)}};
  m.onBeforeCompile=s=>{
    if(prev)prev(s);           // inkify first (it patches color_fragment), then the PBR patch
    Object.assign(s.uniforms,u);
    s.vertexShader='varying vec3 vMgP,vMgN;\n'+s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvMgP=(modelMatrix*vec4(transformed,1.)).xyz;vMgN=normalize(mat3(modelMatrix)*objectNormal);');
    s.fragmentShader=`uniform sampler2D tMgC,tMgN,tMgR;uniform vec3 uMgMean;uniform vec4 uMgP;uniform vec2 uMgQ;varying vec3 vMgP,vMgN;
${TRI}`+s.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
vec3 mgN=normalize(vMgN)*(gl_FrontFacing?1.:-1.);vec3 mgB=mgBlend(mgN);
{vec3 c=mgLin(mgTri(tMgC,vMgP,mgB,uMgP.x).rgb)/max(uMgMean,vec3(.01));
 vec3 cm=mgLin(mgTri(tMgC,vMgP*.173+vec3(.37,.11,.71),mgB,uMgP.x).rgb)/max(uMgMean,vec3(.01));
 c=mix(vec3(1.),c,uMgQ.y)*mix(vec3(1.),cm,uMgQ.x);
 diffuseColor.rgb*=clamp(c,0.,3.);}`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
roughnessFactor=clamp(mgTri(tMgR,vMgP,mgB,uMgP.x).r*uMgP.z+uMgP.w,.04,1.);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
{vec2 s=vec2(uMgP.x);vec3 an=abs(mgN);
 vec3 tx=texture2D(tMgN,vMgP.zy*s).xyz*2.-1.,ty=texture2D(tMgN,vMgP.xz*s).xyz*2.-1.,tz=texture2D(tMgN,vMgP.xy*s).xyz*2.-1.;
 tx.xy*=uMgP.y;ty.xy*=uMgP.y;tz.xy*=uMgP.y;
 tx=vec3(tx.xy+mgN.zy,an.x*tx.z);ty=vec3(ty.xy+mgN.xz,an.y*ty.z);tz=vec3(tz.xy+mgN.xy,an.z*tz.z);
 vec3 wn=normalize(tx.zyx*mgB.x+ty.xzy*mgB.y+tz.xyz*mgB.z);
 normal=normalize((viewMatrix*vec4(wn,0.)).xyz);}`);
  };
  m.customProgramCacheKey=()=>'mgReal'+(prev?'+ink':'');
  return m;
}

// Unlit-looking MeshStandard skin for things that just need PBR shading (no texture set).
export function standardFrom(src,{rough=.85,metal=0,envI=1}={}){
  const m=new THREE.MeshStandardMaterial({color:src.color.clone(),vertexColors:src.vertexColors,side:src.side,map:src.map||null,
    transparent:src.transparent,opacity:src.opacity,fog:src.fog,roughness:rough,metalness:metal,envMapIntensity:envI});
  m.name=src.name;
  if(src.onBeforeCompile&&src.onBeforeCompile!==THREE.Material.prototype.onBeforeCompile){m.onBeforeCompile=src.onBeforeCompile;m.customProgramCacheKey=()=>'mgStd+ink';}
  return m;
}

// --- Characters ---------------------------------------------------------------------------
// Phong/Lambert character material -> MeshStandard (UV-mapped: triplanar would swim on a
// skinned body). Keeps map/normal/alpha/emissive maps and any onBeforeCompile (ink grade,
// wanderer.js paint) chained first. gloss = a glossiness texture (white = shiny), read as
// roughness; shiny Phong parts (shininess >= 50: blades, fittings) become metal.
// detailN = [texture name in textures/pbr, repeat, strength]: tiled UV normal detail (cloth weave).
const detailTex={};
export function charMaterial(src,{rough=.7,metal=0,envI=.8,gloss=null,normalScale=1,detailN=null}={}){
  if(!src||src.isMeshStandardMaterial||src.isShaderMaterial||src.isMeshBasicMaterial||src.isSpriteMaterial)return src;
  const shiny=src.shininess!==undefined&&src.shininess>=50;
  const m=new THREE.MeshStandardMaterial({color:src.color.clone(),map:src.map||null,normalMap:src.normalMap||null,
    alphaMap:src.alphaMap||null,alphaTest:src.alphaTest,transparent:src.transparent,opacity:src.opacity,side:src.side,
    skinning:src.skinning,vertexColors:src.vertexColors,fog:src.fog,depthWrite:src.depthWrite,
    emissive:src.emissive?src.emissive.clone():new THREE.Color(0),emissiveMap:src.emissiveMap||null,
    roughness:gloss?1:shiny?.22:rough,metalness:shiny?.85:metal,envMapIntensity:shiny?1.2:envI});
  m.name=src.name;m.visible=src.visible;
  // hex colours were picked by eye for the old unmanaged pipeline: halfway to linear keeps them
  // from washing out (full conversion went too dark/red under this lighting)
  m.color.lerp(m.color.clone().convertSRGBToLinear(),.5);m.emissive.convertSRGBToLinear();
  if(m.normalMap)m.normalScale.setScalar(normalScale);
  if(gloss)m.roughnessMap=gloss;
  if(detailN&&!m.normalMap){const [n,rep,k]=detailN;
    const t=detailTex[n+rep]||(detailTex[n+rep]=tl.load(`textures/pbr/${n}_n.jpg`));t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rep,rep);
    m.normalMap=t;m.normalScale.setScalar(k);}
  const prev=src.onBeforeCompile&&src.onBeforeCompile!==THREE.Material.prototype.onBeforeCompile?src.onBeforeCompile:null;
  const pk=src.customProgramCacheKey!==THREE.Material.prototype.customProgramCacheKey?src.customProgramCacheKey.bind(src):null;
  if(prev||gloss){
    m.onBeforeCompile=s=>{if(prev)prev(s);
      if(gloss)s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=mix(.92,.32,texelRoughness.g);');};
    m.customProgramCacheKey=()=>'mgChar'+(gloss?'g':'')+(prev?'+'+(pk?pk():prev.toString().length):'');}
  return m;
}
export function charify(root,opt={},pick=null){
  root.traverse(o=>{if(!o.isMesh||o.isSprite)return;
    const f=s=>charMaterial(s,pick?{...opt,...(pick(s,o)||{})}:opt);
    o.material=Array.isArray(o.material)?o.material.map(f):f(o.material);});
}

// --- Alpha cards (foliage) --------------------------------------------------------------
// RGBA pngs from blender/upgrade_scene.py; glTF-style UVs (flipY false: the tip is uv.y 0),
// alpha-tested, swaying in the wind (shared uniform `wind`, main.js sets it to the time), lit
// like a volume (normal bent toward the sky, a little self-light) so backsides aren't black.
export const wind={value:0};
const CARD_DEF={pinecard:{sway:.05,rough:.75},grasscard:{sway:.09,rough:.85},leafcard:{sway:.05,rough:.7},blossomcard:{sway:.05,rough:.7}};
const cardMats={};
export function cardMaterial(tex){
  if(cardMats[tex])return cardMats[tex];
  const C=CARD_DEF[tex];
  const tx=new THREE.TextureLoader().load('textures/pbr/'+tex+'.png');tx.flipY=false;tx.anisotropy=4;
  const m=new THREE.MeshStandardMaterial({map:tx,alphaTest:.45,side:THREE.DoubleSide,roughness:C.rough,metalness:0});
  m.onBeforeCompile=s=>{s.uniforms.uWind=wind;
    s.vertexShader='uniform float uWind;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
{vec4 wp=modelMatrix*vec4(transformed,1.);float k=(1.-uv.y);k*=k;
 transformed.x+=sin(uWind*1.6+wp.x*.35+wp.z*.21)*${C.sway.toFixed(3)}*k;transformed.y+=cos(uWind*1.3+wp.z*.4)*${(C.sway*.6).toFixed(3)}*k;}`);
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
normal=normalize(mix(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz,.55));`) // (normal is already flipped for back faces)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.12;');};
  m.customProgramCacheKey=()=>'card'+tex;
  return cardMats[tex]=m;
}
// Scatter cards over a mesh (world space, the mesh's current matrixWorld):
//   mode 'shell': sprigs on the surface pointing outward (tree canopies)
//   mode 'ground': grass clumps (3 crossed quads) on up-facing triangles
// density = cards per m², size = card length (m), keep(p) = false skips a spot (paths).
export function scatterCards(mesh,tex,{mode='shell',density=3,size=1,max=6000,keep=null,seed=1}={}){
  let s=seed*9301+49297;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
  mesh.updateMatrixWorld(true);
  const g=mesh.geometry,P=g.attributes.position,idx=g.index,W=mesh.matrixWorld;
  const nT=idx?idx.count/3:P.count/3,tri=[],a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),n=new THREE.Vector3();
  let total=0;
  for(let t=0;t<nT;t++){
    const i0=idx?idx.getX(t*3):t*3,i1=idx?idx.getX(t*3+1):t*3+1,i2=idx?idx.getX(t*3+2):t*3+2;
    a.fromBufferAttribute(P,i0).applyMatrix4(W);b.fromBufferAttribute(P,i1).applyMatrix4(W);c.fromBufferAttribute(P,i2).applyMatrix4(W);
    n.subVectors(b,a).cross(c.clone().sub(a));const ar=n.length()/2;n.normalize();
    if(mode==='ground'&&n.y<.8)continue;
    tri.push([a.clone(),b.clone(),c.clone(),n.clone(),ar]);total+=ar;
  }
  const count=Math.min(max,Math.round(total*density)),pos=[],uv=[],nor=[],ix=[];
  const up=new THREE.Vector3(0,1,0),p=new THREE.Vector3(),d=new THREE.Vector3(),sd=new THREE.Vector3(),q=new THREE.Vector3();
  const quad=(base,right,upv,nb)=>{const i=pos.length/3,fn=new THREE.Vector3().crossVectors(right,upv).normalize().lerp(up,nb).normalize();
    for(const [v,u,w] of[[base.clone().sub(right),0,1],[base.clone().add(right),1,1],[base.clone().add(right).add(upv),1,0],[base.clone().sub(right).add(upv),0,0]]){
      pos.push(v.x,v.y,v.z);uv.push(u,w);nor.push(fn.x,fn.y,fn.z);}
    ix.push(i,i+1,i+2,i,i+2,i+3);};
  for(let k=0;k<count;k++){
    let r=rnd()*total,T=tri[0];for(const t of tri){r-=t[4];if(r<=0){T=t;break;}}
    let u=rnd(),v=rnd();if(u+v>1){u=1-u;v=1-v;}
    p.copy(T[0]).addScaledVector(q.subVectors(T[1],T[0]),u).addScaledVector(q.subVectors(T[2],T[0]),v);
    if(keep&&!keep(p))continue;
    const L=size*(.75+.5*rnd());
    if(mode==='ground'){const a0=rnd()*Math.PI;
      for(let j=0;j<3;j++){const ang=a0+j*Math.PI/3;
        quad(p.clone().addScaledVector(up,-.02),new THREE.Vector3(Math.cos(ang),0,Math.sin(ang)).multiplyScalar(L*.3),
          new THREE.Vector3((rnd()-.5)*.15,1,(rnd()-.5)*.15).normalize().multiplyScalar(L*.5),.75);}}
    else{
      d.copy(T[3]).addScaledVector(up,.3).normalize();
      sd.crossVectors(d,up);if(sd.lengthSq()<.01)sd.set(1,0,0);sd.normalize().applyAxisAngle(d,(rnd()-.5)*1.2);
      quad(p.clone().addScaledVector(d,-L*.25),sd.multiplyScalar(L*.25),d.clone().multiplyScalar(L),.45);}
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));geo.setIndex(ix);geo.computeBoundingSphere();
  const m=new THREE.Mesh(geo,cardMaterial(tex));m.castShadow=mode!=='ground';m.receiveShadow=true;m.name='cards_'+tex;
  return m;
}

// --- Sky --------------------------------------------------------------------------------
// Hazy morning: warm haze on the horizon (= the fog colour, so the distance melts into it),
// soft blue-grey overhead, a bright sun with Mie glow, slow fbm clouds on a dome.
export const SKY={horizon:new THREE.Color(0xd9d3c4),zenith:new THREE.Color(0x7d94ad),sun:new THREE.Color(0xfff1d6)};
// Night (Taki-dera): deep blue-black overhead, a blue haze on the horizon (= the night fog), the
// MOON in place of the sun. makeSky's `nt` uniform (0 day .. 1 night) switches the shader over.
export const SKY_NIGHT={horizon:new THREE.Color(0x2c3650),zenith:new THREE.Color(0x121a30),sun:new THREE.Color(0xdfe6ff)};
export function makeSky(sunDir){
  const mat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
    uniforms:{sun:{value:sunDir},t:{value:0},nt:{value:0},ec:{value:0},hz:{value:SKY.horizon},zn:{value:SKY.zenith},sc:{value:SKY.sun}},
    vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 d;uniform vec3 sun,hz,zn,sc;uniform float t,nt,ec; // ec: the eclipse (Kage-Shogun phase 2)
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
void main(){
  vec3 v=normalize(d);float y=max(v.y,0.);
  vec3 c=mix(hz,zn,pow(y,.55));
  float sd=max(dot(v,sun),0.);
  c+=sc*(pow(sd,8.)*.25+pow(sd,64.)*.35)*(1.-nt*.6);  // mie glow
  c+=sc*nt*(pow(sd,30.)*.16+pow(sd,400.)*.3)*(1.-.75*ec)+vec3(.3,.2,.5)*nt*ec*pow(sd,60.)*.35; // night: the moon's silver halo (purple when eaten)
  c=mix(c,hz,smoothstep(.08,-.05,v.y));            // below the horizon: haze
  if(nt>0.&&v.y>0.){                                // stars, twinkling, fading into the haze
    vec2 sp=v.xz/(v.y+.3)*110.;vec2 ci=floor(sp);float r=h(ci);
    float st=step(.993,r)*smoothstep(.3,.05,length(fract(sp)-.5))*smoothstep(.04,.35,v.y)*(1.-smoothstep(.97,.995,sd));
    c+=vec3(.82,.87,1.)*st*nt*(.55+.45*sin(t*2.3+r*60.));}
  // the moon: a big disc with darker maria (local frame round the moon direction)
  if(nt>0.&&sd>.997){vec3 mx=normalize(cross(sun,vec3(0.,1.,0.))),my=cross(mx,sun);vec2 q=vec2(dot(v,mx),dot(v,my))/.07; // only near the moon, only at night (two fbm)
    float md=smoothstep(.99745,.99768,sd);
    float mar=smoothstep(.48,.72,fbm(q*2.2+3.1))*.24+smoothstep(.55,.8,fbm(q*6.+9.))*.08;
    vec3 mc=mix(vec3(.94,.95,.99)*(1.15-mar)*(.92+.08*sqrt(max(0.,1.-dot(q,q)))),vec3(.035,.03,.05),ec); // eaten: a black disc
    c=mix(c,mc,md*nt);c+=vec3(.54,.42,.82)*smoothstep(.09,0.,abs(length(q)-.99))*ec*nt*1.3;}   // ... with a purple corona
  // clouds on a dome above (at night: thin, dark, silver-edged near the moon)
  if(v.y>.02){vec2 q=v.xz/(v.y+.18)*1.6+vec2(t*.004,t*.0015);
    float cl=smoothstep(.5,.78,fbm(q))*smoothstep(.02,.25,v.y);
    float lit=.75+.35*pow(sd,4.);
    vec3 cc=mix(vec3(.93,.91,.87)*lit,vec3(.07,.085,.13)+sc*pow(sd,10.)*.45,nt);
    c=mix(c,cc,cl*mix(.75,.55,nt));}
  c=mix(c,sc*1.15,smoothstep(.9993,.9997,sd)*(1.-nt)); // the sun disc
  gl_FragColor=vec4(c,1.);}`});
  const m=new THREE.Mesh(new THREE.SphereGeometry(450,48,24),mat);m.userData.mat=mat;return m;
}
// Environment map (PMREM) for the PBR materials: a dome with the sky's gradient in vertex
// colours (sRGB, linearised by the patched colour chunk), a dim ground below the horizon and a
// bright sun disc. (Baking the sky ShaderMaterial itself gave a black, NaN-poisoned env in r128.)
// night: envFrom(ren,moonDir,{pal:SKY_NIGHT,ground:0x0d0c10,ball:[.9,.95,1.1]})
export function envFrom(ren,sunDir,{pal=SKY,ground:gHex=0x3a3630,ball=[3,2.8,2.4]}={}){
  const g=new THREE.SphereGeometry(40,48,24),p=g.attributes.position,c=[],v=new THREE.Vector3(),k=new THREE.Color();
  const ground=new THREE.Color(gHex);
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).normalize();
    if(v.y<-.02)k.copy(ground).lerp(pal.horizon,Math.max(0,1+v.y*8)*.6);
    else{k.copy(pal.horizon).lerp(pal.zenith,Math.pow(Math.max(v.y,0),.55));
      const sd=Math.max(v.dot(sunDir),0);k.r+=(Math.pow(sd,8)*.25)*pal.sun.r;k.g+=(Math.pow(sd,8)*.25)*pal.sun.g;k.b+=(Math.pow(sd,8)*.25)*pal.sun.b;}
    c.push(k.r,k.g,k.b);}
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  const sc=new THREE.Scene();
  sc.add(new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide})));
  const s=new THREE.Mesh(new THREE.SphereGeometry(2.2,16,8),new THREE.MeshBasicMaterial({color:new THREE.Color(...ball)}));
  s.position.copy(sunDir).multiplyScalar(36);sc.add(s);
  const pm=new THREE.PMREMGenerator(ren),rt=pm.fromScene(sc,.03);pm.dispose();return rt.texture;
}
