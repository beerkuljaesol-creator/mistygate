// 旅の僧 TABI NO SŌ, the wandering monk (idea-scout set 3): one seated monk near every area's arrival, always a step
// ahead of you. E (touch #tMonk) beside him opens #monk: that area's chapter of his tale and his task for it. Tasks are
// checked in main.js (monkTask / monkFight); a task done earns a 数珠 bead when you next speak to him; every bead =
// +BEAD_DMG damage for good. Progress in localStorage mgMonk {met:[zones], done:[zones], paid:[zones]}.
//   createMonks({scene,noInk,groundH}) -> {near(zone,p), update(dt,zone,p), st, met(z), finish(z), pay(z), beads()}
import * as THREE from 'three';

export const MONK_SPOTS={ // world x, z (beside each arrival, facing the way you come in)
  plateau:{x:4,z:6}, shrine:{x:-3.6,z:443.6}, grove:{x:-4,z:868.5}, takidera:{x:-4,z:1292.5},
  raiden:{x:-4,z:1708.5}, lake:{x:-4,z:2128.5}, yomi:{x:4,z:2548.5}};
export const BEAD_DMG=.03;
const KEY='mgMonk',NEAR=2.4;

// his tale, one chapter per area, and the task he sets there (main.js checks `kind`)
export const MONK={
  plateau:{ch:'一',title:'The mist',
    tale:'I have sat at many gates, traveller. This one was built by a lord who wished to walk into the next world without dying first. The mist is what was left of his courage.',
    task:'Break the seal on the island gate without falling once on the plateau.',kind:'noDeath'},
  shrine:{ch:'二',title:'The guardian',
    tale:'The Oni was a temple guard who swore to hold the last gate until his lord came back. He is still keeping that promise. Promises are heavy things to carry alone.',
    task:'Defeat the Oni of the Last Gate without being struck once in the fight.',kind:'clean'},
  grove:{ch:'三',title:'The patient one',
    tale:'The turtle has stood in the grove longer than the bamboo. He does not hate you. He simply will not move, and he hits back exactly as hard as he is hit.',
    task:'Turn aside three of the Turtle Warrior\'s blows with 見切り, then defeat him.',kind:'mikiri'},
  takidera:{ch:'四',title:'The bell',
    tale:'The monks of Taki-dera rang this bell to call the moon down to the water. When the shogun took the temple, they stopped. The shadows have been waiting for it ever since.',
    task:'Ring the bell and silence every shade it wakes before its echo fades.',kind:'bell'},
  raiden:{ch:'五',title:'The drummer',
    tale:'Raijin beats the drums so the world below remembers it is small. Climb his peak if you must, but do not let him knock you down. The fall is long.',
    task:'Defeat Raijin without falling once on the Thunder Peak.',kind:'noDeath'},
  lake:{ch:'六',title:'The heart of ice',
    tale:'A beast lay down on this shore to wait for spring. Spring did not come. The lake grew over it, crystal by crystal, until it forgot it had ever been warm.',
    task:'Defeat the Crystal Beast without its cold ever touching you.',kind:'warm'},
  yomi:{ch:'七',title:'The shadow',
    tale:'You did not come all this way alone. Your shadow walked every step of it. Here, at the last gate, I can tell you why I sit at gates: I am waiting for mine.',
    task:'Let the night parade, the Hyakki Yakō, pass all ten of its waves.',kind:'hyakki'},
};

