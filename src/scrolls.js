// Ink scrolls (巻物): every boss drops one where it fell; walk over it to take it. Carry all of
// them, EQUIP TWO (panel: key I or the 巻 button). Saved in localStorage 'mgScrolls'.
// main.js reads has(id) for the perks: oni = more damage (combat.setMul), turtle = heal on
// kill (combat onKill), kage = shorter skill cooldowns (the SKILLS loop).
import * as THREE from 'three';

export const SCROLLS={
  oni:   {k:'鬼',name:"Demon's Edge", desc:'+20% damage',            from:'the Oni of the Last Gate',col:0xc0241a},
  turtle:{k:'亀',name:'Jade Shell',   desc:'Each kill heals 10 HP',  from:'the Turtle Warrior',     col:0x3fae7a},
  kage:  {k:'影',name:'Moon Shadow',  desc:'Skill cooldowns −30%',   from:'the Kage-Shogun',        col:0x8a6fd0},
  raijin:{k:'雷',name:'Thunder Seal', desc:'Every 3rd hit calls lightning on foes nearby',from:'Raijin',col:0xe0b43a},
  yuki:  {k:'雪',name:'Frost Veil',   desc:'Your hits break posture 40% faster',from:'the Crystal Beast',col:0x8fd0f0},
  kagebo:{k:'鏡',name:'Mirror Shadow',desc:'Once per area, a killing blow leaves you at 1 HP',from:'Kagebōshi',col:0xb8291c},
};
export const SCROLL_FX={dmg:1.2,heal:10,cd:.7,thunderEvery:3,pst:1.4,thunderDmg:[10,14],thunderR:5};
const KEY='mgScrolls',MAX_EQ=2,PICK_R=1.3;

function load(){try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&Array.isArray(s.own)&&Array.isArray(s.eq))
  return{own:s.own.filter(id=>SCROLLS[id]),eq:s.eq.filter(id=>SCROLLS[id]&&s.own.includes(id)).slice(0,MAX_EQ)};}catch(e){}
  return{own:[],eq:[]};}

function glowTex(){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);
  r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.35,'rgba(255,255,255,.45)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);
  return new THREE.CanvasTexture(c);}

// a rolled hand scroll: paper roll, dark wooden rod ends, a cord in the boss's colour
function scrollMesh(col){
  const g=new THREE.Group();
  const paper=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.5,18),new THREE.MeshStandardMaterial({color:0xefe4c8,roughness:.85}));
  const rodM=new THREE.MeshStandardMaterial({color:0x2a1c14,roughness:.5,metalness:.1});
  const rod=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,.66,10),rodM);
  const capG=new THREE.SphereGeometry(.045,10,8);
  for(const s of[-1,1]){const c=new THREE.Mesh(capG,rodM);c.position.y=s*.33;g.add(c);}
  const cord=new THREE.Mesh(new THREE.TorusGeometry(.08,.012,6,20),new THREE.MeshStandardMaterial({color:col,roughness:.6,emissive:col,emissiveIntensity:.35}));
  cord.rotation.x=Math.PI/2;
  const band=new THREE.Mesh(new THREE.CylinderGeometry(.078,.078,.07,18),new THREE.MeshStandardMaterial({color:col,roughness:.6}));
  band.position.y=.12;
  g.add(paper,rod,cord,band);g.rotation.z=Math.PI/2;
  const piv=new THREE.Group();piv.add(g);return piv;
}

export function createScrolls({scene,noInk,groundH,onPick,btn,panel}){
  const st=load(),drops=[],tex=glowTex(),fx=new THREE.Group();scene.add(fx);noInk.push(fx); // glow + beam: no ink lines
  function save(){try{localStorage.setItem(KEY,JSON.stringify(st));}catch(e){}}
  function has(id){return st.eq.includes(id);}
  // a boss fell: its scroll lands where it died (none if you already have it, or one is waiting)
  function drop(id,x,z,zone){
    const S=SCROLLS[id];if(!S||st.own.includes(id)||drops.some(d=>d.id===id))return false;
    const m=scrollMesh(S.col),y=groundH(x,z);m.position.set(x,y+.9,z);scene.add(m);
    const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,color:S.col,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0}));
    glow.scale.setScalar(1.6);glow.position.copy(m.position);fx.add(glow);
    const beam=new THREE.Mesh(new THREE.CylinderGeometry(.05,.22,6,12,1,true),new THREE.MeshBasicMaterial({color:S.col,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
    beam.position.set(x,y+3,z);fx.add(beam);
    drops.push({id,m,glow,beam,x,z,y,zone,t:0});return true;
  }
  function remove(d){scene.remove(d.m);fx.remove(d.glow,d.beam);drops.splice(drops.indexOf(d),1);}
  function update(dt,p,zone,canPick){
    for(const d of drops.slice()){
      d.t+=dt;const on=d.zone===zone,k=Math.min(1,d.t/.8);
      d.m.visible=d.glow.visible=d.beam.visible=on;if(!on)continue;
      d.m.position.y=d.y+.9+.12*Math.sin(d.t*2.2)+(1-k)*1.5;d.m.rotation.y+=dt*1.1;
      d.glow.position.copy(d.m.position);d.glow.material.opacity=k*(.55+.2*Math.sin(d.t*3.1));
      d.beam.material.opacity=k*.22;
      if(canPick&&d.t>.8&&Math.hypot(p.x-d.x,p.z-d.z)<PICK_R&&Math.abs(p.y-d.y)<2){
        st.own.push(d.id);if(st.eq.length<MAX_EQ)st.eq.push(d.id);save();remove(d);render();onPick&&onPick(d.id,has(d.id));}
    }
  }
  // equip toggle: a third one replaces the one equipped longest
  function toggle(id){if(!st.own.includes(id))return;
    const i=st.eq.indexOf(id);if(i>=0)st.eq.splice(i,1);else{st.eq.push(id);if(st.eq.length>MAX_EQ)st.eq.shift();}
    save();render();onPick&&onPick(null);}
  function render(){
    if(btn){btn.classList.toggle('on',st.own.length>0);btn.innerHTML='巻<small>'+(st.eq.map(id=>SCROLLS[id].k).join('')||'—')+'</small>';}
    if(!panel)return;
    const list=panel.querySelector('.list');if(!list)return;
    list.innerHTML=Object.keys(SCROLLS).map(id=>{const S=SCROLLS[id],o=st.own.includes(id),e=has(id);
      return '<button data-id="'+id+'" class="scr'+(o?'':' locked')+(e?' eq':'')+'" style="--c:#'+S.col.toString(16).padStart(6,'0')+'">'+
        '<b>'+(o?S.k:'？')+'</b><span>'+(o?S.name:'Unknown scroll')+'<small>'+(o?S.desc:'Dropped by '+S.from)+'</small></span><i>'+(e?'Equipped':o?'Equip':'')+'</i></button>';}).join('');
    panel.querySelector('.cnt').textContent=st.eq.length+' / '+MAX_EQ+' equipped';
  }
  if(panel){panel.addEventListener('click',e=>{const b=e.target.closest('button.scr');if(b)toggle(b.dataset.id);
    else if(e.target===panel||e.target.closest('.close'))show(false);});}
  function show(on=!panel.classList.contains('open')){if(!panel)return;render();panel.classList.toggle('open',on);}
  if(btn)btn.addEventListener('click',e=>{e.stopPropagation();show();});
  render();
  return{drop,update,has,toggle,show,isOpen:()=>!!panel&&panel.classList.contains('open'),state:st,
    reset(){for(const d of drops.slice())remove(d);}};
}
