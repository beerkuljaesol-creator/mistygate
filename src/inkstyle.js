// Sumi-e ink style: procedural textures + a material patch + a paper overlay.
//
// inkTexture (RGB, tileable, generated once on a canvas):
//   R = stone wash: blotchy multi-octave value noise, dry speckles, hairline cracks
//   G = ink drips hanging from a lip: ragged solid band at the top (v=0) bleeding into
//       vertical runs that thin and fade downward
//   B = loose vertical streaks (no top band), for faces with no known lip above them
// inkify(material, opts) patches a Lambert/Phong material: triplanar wash in world space,
// drips on steep faces hanging below the ledge heights in LIPS, and a grade that drains the
// colour (but keeps reds, like the torii in a sumi-e painting).
// paperPass() returns a fullscreen quad multiplied over the frame: paper fibres + grain
// and an ink-wash vignette.
import * as THREE from 'three';

let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const R=(a,b)=>a+rnd()*(b-a);

// Tileable value noise (lattice wraps every `cells`), smoothstep-interpolated.
function noise(N,cells){
  const g=new Float32Array(cells*cells);for(let i=0;i<g.length;i++)g[i]=rnd();
  const out=new Float32Array(N*N),s=t=>t*t*(3-2*t);
  for(let y=0;y<N;y++){const fy=y/N*cells,iy=Math.floor(fy),ty=s(fy-iy),y0=iy%cells,y1=(iy+1)%cells;
    for(let x=0;x<N;x++){const fx=x/N*cells,ix=Math.floor(fx),tx=s(fx-ix),x0=ix%cells,x1=(ix+1)%cells;
      const a=g[y0*cells+x0]+(g[y0*cells+x1]-g[y0*cells+x0])*tx,b=g[y1*cells+x0]+(g[y1*cells+x1]-g[y1*cells+x0])*tx;
      out[y*N+x]=a+(b-a)*ty;}}
  return out;
}
function canvas(N){const c=document.createElement('canvas');c.width=c.height=N;return [c,c.getContext('2d')];}
// draw fn at the 9 wrapped offsets so marks crossing an edge continue on the other side
function wrap(N,fn){for(const ox of[-N,0,N])for(const oy of[-N,0,N])fn(ox,oy);}

function washLayer(N){
  const [c,x]=canvas(N);
  const oct=[[4,.42],[8,.26],[16,.16],[32,.1],[96,.06]].map(([k,a])=>[noise(N,k),a]);
  const img=x.createImageData(N,N);
  for(let i=0;i<N*N;i++){
    let n=0;for(const [o,a] of oct)n+=o[i]*a;
    // contrasty blotches: pale paper showing through, darker pooled wash
    let v=.66+(n-.5)*1.35;v=Math.max(.18,Math.min(1,v));
    const p=i*4;img.data[p]=img.data[p+1]=img.data[p+2]=v*255;img.data[p+3]=255;
  }
  x.putImageData(img,0,0);
  // dry-brush speckles: clusters of small dark dots, a few pale flecks
  for(let k=0;k<70;k++){const cx=R(0,N),cy=R(0,N),rad=R(8,40),n=Math.floor(R(15,70));
    for(let i=0;i<n;i++){const a=R(0,6.28),d=rad*Math.sqrt(rnd()),px=cx+Math.cos(a)*d,py=cy+Math.sin(a)*d,s=R(.3,1.2);
      x.fillStyle=`rgba(20,18,16,${R(.25,.75)})`;wrap(N,(ox,oy)=>{x.beginPath();x.arc(px+ox,py+oy,s,0,6.28);x.fill();});}}
  for(let i=0;i<900;i++){const px=R(0,N),py=R(0,N);x.fillStyle=`rgba(${rnd()<.75?'15,13,12':'255,252,245'},${R(.15,.5)})`;x.fillRect(px,py,R(.6,1.6),R(.6,1.6));}
  // hairline cracks: jittery branching walks
  x.lineCap='round';
  const crack=(px,py,ang,len,w)=>{
    const pts=[[px,py]];for(let s=0;s<len;s+=R(4,10)){ang+=R(-.5,.5);px+=Math.cos(ang)*6;py+=Math.sin(ang)*6;pts.push([px,py]);
      if(rnd()<.05&&w>.6)crack(px,py,ang+R(-1.2,1.2),len*.4,w*.7);}
    x.strokeStyle=`rgba(18,15,13,${R(.55,.9)})`;x.lineWidth=w;
    wrap(N,(ox,oy)=>{x.beginPath();pts.forEach(([a,b],i)=>i?x.lineTo(a+ox,b+oy):x.moveTo(a+ox,b+oy));x.stroke();});
  };
  for(let i=0;i<9;i++)crack(R(0,N),R(0,N),R(0,6.28),R(60,220),R(.8,1.6));
  return x.getImageData(0,0,N,N).data;
}

