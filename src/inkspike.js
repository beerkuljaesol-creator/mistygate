// Ink Spike (skill 2): when the leaping smash lands, jagged spikes of ink erupt from the
// ground: a ring round the impact, then three lanes racing outward in a forward fan. Each
// spike shoots up (overshoot), holds, then crumbles away tip-first along a noisy edge and
// sinks. Every spike damages what stands at its base when it breaks the surface (one
// shared attack, so a target is hit once per burst).
import * as THREE from 'three';

const rnd=(a,b)=>a+Math.random()*(b-a);

// Jagged, slightly bent cone: radius 1 at the base, height 1, a flared skirt, noisy rings.
function spikeGeometry(seed){
  let s=seed;const r=()=>(s=(s*16807)%2147483647)/2147483647;
  const SEG=7,RINGS=9,pos=[],uv=[],idx=[];
  const bend=(r()-.5)*.35,bendZ=(r()-.5)*.35;
  for(let j=0;j<=RINGS;j++){
    const y=j/RINGS,rad=j===RINGS?0:Math.pow(1-y,1.15)*(1+.45*Math.max(0,.25-y)*4)*(.8+.4*r());
    for(let i=0;i<=SEG;i++){
      const a=(i%SEG)/SEG*Math.PI*2+(j%2)*.25,rr=rad*(i===SEG?1:1)*(.85+.3*r());
      pos.push(Math.cos(a)*rr+bend*y*y,y,Math.sin(a)*rr+bendZ*y*y);uv.push(i/SEG,y);
    }
  }
  // keep the seam closed: last column copies the first
  for(let j=0;j<=RINGS;j++){const a=j*(SEG+1)*3,b=a+SEG*3;pos[b]=pos[a];pos[b+1]=pos[a+1];pos[b+2]=pos[a+2];}
  for(let j=0;j<RINGS;j++)for(let i=0;i<SEG;i++){const a=j*(SEG+1)+i,b=a+SEG+1;idx.push(a,b,a+1,a+1,b,b+1);}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();return g;
}

const VERT=`varying vec2 vUv;varying vec3 vN,vP,vV;
void main(){vUv=uv;vP=position;vec4 wp=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);
  vV=normalize(cameraPosition-wp.xyz);gl_Position=projectionMatrix*viewMatrix*wp;}`;
const FRAG=`uniform float uDis,uSeed;uniform vec3 uSun,uInk,uWash,uSeam;varying vec2 vUv;varying vec3 vN,vP,vV;
float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){
  vec3 q=vP*vec3(5.,2.2,5.)+uSeed;
  float n=n3(q)*.6+n3(q*2.9)*.4;
  float dis=uDis*1.3-(1.-vUv.y)*.3;           // crumbles from the tip down
  if(n<dis)discard;
  float edge=smoothstep(dis,dis+.07,n);
  float st=n3(vec3(vUv.x*38.+uSeed,vUv.y*2.5,uSeed*.7));   // dry-brush streaks up the spike
  vec3 N=normalize(vN);float lit=max(dot(N,uSun),0.),fr=1.-abs(dot(N,normalize(vV)));
  vec3 ink=uInk,wash=uWash;
  vec3 c=mix(ink,wash,(.5*lit+.4*st*(1.-vUv.y))*(1.-fr*fr));
  c=mix(c,ink,smoothstep(.5,1.,vUv.y)*.75);    // wet, saturated tip
  c=mix(uSeam,c,edge);                         // a red seam where it breaks apart (green for jade)
  gl_FragColor=vec4(c,1.);
}`;