function monkFigure(){ // seated in zazen, straw kasa, a shakujō planted beside him; ~1 m tall seated
  const g=new THREE.Group();
  const robe=new THREE.MeshLambertMaterial({color:0x4a4640}),kesa=new THREE.MeshLambertMaterial({color:0x9a5a26}),
    skin=new THREE.MeshLambertMaterial({color:0xb88a6a}),straw=new THREE.MeshLambertMaterial({color:0xb79a5e}),
    metal=new THREE.MeshLambertMaterial({color:0x8a7a52}),wood=new THREE.MeshLambertMaterial({color:0x3a2c20});
  const add=(geo,mat,x,y,z,rx=0,ry=0,rz=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=true;g.add(m);return m;};
  add(new THREE.CylinderGeometry(.42,.52,.22,14),robe,0,.11,0);                       // crossed legs
  add(new THREE.CylinderGeometry(.2,.34,.62,12),robe,0,.52,-.04);                     // body
  add(new THREE.BoxGeometry(.08,.6,.4),kesa,.08,.52,.02,0,0,-.55);                    // kesa sash over the left shoulder
  add(new THREE.SphereGeometry(.12,14,10),skin,0,.93,.0);                             // head
  add(new THREE.SphereGeometry(.07,10,8),skin,0,.36,.26);                             // hands in the lap (mudra)
  for(const s of[-1,1])add(new THREE.CylinderGeometry(.07,.08,.34,8),robe,s*.2,.42,.12,1.1,0,s*.5); // forearms
  const hat=add(new THREE.ConeGeometry(.46,.24,18,1,true),straw,0,1.08,0);hat.material.side=THREE.DoubleSide;
  add(new THREE.CylinderGeometry(.012,.012,1.7,6),wood,.46,.85,.06,0,0,-.08);        // shakujō
  const ring=add(new THREE.TorusGeometry(.08,.012,6,16),metal,.53,1.7,.06);ring.rotation.y=Math.PI/2;
  add(new THREE.CylinderGeometry(.09,.07,.06,10),metal,-.4,.03,.28);                  // begging bowl
  return g;
}

export function createMonks({scene,noInk,groundH}){
  let st={met:[],done:[],paid:[]};try{Object.assign(st,JSON.parse(localStorage.getItem(KEY))||{});}catch(e){}
  for(const k of['met','done','paid'])st[k]=(st[k]||[]).filter(z=>MONK[z]);
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st));}catch(e){}};
  // incense smoke above his bowl: a few soft sprites rising (noInk)
  const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d'),gr=x.createRadialGradient(16,16,0,16,16,16);
  gr.addColorStop(0,'rgba(235,232,225,.55)');gr.addColorStop(1,'rgba(235,232,225,0)');x.fillStyle=gr;x.fillRect(0,0,32,32);
  const smokeMat=new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false});
  const monks={};
  for(const z in MONK_SPOTS){const s=MONK_SPOTS[z],g=monkFigure();g.position.set(s.x,groundH(s.x,s.z),s.z);g.visible=false;scene.add(g);
    const puffs=[];for(let i=0;i<5;i++){const p=new THREE.Sprite(smokeMat.clone());p.scale.setScalar(.25);g.add(p);noInk.push(p);puffs.push({p,t:i/5});}
    monks[z]={g,puffs,face:null};}
  const _v=new THREE.Vector3();
  return{
    st,
    near:(z,p)=>{const s=MONK_SPOTS[z];return !!s&&Math.hypot(p.x-s.x,p.z-s.z)<NEAR;},
    met(z){if(!st.met.includes(z)){st.met.push(z);save();}},
    finish(z){if(!st.met.includes(z)||st.done.includes(z))return false;st.done.push(z);save();return true;}, // only a task he set
    pay(z){if(!st.done.includes(z)||st.paid.includes(z))return false;st.paid.push(z);save();return true;},
    beads:()=>st.paid.length,
    update(dt,zone,p){
      for(const z in monks){const m=monks[z],on=z===zone;m.g.visible=on;if(!on)continue;
        // he turns (slowly) to whoever comes close
        const s=MONK_SPOTS[z],want=Math.hypot(p.x-s.x,p.z-s.z)<9?Math.atan2(p.x-s.x,p.z-s.z):(m.face??0);
        if(m.face===null)m.face=want;let d=want-m.face;d=Math.atan2(Math.sin(d),Math.cos(d));m.face+=d*Math.min(1,dt*1.5);m.g.rotation.y=m.face;
        for(const q of m.puffs){q.t=(q.t+dt*.22)%1;_v.set(-.4+Math.sin(q.t*9)*.04,.1+q.t*1.1,.28);q.p.position.copy(_v);
          q.p.scale.setScalar(.12+q.t*.35);q.p.material.opacity=Math.sin(q.t*Math.PI)*.6;}}
    },
  };
}
