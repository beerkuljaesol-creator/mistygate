// CUTSCENES: a small camera director. main.js starts a scene (`play(spec)`), calls `update(rdt)` once a frame and
// `camera()` after the follow camera is set; the scene then overrides it, shot by shot, and eases back at the end.
// It only moves the camera, the letterbox / title DOM (#cine) and the boss's display pose (`e.cine`, enemies.js):
// it never decides hits, so a scene can be skipped or cut off at any moment.
//
// A shot = {d: seconds, a, r, h, look, side, fov, roll, at(ctx)}: every number may be [from, to].
//   a    angle round the subject from its FACING (0 = in front, + = its left), or with `abs` a world angle
//   r, h distance and camera height, look = height looked at, or 'head' (the face) ; metres × the subject's scale
//   dy, ly  nudge the camera / the aim up or down when it is 'head'
//   both = aim that share of the way from the subject to `spec.other` (the player), when they stand close
//   side shifts the frame so the subject stands off centre (+ = subject to the LEFT, room for the title on the right)
//   at   list of [time, fn] cues inside the shot; pose = [from, to, rate, start] plays the attack clip as a flourish
import * as THREE from 'three';
export const CINE={in:.4,out:.75,arm:.45}; // blend from / to the follow camera; skip is ignored for `arm` s
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const lerp=(v,k)=>Array.isArray(v)?v[0]+(v[1]-v[0])*k:v;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

