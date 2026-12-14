// 手習い TENARAI: the first-play lessons on the plateau. A brushed card (#tenarai) walks a new
// player through the systems the game never explained: walk -> strike a practice shade -> 見切り
// deflect its blow -> break its 体幹 posture and land the deathblow 斬 -> Ki and 奥義 on two more
// practice shades -> where to go. Each lesson ends on the real event (main.js calls ev()), not a
// timer. The practice shades are a separate createEnemies set in main.js (kind `tutor` = can only
// die to a deathblow; `kata` = plain, weak). Done or skipped -> localStorage mgTenarai, never again
// unless replayed from 設定. N skips one lesson, the card's button skips them all.
import * as THREE from 'three';

const KEY='mgTenarai';
export const tenaraiDone=()=>{try{return localStorage.getItem(KEY)==='1';}catch(e){return true;}};
const setDone=v=>{try{v?localStorage.setItem(KEY,'1'):localStorage.removeItem(KEY);}catch(e){}};
export function resetTenarai(){setDone(false);}

// the practice spot, plateau (start is 0,8 facing -z; the real shades wait at z <= -2)
export const TUT={x:4.5,z:12.5,face:-2.4,kata:[{x:-3.5,z:13},{x:-5.5,z:10.5}],move:6,hits:3,end:9};

function lessons(w,touch){
  const atk=w==='ofuda'?(touch?'Tap the right half (or 符) to throw a talisman.':'Click to throw a talisman.'):w==='bow'?(touch?'Hold 射 to draw, let go to loose.':'Hold click to draw, release to loose.'):
    w==='shuriken'?(touch?'Tap the right half (or 手) to throw.':'Click to throw.'):(touch?'Tap the right half (or 斬) to strike.':'Click to strike.');
  const what=w==='ofuda'?'Throw':w==='bow'?'Shoot':w==='shuriken'?'Throw':'Strike';
  const how=w==='ofuda'?'Talismans seek their mark and stay stuck to it: skill 1 makes every one burst.':w==='bow'?'A full draw (gold flash) pierces and hits hard.':w==='shuriken'?(touch?'Each tap throws a star; tap fast for a stream.':'Each click throws a star; click fast for a stream.'):
    w==='club'?(touch?'Tap again as the blow lands: the third one shakes the ground.':'Click again as the blow lands: the third one shakes the ground.'):
    (touch?'Tap again as the cut ends: three cuts make a combo.':'Click again as the cut ends: three cuts make a combo.');
  const grd=touch?'tap 守':'press F (or right-click while the mouse is locked)';
  const dfl=w===null?'Your blade turns it aside.':w==='club'?'Your club turns it aside.':'You roll clear of it.';
  return[
    {g:'歩',t:'Walk',p:touch?'Drag the left half of the screen to walk (push far to run); drag the right half to look.':'WASD to walk, Shift to run, the mouse to look (click the game to lock it, Esc frees it).',goal:'Walk a few steps'},
    {g:'斬',t:what,p:`The practice shade waits in the ink circle. ${atk} ${how}`,goal:`Hit the practice shade ${TUT.hits} times`},
    {g:'見',t:'見切り Mikiri',p:`Now it fights back. When its eyes flare red the blow is coming: ${grd} just as it lands. ${dfl} No damage, and its posture cracks.`,goal:'Deflect one blow'},
    {g:'崩',t:'Break the posture',p:'Deflects and hits fill the amber bar under its health. Full = 崩, it kneels: strike once for the deathblow 斬. (Shades die to it; bosses lose a quarter of their life.)',goal:'Land the deathblow 斬'},
    {g:'奥',t:'Ki and 奥義 Ougi',p:`The gold bar under your health is Ki: it fills as you fight, deflect and kill. It is full now. Press ${touch?'奥':'4'} near the two shades for your Ougi.`,goal:'Use your Ougi'},
    {g:'道',t:'The path',p:`${touch?'的 locks on':'Q locks on'} · 1–3 are your skills · ${touch?'巻':'I'} equips ink scrolls bosses drop · ${touch?'絵':'B'} is the bestiary. The shades by the stairs hold the gate's seal: clear them and climb.`,goal:''},
  ];
}

