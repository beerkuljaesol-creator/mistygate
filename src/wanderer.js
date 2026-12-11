// The Wanderer's look, dressed onto a Mixamo body (now Ch24, a man: the user asked for a male
// body; the rig still drives everything, the ink shades stay Kachujin):
//  * head: the user's old samurai head (public/models/WandererHead.glb: scarred face, long grey
//    hair, beard with a bound braid, a lattice jingasa; decimated from ~1 M to ~49 k tris in
//    Blender, joined, no textures). Rigid on the Head bone, placed in the REST pose by putting
//    its nose tip on the body's own (measured: the frontmost Head-weighted vertex near x=0).
//    The body's own head triangles (Head weight > .5: face, hood, hair) are collapsed in a
//    CLONED geometry (anything cloned from the model earlier shares the original).
//  * kosode shirt and hakama pants: shells grown from the body's own surface (torso/upper arms,
//    and hips/legs), pushed out along smoothed normals with the same skin weights, so they move
//    exactly with it; painted in the fragment shader from rest-pose positions (no UVs). Heights
//    come from the bones (B: hips, chest, neck, elbow, ankle), so any Mixamo body fits.
//  * neck: a skinned column (makeNeck) from inside the kosode collar up into the jaw.
// Call dressWanderer(obj, headScene) once nothing else will clone the model and BEFORE any frame
// ran (bones still in the bind pose). Returns {head, neck, shirt, pants, mats}.
import * as THREE from 'three';

// m per model unit, model nose tip, sink back (m), drop (m: Ch24's masked nose sits high, so the
// head is lowered onto the collar; the user found the neck too long)
const HEAD={k:.0082,nose:[0,1.518,9.744],back:.008,drop:.075};
const HEAD_MAT={ // by the glb's material names (placeholder colours in the source)
  'Material.001':{color:0xc9a690},            // skin (was flat orange; face, neck and hands share it)
  'Material.008':{color:0x9c988e},            // hair, beard, brows
  'Material.002':{color:0x85817a},            // hair strands
  'Material':{color:0xe6e0d2},                // eyes
  'Material.006':{color:0x2a2420},            // irises
  'Material.003':{color:0x3a3531},            // hat lattice + braid ring: dark grey, so the weave reads
  'Material.004':{color:0x141210},            // hat panels: black lacquer (user's choice; was orange)
};
// shells: offsets (m; the shirt lies over the pants where they overlap at the hips)
const UP=new THREE.Vector3(0,1,0);
const SHIRT={off:.013,cuff:.075},PANTS={off:.009};
// neck: a column from inside the collar up into the jaw, flared at the base (r0) to fill the collar
const NECK={below:.05,above:.005,r0:[.095,.072],r1:[.052,.054],rings:12,seg:18};
// shoulder line round the neck: y = neck bone - drop - slope*(|x|-x0). Ch24's hood lies over his
// shoulders there: the kosode is PRESSED DOWN onto this line (full strength inside x1, fading out
// by x2 so the arms keep their shape) and the body's own hood above it is hidden. (Cutting it
// away instead left a hole over both shoulders.)
const SHOULDER={drop:.012,slope:.3,x0:.05,x1:.16,x2:.22,z:.17};

