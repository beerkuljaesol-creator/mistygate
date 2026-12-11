// 狐火 KITSUNEBI: one small hidden fox shrine (hokora) per area. When an area is cleared, three blue fox-fires
// appear by the player and lead the way: they hover up to LEAD m ahead toward the shrine (flying, so they cross
// gaps the player must walk round), and circle it once the player is close. Praying there (main.js: E / #tFox)
// = the blessing, saved in localStorage `mgFox` (list of areas): full HP + Ki now, and +KI_PER Ki gain per shrine
// for good. Code-built meshes, one group per area shown only in its zone.
import * as THREE from 'three';

export const FOX_SPOTS={ // world x, z, facing (rad, the shrine's front looks this way)
  plateau:{x:-9.5,z:-51,f:1.2}, shrine:{x:-14.5,z:400.5,f:1.5}, grove:{x:-11,z:818,f:1.3},
  takidera:{x:8.8,z:1254,f:-1.5}, raiden:{x:-4,z:1665,f:.4}, lake:{x:14.5,z:2088,f:-1.2}, yomi:{x:-4.2,z:2548,f:1.2}};
export const KI_PER=.06;
const LEAD=6,NEAR=8,KEY='mgFox';

function flameTex(){
  const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
  const r=g.createRadialGradient(32,36,0,32,36,30);
  r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.25,'rgba(170,225,255,.9)');r.addColorStop(.6,'rgba(60,130,255,.35)');r.addColorStop(1,'rgba(20,40,160,0)');
  g.fillStyle=r;g.beginPath();g.moveTo(32,2);g.bezierCurveTo(50,22,62,40,32,62);g.bezierCurveTo(2,40,14,22,32,2);g.fill();
  const t=new THREE.CanvasTexture(c);return t;}