// ---- the bosses' entrances ---------------------------------------------------------------------------------
// line = what it says (subtitle), shown over the first shots. fx cues get c = {B, fx, shake, sfx} (main.js `cineCtx`).
const eyes=c=>{c.B.flash=.2;c.sfx.play('creak',{at:c.B.pos,vol:.7});};
const step=c=>{c.sfx.play('drum',{vol:.9,pitch:.75});c.shake(.1);};
const title=(c,s)=>c.title(s);
const INTROS={
  oni:{line:['ここは、最後の門。','None who climbed these steps has walked back down.'],shots:[
    {d:1.5,a:[.75,.4],r:[2.1,1.7],h:[.22,.3],look:[.35,.8],fov:42,roll:[.06,.02],at:[[.1,step],[.8,step]]},
    {d:1.35,a:[-.5,-.3],r:[1.35,1.1],h:'head',look:'head',fov:34,at:[[.25,eyes]]},
    {d:1.35,a:[2.75,2.5],r:[2.9,3.3],h:[1.9,2.1],look:[1.35,1.3],side:.7,fov:44},
    {d:3,a:[-.5,-.12],r:[4.6,3.5],h:[.45,.6],look:[1.15,1.1],side:.75,fov:46,roll:[-.05,0],pose:[0,1.32,1.05,.25],at:[[.55,title],[.9,c=>{c.shake(.35);c.sfx.play('roar',{at:c.B.pos});c.burst(30);}]]}]},
  turtle:{line:['竹は折れぬ。わしもだ。','The bamboo bends. I do not.'],shots:[
    {d:1.6,a:[2.3,1.9],r:[5.2,4.6],h:[1.3,.9],look:[.9,.95],fov:42,at:[[.2,step]]},
    {d:1.35,a:[.6,.35],r:[2.9,2.5],h:'head',dy:-.3,look:'head',ly:-.3,fov:38,at:[[.25,eyes]]},
    {d:3.1,a:[.5,.12],r:[7,6.1],h:[.4,.6],look:[.95,.95],side:1,fov:46,roll:[.05,0],pose:[0,.9,.8,.2],
      at:[[.5,title],[.6,c=>c.orb(1)],[1.45,c=>{c.shake(.4);c.sfx.play('slam');c.ring(0x6dffa0,4.5);}],[2.3,c=>c.orb(0)]]}]},
  kage:{line:['月が、お前の影を落とした。','The moon has let your shadow fall.'],shots:[
    {d:1.6,a:[3.0,2.6],r:[3.6,3.1],h:[.5,.8],look:[1.2,1.25],fov:42,at:[[.2,step]]},
    {d:1.3,a:[-.4,-.15],r:[1.5,1.25],h:'head',look:'head',fov:32,at:[[.2,eyes]]},
    {d:1.2,a:[1.5,1.2],r:[2.4,2.2],h:[.3,.4],look:[.9,1.2],fov:40,roll:[.08,.03]},
    {d:3,a:[.45,.05],r:[4.6,3.6],h:[.5,.6],look:[1.1,1.1],side:.75,fov:45,pose:[0,1.32,1.15,.3],at:[[.5,title],[.85,c=>{c.arc();c.shake(.25);}]]}]},
  raijin:{line:['太鼓が鳴る。空が応える。','I strike the drum. The sky answers.'],shots:[
    {d:1.5,a:[2.35,2.05],r:[3.7,3.3],h:[.8,1.1],look:[1.35,1.4],fov:44,at:[[.1,c=>c.drum()],[.75,c=>c.drum()]]},
    {d:1.3,a:[.45,.25],r:[1.4,1.15],h:'head',look:'head',fov:34,at:[[.15,eyes],[.7,c=>c.drum()]]},
    {d:3.3,a:[-.45,-.05],r:[5.2,4.1],h:[.4,.6],look:[1.25,1.2],side:.8,fov:50,roll:[-.06,0],pose:[0,1.32,.9,.1],
      at:[[.5,title],[.35,c=>{c.drum();c.bolt(2.6,1.4);}],[.8,c=>c.bolt(-2.6,1.4)],[1.35,c=>{c.bolt(0,-2.4);c.shake(.4);}]]}]},
  yuki:{line:['春は、来なかった。','Spring never came. The ice did.'],shots:[
    {d:1.7,a:[2.6,2.2],r:[4.1,3.6],h:[.5,.8],look:[1.0,1.15],fov:44,at:[[.15,step],[.95,step]]},
    {d:1.5,a:[.6,.35],r:[2.1,1.75],h:'head',look:'head',ly:.06,fov:36,at:[[.35,eyes]]},
    {d:3.2,a:[-.5,-.1],r:[5.8,4.9],h:[.3,.5],look:[1.15,1.15],side:.95,fov:48,pose:[0,1.32,.95,.45],
      at:[[.5,title],[.75,c=>c.ice(2.1,.4)],[.95,c=>c.ice(-2.1,.4)],[1.3,c=>{c.ice(0,-1.8);c.shake(.4);c.sfx.play('roar',{at:c.B.pos,pitch:.8});}]]}]},
  kagebo:{line:['私は、お前だ。','I am every step you took to get here.'],shots:[
    {d:1.5,a:[.9,.6],r:[2.9,2.5],h:[.2,.3],look:[.3,.8],fov:42,roll:[.08,.03],at:[[.2,step]]},
    {d:1.4,a:[2.7,2.5],r:[3.4,3.8],h:[1.7,1.85],look:[1.0,1.0],side:.8,fov:44}, // over its shoulder: you, small
    {d:1.3,a:[.5,.3],r:[1.75,1.5],h:'head',dy:-.2,look:'head',ly:.06,fov:36,at:[[.3,eyes]]},
    {d:3,a:[-.5,-.1],r:[5.6,4.7],h:[.3,.5],look:[1.1,1.1],side:.95,fov:48,pose:[0,1.32,1.2,.3],at:[[.5,title],[.8,c=>{c.ink(1.9,.3);c.ink(-1.9,.3);c.shake(.3);}]]}]}};
export const introOf=k=>INTROS[k]||INTROS.oni;

