// The shrine courtyard beyond the last gate: a second area on its own floating rock far out
// in the mist (local frame: group at (0, Y, Z), the player arrives at the +z end facing -z).
// Built in code (no glb): lantern-lined approach, an inner torii, a raked-gravel courtyard
// inside a red tamagaki fence, the hall (haiden) with a sweeping gable roof, komainu, sakura
// with falling petals, a water basin, cedars and a sacred tree. Meshes are merged per
// material (one draw call each). Ground is flat at Y = 8, the same ledge height as the
// island, so inkstyle's LIPS drips hang off these cliffs too.
//   ok(x,z) / groundH(x,z): walkable area + floor height (world coords)
//   solids: circular blockers (world coords), spawns: shades + the Shrine Guardian
//   gate: the arrival torii; walking back out through it returns to the island
import * as THREE from 'three';

export const SHRINE={Z:420,Y:8};
const GATE_Z=28; // local z of the arrival torii (the way back)
export const BACK={x:0,z:-13.2,half:1.75,floor:1.1}; // local: the hall's open centre bay -> the bamboo grove

export const rnd=(()=>{let s=7;return()=>(s=(s*16807)%2147483647)/2147483647})();
export const R=(a,b)=>a+rnd()*(b-a);
const sm=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x);};

// ---- geometry helpers ------------------------------------------------------------------
export function builder(){
  const P={},m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),s=new THREE.Vector3(),p=new THREE.Vector3();
  return{P,add(mat,g,x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx){
    e.set(rx,ry,rz);q.setFromEuler(e);m.compose(p.set(x,y,z),q,s.set(sx,sy,sz));
    (P[mat]||(P[mat]=[])).push(g.clone().applyMatrix4(m));}};
}
export function mergeGeos(list){
  const gs=list.map(g=>g.index?g.toNonIndexed():g),out=new THREE.BufferGeometry();
  const col=gs.some(g=>g.attributes.color); // vertex colours kept when any part has them (missing = white)
  for(const [a,n] of[['position',3],['normal',3],['uv',2],...(col?[['color',3]]:[])]){
    let len=0;for(const g of gs)len+=g.attributes.position.count*n;
    const arr=new Float32Array(len);let o=0;
    for(const g of gs){const at=g.attributes[a];if(at)arr.set(at.array,o);else if(a==='color')arr.fill(1,o,o+g.attributes.position.count*n);o+=g.attributes.position.count*n;}
    out.setAttribute(a,new THREE.BufferAttribute(arr,n));
  }
  out.computeBoundingSphere();return out;
}
// faceted look: per-face normals (r128 Lambert has no flatShading)
export const facet=g=>{g=g.index?g.toNonIndexed():g;g.computeVertexNormals();return g;};
// jitter vertices by position (so duplicated seam vertices move together)
export function jitter(g,amp,keep=()=>false){
  const p=g.attributes.position,v=new THREE.Vector3(),seen=new Map();
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);if(keep(v))continue;
    const k=Math.round(v.x*97)+','+Math.round(v.y*97)+','+Math.round(v.z*97);
    let d=seen.get(k);if(!d){d=[R(-1,1)*amp,R(-1,1)*amp*.6,R(-1,1)*amp];seen.set(k,d);}
    p.setXYZ(i,v.x+d[0],v.y+d[1],v.z+d[2]);}
  return g;
}
// floating rock: jagged inverted cone, flat top ring at y=0
export function rockGeo(rTop,rBot,h,seg,amp){
  const g=new THREE.CylinderGeometry(rTop,rBot,h,seg,5,true);
  jitter(g,amp,v=>v.y>h/2-1e-3);g.translate(0,-h/2,0);return facet(g);
}
export function blob(r,amp=.25){return facet(jitter(new THREE.IcosahedronGeometry(r,2),r*amp*.8));}
// torii kasagi: a beam whose ends lift
export function kasagi(L,t,d){
  const s=new THREE.Shape(),N=12,lift=x=>.32*Math.pow(Math.abs(x)/L,2.4);
  for(let i=0;i<=N;i++){const x=-L+2*L*i/N;i?s.lineTo(x,lift(x)):s.moveTo(x,lift(x));}
  for(let i=N;i>=0;i--){const x=-L+2*L*i/N;s.lineTo(x,lift(x)+t);}
  const g=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:false});g.translate(0,0,-d/2);return g;
}
// sweeping gable roof: concave profile with lifted eaves, ridge along x, centred at x=0,z=0
export function roofGeo(len,w,eave,ridge,t){
  const s=new THREE.Shape(),N=16,Y=u=>eave+(ridge-eave)*Math.pow(1-u,1.6)+.4*sm(.7,1,u);
  for(let i=N;i>=-N;i--){const u=Math.abs(i)/N,x=(i<0?-1:1)*w*u;i===N?s.moveTo(x,Y(u)):s.lineTo(x,Y(u));}
  for(let i=-N;i<=N;i++){const u=Math.abs(i)/N;s.lineTo((i<0?-1:1)*w*u,Y(u)-t);}
  const g=new THREE.ExtrudeGeometry(s,{depth:len,bevelEnabled:false});
  g.translate(0,0,-len/2);g.rotateY(Math.PI/2);return g;
}