function inkCircle(){ // a dry-brush ensō with 稽古 (practice) inside, for the ground
  const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');
  x.translate(256,256);x.strokeStyle='rgba(18,12,10,.85)';x.lineCap='round';
  for(let k=0;k<26;k++){x.lineWidth=6+Math.random()*16;x.globalAlpha=.25+Math.random()*.4;x.beginPath();
    const a0=-.3+Math.random()*.15,a1=a0+Math.PI*1.82-Math.random()*.2,r=200+Math.random()*14-k*.3;x.arc(0,0,r,a0,a1);x.stroke();}
  x.globalAlpha=.8;x.fillStyle='#2a0f0b';x.font='bold 120px serif';x.textAlign='center';x.textBaseline='middle';x.fillText('稽古',0,6);
  const t=new THREE.CanvasTexture(c);return t;
}

export function createTenarai({scene,noInk,groundH,touch,el,onLesson,onFinish}){
  let L=null,i=-1,on=false,moved=0,hits=0,endT=0,weapon=null,shown=null,hid=null;const last={x:0,z:0,ok:false};
  // clicks on the card must not reach the game (bow draw, slash, pointer lock)
  if(el)for(const t of['pointerdown','mousedown','mouseup','pointerup'])el.addEventListener(t,e=>e.stopPropagation());
  const mark=new THREE.Mesh(new THREE.PlaneGeometry(4.6,4.6),new THREE.MeshBasicMaterial({map:inkCircle(),transparent:true,depthWrite:false,opacity:0}));
  mark.rotation.x=-Math.PI/2;mark.renderOrder=1;mark.visible=false;scene.add(mark);noInk.push(mark);
  function draw(){if(!el)return;const s=L[i];if(!s)return;
    const key=i+'|'+hits;if(key===shown)return;shown=key;
    const prog=i===1&&s.goal?` <em>${Math.min(hits,TUT.hits)}/${TUT.hits}</em>`:'';
    el.innerHTML=`<div class="tg">${s.g}</div><div class="tb"><b>${s.t}</b><p>${s.p}</p>${s.goal?`<i>${s.goal}${prog}</i>`:''}</div>`+
      `<div class="tn">${L.map((_,k)=>`<span class="${k<i?'d':k===i?'c':''}"></span>`).join('')}</div>`+
      `<button class="tskip" type="button">${i===L.length-1?'Close':'Skip lessons'}</button>${i<L.length-1&&!touch?'<small>N: next</small>':''}`;
    el.querySelector('.tskip').addEventListener('click',e=>{e.stopPropagation();i===L.length-1?finish():skipAll();});}
  function go(k){i=k;shown=null;hits=0;if(i>=L.length){finish();return;}
    el&&el.classList.remove('pop');void(el&&el.offsetWidth);el&&el.classList.add('pop');
    onLesson&&onLesson(i);draw();if(i===L.length-1)endT=TUT.end;}
  function finish(){if(!on)return;on=false;setDone(true);el&&el.classList.remove('on');onFinish&&onFinish();}
  function skipAll(){finish();}
  return{
    get active(){return on;},get lesson(){return on?i:-1;},
    // w = the character's weapon (null = the Wanderer's katana)
    start(w){weapon=w;mark.position.set(TUT.x,groundH(TUT.x,TUT.z)+.03,TUT.z);L=lessons(w,touch);on=true;moved=0;last.ok=false;hid=null;el&&el.classList.add('on');mark.visible=true;go(0);},
    next(){if(on)go(i+1);},skipAll,
    // events from main.js: 'hit' (a practice shade), 'mikiri', 'deathblow' (the practice shade), 'ougi'
    ev(type){if(!on)return;
      if(i===1&&type==='hit'){hits++;draw();if(hits>=TUT.hits)go(2);}
      else if(i===2&&type==='mikiri')go(3);
      else if(i<=3&&i>=1&&type==='deathblow')go(4); // broke it early: fine
      else if(i===4&&type==='ougi')go(5);},
    update(dt,pos,show){
      mark.material.opacity+=((on&&i>=1&&i<=3?.9:0)-mark.material.opacity)*Math.min(1,dt*3);if(!on&&mark.material.opacity<.01)mark.visible=false;
      if(!on)return;if(el&&hid!==!show){hid=!show;el.classList.toggle('hide',hid);}
      if(i===0&&pos){if(last.ok)moved+=Math.hypot(pos.x-last.x,pos.z-last.z);last.x=pos.x;last.z=pos.z;last.ok=true;if(moved>=TUT.move)go(1);}
      if(i===L.length-1&&(endT-=dt)<=0)finish();}};
}
