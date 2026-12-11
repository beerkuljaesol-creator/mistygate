// 人魂 HITODAMA: lost souls, five pale wisps hidden in the far corners of every area (HITO_SPOTS, world x,z on
// walkable ground). Walk into one (HITO.r) and it streams into you; collected ones are saved in localStorage
// `mgHito` ("zone:i"). All five of an area = a set: +HITO.hp max HP for good (main.js PHP), card. The count shows
// in the 妖怪絵巻 (n/30). Only the current area's wisps are shown / updated. Code-built sprites, all in noInk.
import * as THREE from 'three';

export const HITO={r:1.5,dy:2.6,hp:.05,y:1.25,near:14};
export const HITO_SPOTS={ // WORLD x,z: walkable corners (a search for ok() ground with unwalkable ground on several sides, far
  // from the arrival and from solids, then spread out), Taki-dera's 2nd on the stepping stones mid-stream
  plateau:[[9.5,-58.5],[-3,25],[-15.5,-20],[22.5,-11],[-24,6.5]],
  shrine:[[-16,397],[2,441],[16,409.5],[-16,422.5],[16,427]],
  grove:[[-13.5,814],[-3,861.5],[13.5,818],[-0.5,837.5],[3.5,803]],
  takidera:[[-6,1274.5],[-7,1231],[10,1251],[-10,1251],[8.5,1235]],
  raiden:[[-1,1700],[4,1660],[-9,1678.5],[9.5,1678],[-9.5,1664]],
  lake:[[-17,2089],[1.5,2121],[17,2090.5],[0.5,2075],[-10,2106]],
  yomi:[[1.5,2502.5],[-13.5,2516],[13,2510],[2.9,2539],[-7.5,2504]],
};
const KEY='mgHito';

function soulTex(){ // a teardrop of cold light: white core, blue-green glow
  const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
  const r=g.createRadialGradient(32,40,0,32,40,26);
  r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.3,'rgba(190,255,240,.9)');r.addColorStop(.65,'rgba(70,200,190,.35)');r.addColorStop(1,'rgba(20,80,90,0)');
  g.fillStyle=r;g.beginPath();g.moveTo(32,4);g.bezierCurveTo(46,24,60,42,32,62);g.bezierCurveTo(4,42,18,24,32,4);g.fill();
  return new THREE.CanvasTexture(c);}

export function createHitodama({scene,noInk,groundH}){
  let got=[];try{got=JSON.parse(localStorage.getItem(KEY))||[];}catch(e){}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(got));}catch(e){}};
  const tex=soulTex(),grp=new THREE.Group();scene.add(grp);noInk.push(grp);
  const mat=()=>new THREE.SpriteMaterial({map:tex,color:0xc8fff4,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,fog:false});
  const W=[];
  for(const z in HITO_SPOTS){
    HITO_SPOTS[z].forEach(([x,zz],i)=>{const id=z+':'+i,wx=x,wz=zz;
      const s=new THREE.Sprite(mat());s.scale.set(.42,.56,1);s.visible=false;grp.add(s);
      const tail=[];for(let k=0;k<5;k++){const t=new THREE.Sprite(mat());t.scale.setScalar(.3-k*.05);t.material.opacity=.45-k*.08;t.visible=false;grp.add(t);tail.push(t);}
      W.push({id,zone:z,x:wx,z:wz,y:null,s,tail,ph:Math.random()*6.3,fly:-1,from:new THREE.Vector3(),gone:got.includes(id)});});}
  const sets=()=>Object.keys(HITO_SPOTS).filter(z=>HITO_SPOTS[z].every((_,i)=>got.includes(z+':'+i))).length;
  let time=0;const _p=new THREE.Vector3();
  function hide(w){w.s.visible=false;for(const t of w.tail)t.visible=false;}
  return{
    count:()=>got.length,total:()=>W.length,sets,
    inArea:z=>HITO_SPOTS[z]?HITO_SPOTS[z].filter((_,i)=>got.includes(z+':'+i)).length:0,
    // returns {zone, n (in that area), set (area just completed)} when one is collected this frame
    update(dt,zone,P,can=true){time+=dt;let res=null; // can: false while dead / travelling (no pickup)
      for(const w of W){
        if(w.zone!==zone||(w.gone&&w.fly<0)){if(w.s.visible)hide(w);continue;}
        if(w.y===null)w.y=groundH(w.x,w.z)+HITO.y;
        const ph=time*1.3+w.ph;
        if(w.fly>=0){ // collected: it streams into the player's chest and goes out
          w.fly+=dt;const k=Math.min(1,w.fly/.55),e=k*k;
          _p.copy(w.from).lerp(P,e);_p.y+=1.1*e+Math.sin(k*Math.PI)*.8;
          w.s.material.opacity=1-k*k;if(k>=1){w.fly=-1;hide(w);continue;}}
        else{
          _p.set(w.x+Math.cos(ph)*.25,w.y+.18*Math.sin(ph*1.7),w.z+Math.sin(ph*.8)*.25);
          const d=Math.hypot(P.x-w.x,P.z-w.z);
          // brighter as you come near (a cold light seen through the mist)
          w.s.material.opacity=.55+.3*Math.max(0,1-d/HITO.near)+.15*Math.sin(ph*6);
          if(can&&d<HITO.r&&Math.abs(P.y+1-w.y)<HITO.dy){w.gone=true;w.fly=0;w.from.copy(_p);got.push(w.id);save();
            const n=HITO_SPOTS[w.zone].filter((_,i)=>got.includes(w.zone+':'+i)).length;
            res={zone:w.zone,n,set:n===HITO_SPOTS[w.zone].length,pos:_p.clone()};}}
        w.s.position.copy(_p);w.s.visible=true;w.s.scale.set(.42,.56+.05*Math.sin(ph*9),1);
        // tail: each ghost eases toward the one before it, a little lower (the soul's trailing wisp)
        let prev=w.s.position;for(const t of w.tail){t.position.lerp(prev,Math.min(1,dt*9));t.position.y-=dt*.25;prev=t.position;t.visible=true;}
      }
      return res;}};
}