export function dressWanderer(obj,headScene){
  let sm=null;obj.traverse(o=>{if(!sm&&o.isSkinnedMesh)sm=o;});
  const bones=sm.skeleton.bones,bi=re=>bones.findIndex(b=>re.test(b.name));
  obj.updateMatrixWorld(true);
  const pInv=new THREE.Matrix4().copy(obj.parent.matrixWorld).invert();
  const toP=pInv.clone().multiply(sm.matrixWorld); // geometry -> parent space (metres)
  const at=n=>bones[bi(new RegExp(n+'$'))].getWorldPosition(new THREE.Vector3()).applyMatrix4(pInv);
  const B={hips:at('Hips').y,chest:at('Spine2').y,neck:at('Neck').y,arm:Math.abs(at('LeftArm').x),
    elbow:Math.abs(at('LeftForeArm').x),ankle:at('LeftFoot').y};
  const P=sm.geometry.attributes.position,SI=sm.geometry.attributes.skinIndex.array,SW=sm.geometry.attributes.skinWeight.array;
  const rest=new Array(P.count);for(let i=0;i<P.count;i++)rest[i]=new THREE.Vector3().fromBufferAttribute(P,i).applyMatrix4(toP);
  const wOf=(i,set)=>{let w=0;for(let q=0;q<4;q++)if(set.has(SI[i*4+q]))w+=SW[i*4+q];return w;};
  const ids=(...names)=>new Set(names.map(n=>bi(new RegExp(n+'$'))).filter(i=>i>=0));
  const headI=ids('Head'),neckI=ids('Neck'),chestI=[...ids('Spine2')][0];
  // the collar line: nothing of the body or the kosode stays round the neck above it (Ch24's
  // hood drapes over the shoulders there, weighted to Spine2): the new neck fills it
  const nz=at('Neck').z,S=SHOULDER;
  const squash=p=>{const ax=Math.abs(p.x);if(ax>S.x2||Math.abs(p.z-nz)>S.z)return p;
    const L=B.neck-S.drop-S.slope*Math.max(0,ax-S.x0);if(p.y<=L)return p;
    const u=Math.min(1,Math.max(0,(ax-S.x1)/(S.x2-S.x1))),k=u*u*(3-2*u);
    return new THREE.Vector3(p.x,L+(p.y-L)*k,p.z);};
  const collar=p=>squash(p).y<p.y-.003; // above the shoulder line: the body's hood
  // the body's nose tip: frontmost mostly-Head vertex near the middle
  let nose=null;for(let i=0;i<P.count;i++){const p=rest[i];if(Math.abs(p.x)<.012&&wOf(i,headI)>.5&&(!nose||p.z>nose.z))nose=p;}

  const torso=ids('Spine','Spine1','Spine2','LeftShoulder','RightShoulder','LeftArm','RightArm'),hips=ids('Hips'),fore=ids('LeftForeArm','RightForeArm');
  const cuffX=B.elbow+SHIRT.cuff;
  const shirt=makeShell(sm,rest,toP,SHIRT.off,i=>{const p=rest[i];
      const r=wOf(i,torso)+(p.y>B.hips-.01?wOf(i,hips):0)+(Math.abs(p.x)<cuffX?wOf(i,fore):0);
      return r>.5&&p.y>B.hips-.031&&Math.abs(p.x)<cuffX;},shirtMaterial(B,cuffX),squash);
  shirt.name='wandererShirt';
  const legs=ids('LeftUpLeg','RightUpLeg','LeftLeg','RightLeg');
  const pants=makeShell(sm,rest,toP,PANTS.off,i=>{const p=rest[i];
      return wOf(i,legs)+(p.y<B.hips+.06?wOf(i,hips):0)>.5&&p.y>B.ankle+.07&&p.y<B.hips+.06;},pantsMaterial(B));
  pants.name='wandererPants';
  hideHead(sm,i=>wOf(i,headI)>.5||wOf(i,neckI)>.5||collar(rest[i]));
  // ---- head ----
  const mats=[];
  tintHands(sm,bones);
  headScene.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;
    const conv=m=>{if(m.name==='Material.001'){const n=skinMaterial();mats.push(n);return n;}
      if(m.name==='Material'){const n=eyeMaterial();mats.push(n);return n;}
      const c=HEAD_MAT[m.name]||{color:m.color.getHex()};const n=new THREE.MeshLambertMaterial({color:c.color,side:THREE.DoubleSide});n.name=m.name;mats.push(n);return n;};
    o.material=Array.isArray(o.material)?o.material.map(conv):conv(o.material);});
  const k=HEAD.k,tip=nose||new THREE.Vector3(0,B.neck+.15,.12);headScene.scale.setScalar(k);
  headScene.position.set(tip.x-HEAD.nose[0]*k,tip.y-HEAD.drop-HEAD.nose[1]*k,tip.z-HEAD.back-HEAD.nose[2]*k);
  const neck=makeNeck(sm,toP,B,at('Neck'),at('Head'),[chestI,[...neckI][0],[...headI][0]]);mats.push(neck.material);
  const holder=new THREE.Group();holder.name='wandererHead';holder.add(headScene);
  obj.parent.add(holder);holder.updateMatrixWorld(true);bones[[...headI][0]].attach(holder);
  return{head:holder,neck,shirt,pants,mats};
}

