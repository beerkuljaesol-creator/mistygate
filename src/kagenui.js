// 影縫い Kage-nui (the Yumitori's skill 3) visuals + who is pinned: a foe hit by one of its arrows has its SHADOW
// stitched to the ground: an ink stain with a red-gold 縫 seal under its feet, an arrow standing in it. While a pin
// holds, `slowAt` gives the share of time left to that foe (enemies.js setSlowField). The leap, the arrows and the
// aim are in main.js (NUI / SKILLS.nui).
// createKageNui({scene,noInk,groundH,arrow,mat}) -> {pin(target,life,k), slowAt(x,z,e), list() (for co-op), update(dt), reset()}
import * as THREE from 'three';

function sealTexture(){
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.translate(128,128);
  const gr=g.createRadialGradient(0,0,10,0,0,122);gr.addColorStop(0,'rgba(8,5,8,.95)');gr.addColorStop(.7,'rgba(10,6,9,.85)');gr.addColorStop(1,'rgba(10,6,9,0)');
  g.fillStyle=gr;g.beginPath();for(let i=0;i<=72;i++){const a=i/72*Math.PI*2,r=100+12*Math.sin(a*5+1)+9*Math.sin(a*11);g.lineTo(Math.cos(a)*r,Math.sin(a)*r);}g.fill(); // the shadow, run like ink
  g.strokeStyle='#ff5a2c';g.lineWidth=5;g.setLineDash([17,10]);g.beginPath();g.arc(0,0,82,0,Math.PI*2);g.stroke(); // the stitches
  g.setLineDash([]);g.fillStyle='#ffb04a';g.font='bold 92px "Yu Mincho","MS Mincho","Noto Serif JP",serif';g.textAlign='center';g.textBaseline='middle';g.fillText('縫',0,6);
  const t=new THREE.CanvasTexture(c);t.anisotropy=4;return t;}

export function createKageNui({scene,noInk,groundH,arrow,mat,size=6}){
  const fx=new THREE.Group();scene.add(fx);noInk.push(fx);
  const tex=sealTexture(),geo=new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2),pins=[];
  for(let i=0;i<size;i++){
    const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}));
    const a=new THREE.Mesh(arrow,mat);a.rotation.set(Math.PI-.35,0,.25,'YXZ');m.visible=a.visible=false;fx.add(m);scene.add(a);
    pins.push({m,a,e:null,t:0,life:0,k:1});}
  const off=p=>{p.e=null;p.m.visible=p.a.visible=false;};
  return{
    pin(e,life,k){
      const p=pins.find(q=>q.e===e)||pins.find(q=>!q.e)||pins.reduce((a,b)=>a.life-a.t<b.life-b.t?a:b);
      Object.assign(p,{e,t:0,life,k});const s=Math.max(.8,(e.r||.4)*2);p.m.scale.setScalar(s);p.m.rotation.y=Math.random()*6;p.s=s;p.m.visible=p.a.visible=true;},
    slowAt(x,z,e){for(const p of pins)if(p.e&&p.e===e)return p.k;return 1;},
    list(){const o=[];for(const p of pins)if(p.e)o.push([Math.round(p.e.pos.x*100)/100,Math.round(p.e.pos.z*100)/100,p.k]);return o.length?o:0;},
    update(dt){for(const p of pins){if(!p.e)continue;p.t+=dt;
      if(p.t>=p.life||!p.e.alive()){off(p);continue;}
      const P=p.e.pos,y=groundH(P.x,P.z),grow=Math.min(1,p.t/.14),out=Math.min(1,(p.life-p.t)/.35);
      p.m.position.set(P.x,y+.13,P.z);p.m.scale.setScalar(p.s*(1.5-.5*grow));p.m.material.opacity=grow*out*.92;
      p.a.position.set(P.x-p.s*.62,y+.70*(.6+.4*grow)+(1-grow)*1.2,P.z-p.s*.35);p.a.scale.setScalar(Math.max(.01,out));}},
    reset(){pins.forEach(off);},
  };
}