function dripLayer(N,band){
  const [c,x]=canvas(N);x.fillStyle='#000';x.fillRect(0,0,N,N);
  // a run: wobbling column that narrows and fades as it goes down, ending in a small bead
  const run=(px,top,len,w,a)=>{
    for(let y=0;y<len;y+=2){const t=y/len,ww=w*(1-t*.75)*(1+.25*Math.sin(y*.11+px)),xx=px+Math.sin(y*.045+px*.3)*w*.35;
      x.fillStyle=`rgba(255,255,255,${a*(1-t)**1.4})`;wrap(N,(ox)=>x.fillRect(xx-ww/2+ox,top+y,ww,2));}
    if(len<N*.9){x.fillStyle=`rgba(255,255,255,${a*.35})`;wrap(N,(ox)=>{x.beginPath();x.arc(px+ox,top+len,w*.3,0,6.28);x.fill();});}
  };
  if(band){
    // ragged lip band, then many runs bleeding out of it
    for(let px=0;px<N;px+=2){const h=N*(.035+.03*Math.sin(px*.05)+.02*rnd());x.fillStyle='#fff';x.fillRect(px,0,2,h);}
    for(let i=0;i<46;i++)run(R(0,N),0,R(.15,1)*N,rnd()<.25?R(10,26):R(2,9),R(.5,1));
    for(let i=0;i<60;i++)run(R(0,N),0,R(.04,.2)*N,R(2,6),R(.4,.9)); // short dribbles
  }else{
    for(let i=0;i<34;i++){const top=R(0,N),len=R(.2,.8)*N,px=R(0,N),w=R(2,12),a=R(.25,.7);
      run(px,top,Math.min(len,N-top),w,a);if(top+len>N)run(px,0,top+len-N,w*.8,a*.6);}
  }
  // soften (wet ink bleeds a bit)
  x.filter='blur(1.2px)';x.drawImage(c,0,0);x.filter='none';
  return x.getImageData(0,0,N,N).data;
}

export function makeInkTexture(N=512){
  const w=washLayer(N),g=dripLayer(N,true),b=dripLayer(N,false);
  const [c,x]=canvas(N),img=x.createImageData(N,N);
  for(let i=0;i<N*N*4;i+=4){img.data[i]=w[i];img.data[i+1]=g[i];img.data[i+2]=b[i];img.data[i+3]=255;}
  x.putImageData(img,0,0);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;
  return t;
}

// Ledge heights (world y) that drips hang from: plateau top 0, island top 8.
export const LIPS=[[0,7],[8,6.5]]; // [height, drip length m]

// shared switch for every patched material (P key)
export const inkUniforms={uInkOn:{value:1}};

