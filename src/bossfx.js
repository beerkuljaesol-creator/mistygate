// Effects for the Oni boss's skills (src/enemies.js calls these through `bossFx`):
//   circle(x,z,r,dur) / line(x,z,ang,len,w,dur): red-ink ground telegraphs that fill up over
//     `dur` (the time until the hit lands), so the player can read when to get out
//   slam(x,z,e): the leap's impact -> rings of ink spikes racing outward (a second
//     createInkSpikes pool whose damage goes to the PLAYER instead of the combat targets)
//   awaken(e) / skill(e,name): hooks for main.js (title card, camera shake)
import * as THREE from 'three';
import { sfx } from './audio.js';
import { createInkSpikes } from './inkspike.js';

const rnd=(a,b)=>a+Math.random()*(b-a);
// 設定 striped warnings (colour-blind aid): one shared uniform, set by main via setTelegraphPattern
const PAT={value:0};export function setTelegraphPattern(on){PAT.value=on?1:0;}
const FRAG=`uniform float p,a,kind,arc,pat;uniform vec3 col;varying vec2 vUv;
float h(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}
float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){
  float br=.65+.35*n(vUv*vec2(22.,5.));                   // dry-brush texture
  float al;vec3 cc=col;
  if(kind<.5){vec2 q=vUv*2.-1.;float r=length(q);if(r>1.)discard;
    float rim=smoothstep(.86,.93,r)*(1.-smoothstep(.97,1.,r));
    float fill=(1.-smoothstep(p-.04,p,r))*.42;            // fills outward to the rim = the hit
    al=max(rim*.95,fill*br);}
  else if(kind<1.5){float along=1.-vUv.y,side=abs(vUv.x*2.-1.);
    float edge=smoothstep(.78,.9,side)*(1.-smoothstep(.97,1.,side));
    float fill=(1.-smoothstep(p-.03,p,along))*.4*(1.-side*.4);
    al=max(edge*.9,fill*br);}
  else{ // cone (Crescent Cut): a fan of half-angle arc/2 round local -z (uv +v), filling out from the apex;
        // its curved rim is moon-silver and pulses
    vec2 q=vUv*2.-1.;float r=length(q),an=abs(atan(q.x,q.y)),ha=arc*.5;if(r>1.||an>ha)discard;
    float rim=smoothstep(.88,.94,r)*(1.-smoothstep(.98,1.,r));
    float side=smoothstep(ha-.07,ha-.02,an)*smoothstep(.05,.2,r);
    float fill=(1.-smoothstep(p-.04,p,r))*.45;
    al=max(max(rim,side*.7)*(.8+.2*sin(p*40.)),fill*br);
    cc=mix(col,vec3(.79,.76,.9),max(rim,side*.6));}
  if(pat>.5){float s=step(.5,fract((vUv.x+vUv.y)*9.));al*=.4+.6*s;cc=mix(cc,vec3(1.),s*.35);} // diagonal hatching
  gl_FragColor=vec4(cc,al*a);}`;