// ---- skin -------------------------------------------------------------------------------------
// The face's skin colour, as the PBR pass sees a hex (realism.js charMaterial: halfway to linear),
// so the face, the neck (Lambert → charify) and the recoloured hands all match.
const SKIN=new THREE.Color(HEAD_MAT['Material.001'].color);SKIN.lerp(SKIN.clone().convertSRGBToLinear(),.5);
const texLd=new THREE.TextureLoader(),skinTex={};
const skinSet=k=>skinTex[k]||(skinTex[k]=(t=>{t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;})(texLd.load(`textures/pbr/skin_${k}.jpg`)));
const SKIN_MEAN=new THREE.Vector3(.33,.2,.14); // ~mean linear albedo of skin_c (manifest), refined below
fetch('textures/pbr/manifest.json').then(r=>r.json()).then(j=>{if(j.skin)SKIN_MEAN.set(j.skin[0],j.skin[1],j.skin[2]);}).catch(()=>{});
// The head glb's mesh space (rigid, unskinned): ~1 unit = 1 cm, +z = forward, +y = DOWN; eyes at
// x ±2.85, y -.23; nose tip (0, 3.86, 5.94); chin ~y 10; ears |x| > 6.
const SKN=`
vec4 skTri(sampler2D t,vec3 p,vec3 b){return texture2D(t,p.zy)*b.x+texture2D(t,p.xz)*b.y+texture2D(t,p.xy)*b.z;}
`;
// Face skin: pores + fine wrinkles (skin_c/_n/_r triplanar in head space, ~3 cm per tile), flushed
// nose/cheeks/ears/lips, darker eye sockets, oilier T-zone, a little warm light bleeding through.
function skinMaterial(){
  const m=new THREE.MeshStandardMaterial({color:SKIN.clone(),roughness:.55,metalness:0,side:THREE.DoubleSide,envMapIntensity:1.1});
  m.name='Material.001';
  const u={tSkC:{value:skinSet('c')},tSkN:{value:skinSet('n')},tSkR:{value:skinSet('r')},uSkMean:{value:SKIN_MEAN},uSkS:{value:.32}};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
    s.vertexShader='varying vec3 vSkP,vSkN,vSkM0,vSkM1,vSkM2;\n'+s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvSkP=position;vSkN=objectNormal;vSkM0=normalMatrix[0];vSkM1=normalMatrix[1];vSkM2=normalMatrix[2];');
    s.fragmentShader='uniform sampler2D tSkC,tSkN,tSkR;uniform vec3 uSkMean;uniform float uSkS;varying vec3 vSkP,vSkN,vSkM0,vSkM1,vSkM2;\n'+SKN+s.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
vec3 skN=normalize(vSkN)*(gl_FrontFacing?1.:-1.);vec3 skB=pow(abs(skN),vec3(4.));skB/=skB.x+skB.y+skB.z;
vec3 skP=vSkP*uSkS;
float skNose,skCheek,skEar,skLip,skSock,skFore;
{vec3 p=vSkP,pc=vec3(abs(p.x),p.y,p.z);
 skNose=1.-smoothstep(.4,2.6,distance(p,vec3(0.,3.3,5.3)));
 skCheek=1.-smoothstep(.5,2.8,distance(pc,vec3(3.4,3.,3.1)));
 skEar=smoothstep(5.6,6.8,abs(p.x));
 skLip=(1.-smoothstep(.3,1.1,abs(p.y-6.7)))*(1.-smoothstep(1.3,2.4,abs(p.x)))*smoothstep(3.,4.5,p.z);
 skSock=1.-smoothstep(.8,2.1,distance(pc,vec3(2.85,-.15,3.3)));
 skFore=smoothstep(-2.,-6.,p.y);
 vec3 W=vec3(.3,.59,.11);float a=dot(mgLin(skTri(tSkC,skP,skB).rgb),W)/max(dot(uSkMean,W),.01);
 vec3 c=diffuseColor.rgb*mix(1.,clamp(a,.6,1.4),.6);
 c=mix(c,c*vec3(1.05,.9,.88),clamp(skNose*.5+skCheek*.35+skEar*.4,0.,1.));
 c=mix(c,c*vec3(1.04,.8,.8),skLip*.5);
 c*=mix(1.,.74,skSock);c=mix(c,c*vec3(.96,.9,1.),skSock*.5);
 c=mix(c,c*vec3(1.03,1.,.93),skFore*.3);
 diffuseColor.rgb=c;}`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
roughnessFactor=clamp(skTri(tSkR,skP,skB).r*.55+.2-skNose*.12-skFore*.07+skSock*.05,.28,.85);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
{vec3 an=abs(skN);
 vec3 tx=skTri(tSkN,skP,vec3(1.,0.,0.)).xyz*2.-1.,ty=skTri(tSkN,skP,vec3(0.,1.,0.)).xyz*2.-1.,tz=skTri(tSkN,skP,vec3(0.,0.,1.)).xyz*2.-1.;
 tx=vec3(tx.xy+skN.zy,an.x*tx.z);ty=vec3(ty.xy+skN.xz,an.y*ty.z);tz=vec3(tz.xy+skN.xy,an.z*tz.z);
 vec3 on=normalize(tx.zyx*skB.x+ty.xzy*skB.y+tz.xyz*skB.z);
 normal=normalize(mat3(vSkM0,vSkM1,vSkM2)*on);}`)
      .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.04,.012,.008);');};
  m.customProgramCacheKey=()=>'wSkin';
  return m;
}
// Eyes (the glb's "Material": the visible almond of each eye, ~2 x .8 cm, no irises): wet sclera,
// a brown iris with radial fibres, dark limbal ring, pupil; shaded in the corners and under the lid.
function eyeMaterial(){
  const c=new THREE.Color(0xd9d0c3);c.lerp(c.clone().convertSRGBToLinear(),.5);
  const m=new THREE.MeshStandardMaterial({color:c,roughness:.07,metalness:0,envMapIntensity:1.1,side:THREE.DoubleSide});m.name='Material';
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 vEyP;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvEyP=position;');
    s.fragmentShader='varying vec3 vEyP;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
{vec2 q=vec2(abs(vEyP.x)-2.85,vEyP.y+.22);float r=length(q);float an=atan(q.y,q.x);
 vec3 c=diffuseColor.rgb*vec3(1.,.97,.95);
 c=mix(c,c*vec3(1.,.8,.78),smoothstep(.5,1.,abs(q.x)));         // pink, shadowed corners
 c*=mix(.55,1.,smoothstep(.0,1.05,1.-abs(q.x)));
 float fib=.75+.25*sin(an*29.+sin(an*7.)*2.)*sin(r*40.);
 vec3 iris=mix(vec3(.05,.028,.014),vec3(.16,.085,.03),smoothstep(.15,.38,r))*fib;
 iris=mix(iris,vec3(.012,.008,.006),smoothstep(.33,.41,r));     // limbal ring
 c=mix(c,iris,1.-smoothstep(.40,.43,r));
 c=mix(c,vec3(.004),1.-smoothstep(.14,.16,r));                  // pupil
 c*=1.-.45*(1.-smoothstep(-.42,-.02,q.y));                      // upper lid shadow
 diffuseColor.rgb=c;}`);};
  m.customProgramCacheKey=()=>'wEye';
  return m;
}
// The body's hands (Ch24's texture: a darker, redder skin than the face): every vertex weighted to
// a Hand/finger bone gets aHand (its weight), and the fragment colour there is the face's SKIN
// times the texture's own light/dark (its luminance over the hands' mean, measured on the
// texture), so the knuckles and creases keep their shading but match the face. HAND_SUN deepens\n// it: the hands are in full sun while the face is under the hat, and sunlit skin washes out to\n// cream under this light (the same albedo looked much paler than the face); also matte (rough .6).
const HAND_MEAN=new THREE.Vector3(.435,.21,.183);
function tintHands(sm,bones){
  const g=sm.geometry,SI=g.attributes.skinIndex.array,SW=g.attributes.skinWeight.array,n=g.attributes.position.count;
  const hand=new Set(bones.map((b,i)=>/(Left|Right)Hand/.test(b.name)?i:-1).filter(i=>i>=0)),a=new Float32Array(n);
  for(let i=0;i<n;i++){let w=0;for(let q=0;q<4;q++)if(hand.has(SI[i*4+q]))w+=SW[i*4+q];a[i]=Math.min(1,w*1.15);}
  g.setAttribute('aHand',new THREE.Float32BufferAttribute(a,1));
  const m=Array.isArray(sm.material)?sm.material[0]:sm.material,proto=THREE.Material.prototype;
  const prev=m.onBeforeCompile!==proto.onBeforeCompile?m.onBeforeCompile:null;
  const pk=m.customProgramCacheKey!==proto.customProgramCacheKey?m.customProgramCacheKey.bind(m):null;
  m.onBeforeCompile=s=>{if(prev)prev(s);
    s.uniforms.uSkin={value:SKIN};s.uniforms.uHandMean={value:HAND_MEAN};
    s.vertexShader='attribute float aHand;varying float vHand;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvHand=aHand;');
    s.fragmentShader='uniform vec3 uSkin,uHandMean;varying float vHand;\n#define HAND_SUN vec3(.44,.32,.27)\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
if(vHand>.001){vec3 t=diffuseColor.rgb/max(diffuse,vec3(.001));float l=dot(t,vec3(.3,.59,.11))/dot(uHandMean,vec3(.3,.59,.11));
  diffuseColor.rgb=mix(diffuseColor.rgb,uSkin*HAND_SUN*clamp(l,.5,1.5),vHand);}`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.6,vHand);');};
  m.customProgramCacheKey=()=>'wHands'+(pk?'+'+pk():'');m.needsUpdate=true;
}