function gravelTexture(){
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
  g.fillStyle='#cfc8ba';g.fillRect(0,0,256,256);
  for(let i=0;i<5000;i++){const v=R(150,235)|0;g.fillStyle=`rgba(${v},${v-4},${v-12},.55)`;g.fillRect(R(0,256),R(0,256),R(1,2.4),R(1,2.4));}
  // raked lines (tile: 32 waves down, whole sine periods across)
  for(let y=0;y<256;y+=8){
    g.beginPath();for(let x=0;x<=256;x+=4){const yy=y+Math.sin(x/256*Math.PI*4)*1.6;x?g.lineTo(x,yy):g.moveTo(x,yy);}
    g.strokeStyle='rgba(80,70,60,.28)';g.lineWidth=2;g.stroke();
    g.beginPath();for(let x=0;x<=256;x+=4){const yy=y+3+Math.sin(x/256*Math.PI*4)*1.6;x?g.lineTo(x,yy):g.moveTo(x,yy);}
    g.strokeStyle='rgba(255,255,255,.25)';g.lineWidth=1.5;g.stroke();
  }
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}
function petalTexture(){
  const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d');
  g.translate(16,16);g.rotate(.6);g.scale(1,.55);
  const gr=g.createRadialGradient(0,0,0,0,0,14);gr.addColorStop(0,'#fff2f5');gr.addColorStop(.7,'#f4b9c8');gr.addColorStop(1,'rgba(240,170,190,0)');
  g.fillStyle=gr;g.beginPath();g.arc(0,0,14,0,7);g.fill();return new THREE.CanvasTexture(c);
}

// Swirling ink filling a gate: the way through. w x h plane, centred.
export function makePortal(w,h){
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{t:{value:0}},
    vertexShader:'varying vec2 vUv;varying float vD;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vD=-mv.z;gl_Position=projectionMatrix*mv;}',
    fragmentShader:`varying vec2 vUv;varying float vD;uniform float t;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 p=(vUv-.5)*vec2(${(w/h).toFixed(3)},1.)*2.;float r=length(p),a=atan(p.y,p.x);
  float sw=a+r*2.4-t*.6;vec2 q=vec2(cos(sw),sin(sw))*r*2.6;
  float ink=n(q+t*.25)*.6+n(q*2.3-t*.4)*.4;
  float edge=smoothstep(0.,.16,min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y)));
  float al=smoothstep(.3,.72,ink)*edge;
  vec3 c=mix(vec3(.07,.055,.05),vec3(.62,.13,.08),smoothstep(.68,.92,ink)*.7);
  gl_FragColor=vec4(c,al*.7*smoothstep(2.5,9.,vD));}`}); // thins out up close: never veils the camera
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);mesh.userData.mat=m;mesh.renderOrder=2;return mesh;
}