// the awakening at half health: a fast push in on the face (the world almost stands still meanwhile)
export const AWAKE=[{d:1.75,a:[1.15,.6],r:[3.1,1.5],h:['x','head'],look:'head',fov:[52,36],roll:[.1,-.02],at:[[.1,c=>{c.B.flash=.3;}]]}];
// a body as broad as the Crystal Beast: from its other side (clear of the arm it strikes with), further off
const AWAKE_BIG=[{...AWAKE[0],a:[-1.2,-.45],r:[4.2,2.6],h:[.5,1.2],fov:[52,42]}];
export const awakeOf=k=>k==='yuki'||k==='kagebo'?AWAKE_BIG:AWAKE;
// the kill: side-on while 斬 lands, the bowed head, then low and wide as the body bursts into ink (death.js 'kneel':
// down at .95 s, melts 2.8–3.9 s of game time). `sideA` = the world angle square to the killing blow.
export const killShots=sideA=>[
  {d:1.55,abs:true,both:.5,a:[sideA-.1,sideA+.2],r:[4.7,4],h:[.55,.7],look:[1,.95],fov:[46,42],roll:[.07,.03]},
  {d:1.75,abs:true,a:[sideA+.9,sideA+.65],r:[2.7,2.2],h:[.5,.45],look:'head',fov:38},
  {d:1.9,abs:true,both:.4,a:[sideA-.5,sideA-.2],r:[4.2,5.6],h:[.5,1.2],look:[.7,.9],fov:46}];