// collapse every triangle that has a vertex passing hide(i) (face, hood, hair, old neck)
function hideHead(sm,hide){
  const g=sm.geometry.clone();sm.geometry=g;
  const P=g.attributes.position,I=g.index;
  const n=I?I.count:P.count;
  for(let t=0;t<n;t+=3){const a=I?I.getX(t):t,b=I?I.getX(t+1):t+1,c=I?I.getX(t+2):t+2;
    if(hide(a)||hide(b)||hide(c)){if(I){I.setX(t+1,a);I.setX(t+2,a);}else for(const v of[b,c])P.setXYZ(v,P.getX(a),P.getY(a),P.getZ(a));}}
  if(I)I.needsUpdate=true;else P.needsUpdate=true;
}

// A garment shell: the triangles of the body material (group 0; Kachujin's 2nd material is alpha
// hair) whose 3 vertices pass `inside(i)`, offset `off` m along position-smoothed normals (split
// seams share one direction, so the shell doesn't crack open), same skin weights, bound to the
// body's skeleton. aRest = rest position (parent-space metres) for the painting shaders.
export function makeShell(sm,rest,toP,off,inside,mat,shape=p=>p){
  const g=sm.geometry,N=g.attributes.normal,SI=g.attributes.skinIndex.array,SW=g.attributes.skinWeight.array;
  const pInv=new THREE.Matrix4().copy(toP).invert();
  const inn=new Uint8Array(rest.length);for(let i=0;i<rest.length;i++)inn[i]=inside(i)?1:0;
  const key=p=>`${Math.round(p.x*2000)},${Math.round(p.y*2000)},${Math.round(p.z*2000)}`,acc=new Map();
  for(let i=0;i<rest.length;i++){if(!inn[i])continue;const k=key(rest[i]);const a=acc.get(k)||acc.set(k,new THREE.Vector3()).get(k);
    a.add(new THREE.Vector3().fromBufferAttribute(N,i).transformDirection(toP));}
  const I=g.index,n=I?I.count:rest.length,groups=g.groups.length?g.groups:[{start:0,count:n,materialIndex:0}];
  const pos=[],nor=[],si=[],sw=[],rp=[];
  for(const gr of groups){if(gr.materialIndex!==0)continue;
    for(let t=gr.start;t<gr.start+gr.count;t+=3){const v=[0,1,2].map(j=>I?I.getX(t+j):t+j);
      if(!v.every(i=>inn[i]))continue;
      for(const i of v){const s=acc.get(key(rest[i])).clone().normalize(),q=shape(rest[i]);
        if(q!==rest[i])s.lerp(UP,.8).normalize(); // pressed flat: faces up
        const w=q.clone().addScaledVector(s,off).applyMatrix4(pInv);pos.push(w.x,w.y,w.z);
        const ln=s.clone().transformDirection(pInv);nor.push(ln.x,ln.y,ln.z);
        for(let q=0;q<4;q++){si.push(SI[i*4+q]);sw.push(SW[i*4+q]);}rp.push(q.x,q.y,q.z);}}}
  const sg=new THREE.BufferGeometry();
  sg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));sg.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  sg.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(si,4));sg.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sw,4));
  sg.setAttribute('aRest',new THREE.Float32BufferAttribute(rp,3));
  const mesh=new THREE.SkinnedMesh(sg,mat);mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;
  mesh.position.copy(sm.position);mesh.quaternion.copy(sm.quaternion);mesh.scale.copy(sm.scale);
  sm.parent.add(mesh);mesh.updateMatrixWorld(true);mesh.bind(sm.skeleton,sm.bindMatrix);
  return mesh;
}