// A thin veil of ink sealing a gate, with a red 封 ("seal") brushed on it. uniforms.cut
// (0..1) burns it away: noise-threshold dissolve with a glowing red edge.
export function makeSeal(w,h,glyph='封'){
  const c=document.createElement('canvas');c.width=256;c.height=Math.round(256*h/w);const g=c.getContext('2d'),H=c.height;
  g.fillStyle='rgba(18,14,12,.32)';g.fillRect(0,0,256,H);
  for(let i=0;i<90;i++){const x=R(0,256),a=R(.04,.18);g.fillStyle=`rgba(12,9,8,${a})`;g.fillRect(x,0,R(1,7),H);} // hanging streaks
  for(let i=0;i<14;i++){g.strokeStyle=`rgba(10,8,7,${R(.15,.35)})`;g.lineWidth=R(2,9);g.beginPath();
    const y=R(0,H);g.moveTo(-10,y);g.bezierCurveTo(80,y+R(-40,40),170,y+R(-40,40),266,y+R(-30,30));g.stroke();} // loose brush sweeps
  const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,'rgba(10,8,7,.55)');gr.addColorStop(.15,'rgba(10,8,7,0)');gr.addColorStop(.85,'rgba(10,8,7,0)');gr.addColorStop(1,'rgba(10,8,7,.5)');
  g.fillStyle=gr;g.fillRect(0,0,256,H);
  g.font='bold 150px serif';g.textAlign='center';g.textBaseline='middle';
  g.shadowColor='rgba(150,20,10,.8)';g.shadowBlur=18;g.fillStyle='rgba(160,28,20,.9)';g.fillText(glyph,128,H*.46);
  const tex=new THREE.CanvasTexture(c);
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{tex:{value:tex},t:{value:0},cut:{value:0}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 vUv;uniform sampler2D tex;uniform float t,cut;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 u=vUv+vec2(sin(vUv.y*9.+t*1.3),cos(vUv.x*7.-t))*.006; // the veil ripples
  vec4 c=texture2D(tex,u);float k=n(vUv*vec2(5.,6.))*.65+n(vUv*17.)*.35;
  float edge=smoothstep(0.,.06,min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y)));
  float d=k-cut*1.15+.1;if(d<0.)discard;                         // burnt away
  vec3 col=mix(c.rgb,vec3(.85,.25,.1),smoothstep(.08,0.,d)*step(.001,cut)); // embers at the edge
  float a=c.a*edge*(.85+.15*sin(t*2.+vUv.y*6.))+smoothstep(.08,0.,d)*step(.001,cut)*.9;
  gl_FragColor=vec4(col,min(a,1.));}`});
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);mesh.userData.mat=m;mesh.renderOrder=3;return mesh;
}

// real = {realify, standardFrom} from src/realism.js: every Lambert here becomes PBR (a texture set
// mapped triplanar where `rs` names one), with its inkify patch chained for the P look.
export function realMaker(inkify,inkTex,real){
  return (c,o,ink,rs)=>{const {rough=.85,...lo}=o;let m=new THREE.MeshLambertMaterial({color:c,...lo});if(ink)m=inkify(m,inkTex,ink);
    if(!real)return m;return rs?real.realify(m,rs[0],rs[1]||{}):real.standardFrom(m,{rough});};
}
export function createShrine({inkify,inkTex,real}){
  const {Z,Y}=SHRINE;
  const zone=new THREE.Group(),group=new THREE.Group();group.position.set(0,Y,Z);zone.add(group);
  const L=realMaker(inkify,inkTex,real);
  const gravelTex=real?null:gravelTexture();
  const MAT={
    cliff:L(0x5f5b55,{},{drip:1.3},['cliff',{scale:1/5,normal:1.4,rough:[.3,.66]}]),
    stone:L(0x8f8b83,{},{drip:.5,scale:1/3},['rock',{scale:1/1.2,normal:1.2,rough:[.3,.6]}]),
    flag:L(0x878279,{},{drip:.3},['flag',{scale:1/2.8,normal:1.3,rough:[.3,.6],tint:.7}]),
    moss:L(0x6f7a50,{},{wash:.5,drip:0,sat:.8},['grass',{scale:1/2,normal:1,rough:[.2,.75]}]),
    gravel:L(real?0x8c877d:0xffffff,real?{}:{map:gravelTex},{wash:.35,drip:0},['gravel',{scale:1/1.6,normal:1.6,rough:[.3,.6],macro:.4,tint:.6}]),
    red:L(0xb3261e,{},{drip:0,wash:.5},['lacquer',{scale:1/.8,normal:.6,rough:[.55,.08],detail:.6,macro:.2}]),
    black:L(0x1f1b19,{},{drip:0,wash:.5},['lacquer',{scale:1/.8,normal:.6,rough:[.6,.1],detail:.5,macro:.2}]),
    wood:L(0x5b4535,{},{wash:.6,drip:0,scale:1/2},['wood',{scale:1/1.4,normal:1,rough:[.4,.4]}]),
    roof:L(0x34333a,{},{wash:.7,drip:0,scale:1/3},['roof',{scale:1/1.6,normal:1.4,rough:[.5,.25]}]),
    plaster:L(0xe8e0cf,{side:THREE.DoubleSide},{wash:.4,drip:0},['plaster',{scale:1/1.5,normal:1,rough:[.3,.65]}]),
    straw:L(0xc9b37c,{},{wash:.3,drip:0},['grass',{scale:1/.8,normal:1,rough:[.2,.75],tint:1.4}]),
    paper:L(0xf6f3ec,{side:THREE.DoubleSide,rough:.9}),
    sakura:L(0xf7a9be,{side:THREE.DoubleSide},{wash:.2,drip:0,sat:.3},['moss',{scale:1/.6,normal:1.2,rough:[.2,.7],detail:.5}]), // sat = how grey: blossoms keep their pink
    cedar:L(0x33432f,{},{wash:.3,drip:0,sat:.85},['needles',{scale:1/.7,normal:1.4,rough:[.3,.55]}]),
    bark:L(0x4b3b2f,{},{wash:.6,drip:0,scale:1/2},['bark',{scale:1/1,normal:1.4,rough:[.25,.7]}]),
    light:new THREE.MeshBasicMaterial({color:0xffcf8a}),gold:new THREE.MeshBasicMaterial({color:0xcbb47a}),
    water:new THREE.MeshBasicMaterial({color:0xbfc8c6}),
  };
  const b=builder(),solidsL=[];const solid=(x,z,r)=>solidsL.push([x,z,r]);

  // ---- the rock: main mass under the courtyard, smaller ones under the path and plaza ----
  for(const [x,z,rt,rb,h,amp] of[[0,-8,25,3,26,1.6],[0,15,6.5,1.2,14,.9],[0,27,8,1.5,18,1]]){
    b.add('cliff',rockGeo(rt,rb,h,16,amp),x,0,z);
    b.add('moss',new THREE.CircleGeometry(rt+.5,32).rotateX(-Math.PI/2),x,-.03,z);
  }
  // raked gravel courtyard + plaza
  {const g=new THREE.PlaneGeometry(35,33).rotateX(-Math.PI/2),uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*35/4,uv.getY(i)*33/4);
    b.add('gravel',g,0,.02,-8);}
  b.add('flag',new THREE.CylinderGeometry(6.4,6.6,.25,28),0,-.08,26);
  // sando: flagstone path from the plaza to the hall steps
  for(let z=21.5;z>-11;z-=1.05)for(const sx of[-1,1])
    b.add('flag',new THREE.BoxGeometry(R(.92,1.02),.12,R(.86,.96)),sx*.53+R(-.04,.04),.06,z+R(-.04,.04),0,R(-.04,.04),0);

  // ---- torii: arrival gate (the way back) and the courtyard's inner gate -------------
  function torii(z,hw,h,pr){
    for(const s of[-1,1]){b.add('red',new THREE.CylinderGeometry(pr*.88,pr,h,14),s*hw,h/2,z);
      b.add('black',new THREE.CylinderGeometry(pr+.07,pr+.11,.5,14),s*hw,.25,z);solid(s*hw,z,pr+.15);}
    b.add('red',new THREE.BoxGeometry(2*hw+1.1,.3,.24),0,h-1.05,z);
    b.add('red',new THREE.BoxGeometry(.3,.75,.22),0,h-.5,z);
    b.add('red',kasagi(hw+1.3,.34,.5),0,h,z);
    b.add('black',kasagi((hw+1.3)*1.03,.16,.58),0,h+.34,z);
  }
  torii(GATE_Z,2.4,5.6,.3);
  torii(8.6,2.75,4.8,.25);

  // ---- tamagaki: red fence round the courtyard (gap for the path) --------------------
  {const post=new THREE.BoxGeometry(.17,1.15,.17),X=17.6,Zb=-24.6,Zf=8.6;
    const rail=(x0,z0,x1,z1)=>{const l=Math.hypot(x1-x0,z1-z0),a=Math.atan2(x1-x0,z1-z0);
      for(const y of[.45,.95])b.add('red',new THREE.BoxGeometry(.1,.12,l),(x0+x1)/2,y,(z0+z1)/2,0,a,0);
      const n=Math.max(1,Math.round(l/2.2));for(let i=0;i<=n;i++)b.add('red',post,x0+(x1-x0)*i/n,.575,z0+(z1-z0)*i/n);};
    rail(-X,Zb,X,Zb);rail(-X,Zb,-X,Zf);rail(X,Zb,X,Zf);rail(-X,Zf,-3.2,Zf);rail(3.2,Zf,X,Zf);}

  // ---- stone lanterns ------------------------------------------------------------------
  function lantern(x,z,s=1){
    const A=(m,g,y)=>b.add(m,g,x,y*s,z,0,0,0,s);
    A('stone',new THREE.BoxGeometry(.9,.25,.9),.125);
    A('stone',new THREE.CylinderGeometry(.16,.22,1.0,6),.75);
    A('stone',new THREE.CylinderGeometry(.42,.32,.18,6),1.34);
    for(const [cx,cz] of[[-1,-1],[1,-1],[-1,1],[1,1]])b.add('stone',new THREE.BoxGeometry(.1,.5,.1),x+cx*.21*s,1.68*s,z+cz*.21*s,0,0,0,s);
    A('light',new THREE.BoxGeometry(.36,.4,.36),1.68);
    A('stone',new THREE.ConeGeometry(.62,.42,6),2.14);
    A('stone',new THREE.SphereGeometry(.12,8,6),2.42);
  }
  for(const z of[11,16,21])for(const s of[-1,1])lantern(s*3.4,z);
  for(const s of[-1,1]){lantern(s*7.5,-9.5,1.25);solid(s*7.5,-9.5,.7);}

  // ---- haiden (hall), centre (0,-17.5): stone base, red pillars, shoji, sweeping roof ---
  {const hz=-17.5;
    b.add('stone',new THREE.BoxGeometry(14,.9,10),0,.45,hz);
    for(let k=0;k<3;k++)b.add('stone',new THREE.BoxGeometry(4.2,.3*(k+1),.5),0,.15*(k+1),-11.25-.5*k);
    b.add('wood',new THREE.BoxGeometry(12.6,.2,9),0,1.0,hz);
    const pil=new THREE.CylinderGeometry(.19,.21,3.8,10);
    for(const x of[-6,-2,2,6])for(const z of[-13.2,-21.8])b.add('red',pil,x,2.8,z);
    for(const x of[-6,6])b.add('red',pil,x,2.8,hz);
    for(const z of[-13.2,-21.8])b.add('red',new THREE.BoxGeometry(12.6,.3,.3),0,4.55,z);
    for(const x of[-6,6])b.add('red',new THREE.BoxGeometry(.3,.3,8.9),x,4.55,hz);
    for(const z of[-13.2,-21.8])b.add('black',new THREE.BoxGeometry(12.9,.3,.36),0,4.9,z);
    for(const x of[-6,6])b.add('black',new THREE.BoxGeometry(.36,.3,9.2),x,4.9,hz);
    // walls: plaster back + sides, shoji in the outer front bays, centre bay open
    b.add('plaster',new THREE.BoxGeometry(12,3.3,.12),0,2.75,-21.8);
    for(const x of[-6,6])b.add('plaster',new THREE.BoxGeometry(.12,3.3,8.6),x,2.75,hz);
    for(const s of[-1,1]){const cx=s*4;
      b.add('paper',new THREE.BoxGeometry(3.6,3.2,.05),cx,2.7,-13.2);
      for(let i=0;i<=6;i++)b.add('wood',new THREE.BoxGeometry(.06,3.2,.09),cx-1.8+i*.6,2.7,-13.15);
      for(let i=0;i<=5;i++)b.add('wood',new THREE.BoxGeometry(3.6,.06,.09),cx,1.1+i*.64,-13.15);}
    // inside: altar and a round mirror catching the light
    b.add('wood',new THREE.BoxGeometry(2.4,1,.8),0,1.6,-20.8);
    b.add('gold',new THREE.CylinderGeometry(.42,.42,.06,24),0,2.75,-21.2,Math.PI/2);
    // roof + ridge, katsuogi logs across it and chigi scissors at the gable ends
    b.add('roof',roofGeo(16.4,6.9,5.05,8.6,.45),0,0,hz);
    for(const x of[-6.15,6.15]){const s=new THREE.Shape();s.moveTo(-4.6,4.95);s.lineTo(4.6,4.95);s.lineTo(0,8.2);s.lineTo(-4.6,4.95);
      b.add('plaster',new THREE.ShapeGeometry(s),x,0,hz,0,Math.PI/2,0);}
    b.add('black',new THREE.BoxGeometry(17,.45,.8),0,8.72,hz);
    for(let i=0;i<6;i++)b.add('black',new THREE.CylinderGeometry(.17,.17,1.7,8),-6+i*2.4,9.12,hz,Math.PI/2);
    for(const x of[-8.25,8.25])for(const a of[-.7,.7])b.add('black',new THREE.BoxGeometry(.14,3.2,.36),x,9.1,hz,a);
    // shimenawa rope with shide across the front, a bell on a red rope, offering box
    const rope=new THREE.CatmullRomCurve3([[-4.6,4.35],[-2.3,3.95],[0,3.8],[2.3,3.95],[4.6,4.35]].map(([x,y])=>new THREE.Vector3(x,y,-12.85)));
    b.add('straw',new THREE.TubeGeometry(rope,32,.17,8),0,0,0);
    for(const x of[-3.4,-1.2,1.2,3.4]){const p=rope.getPoint((x+4.6)/9.2);
      b.add('paper',new THREE.PlaneGeometry(.16,.3),x,p.y-.36,-12.82,0,0,.25);b.add('paper',new THREE.PlaneGeometry(.16,.3),x+.05,p.y-.64,-12.82,0,0,-.25);}
    b.add('gold',new THREE.SphereGeometry(.26,12,8),0,4.75,-11.7);
    b.add('red',new THREE.CylinderGeometry(.05,.05,3.1,6),0,3.05,-11.7);
    b.add('wood',new THREE.BoxGeometry(1.8,.8,.8),0,.4,-10.1);
    for(let i=0;i<5;i++)b.add('black',new THREE.BoxGeometry(1.7,.05,.06),0,.82,-10.42+i*.16);
    solid(0,-10.1,.95);
  }

  // ---- komainu: stone guardian lions either side of the steps -------------------------
  for(const s of[-1,1]){const x=s*3.9,z=-9.2;
    b.add('stone',new THREE.BoxGeometry(1.1,1.2,1.5),x,.6,z);
    b.add('stone',blob(.5,.18),x,1.75,z-.15,0,0,0,1,1.15,1.2);
    b.add('stone',blob(.42,.22),x,2.45,z+.25);
    b.add('stone',new THREE.BoxGeometry(.4,.28,.3),x,2.32,z+.62);
    for(const lx of[-.22,.22])b.add('stone',new THREE.BoxGeometry(.18,.7,.2),x+lx,1.55,z+.45);
    solid(x,z,.9);}

  // ---- trees: sakura in the courtyard, cedars behind the hall, the sacred tree ---------
  function sakura(x,z,s=1){
    const lean=R(-.12,.12);
    b.add('bark',new THREE.CylinderGeometry(.26,.4,2.8,7),x,1.4*s,z,lean,0,lean*.6,s);
    for(let i=0;i<4;i++){const a=i*1.57+R(-.4,.4);
      b.add('bark',new THREE.CylinderGeometry(.08,.17,2.3,5),x+Math.sin(a)*.8*s,3.1*s,z+Math.cos(a)*.8*s,Math.cos(a)*.85,0,-Math.sin(a)*.85,s);}
    for(let i=0;i<9;i++){const a=R(0,6.28),d=R(.6,2.3);
      b.add('sakura',blob(R(.65,1.05)),x+Math.sin(a)*d*s,(3.4+R(-.3,1.2))*s,z+Math.cos(a)*d*s,0,R(0,3),0,s);}
    solid(x,z,.5*s);
  }
  sakura(-12.5,-3);sakura(12.5,-4.5,1.1);sakura(-13,-18,1.15);sakura(13.5,-17);sakura(-4.6,14,.8);sakura(4.6,18,.8);
  function cedar(x,z,s=1){
    b.add('bark',new THREE.CylinderGeometry(.3,.6,15,7),x,7.5*s,z,0,0,0,s);
    for(let i=0;i<6;i++)b.add('cedar',facet(jitter(new THREE.ConeGeometry(3.4*(1-i/7)+.6,3.4,8,2),.35)),x,(4.2+i*1.9)*s,z,0,R(0,3),0,s);
  }
  for(const [x,z,s] of[[-13,-28,1],[-6,-30,1.15],[7,-30,1.05],[14,-27,.95],[-20.5,-18,.9],[20.5,-15,1]])cedar(x,z,s);
  {const x=21,z=2; // shinboku: the sacred tree, bound with a straw rope
    b.add('bark',new THREE.CylinderGeometry(.9,1.35,9,9),x,4.5,z);
    for(let i=0;i<5;i++){const a=i*1.26+R(-.3,.3);b.add('bark',new THREE.CylinderGeometry(.18,.4,4,6),x+Math.sin(a)*1.4,8.2,z+Math.cos(a)*1.4,Math.cos(a)*.7,0,-Math.sin(a)*.7);}
    for(let i=0;i<10;i++){const a=R(0,6.28),d=R(1,4);b.add('cedar',blob(R(2,3.2)),x+Math.sin(a)*d,R(9,12.5),z+Math.cos(a)*d);}
    b.add('straw',new THREE.TorusGeometry(1.32,.17,6,26).rotateX(Math.PI/2),x,2.3,z);
    for(let i=0;i<6;i++){const a=i*1.05;b.add('paper',new THREE.PlaneGeometry(.16,.5),x+Math.sin(a)*1.45,1.9,z+Math.cos(a)*1.45,0,a,0);}
  }

  // ---- chozuya: the water basin under its little roof ---------------------------------
  {const x=11,z=4.5;
    for(const [cx,cz] of[[-1.1,-.8],[1.1,-.8],[-1.1,.8],[1.1,.8]])b.add('wood',new THREE.BoxGeometry(.14,2.6,.14),x+cx,1.3,z+cz);
    b.add('roof',roofGeo(3.4,1.9,2.55,3.5,.2),x,0,z);
    b.add('stone',new THREE.BoxGeometry(1.6,.7,.9),x,.35,z);
    b.add('water',new THREE.BoxGeometry(1.36,.02,.66),x,.71,z);
    solid(x,z,1.5);}

  // ---- build: one mesh per material ---------------------------------------------------
  for(const k in b.P){const mesh=new THREE.Mesh(mergeGeos(b.P[k]),MAT[k]);mesh.name='sh_'+k;
    mesh.receiveShadow=true;mesh.castShadow=k!=='cliff'&&k!=='moss'&&k!=='gravel'&&k!=='flag';group.add(mesh);}
  // floating stones drifting round the rock
  const stones=[];
  for(let i=0;i<6;i++){const a=i*1.05+R(-.3,.3),d=R(32,44),s=R(1.4,3.4);
    const m=new THREE.Mesh(rockGeo(s,s*.2,s*2.6,9,s*.25),MAT.cliff);
    const top=new THREE.Mesh(new THREE.CircleGeometry(s+.15,18).rotateX(-Math.PI/2),MAT.moss);m.add(top);
    m.position.set(Math.sin(a)*d,R(-9,3),Math.cos(a)*d-4);m.userData={y:m.position.y,ph:R(0,6.28)};
    m.castShadow=true;group.add(m);stones.push(m);}

  // falling sakura petals (in noInk via `petals`)
  const NP=180,pp=new Float32Array(NP*3);
  const resetPetal=(i,top)=>{pp[i*3]=R(-22,22);pp[i*3+1]=top?R(7,10):R(0,10);pp[i*3+2]=R(-27,30);};
  for(let i=0;i<NP;i++)resetPetal(i,false);
  const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(pp,3));
  const petals=new THREE.Points(pg,new THREE.PointsMaterial({map:petalTexture(),size:.17,transparent:true,depthWrite:false,alphaTest:.08}));
  petals.frustumCulled=false;group.add(petals);

  const portal=makePortal(4.2,4.6);portal.position.set(0,2.3,GATE_Z);group.add(portal);

  // ---- collision (world coords) ---------------------------------------------------------
  const ok=(x,z)=>{const l=z-Z;
    if(Math.abs(x)<1.7&&l>-13.9&&l<-10.8)return true;      // up the steps into the centre bay (the gate)
    if(Math.abs(x)<7.2&&l>-23.2&&l<-10.8)return false; // the hall
    return(Math.abs(x)<17&&l>-24&&l<8.2)||(Math.abs(x)<2.2&&l>=8&&l<26)||x*x+(l-26)*(l-26)<6*6;};
  const inArea=(x,z)=>Math.abs(z-Z)<80&&Math.abs(x)<80;
  const solids=solidsL.map(([x,z,r])=>({x,z:Z+z,r}));
  const spawns=[{x:-6,z:Z-2},{x:6.5,z:Z-4},
    // the boss: an oni samurai (armour + mask from src/oni.js) with two skills and a phase 2
    {x:0,z:Z-6.5,kind:{name:'Oni of the Last Gate',oni:true,eyeFwd:.17,eyeUp:.075,hp:520,scale:1.3,tough:true,home:true,aggro:13,leash:32,reach:2.5,
      walk:2.5,run:5.4,color:0x1c1311,eye:0xffb020,atk:{dmg:[16,22],rate:1.0},
      skills:{phase2:.5,
        // leap: Jump_Attack clip from `from`; tracks the player until `lock`, lands `short` m
        // (× scale) short of the target at `impact`; hitR = direct-hit radius (= telegraph)
        leap:{cd:8,min:4.5,max:13,from:.25,lock:.55,impact:1.48,to:2.3,rate:1.05,short:1.1,hitR:2.6,dmg:[22,28],spikeDmg:[14,18]},
        // dash: wind-up `wind` s (aim locks at 70%), then `speed` m/s down a lane up to `max` m
        dash:{cd:5.5,min:3.5,max:12,wind:.8,speed:17,w:1.1,dmg:[18,24]}}}}];

  let time=0;
  return{
    zone,group,ok,inArea,groundH:(x,z)=>{const l=z-Z;if(Math.abs(x)>2.1||l>-11||l<-23)return Y; // the hall steps + floor
      return Y+(l>-11.5?.3:l>-12?.6:l>-12.5?.9:BACK.floor);},solids,spawns,portal,noInk:[petals,portal],
    arrive:{x:0,z:Z+24.5,face:Math.PI},          // facing the hall
    gate:{z:Z+GATE_Z,half:1.9},                   // back out through here -> the island
    back:{x:BACK.x,z:Z+BACK.z,half:BACK.half,y:Y+BACK.floor,out:{x:0,z:Z-7.8,face:0}}, // the hall's doorway -> the bamboo grove (sealed while the Oni lives); out = where you come back
    // the plateau's far ridges / spires, re-used as this area's backdrop
    addBackdrop(mesh){mesh.updateWorldMatrix(true,false);const c=mesh.clone();
      mesh.matrixWorld.decompose(c.position,c.quaternion,c.scale);c.position.z+=Z-66;zone.add(c);},
    update(dt){time+=dt;
      for(const s of stones){const u=s.userData;s.position.y=u.y+Math.sin(time*.35+u.ph)*.6;s.rotation.y+=dt*.02;}
      for(let i=0;i<NP;i++){const j=i*3;
        pp[j+1]-=dt*(.32+(i%5)*.06);pp[j]+=dt*(.35+Math.sin(time*1.3+i)*.45);pp[j+2]+=dt*Math.cos(time*.9+i*1.7)*.3;
        if(pp[j+1]<.04||pp[j]>24)resetPetal(i,true);}
      pg.attributes.position.needsUpdate=true;
      portal.userData.mat.uniforms.t.value=time;},
  };
}
