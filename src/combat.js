// Combat: hit targets (straw training dummies, enemies from enemies.js), katana hit
// detection, damage numbers, HP bars and the sumi-ink effects (brush-stroke ribbon, ink
// splatter, ground splashes). createCombat() gets what it needs from main.js; every effect
// goes under one group that is listed in noInk (no outline pass for effects).
import * as THREE from 'three';

const INK=0x0e0b0a;
const rnd=(a,b)=>a+Math.random()*(b-a);

// --- textures ---------------------------------------------------------------------------
// Brush texture for the ink stroke. R: dry-brush streaks running along u (the stroke
// length), dense in the middle of v (across the stroke), broken up near the edges.
// G: soft blotchy noise used to dissolve the stroke as it dries.
function brushTexture(){
  const W=256,H=64,c=document.createElement('canvas');c.width=W;c.height=H;
  const g=c.getContext('2d'),im=g.createImageData(W,H),d=im.data;
  const GX=16,GY=4,grid=[];for(let i=0;i<GX*(GY+1);i++)grid.push(Math.random());
  const noise=(x,y)=>{ // bilinear value noise, wraps in x
    const fx=x*GX,fy=y*GY,ix=Math.floor(fx),iy=Math.min(GY-1,Math.floor(fy)),tx=fx-ix,ty=fy-iy;
    const G=(i,j)=>grid[(j*GX)+((i%GX)+GX)%GX];
    const s=t=>t*t*(3-2*t),a=G(ix,iy)+(G(ix+1,iy)-G(ix,iy))*s(tx),b=G(ix,iy+1)+(G(ix+1,iy+1)-G(ix,iy+1))*s(tx);
    return a+(b-a)*s(ty);
  };
  for(let y=0;y<H;y++){
    const v=y/(H-1),core=Math.sin(Math.PI*Math.min(1,Math.max(0,(v-.03)/.94)));
    const pOff=.003+.08*(1-core)**2,pOn=.01+.25*core,dark=.55+.45*Math.random();
    let on=Math.random()<core;
    for(let x=0;x<W;x++){
      if(on&&Math.random()<pOff)on=false;else if(!on&&Math.random()<pOn)on=true;
      const i=(y*W+x)*4;d[i]=on?255*dark:0;d[i+1]=255*(.65*noise(x/W,v)+.35*noise(x/W*3%1,v));d[i+3]=255;
    }
  }
  g.putImageData(im,0,0);
  const t=new THREE.CanvasTexture(c);t.wrapS=THREE.RepeatWrapping;t.wrapT=THREE.ClampToEdgeWrapping;return t;
}
// Ink blot (white on transparent; tinted by the material colour): a body, satellite drops
// and a few streaks flung outwards.
function blotTexture(seedDrops){
  const S=128,c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d');
  g.fillStyle='#fff';g.translate(S/2,S/2);
  const R=S*.2;g.beginPath();
  for(let i=0;i<=24;i++){const a=i/24*Math.PI*2,r=R*(.8+.35*Math.random());i?g.lineTo(Math.cos(a)*r,Math.sin(a)*r):g.moveTo(Math.cos(a)*r,Math.sin(a)*r);}
  g.fill();
  for(let i=0;i<seedDrops;i++){
    const a=Math.random()*Math.PI*2,r=R*rnd(1,2.3),s=rnd(2,7);
    g.beginPath();g.arc(Math.cos(a)*r,Math.sin(a)*r,s,0,7);g.fill();
    if(Math.random()<.5){g.save();g.rotate(a);g.beginPath();g.ellipse(R*1.05,0,R*rnd(.4,.8),rnd(1.5,3.5),0,0,7);g.fill();g.restore();}
  }
  return new THREE.CanvasTexture(c);
}