// Lambert with the colour painted from vRest (rest-pose position) by `body` (GLSL, sets col)
export function paintMaterial(name,uniforms,body){
  const m=new THREE.MeshLambertMaterial({color:0xffffff,skinning:true});m.name=name;
  // r128 caches programs by onBeforeCompile's SOURCE, which is the same closure for every garment
  m.customProgramCacheKey=()=>name;
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,uniforms);
    s.vertexShader='attribute vec3 aRest;\nvarying vec3 vRest;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRest=aRest;');
    s.fragmentShader='varying vec3 vRest;\n'+Object.keys(uniforms).map(k=>'uniform float '+k+';\n').join('')+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      {
      float x=vRest.x,y=vRest.y,z=vRest.z;
      float h=fract(sin(dot(floor(vRest*260.),vec3(12.9898,78.233,37.719)))*43758.5453);
      vec3 col;
      ${body}
      diffuseColor.rgb=mgLin(col); // painted in sRGB; the pipeline lights in linear (realism.js)
      }`);
  };
  return m;
}

// kosode: black (user's choice), left-over-right charcoal collar with the white juban in the V, dark red obi with
// a gold thread, white mon on the back, black sleeve cuffs
function shirtMaterial(B,cuffX){
  const u=v=>({value:v});
  return paintMaterial('wandererShirt',{uHip:u(B.hips),uChest:u(B.chest),uNeck:u(B.neck),uTorso:u(B.arm-.02),uCuff:u(cuffX-.035)},`
      float weave=.9+.1*h*(.6+.4*sin(y*700.)*sin(x*700.+z*700.));
      vec3 indigo=vec3(.065,.064,.07)*weave,black=vec3(.21,.2,.19),juban=vec3(.86,.83,.76),obi=vec3(.36,.09,.07);
      col=indigo;
      float y0=uHip+.049,y1=uNeck-.021;           // collar line A: (-.11,y0) -> (.055,y1)
      if(abs(x)<uTorso){
        if(z>0.){ // wearer's left panel on top: its edge A runs down to the right hip
          float xA=-.11+(y-y0)/(y1-y0)*.165,xB=-xA;
          if(x<xA&&x>xB)col=juban;
          else if(x>=xA&&x<xA+.034)col=(x<xA+.006)?juban:black;
          else if(x<=xB&&x>xB-.034&&x<xA)col=black;
        }else{ // mon on the back: ring + four-petal flower
          float d=length(vec2(x,y-(uChest-.022)));
          if(d<.046&&d>.036)col=juban;
          float a=atan(y-(uChest-.022),x),pet=.024*abs(cos(2.*a));
          if(d<pet+.004)col=juban;
        }
        if(y>uHip+.009&&y<uHip+.094){col=obi*(.9+.1*h);if(abs(y-uHip-.051)<.004)col=vec3(.62,.5,.3);}
        if(y<uHip+.009)col*=.85;
      }else if(abs(x)>uCuff)col=black;`);
}

// hakama: black (user's choice), front pleats, a side slit line, leg wraps (kyahan) at the bottom with
// a cross-binding
function pantsMaterial(B){
  const u=v=>({value:v});
  return paintMaterial('wandererPants',{uHip:u(B.hips),uAnkle:u(B.ankle)},`
      float weave=.92+.08*h;
      vec3 cloth=vec3(.06,.06,.064)*weave,dark=vec3(.02,.02,.02),wrap=vec3(.55,.51,.45)*weave;
      col=cloth;
      float lx=abs(x)-.1;                           // across the leg (legs at about x = ±.1)
      if(z>0.&&abs(fract(lx*22.+.5)-.5)<.06)col+=.035; // pleats on the front (lighter lines: the cloth is black)
      if(abs(z)<.012&&y>uHip-.25)col=dark;           // side seam / slit
      float wt=uAnkle+.24;                           // kyahan wraps up the shin
      if(y<wt){col=wrap;float s=fract((y+abs(x)*.6)*28.),c=fract((y-abs(x)*.6)*28.);
        if(min(s,c)<.12)col=dark;                    // cross-binding
        if(y>wt-.012)col=dark;}`);
}

// The neck: rings round the axis from below the neck bone (inside the collar) to above the head
// bone (inside the jaw/beard), slightly wider at the base (the sternocleidomastoids), with an
// adam's apple; skinned Spine2 -> Neck -> Head by height so it bends with the head turns.
function makeNeck(sm,toP,B,nb,hb,[iS,iN,iH]){
  const a=new THREE.Vector3(nb.x,nb.y-NECK.below,nb.z+.004),b=new THREE.Vector3(hb.x,hb.y+NECK.above,hb.z-.004);
  const pos=[],si=[],sw=[],idx=[],R=NECK.rings,S=NECK.seg;
  for(let r=0;r<=R;r++){const t=r/R,c=a.clone().lerp(b,t),y=c.y;
    const f=Math.pow(1-Math.min(1,t*1.6),2); // flares out at the base like the trapezius slope, fills the collar
    const rx=NECK.r1[0]+(NECK.r0[0]-NECK.r1[0])*f,rz=NECK.r1[1]+(NECK.r0[1]-NECK.r1[1])*f;
    // weights by height: Spine2 -> Neck below the neck bone, Neck -> Head above it
    let w;if(y<nb.y){const s=Math.min(1,(nb.y-y)/(nb.y-a.y));w=[[iS,s*.6],[iN,1-s*.6]];}
    else{const u=Math.min(1,(y-nb.y)/Math.max(.01,hb.y-nb.y));w=[[iN,1-u],[iH,u]];}
    for(let k=0;k<S;k++){const ang=k/S*Math.PI*2,sx=Math.sin(ang),cz=Math.cos(ang); // ang 0 = front (+z)
      const apple=.007*Math.exp(-Math.pow((t-.42)/.12,2))*Math.pow(Math.max(0,cz),8);
      pos.push(c.x+sx*rx,y,c.z+cz*(rz+apple));
      si.push(w[0][0],w[1][0],0,0);sw.push(w[0][1],w[1][1],0,0);}}
  for(let r=0;r<R;r++)for(let k=0;k<S;k++){const p=r*S+k,q=r*S+(k+1)%S;idx.push(p,q,p+S,q,q+S,p+S);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  // parent space -> the body mesh's geometry space, so it binds like the body
  g.applyMatrix4(new THREE.Matrix4().copy(toP).invert());
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sw,4));
  const mat=new THREE.MeshLambertMaterial({color:HEAD_MAT['Material.001'].color,skinning:true});mat.name='wandererNeck';
  const mesh=new THREE.SkinnedMesh(g,mat);mesh.name='wandererNeck';mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;
  mesh.position.copy(sm.position);mesh.quaternion.copy(sm.quaternion);mesh.scale.copy(sm.scale);
  sm.parent.add(mesh);mesh.updateMatrixWorld(true);mesh.bind(sm.skeleton,sm.bindMatrix);
  return mesh;
}