// colors: {ink,wash,seam} (THREE.Color hex) for the Turtle Warrior's jade spikes; splash:false = no ink blots
export function createInkSpikes({scene,noInk,groundH,ok,combat,onErupt,size=48,colors=null,splash=true}){
  const pal=colors?{ink:new THREE.Color(colors.ink),wash:new THREE.Color(colors.wash),seam:new THREE.Color(colors.seam)}
    :{ink:new THREE.Color(.03,.026,.024),wash:new THREE.Color(.27,.24,.21),seam:new THREE.Color(.42,.07,.05)};
  const geos=[11,23,37,51,73].map(spikeGeometry);
  const group=new THREE.Group();scene.add(group);noInk.push(group);
  const sun=new THREE.Vector3(.55,.7,-.45).normalize();
  const pool=[];
  for(let i=0;i<size;i++){
    const mat=new THREE.ShaderMaterial({uniforms:{uDis:{value:0},uSeed:{value:Math.random()*50},uSun:{value:sun},uInk:{value:pal.ink},uWash:{value:pal.wash},uSeam:{value:pal.seam}},vertexShader:VERT,fragmentShader:FRAG});
    const m=new THREE.Mesh(geos[i%geos.length],mat);m.visible=false;m.castShadow=true;group.add(m);
    pool.push({m,mat,on:false});
  }
  const _up=new THREE.Vector3(0,1,0),_ax=new THREE.Vector3(),_q=new THREE.Quaternion(),_q2=new THREE.Quaternion();
  let att=null;
  function spawn(x,z,h,r,delay,outX,outZ,tilt){
    if(!ok(x,z))return false;
    const s=pool.find(p=>!p.on);if(!s)return false;
    Object.assign(s,{on:true,x,z,h,r,t:-delay,hold:rnd(.5,.75),erupted:false,att});
    _ax.set(outZ,0,-outX).normalize(); // horizontal axis: +tilt leans the tip outward
    s.m.quaternion.setFromAxisAngle(_ax,tilt).multiply(_q2.setFromAxisAngle(_up,rnd(0,6.28)));
    s.m.position.set(x,groundH(x,z)-.06,z);s.m.scale.set(r,.001,r);s.m.visible=false;s.mat.uniforms.uDis.value=0;
    return true;
  }
  // Burst at the impact point (x,z) aimed along (fx,fz). attack = combat.attack(...) shared.
  function burst(x,z,fx,fz,attack,{lanes=[-.38,0,.38],tall=1}={}){
    att=attack;const fl=Math.hypot(fx,fz)||1;fx/=fl;fz/=fl;
    if(splash)combat.splash(x,z,2.6,7);
    // ring round the impact
    for(let i=0;i<7;i++){const a=i/7*6.28+rnd(-.3,.3),d=rnd(.75,1.05),ox=Math.sin(a),oz=Math.cos(a);
      spawn(x+ox*d,z+oz*d,rnd(.95,1.45),rnd(.16,.23),rnd(0,.05),ox,oz,rnd(.3,.5));}
    // three lanes fanning forward, racing outward at ~14 m/s, tallest in the middle of the run
    for(const la of lanes){
      const c=Math.cos(la),s=Math.sin(la),dx=fx*c-fz*s,dz=fx*s+fz*c,px=-dz,pz=dx;
      for(let i=0;i<7;i++){
        const d=1.5+i*.72,j=rnd(-.15,.15),k=Math.sin(Math.PI*(i+1)/8);
        const sx=x+dx*d+px*j,sz=z+dz*d+pz*j;
        if(!spawn(sx,sz,(1.3+1.9*k)*(la?0.85:1)*tall,.22+.22*k,.06+d/14,dx,dz,rnd(.18,.34)))break; // lane stops at an edge
      }
    }
  }
  // Shockwave: concentric rings of spikes racing outward from (x,z) at `speed` m/s (used by
  // the Oni boss's leap smash). Every ring shares `attack`.
  function ring(x,z,attack,{waves=3,first=1.5,gap=1.6,speed=9,h=[.8,1.25],r=[.17,.24]}={}){
    att=attack;if(splash)combat.splash(x,z,3,7);
    for(let w=0;w<waves;w++){const R=first+w*gap,n=Math.round(R*6.28/.95),off=rnd(0,6.28);
      for(let i=0;i<n;i++){const a=off+i/n*6.28+rnd(-.08,.08),ox=Math.sin(a),oz=Math.cos(a),d=R+rnd(-.15,.15);
        spawn(x+ox*d,z+oz*d,rnd(h[0],h[1])*(1-w*.12),rnd(r[0],r[1]),d/speed,ox,oz,rnd(.25,.45));}}
  }
  const _p=new THREE.Vector3();
  function update(dt){
    for(const s of pool){if(!s.on)continue;
      s.t+=dt;const t=s.t;if(t<0)continue;
      s.m.visible=true;
      if(!s.erupted){s.erupted=true;
        if(s.att)combat.area(s.att,s.x,s.z,s.r*1.4+.35);
        if(splash){_p.set(s.x,groundH(s.x,s.z)+.1,s.z);combat.splatter(_p,_up,4,.7);combat.splash(s.x,s.z,s.r*4.5,4.5);}
        onErupt&&onErupt(s);
      }
      const rise=.1;
      if(t<rise){const u=t/rise,b=1+2.2*(u-1)**3+1.2*(u-1)**2;s.m.scale.set(s.r*(.6+.4*u),s.h*Math.max(.001,b),s.r*(.6+.4*u));}
      else if(t<rise+s.hold){const w=Math.sin((t-rise)*40)*Math.exp(-(t-rise)*12)*.04;s.m.scale.set(s.r,s.h*(1+w),s.r);}
      else{const k=(t-rise-s.hold)/.45;s.mat.uniforms.uDis.value=k;s.m.position.y=groundH(s.x,s.z)-.06-.3*k*k;
        if(k>=1){s.on=false;s.m.visible=false;}}
    }
  }
  function reset(){for(const s of pool){s.on=false;s.m.visible=false;}}
  return{burst,ring,update,reset};
}