export function createCutscene({cam,el,groundH,solids}){
  const q=s=>el?el.querySelector(s):null,kEl=q('.ck'),nEl=q('.cn'),lEl=q('.cl');
  const fov0=cam.fov,_p=new THREE.Vector3(),_l=new THREE.Vector3(),_h=new THREE.Vector3(),_r=new THREE.Vector3(),_q0=new THREE.Quaternion(),_qr=new THREE.Quaternion(),_z=new THREE.Vector3(0,0,1),_Y=new THREE.Vector3(0,1,0);
  let S=null; // the running scene
  // `hide` = bodies standing close to the subject: out of sight until the last shot, so they can't block the lens
  const uncover=()=>{if(S&&S.hide)for(const o of S.hide)if(o.state!=='dead'&&o.state!=='hidden')o.root.visible=true;if(S)S.hide=null;};
  const clear=()=>{uncover();if(S&&S.B)S.B.cine=null;document.body.classList.remove('cine');
    if(el){el.classList.remove('on','title','say');el.removeAttribute('data-k');}
    if(cam.fov!==fov0){cam.fov=fov0;cam.updateProjectionMatrix();}};
  // spec = {kind, shots, B (boss target) | path (arrival: {from,look}), dur, ctx, line, key, slow, in, out, onEnd}
  function play(spec){
    if(S)end();
    S={...spec,t:0,i:-1,si:0,cue:0,in:spec.in??CINE.in,out:spec.out??CINE.out};
    S.dur=spec.dur||S.shots.reduce((n,s)=>n+s.d,0);
    if(S.hide)for(const o of S.hide)o.root.visible=false;
    document.body.classList.add('cine');
    if(el){el.classList.add('on');el.dataset.k=S.key||'';
      if(S.line){lEl.innerHTML='';const a=document.createElement('i');a.textContent=S.line[0];lEl.append(a,S.line[1]);el.classList.add('say');}}
    return S;
  }
  function end(){const s=S;if(!s)return;clear();S=null;s.onEnd&&s.onEnd(s);}
  // skip: jump to the ease-out (it starts from the last shot)
  function skip(){if(!S||S.t<CINE.arm||S.t>=S.dur-S.out)return false;if(S.B)S.B.cine=null;S.skipped=true;uncover();S.t=S.dur-S.out;if(el)el.classList.remove('say','title');return true;}
  function shotAt(t){let i=0,a=0;while(i<S.shots.length-1&&t>=a+S.shots[i].d){a+=S.shots[i].d;i++;}return[i,t-a];}
  function update(dt){
    if(!S)return;S.t+=dt;if(S.t>=S.dur){end();return;}
    if(!S.shots)return;
    const [i,u]=shotAt(S.t),sh=S.shots[i];
    if(i!==S.i){S.i=i;S.cue=0;if(S.B)S.B.cine=null;if(i===S.shots.length-1)uncover();}
    if(S.skipped)return;
    const cues=sh.cues||(sh.cues=(sh.at||[]).slice().sort((a,b)=>a[0]-b[0]));
    while(S.cue<cues.length&&u>=cues[S.cue][0])cues[S.cue++][1](S.ctx,S);
    if(S.line&&S.t>(S.shots[0].d+(S.shots[1]?S.shots[1].d:0))-.1)el&&el.classList.remove('say');
    // the flourish: the attack clip played to the camera, eased in and out
    if(S.B&&sh.pose){const [a,b,rate,st]=sh.pose,x=u-st;if(x>0){const at=Math.min(b,a+x*rate),over=x-(b-a)/rate;
      S.B.cine={at,kw:smooth(x/.25)*(1-smooth((over-.15)/.5))};}}
  }
  function showTitle(kanji,name){if(!el)return;kEl.textContent=kanji;nEl.textContent=name;el.classList.remove('title');void el.offsetWidth;el.classList.add('title');}
  // keep the lens out of the ground and out of trunks, pillars and lanterns: step closer until it is clear
  const blocked=(x,z)=>solids.some(o=>o.r&&!o.foe&&Math.hypot(x-o.x,z-o.z)<o.r+.45);
  function place(sh,k){
    const B=S.B,C=S.at||B.pos,sc=B?B.S||1:1,base=sh.abs?0:S.face;
    if(B&&B.head)B.head.getWorldPosition(_h);else _h.set(C.x,C.y+1.6*sc,C.z);
    const headY=_h.y+.06*sc,a=base+lerp(sh.a,k);let r=lerp(sh.r,k)*sc;
    const onHead=sh.look==='head',O=sh.both&&S.other,od=O?Math.hypot(O.x-C.x,O.z-C.z):0,ok=od?sh.both*Math.max(0,Math.min(1,(8-od)/2.5)):0, // far away (an arrow): the boss alone
      cx=(onHead?_h.x:C.x)+(od?(O.x-C.x)*ok:0),cz=(onHead?_h.z:C.z)+(od?(O.z-C.z)*ok:0);
    const h=sh.h==='head'?headY+(sh.dy||0)*sc:Array.isArray(sh.h)&&sh.h[1]==='head'?headY-.35*sc*(1-k):C.y+lerp(sh.h,k)*sc;
    for(let n=0;n<8&&r>1.3*sc&&blocked(cx+Math.sin(a)*r,cz+Math.cos(a)*r);n++)r-=.3*sc;
    _p.set(cx+Math.sin(a)*r,0,cz+Math.cos(a)*r);_p.y=Math.max(h,groundH(_p.x,_p.z)+.18);
    _l.set(cx,onHead?headY+(sh.ly||0)*sc:C.y+lerp(sh.look,k)*sc,cz);
    if(sh.side){_r.subVectors(_l,_p).cross(_Y).normalize().multiplyScalar(lerp(sh.side,k)*sc*Math.min(1,cam.aspect/1.5));_l.add(_r);_p.addScaledVector(_r,.35);}
  }
  function camera(){
    if(!S)return;
    let w,fov=fov0,roll=0;
    const out=smooth((S.dur-S.t)/S.out);
    if(S.path){const k=smooth(S.t/S.dur);_p.lerpVectors(S.path.from,S.path.to,k);_l.copy(S.path.look);w=1-smooth((S.t/S.dur-.35)/.65);}
    else{const [i,u]=shotAt(S.t),sh=S.shots[i],k=smooth(u/sh.d)*.6+.4*Math.min(1,u/sh.d);
      place(sh,k);fov=lerp(sh.fov||fov0,k);roll=lerp(sh.roll||0,k);w=Math.min(i?1:smooth(S.t/S.in),out);}
    _q0.copy(cam.quaternion);_r.copy(cam.position);
    cam.position.lerp(_p,w);
    // aim from the shot's own place, then blend the two rotations (no swing through the subject)
    const keep=_p.clone().copy(cam.position);cam.position.copy(_p);cam.lookAt(_l);if(roll)cam.quaternion.multiply(_qr.setFromAxisAngle(_z,roll));
    cam.position.copy(keep);_q0.slerp(cam.quaternion,w);cam.quaternion.copy(_q0);
    const f=fov0+(fov-fov0)*w;if(Math.abs(cam.fov-f)>.01){cam.fov=f;cam.updateProjectionMatrix();}
  }
  return{play,skip,end,update,camera,showTitle,wrap,get on(){return S;}};
}