// opts: wash 0..1 (stone texture strength), drip 0..1, scale (texture tiles per metre),
// sat (0 = keep colour, 1 = fully grey; reds are spared).
export function inkify(mat,tex,{wash=1,drip=1,scale=1/6,sat=.75}={}){
  const u={tInk:{value:tex},uInk:{value:new THREE.Vector4(wash,drip,scale,sat)},uInkOn:inkUniforms.uInkOn};
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,u);
    s.vertexShader='varying vec3 vInkP,vInkN;\n'+s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvInkP=(modelMatrix*vec4(transformed,1.)).xyz;vInkN=normalize(mat3(modelMatrix)*objectNormal);');
    s.fragmentShader=`uniform sampler2D tInk;uniform vec4 uInk;uniform float uInkOn;varying vec3 vInkP,vInkN;
float inkLip(float L,float len,float hu){float v=(L-vInkP.y)/len;return v>0.&&v<1.?texture2D(tInk,vec2(hu,v*.98+.01)).g*(1.-v*.3):0.;}
`+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
if(uInkOn>.5){
  vec3 n=normalize(vInkN),a=pow(abs(n),vec3(4.));a/=a.x+a.y+a.z;float S=uInk.z;
  float wash=texture2D(tInk,vInkP.zy*S).r*a.x+texture2D(tInk,vInkP.xz*S).r*a.y+texture2D(tInk,vInkP.xy*S).r*a.z;
  float side=1.-smoothstep(.35,.8,abs(n.y));
  float hu=(abs(n.x)>abs(n.z)?vInkP.z:vInkP.x)*S;
  float dr=texture2D(tInk,vec2(hu,vInkP.y*S*.45)).b*.65;
  ${LIPS.map(([h,l])=>`dr=max(dr,inkLip(${h.toFixed(2)},${l.toFixed(2)},hu*.8));`).join('')}
  dr*=side*uInk.y;
  vec3 c=diffuseColor.rgb;float L=dot(c,vec3(.3,.59,.11));
  float red=smoothstep(.06,.25,c.r-max(c.g,c.b));
  c=mix(c,vec3(L)*vec3(1.02,1.,.96),uInk.w*(1.-red*.85));
  c*=mix(1.,.42+.78*wash,uInk.x);
  c*=1.-.9*min(dr,1.);
  diffuseColor.rgb=c;
}`);
  };
  mat.needsUpdate=true;
  return mat;
}

// Grade only (drain colour, keep reds) for skinned/textured things like the player.
export function inkGrade(mat,sat=.55){
  if(mat.userData.inkGraded)return; // once: a material shared by two meshes would declare its uniforms twice (no shader)
  mat.userData.inkGraded=true;
  const u={uInkSat:{value:sat},uInkOn:inkUniforms.uInkOn};
  // chains a shader the material already has (wanderer.js skin/eyes/hands) and grades AFTER
  // it (at alphamap_fragment, past map/color), with its own program cache key
  const proto=THREE.Material.prototype;
  const prev=mat.onBeforeCompile!==proto.onBeforeCompile?mat.onBeforeCompile:null;
  const pk=mat.customProgramCacheKey!==proto.customProgramCacheKey?mat.customProgramCacheKey.bind(mat):null;
  mat.onBeforeCompile=s=>{if(prev)prev(s);
    Object.assign(s.uniforms,u);
    s.fragmentShader='uniform float uInkSat,uInkOn;\n'+s.fragmentShader.replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
if(uInkOn>.5){vec3 c=diffuseColor.rgb;float L=dot(c,vec3(.3,.59,.11));float red=smoothstep(.06,.25,c.r-max(c.g,c.b));
  diffuseColor.rgb=mix(c,vec3(L),uInkSat*(1.-red*.8));}`);
  };
  if(prev)mat.customProgramCacheKey=()=>'ink+'+(pk?pk():prev.toString().length);
  mat.needsUpdate=true;return mat;
}

// Paper: fibres, grain, a few faint water stains; multiplied over the finished frame
// together with an ink-wash vignette.
function paperTexture(N=512){
  const [c,x]=canvas(N);x.fillStyle='#fff';x.fillRect(0,0,N,N);
  const img=x.getImageData(0,0,N,N),nz=noise(N,24),nz2=noise(N,6);
  for(let i=0;i<N*N;i++){const v=255*(1-.05*nz[i]-.05*nz2[i]-.05*rnd());const p=i*4;img.data[p]=img.data[p+1]=img.data[p+2]=v;}
  x.putImageData(img,0,0);
  x.lineCap='round';
  for(let i=0;i<500;i++){let px=R(0,N),py=R(0,N),a=R(0,6.28);const pts=[[px,py]];
    for(let s=0;s<R(4,14);s++){a+=R(-.4,.4);px+=Math.cos(a)*3;py+=Math.sin(a)*3;pts.push([px,py]);}
    x.strokeStyle=`rgba(90,75,55,${R(.05,.14)})`;x.lineWidth=R(.4,1);
    wrap(N,(ox,oy)=>{x.beginPath();pts.forEach(([u,v],k)=>k?x.lineTo(u+ox,v+oy):x.moveTo(u+ox,v+oy));x.stroke();});}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}
export function paperPass(){
  const mat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,transparent:true,
    blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.ZeroFactor,blendDst:THREE.SrcColorFactor,
    uniforms:{tP:{value:paperTexture()},res:{value:new THREE.Vector2(1,1)},tint:{value:new THREE.Color(1,1,1)}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 vUv;uniform sampler2D tP;uniform vec2 res;uniform vec3 tint;
void main(){
  vec3 p=texture2D(tP,gl_FragCoord.xy/512.).rgb*tint; // tint: the night's blue-grey wash
  vec2 q=vUv-.5;q.x*=res.x/res.y;
  float r=length(q*vec2(.85,1.));
  // ragged ink-wash vignette: darker, wobbly at the edges like a brushed frame
  float wob=.03*sin(atan(q.y,q.x)*7.+r*9.)+.02*sin(atan(q.y,q.x)*17.);
  float vg=smoothstep(.42,.95,r+wob);
  gl_FragColor=vec4(p*mix(vec3(1.),vec3(.42,.38,.34),vg*.75),1.);
}`});
  const scene=new THREE.Scene(),cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat));
  return {scene,cam,setSize(w,h){mat.uniforms.res.value.set(w,h);},setTint(hex){mat.uniforms.tint.value.set(hex);}};
}