export function createBossFx({scene,noInk,combat,player,groundH,ok,onSlam,onAwaken,onBolt,onPosts,onIce}){
  const circleGeo=new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2);
  const lineGeo=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2).translate(0,0,.5); // starts at its origin, runs along +z
  const decals=[];
  function decal(kind,col){
    let d=decals.find(o=>!o.on&&o.kind===kind);
    if(!d){
      const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
        uniforms:{p:{value:0},a:{value:1},kind:{value:kind},arc:{value:2},pat:PAT,col:{value:new THREE.Color(.5,.07,.05)}},
        vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:FRAG});
      const m=new THREE.Mesh(kind===1?lineGeo:circleGeo,mat);m.renderOrder=1;scene.add(m);noInk.push(m);
      d={kind,m,mat,on:false};decals.push(d);
    }
    Object.assign(d,{on:true,t:0,fade:-1});d.m.visible=true;if(col)d.mat.uniforms.col.value.setRGB(col[0],col[1],col[2]);else d.mat.uniforms.col.value.setRGB(.5,.07,.05);d.mat.uniforms.a.value=1;d.mat.uniforms.p.value=0;
    return d;
  }
  const handle=d=>({end(){if(d.fade<0)d.fade=0;},
    move(x,z){d.m.position.set(x,groundH(x,z)+.04,z);},
    set(x,z,ang,len){d.m.position.set(x,groundH(x,z)+.04,z);d.m.rotation.y=ang;d.m.scale.z=len;}});
  // col = [r,g,b] (default the Oni's red; the Turtle Warrior's are green)
  function circle(x,z,r,dur,col){const d=decal(0,col);d.dur=dur;d.m.scale.set(r,1,r);d.m.position.set(x,groundH(x,z)+.04,z);return handle(d);}
  function line(x,z,ang,len,w,dur,col){const d=decal(1,col);d.dur=dur;d.m.scale.set(w,1,len);d.m.rotation.y=ang;d.m.position.set(x,groundH(x,z)+.04,z);return handle(d);}
  // cone: apex at (x,z), pointing along ang (the facing: +z rotated by ang), radius r, full angle arc
  function cone(x,z,ang,r,arc,dur,col){const d=decal(2,col);d.dur=dur;d.m.scale.set(r,1,r);d.mat.uniforms.arc.value=arc;
    const aim=(x,z,a)=>{d.m.position.set(x,groundH(x,z)+.04,z);d.m.rotation.y=a+Math.PI;};aim(x,z,ang); // the plane's uv +v is local -z
    return{...handle(d),aim};}

  // Crescent Cut: a silver arc of light sweeping out over the fan, ink splashed along its rim
  const arcs=[];
  function crescent(x,z,ang,r,arc,e){
    sfx.play('swish',{at:{x,z},k:2,pitch:.6});sfx.play('clang',{at:{x,z},pitch:1.3,vol:.4});
    let f=arcs.find(o=>!o.on);
    if(!f){const mat=new THREE.MeshBasicMaterial({color:0xc9c3e6,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
      const m=new THREE.Mesh(new THREE.BufferGeometry(),mat);m.renderOrder=2;scene.add(m);noInk.push(m);f={m,mat,arc:-1};arcs.push(f);}
    f.mat.color.setHex(e&&e.F.arcCol||0xc9c3e6); // the Crystal Beast: ice blue
    if(f.arc!==arc){f.m.geometry.dispose();f.m.geometry=new THREE.RingGeometry(.8,1,40,1,Math.PI/2-arc/2,arc).rotateX(-Math.PI/2);f.arc=arc;}
    // RingGeometry's angle 0 is +x; after rotateX(-π/2) the ring's +y goes to -z, so π/2 = local -z: rotate like the cone
    Object.assign(f,{on:true,t:0,r,dur:.38});f.m.visible=true;f.m.position.set(x,groundH(x,z)+.12,z);f.m.rotation.y=ang+Math.PI;
    for(let i=0;i<7;i++){const a=ang-arc/2+arc*i/6,d=r*rnd(.75,.95);combat.splash(x+Math.sin(a)*d,z+Math.cos(a)*d,rnd(.5,.9),4);}
    onSlam&&onSlam(x,z,e);
  }

  // shockwave spikes that hurt the player (one hit per slam)
  const hurtPlayer={...combat,area(att,x,z,r){
    if(att.hit||!player.alive())return;const P=player.pos;
    if(Math.hypot(P.x-x,P.z-z)<r+.3){att.hit=true;player.hurt(Math.round(rnd(att.dmg[0],att.dmg[1])),new THREE.Vector3(P.x,P.y+1.1,P.z),null,att.src);}}};
  const spikes=createInkSpikes({scene,noInk,groundH,ok,combat:hurtPlayer,size:110});
  // the Turtle Warrior's Jade Tide: jade spikes (own pool, no ink blots) + a green flash ring
  const jadeSpikes=createInkSpikes({scene,noInk,groundH,ok,combat:hurtPlayer,size:130,splash:false,
    colors:{ink:0x0b2a18,wash:0x4fc07e,seam:0x9dffc0}});
  // the Crystal Beast: ice spears (own pool, blue crystal, no ink blots); visual only, the circle itself hurts
  const iceSpikes=createInkSpikes({scene,noInk,groundH,ok,combat:hurtPlayer,size:120,splash:false,
    colors:{ink:0x2f8fe0,wash:0xb8eeff,seam:0xffffff}});
  function ice(x,z,r,e){flash(x,z,r*1.1,.45,0xbfe8ff);
    iceSpikes.ring(x,z,{hit:true},{waves:2,first:r*.35,gap:r*.45,speed:24,h:[1,1.7],r:[.13,.2]});onIce&&onIce(x,z,e);}
  // 影踏み Shadow Step (Kagebōshi): your own footsteps erupt as black ink spikes (the regular ink pool, visual only:
  // the queued strike does the damage)
  function inkStep(x,z,r){spikes.ring(x,z,{hit:true},{waves:2,first:r*.3,gap:r*.4,speed:20,h:[1.1,1.8],r:[.14,.22]});}
  const flashGeo=new THREE.RingGeometry(.82,1,48).rotateX(-Math.PI/2),flashes=[];
  function flash(x,z,r,dur=.55,col=0x6dffa0){
    let f=flashes.find(o=>!o.on);
    if(!f){const mat=new THREE.MeshBasicMaterial({color:0x6dffa0,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
      const m=new THREE.Mesh(flashGeo,mat);m.renderOrder=2;scene.add(m);noInk.push(m);f={m,mat};flashes.push(f);}
    Object.assign(f,{on:true,t:0,r,dur});f.mat.color.setHex(col);f.m.visible=true;f.m.position.set(x,groundH(x,z)+.08,z);
  }
  function jade(x,z,e){
    const K=e.F.skills.jade;flash(x,z,K.r*1.15,.45);flash(x,z,K.r+K.waves*1.7,.9);
    jadeSpikes.ring(x,z,{hit:false,dmg:K.spikeDmg,src:e},{waves:K.waves+(e.p2?1:0),first:K.r+.4,gap:1.5,speed:e.p2?12:10,h:[.9,1.5],r:[.16,.24]});
    onSlam&&onSlam(x,z,e);
  }
  // ---- lightning (Raijin) -------------------------------------------------------------------
  // bolt(x,z,e): a jagged white-gold stroke from the clouds to the ground (core + a wide blue glow
  // tube, flickering out over BOLT.dur), a gold flash ring, a scorch; chain(): the same post to post,
  // sagging to waist height over the lane. onBolt (main.js) shakes the camera and flashes the sky.
  const BOLT={dur:.34,top:26,seg:14,jit:.9},bolts=[];
  const boltGeo=(pts,r)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts,false,'catmullrom',.05),pts.length*3,r,5,false);
  // vertical bolts reuse BAKED shapes (local: ground at the origin), turned at random: the Thunder
  // Seal can call dozens a second and a fresh TubeGeometry each is a GPU upload. chain() builds its own.
  const baked=[];
  for(let k=0;k<6;k++){const pts=[],px=rnd(-3,3),pz=rnd(-3,3);
    for(let i=0;i<=BOLT.seg;i++){const u=i/BOLT.seg,j=i&&i<BOLT.seg;
      pts.push(new THREE.Vector3(px*(1-u)+(j?rnd(-BOLT.jit,BOLT.jit):0),BOLT.top*(1-u),pz*(1-u)+(j?rnd(-BOLT.jit,BOLT.jit):0)));}
    baked.push({core:boltGeo(pts,.07),glow:boltGeo(pts,.34)});}
  function boltOn(pts,at){
    let f=bolts.find(o=>!o.on);
    if(!f){const core=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({color:0xfff6d8,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));
      const glow=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({color:0x7f9cff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));
      core.renderOrder=glow.renderOrder=3;scene.add(core,glow);noInk.push(core,glow);f={core,glow};bolts.push(f);}
    if(f.own){f.core.geometry.dispose();f.glow.geometry.dispose();}
    if(at){const b=baked[Math.floor(Math.random()*baked.length)];f.core.geometry=b.core;f.glow.geometry=b.glow;f.own=false;
      f.core.position.copy(at);f.glow.position.copy(at);f.core.rotation.y=f.glow.rotation.y=rnd(0,6.28);}
    else{f.core.geometry=boltGeo(pts,.07);f.glow.geometry=boltGeo(pts,.34);f.own=true;
      f.core.position.set(0,0,0);f.glow.position.set(0,0,0);f.core.rotation.y=f.glow.rotation.y=0;}
    Object.assign(f,{on:true,t:0});f.core.visible=f.glow.visible=true;}
  function bolt(x,z,e){
    boltOn(null,new THREE.Vector3(x,groundH(x,z),z));flash(x,z,3.2,.4,0xffe27a);combat.splash(x,z,rnd(1,1.4),6);
    onBolt&&onBolt(x,z,e);
  }
  function chain(x0,z0,x1,z1,e){
    const pts=[],n=16,y0=groundH(x0,z0),y1=groundH(x1,z1);
    for(let i=0;i<=n;i++){const u=i/n,s=Math.sin(Math.PI*u),y=(y0+(y1-y0)*u)+5.1*(1-s)+1.0*s;
      pts.push(new THREE.Vector3(x0+(x1-x0)*u+(i%n?rnd(-.35,.35):0),y+(i%n?rnd(-.3,.3):0),z0+(z1-z0)*u+(i%n?rnd(-.35,.35):0)));}
    boltOn(pts);for(let i=1;i<6;i++){const u=i/6;combat.splash(x0+(x1-x0)*u,z0+(z1-z0)*u,rnd(.6,.9),4);}
    flash((x0+x1)/2,(z0+z1)/2,2.2,.35,0xffe27a);onBolt&&onBolt((x0+x1)/2,(z0+z1)/2,e);
  }
  function slam(x,z,e){
    const L=e.F.skills.leap;
    spikes.ring(x,z,{hit:false,dmg:L.spikeDmg,src:e},{waves:e.p2?4:3,first:1.6,gap:1.55,speed:e.p2?11:9});
    if(e.F0&&e.F0.body==='raijin')bolt(x,z,e); // Raijin comes down from the clouds on a bolt
    onSlam&&onSlam(x,z,e);
  }
  return{circle,line,cone,crescent,slam,jade,bolt,chain,ice,inkStep,posts(pair,k){onPosts&&onPosts(pair,k);},
    awaken(e){onAwaken&&onAwaken(e);},flash,
    update(dt){
      for(const d of decals){if(!d.on)continue;d.t+=dt;
        d.mat.uniforms.p.value=Math.min(1,d.t/Math.max(.05,d.dur));
        if(d.fade>=0){d.fade+=dt;d.mat.uniforms.a.value=Math.max(0,1-d.fade/.25);if(d.fade>.25){d.on=false;d.m.visible=false;}}}
      spikes.update(dt);jadeSpikes.update(dt);iceSpikes.update(dt);
      for(const f of bolts){if(!f.on)continue;f.t+=dt;const u=f.t/BOLT.dur,fl=u<.5?(Math.random()<.35?.35:1):1-u; // a flicker, then out
        f.core.material.opacity=Math.max(0,fl);f.glow.material.opacity=Math.max(0,fl)*.35;if(u>=1){f.on=false;f.core.visible=f.glow.visible=false;}}
      for(const f of flashes){if(!f.on)continue;f.t+=dt;const u=Math.min(1,f.t/f.dur);
        f.m.scale.setScalar(.2+f.r*(1-(1-u)*(1-u)));f.mat.opacity=(1-u)*.85;if(u>=1){f.on=false;f.m.visible=false;}}
      for(const f of arcs){if(!f.on)continue;f.t+=dt;const u=Math.min(1,f.t/f.dur);
        f.m.scale.setScalar(.3+f.r*(1-(1-u)*(1-u)));f.mat.opacity=(1-u*u)*.95;if(u>=1){f.on=false;f.m.visible=false;}}},
    reset(){for(const d of decals){d.on=false;d.m.visible=false;}spikes.reset();jadeSpikes.reset();iceSpikes.reset();for(const f of flashes){f.on=false;f.m.visible=false;}for(const f of arcs){f.on=false;f.m.visible=false;}for(const f of bolts){f.on=false;f.core.visible=f.glow.visible=false;}onPosts&&onPosts(null,0);},
  };
}