// --- dummies ----------------------------------------------------------------------------
const mat=(c)=>new THREE.MeshLambertMaterial({color:c,flatShading:true});
const M={wood:mat(0x4a3424),straw:mat(0xc9b27a),cut:mat(0xa08a58),rope:mat(0x5f4226)};
function makeDummyMesh(){
  const g=new THREE.Group(),add=(geo,m,y,rx=0,ry=0)=>{const o=new THREE.Mesh(geo,m);o.position.y=y;o.rotation.set(rx,ry,0);o.castShadow=o.receiveShadow=true;g.add(o);return o;};
  add(new THREE.BoxGeometry(.9,.08,.14),M.wood,.04);add(new THREE.BoxGeometry(.9,.08,.14),M.wood,.04,0,Math.PI/2);
  add(new THREE.CylinderGeometry(.05,.06,.55,7),M.wood,.34);
  add(new THREE.CylinderGeometry(.16,.165,1.05,11),M.straw,1.05);
  add(new THREE.CylinderGeometry(.15,.16,.04,11),M.cut,1.595);
  for(const y of[.72,1.04,1.36])add(new THREE.CylinderGeometry(.172,.172,.045,11),M.rope,y);
  return g;
}

export function createCombat({scene,noInk,cam,groundH,solids,onHit,onKill}){
  let mul=1; // player damage multiplier (ink scrolls: setMul)
  const root=new THREE.Group();scene.add(root);noInk.push(root);
  const brush=brushTexture(),blots=[blotTexture(9),blotTexture(14),blotTexture(5)];

  // --- ink brush stroke: ribbon between two blade points, sampled every frame -------------
  // Each sample keeps a birth coordinate k so the brush texture sticks to the stroke instead
  // of sliding; as it ages the stroke dries out (noise dissolve) from the tail forward.
  function makeStroke(n,life){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*6),3));
    geo.setAttribute('w',new THREE.BufferAttribute(new Float32Array(n*6),3));
    const idx=[];for(let i=0;i<n-1;i++){const k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}geo.setIndex(idx);
    const mesh=new THREE.Mesh(geo,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
      uniforms:{map:{value:brush},col:{value:new THREE.Color(INK)}},
      vertexShader:'attribute vec3 w;varying vec3 vw;void main(){vw=w;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`uniform sampler2D map;uniform vec3 col;varying vec3 vw;
void main(){
  vec4 tx=texture2D(map,vec2(vw.y,vw.z));
  float dry=1.-vw.x;                                  // 0 fresh -> 1 gone
  float a=tx.r*smoothstep(dry-.12,dry+.12,tx.g*.85+.15*tx.r);
  a*=smoothstep(0.,.06,vw.z)*smoothstep(1.,.9,vw.z);  // soft brush edges
  if(a<.03)discard;
  gl_FragColor=vec4(col,min(1.,a*1.15));
}`}));
    mesh.frustumCulled=false;mesh.visible=false;root.add(mesh);
    const pts=[];let k=0;const _b=new THREE.Vector3(),_t=new THREE.Vector3();
    return{
      add(obj,yb,yt){obj.updateWorldMatrix(true,false);
        pts.unshift({b:obj.localToWorld(_b.set(0,yb,0)).clone(),t:obj.localToWorld(_t.set(0,yt,0)).clone(),age:0,k:k+=.035});
        if(pts.length>n)pts.pop();},
      update(dt){
        for(const p of pts)p.age+=dt;
        while(pts.length&&pts[pts.length-1].age>life)pts.pop();
        mesh.visible=pts.length>1;if(!mesh.visible)return;
        const P=geo.attributes.position.array,W=geo.attributes.w.array;
        for(let i=0;i<n;i++){
          const p=pts[Math.min(i,pts.length-1)],f=i<pts.length?Math.max(0,1-p.age/life):0;
          P.set([p.b.x,p.b.y,p.b.z,p.t.x,p.t.y,p.t.z],i*6);W.set([f,p.k,0,f,p.k,1],i*6);
        }
        geo.attributes.position.needsUpdate=geo.attributes.w.needsUpdate=true;
      },
    };
  }

  // --- splatter drops + ground splashes ---------------------------------------------------
  const drops=[];for(let i=0;i<90;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:blots[i%3],color:INK,transparent:true,depthWrite:false}));s.visible=false;root.add(s);drops.push({s,v:new THREE.Vector3(),age:0,life:0});}
  const decals=[];for(let i=0;i<24;i++){
    const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:blots[i%3],color:INK,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
    m.rotation.x=-Math.PI/2;m.visible=false;m.renderOrder=-1;root.add(m);decals.push({m,age:0,life:0});}
  let di=0,ci=0;
  function splash(x,z,size,life=6){
    const d=decals[ci++%decals.length];d.age=0;d.life=life;d.m.visible=true;
    d.m.position.set(x,groundH(x,z)+.015,z);d.m.rotation.z=Math.random()*7;d.m.scale.setScalar(size);
  }
  function splatter(p,dir,count,power){
    for(let i=0;i<count;i++){
      const d=drops[di++%drops.length];d.age=0;d.life=rnd(.45,.85);d.s.visible=true;d.s.position.copy(p);
      d.v.set(rnd(-1,1),rnd(-.3,1),rnd(-1,1)).multiplyScalar(1.6*power).addScaledVector(dir,rnd(1.2,3.8)*power);d.v.y+=rnd(.6,2.4);
      d.s.scale.setScalar(rnd(.05,.17)*power);d.s.material.rotation=Math.random()*7;d.s.material.opacity=1;
    }
  }
  function updateFx(dt){
    for(const d of drops){if(!d.s.visible)continue;
      d.age+=dt;d.v.y-=9.8*dt;d.s.position.addScaledVector(d.v,dt);
      const p=d.s.position,gy=groundH(p.x,p.z);
      if(p.y<gy){d.s.visible=false;if(Math.random()<.35)splash(p.x,p.z,d.s.scale.x*rnd(1.5,3),3);continue;}
      if(d.age>d.life){d.s.visible=false;continue;}
      d.s.material.opacity=1-(d.age/d.life)**3;
    }
    for(const d of decals){if(!d.m.visible)continue;d.age+=dt;
      if(d.age>d.life){d.m.visible=false;continue;}
      d.m.material.opacity=.85*Math.min(1,d.age/.08)*Math.min(1,(d.life-d.age)/1.5);}
  }

  // --- overlay: damage numbers and HP bars ------------------------------------------------
  const ov=document.createElement('div');ov.id='combat';document.body.appendChild(ov);
  const nums=[],_p=new THREE.Vector3(),_n=new THREE.Vector3();
  const toScreen=(v)=>{_p.copy(v).project(cam);return _p.z<1&&Math.abs(_p.x)<1.2&&Math.abs(_p.y)<1.2?[(_p.x+1)/2*innerWidth,(1-_p.y)/2*innerHeight]:null;};
  // cls: '' (normal hit), 'big' (skill hit), 'hurt' (damage taken by the player)
  function number(p,val,cls=''){
    const el=document.createElement('div');el.className='dmg '+cls;el.textContent=val;ov.appendChild(el);
    nums.push({el,p:p.clone().add(new THREE.Vector3(rnd(-.15,.15),.1,rnd(-.15,.15))),age:0});
  }

  // --- targets ----------------------------------------------------------------------------
  // A target: {pos (live base position, Vector3), r (hit radius), h:[min,max] above base,
  // hp, max, barH, alive(), hurt(amt,p,dir,big)}. Combat adds an HP bar and handles FX.
  const targets=[];
  function addTarget(t){
    const bar=document.createElement('div');bar.className='hp'+(t.enemy?' foe':'');bar.innerHTML='<i></i><b></b>';ov.appendChild(bar);
    t.bar=bar;t.show=0;targets.push(t);return t;
  }
  const _ax=new THREE.Vector3(),_up=new THREE.Vector3(0,1,0);
  function damage(t,amt,p,dir,big,att){
    if(t.state==='broken'&&att&&att.auto)return; // 体幹: only a blow the player strikes can be the deathblow
    t.show=3;amt=Math.round(amt*mul);const was=t.alive();
    _ax.set(dir.x,0,dir.z);if(_ax.lengthSq()<1e-6)_ax.set(p.x-t.pos.x,0,p.z-t.pos.z);_ax.normalize();
    if(t.state!=='broken')number(p,amt,big?'big':''); // a deathblow shows its own number
    splatter(p,_ax,big?22:11,big?1.35:1);
    splash(t.pos.x+_ax.x*rnd(.4,.9),t.pos.z+_ax.z*rnd(.4,.9),big?rnd(1.2,1.6):rnd(.6,.9));
    t.hurt(amt,p,_ax.clone(),big,att);
    onHit&&onHit(t,amt,big);
    if(was&&!t.alive())onKill&&onKill(t);
  }

  // Straw training dummy: wobbles on a damped spring, topples at 0 HP, sinks, grows back.
  const DHP=120;
  function addDummy(x,z){
    const g=new THREE.Group(),tilt=new THREE.Group();tilt.add(makeDummyMesh());g.add(tilt);
    g.position.set(x,groundH(x,z),z);g.rotation.y=Math.random()*7;scene.add(g);
    const solid={x,z,r:.3};solids.push(solid);
    const d={pos:new THREE.Vector3(x,g.position.y,z),y0:g.position.y,r:.17,h:[.25,1.75],hp:DHP,max:DHP,barH:1.95,
      g,tilt,solid,ang:0,angV:0,ax:new THREE.Vector3(1,0,0),dead:-1,
      alive(){return this.dead<0;},
      hurt(amt,p,dir,big){
        this.hp=Math.max(0,this.hp-amt);this.ax.crossVectors(_up,dir).normalize();this.angV+=big?4.5:2.6;
        if(this.hp<=0){this.dead=0;this.solid.r=0;splatter(_n.set(x,this.y0+1.2,z),dir,26,1.5);splash(x,z,1.8,8);}
      },
      update(dt){
        if(this.dead>=0){
          const t=this.dead+=dt;
          if(t<.7)this.ang=Math.PI/2*Math.min(1,(t/.6)**2);                              // topple
          else if(t>3.2&&t<4.2)g.position.y=this.y0-1.8*(t-3.2);                           // sink
          else if(t>=4.2&&t<5.4){this.ang=0;g.position.y=this.y0-1.8*(1-(t-4.2)/1.2);}     // regrow
          else if(t>=5.4){this.dead=-1;this.hp=DHP;g.position.y=this.y0;this.solid.r=.3;this.angV=0;}
        }else{this.angV+=(-60*this.ang-7*this.angV)*dt;this.ang+=this.angV*dt;} // damped wobble
        // ax is in world space; the tilt group sits inside the (yaw-rotated) dummy group
        tilt.quaternion.setFromAxisAngle(_ax.copy(this.ax).applyAxisAngle(_up,-g.rotation.y),this.ang);
      },
    };
    return addTarget(d);
  }
  function updateTargets(dt){
    for(const t of targets){
      t.update&&t.update(dt);
      t.show-=dt;
      const s=t.show>0&&t.alive()&&toScreen(_n.copy(t.pos).setY(t.pos.y+t.barH));
      if(s){t.bar.style.display='block';t.bar.style.transform=`translate(${s[0]-32}px,${s[1]}px)`;t.bar.firstChild.style.width=(t.hp/t.max*100)+'%';if(t.pstMax){const w=(t.pst/t.pstMax*100).toFixed(0)+'%';if(t.bar.lastChild.style.width!==w)t.bar.lastChild.style.width=w;const br=t.state==='broken';if(br!==t._br){t._br=br;t.bar.classList.toggle('broken',br);}if(br)t.show=Math.max(t.show,.6);}t.bar.style.opacity=Math.min(1,t.show*2);}
      else t.bar.style.display='none';
    }
    for(let i=nums.length-1;i>=0;i--){const n=nums[i];n.age+=dt;
      if(n.age>1){n.el.remove();nums.splice(i,1);continue;}
      const s=toScreen(_n.copy(n.p).setY(n.p.y+n.age*.8));
      if(!s){n.el.style.display='none';continue;}
      const sc=1+.5*Math.max(0,1-n.age/.12);
      n.el.style.display='block';n.el.style.opacity=Math.min(1,(1-n.age)/.4);
      n.el.style.transform=`translate(${s[0]}px,${s[1]}px) translate(-50%,-50%) scale(${sc})`;
    }
  }

  // --- blade sweep hit test ----------------------------------------------------------------
  // A tracker samples a katana's blade at several points each frame; hits are tested on the
  // current samples and on interpolations back to last frame's, so a fast swing can't skip
  // past a target. The player has one built in; enemies make their own.
  const BL=[.12,.26,.4,.54,.68,.8];
  function bladeTracker(){
    const cur=BL.map(()=>new THREE.Vector3()),prev=BL.map(()=>new THREE.Vector3()),dir=new THREE.Vector3();let fresh=true;
    return{cur,prev,dir,
      track(k){k.updateWorldMatrix(true,false);const rc=k.userData.reach||1; // a longer weapon (the staff) stretches the samples
        for(let i=0;i<BL.length;i++){prev[i].copy(cur[i]);k.localToWorld(cur[i].set(0,BL[i]*rc,0));}
        if(fresh){for(let i=0;i<BL.length;i++)prev[i].copy(cur[i]);fresh=false;}
        dir.subVectors(cur[BL.length-1],prev[BL.length-1]);if(dir.lengthSq()<1e-8)dir.set(0,0,0);else dir.normalize();},
      // first blade point within radius r of the vertical segment at base (h = [min,max] above it)
      test(base,r,h,out){
        for(let s=0;s<=4;s++)for(let i=0;i<BL.length;i++){
          out.lerpVectors(prev[i],cur[i],s/4);const y=out.y-base.y;
          if(y>h[0]&&y<h[1]&&Math.hypot(out.x-base.x,out.z-base.z)<r)return true;
        }
        return false;
      },
    };
  }
  const player=bladeTracker(),_hit=new THREE.Vector3();
  function attack(dmg,big){return{hit:new Set(),dmg,big};}
  function sweep(att,reach=0){
    for(const t of targets){
      if(!t.alive()||att.hit.has(t))continue;
      if(player.test(t.pos,t.r+.06+reach,t.h,_hit)){att.hit.add(t);damage(t,Math.round(rnd(att.dmg[0],att.dmg[1])),_hit.clone(),player.dir,att.big,att);}
    }
  }
  // Area hit (ink spikes): every living target whose body is within `radius` of (x,z), once
  // per attack; the hit point is on the target, pushed away from the centre.
  const _ad=new THREE.Vector3();
  function area(att,x,z,radius){
    let n=0;
    for(const t of targets){
      if(!t.alive()||att.hit.has(t))continue;
      const dx=t.pos.x-x,dz=t.pos.z-z,d=Math.hypot(dx,dz);if(d>radius+t.r)continue;
      att.hit.add(t);n++;
      _ad.set(dx,0,dz);if(d<1e-4)_ad.set(0,0,1);_ad.normalize();
      _hit.set(t.pos.x-_ad.x*t.r,t.pos.y+(t.h[0]+t.h[1])*.45,t.pos.z-_ad.z*t.r);
      damage(t,Math.round(rnd(att.dmg[0],att.dmg[1])),_hit.clone(),_ad,att.big,att);
    }
    return n;
  }
  // Direct hit on one target (projectiles: shuriken), once per attack.
  function hit(att,t,p,dir){
    if(!t.alive()||att.hit.has(t))return false;
    att.hit.add(t);damage(t,Math.round(rnd(att.dmg[0],att.dmg[1])),p,dir,att.big,att);return true;
  }
  // nearest living target, enemies preferred over dummies within the same range
  function nearest(x,z,range){
    let best=null,bd=Infinity;
    for(const t of targets){if(!t.alive())continue;const d=Math.hypot(t.pos.x-x,t.pos.z-z);if(d>range)continue;const s=d-(t.enemy?1.5:0);if(s<bd){bd=s;best=t;}}
    return best;
  }

  return{
    targets,addTarget,addDummy,makeStroke,bladeTracker,attack,sweep,area,hit,nearest,number,splatter,splash,
    trackBlade:k=>player.track(k),setMul:m=>{mul=m;},
    update(dt){updateFx(dt);updateTargets(dt);},
  };
}