export function createKitsune({scene,noInk,groundH}){
  let found=[];try{found=JSON.parse(localStorage.getItem(KEY))||[];}catch(e){}
  const tex=flameTex(),fxg=new THREE.Group();scene.add(fxg);noInk.push(fxg); // fires: no ink outlines
  const stone=new THREE.MeshStandardMaterial({color:0x8a8780,roughness:.95}),
    wood=new THREE.MeshStandardMaterial({color:0x5a3a26,roughness:.8}),
    roof=new THREE.MeshStandardMaterial({color:0x2c2a2c,roughness:.6,metalness:.2}),
    red=new THREE.MeshStandardMaterial({color:0xb3261e,roughness:.6}),
    white=new THREE.MeshStandardMaterial({color:0xece6da,roughness:.7});
  const B=(m,w,h,d,x,y,z,ry=0,rz=0)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.rotation.set(0,ry,rz);o.castShadow=o.receiveShadow=true;return o;};
  function fox(side){ // a small sitting white fox with a red bib
    const g=new THREE.Group();
    const body=new THREE.Mesh(new THREE.ConeGeometry(.13,.36,8),white);body.position.y=.18;g.add(body);
    const head=new THREE.Mesh(new THREE.SphereGeometry(.085,10,8),white);head.position.set(0,.4,.03);head.scale.set(1,.9,1.25);g.add(head);
    for(const s of[-1,1]){const e=new THREE.Mesh(new THREE.ConeGeometry(.03,.09,4),white);e.position.set(s*.045,.49,.0);g.add(e);}
    const bib=new THREE.Mesh(new THREE.ConeGeometry(.12,.1,8,1,true),red);bib.position.y=.3;g.add(bib);
    const tail=new THREE.Mesh(new THREE.ConeGeometry(.05,.3,6),white);tail.position.set(-side*.1,.22,-.1);tail.rotation.z=side*.6;g.add(tail);
    g.traverse(o=>{if(o.isMesh)o.castShadow=true;});return g;}
  function hokora(){
    const g=new THREE.Group();
    g.add(B(stone,1.1,.35,.9,0,.175,0));                       // stone plinth
    g.add(B(wood,.62,.55,.55,0,.62,0));                        // the little house
    g.add(B(roof,.5,.05,.85,-.2,1.0,0,0,.55));g.add(B(roof,.5,.05,.85,.2,1.0,0,0,-.55)); // gable roof
    g.add(B(red,.08,.6,.08,-.42,.65,.62));g.add(B(red,.08,.6,.08,.42,.65,.62));          // mini torii
    g.add(B(red,1.05,.07,.1,0,.98,.62));g.add(B(red,.9,.05,.08,0,.86,.62));
    for(const s of[-1,1]){const f=fox(s);f.position.set(s*.38,.35,.25);g.add(f);}
    return g;}
  const flameMat=()=>new THREE.SpriteMaterial({map:tex,color:0x9fd2ff,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,fog:false});
  const solids=[];
  const A={};
  for(const z in FOX_SPOTS){const s=FOX_SPOTS[z],g=hokora();
    g.position.set(s.x,groundH(s.x,s.z),s.z);g.rotation.y=s.f;g.visible=false;scene.add(g);solids.push({x:s.x,z:s.z,r:.65});
    const lamp=new THREE.Sprite(flameMat());lamp.position.set(0,.68,.28);lamp.scale.set(.25,.32,1);g.add(lamp); // flame in the doorway
    const wisps=[];for(let i=0;i<3;i++){const w=new THREE.Sprite(flameMat());w.scale.set(.45,.6,1);w.visible=false;fxg.add(w);
      w.userData={p:new THREE.Vector3(),ph:i*2.09,trail:[]};
      for(let k=0;k<4;k++){const t=new THREE.Sprite(flameMat());t.scale.setScalar(.25-k*.04);t.material.opacity=.5-k*.1;t.visible=false;fxg.add(t);w.userData.trail.push(t);}
      wisps.push(w);}
    A[z]={g,lamp,wisps,lit:false,home:0};}
  const _t=new THREE.Vector3();let time=0;
  function setWisps(a,on,from){a.lit=on;a.home=0;for(const w of a.wisps){w.visible=on;w.userData.trail.forEach(t=>t.visible=on);
    if(on&&from){w.userData.p.set(from.x+(Math.random()-.5),from.y+1.6,from.z+(Math.random()-.5));w.userData.trail.forEach(t=>t.position.copy(w.userData.p));}}}
  return{solids,
    found:()=>found.slice(),count:()=>found.length,has:z=>found.includes(z),
    spot:z=>FOX_SPOTS[z],
    // the area was cleared: fox-fires appear by the player (unless this shrine already blessed you)
    wake(z,from){const a=A[z];if(!a||found.includes(z)||a.lit)return false;setWisps(a,true,from);return true;},
    near(z,p,r=2.2){const s=FOX_SPOTS[z];return!!s&&Math.hypot(p.x-s.x,p.z-s.z)<r;},
    awake:z=>!!(A[z]&&A[z].lit),
    bless(z){if(found.includes(z))return false;found.push(z);try{localStorage.setItem(KEY,JSON.stringify(found));}catch(e){}
      const a=A[z];if(a){a.home=.001;}return true;},
    reset(){for(const z in A)if(A[z].lit&&!found.includes(z))setWisps(A[z],false);}, // (unused: wisps wait until you pray)
    update(dt,zone,player){time+=dt;
      for(const z in A){const a=A[z],s=FOX_SPOTS[z],here=z===zone;a.g.visible=here;
        const blessed=found.includes(z);a.lamp.material.opacity=blessed?.95:a.lit?.75:.25+.1*Math.sin(time*3);
        a.lamp.scale.set(.25,.32+.04*Math.sin(time*11),1);
        if(!a.lit)continue;
        if(!here){a.away=true;for(const w of a.wisps){w.visible=false;w.userData.trail.forEach(t=>t.visible=false);}continue;} // only in their own area
        if(a.away){a.away=false;for(const w of a.wisps){w.userData.p.set(player.x+(Math.random()-.5),player.y+1.6,player.z+(Math.random()-.5));w.userData.trail.forEach(t=>t.position.copy(w.userData.p));}} // back: start by the player
        const sy=a.g.position.y,d=Math.hypot(player.x-s.x,player.z-s.z);
        if(a.home>0){a.home+=dt;} // blessed: they spiral into the shrine and go out
        for(let i=0;i<a.wisps.length;i++){const w=a.wisps[i],u=w.userData,ph=time*1.6+u.ph;
          if(a.home>0){const k=Math.min(1,a.home/1.4),r=(1-k)*1.2;_t.set(s.x+Math.cos(ph*2)*r,sy+.7+(1-k)*1.4,s.z+Math.sin(ph*2)*r);}
          else if(d<NEAR){_t.set(s.x+Math.cos(ph)*1.3,sy+1.3+.25*Math.sin(ph*1.7),s.z+Math.sin(ph)*1.3);}
          else{const dx=s.x-player.x,dz=s.z-player.z,l=Math.hypot(dx,dz)||1,ahead=Math.min(LEAD,l-1)+i*.9;
            _t.set(player.x+dx/l*ahead+Math.cos(ph)*.5,Math.max(player.y,sy)+1.6+.3*Math.sin(ph*1.3),player.z+dz/l*ahead+Math.sin(ph)*.5);}
          // trail: each ghost eases toward the one in front
          let prev=u.p;for(const t of u.trail){t.position.lerp(prev,Math.min(1,dt*14));prev=t.position;t.visible=here;}
          u.p.lerp(_t,Math.min(1,dt*(a.home>0?4:2.2)));w.position.copy(u.p);w.visible=here;
          w.material.opacity=a.home>0?Math.max(0,1-a.home/1.4):.85+.15*Math.sin(ph*5);
          w.scale.set(.45,.6+.06*Math.sin(ph*9),1);}
        if(a.home>1.5)setWisps(a,false);}
    }};
}
