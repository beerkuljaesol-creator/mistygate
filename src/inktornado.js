// Ink whirlwind for the Shinobi's Shuriken Tornado: a funnel of dry-brush ink bands spiralling
// round him (wider at the top), each a twisted open strip with its own speed; streaks flow along
// the band, ragged edges, a few red seams like the rest of the game's ink. In noInk (an FX).
// start() fades it in at the player, update(dt,pos,k) follows him (k 0..1 = strength), it
// fades and lifts by itself once k drops.
import * as THREE from 'three';

const VERT=`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const FRAG=`varying vec2 vUv;uniform float uT,uA,uSeed;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){
  // streaks: fine across the band (v), long along it (u), flowing with the spin
  float s=n(vec2(vUv.y*18.+uSeed*7.,vUv.x*2.5-uT*2.2))*.65+n(vec2(vUv.y*46.,vUv.x*6.-uT*3.))*.35;
  float dry=smoothstep(.42,.62,s);
  // the brush head leads at u=1, the stroke thins and breaks up toward its tail
  float tail=smoothstep(0.,.55,vUv.x)*smoothstep(1.,.9,vUv.x);
  float edge=smoothstep(0.,.18+.1*n(vec2(vUv.x*9.,uSeed)),vUv.y)*smoothstep(1.,.75-.1*n(vec2(vUv.x*7.,uSeed+3.)),vUv.y);
  float a=dry*tail*edge*uA;
  if(a<.03)discard;
  float red=smoothstep(.86,.9,n(vec2(vUv.y*9.+uSeed*13.,vUv.x*3.)));
  vec3 ink=mix(vec3(.06,.05,.05),vec3(.55,.08,.06),red*.8);
  gl_FragColor=vec4(ink,a*.6); // see-through: the twirl inside must stay readable
}`;

// one band: u along the spiral (arc of `arc` turns), v up the funnel
function bandGeo(arc,twist,r0,r1,h,segU=48,segV=6){
  const pos=[],uv=[],idx=[];
  for(let j=0;j<=segV;j++){const v=j/segV,r=r0+(r1-r0)*v,y=v*h;
    for(let i=0;i<=segU;i++){const u=i/segU,a=(u*arc+v*twist)*Math.PI*2;
      pos.push(Math.sin(a)*r,y,Math.cos(a)*r);uv.push(u,v);}}
  for(let j=0;j<segV;j++)for(let i=0;i<segU;i++){const a=j*(segU+1)+i,b=a+1,c=a+segU+1,d=c+1;idx.push(a,c,b,b,c,d);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);return g;
}

export function createInkTornado({scene,noInk}){
  const root=new THREE.Group();root.visible=false;scene.add(root);noInk&&noInk.push(root);
  // [arc turns, twist, r bottom, r top, height, y0, speed (turns/s)]
  const B=[[.55,.18,.55,1.15,2.1,.05,2.6],[.45,.22,.7,1.35,1.8,.25,-2.1],[.6,.12,.45,.95,1.6,0,3.2],
    [.4,.28,.8,1.5,1.5,.5,2.2],[.5,.15,.6,1.05,1.2,.9,-2.8],[.35,.2,1.0,1.7,1.0,1.1,1.8]];
  const bands=B.map((b,i)=>{
    const mat=new THREE.ShaderMaterial({vertexShader:VERT,fragmentShader:FRAG,transparent:true,depthWrite:false,side:THREE.DoubleSide,
      uniforms:{uT:{value:0},uA:{value:0},uSeed:{value:i*1.37+.4}}});
    const m=new THREE.Mesh(bandGeo(b[0],b[1],b[2]*1.35,b[3]*1.3,b[4]),mat); // wide enough for the twirl's swinging legsm.position.y=b[5];m.rotation.y=Math.random()*7;m.frustumCulled=false;
    root.add(m);return{m,mat,sp:b[6]};});
  let k=0,t=0,on=false,lift=0;
  function start(pos){root.visible=true;root.position.copy(pos);k=0;t=0;lift=0;on=true;}
  function update(dt,pos,strength){
    if(!root.visible)return;t+=dt;
    if(on&&pos)root.position.set(pos.x,pos.y,pos.z);
    if(on)k+=(strength-k)*Math.min(1,dt*10);
    else{k-=dt*2.2;lift+=dt*1.6;}                   // released: fades while it lifts and widens
    if(on&&strength<=0&&t>.2)on=false;
    if(k<=0&&!on){root.visible=false;return;}
    root.position.y=(pos?pos.y:root.position.y)+lift*.6;root.scale.set(1+lift*.5,1+lift*.25,1+lift*.5);
    for(const b of bands){b.m.rotation.y+=b.sp*Math.PI*2*dt;b.mat.uniforms.uT.value=t;b.mat.uniforms.uA.value=Math.max(0,k);}
  }
  function reset(){root.visible=false;on=false;k=0;}
  return{start,update,reset};
}
