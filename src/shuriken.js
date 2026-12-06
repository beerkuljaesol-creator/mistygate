// Shuriken (the Shinobi's throwing stars): a four-pointed steel star like the user's reference
// photo (straight bevelled blades, deep round notches between them, a hole in the middle,
// brushed steel), and a pool of thrown ones that fly spinning flat, hit combat targets
// (stick in them for a moment), stick into the ground or rocks, then shrink away.
// createShuriken({scene,noInk,combat,groundH,solids}) -> {held(pos,q|null), throw(p,dir,att,speed), update(dt), reset()}
import * as THREE from 'three';

// R = tip radius in metres (a real one is ~6 cm; drawn bigger so it reads at game distance)
export function shurikenGeometry(R=.13){
  const P=(r,a)=>new THREE.Vector2(Math.cos(a)*r*R,Math.sin(a)*r*R);
  const s=new THREE.Shape(),SH=.46,OFF=.42,C=.17;
  for(let k=0;k<4;k++){
    const a=Math.PI/4+k*Math.PI/2,a2=a+Math.PI/2,tip=P(1,a);
    if(k===0)s.moveTo(tip.x,tip.y);
    const s1=P(SH,a+OFF),c=P(C,a+Math.PI/4),s2=P(SH,a2-OFF),t2=P(1,a2);
    s.lineTo(s1.x,s1.y);s.quadraticCurveTo(c.x,c.y,s2.x,s2.y);s.lineTo(t2.x,t2.y);
  }
  const hole=new THREE.Path();hole.absarc(0,0,.11*R,0,Math.PI*2,true);s.holes.push(hole);
  const depth=.05*R;
  const g=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelThickness:.035*R,bevelSize:.05*R,bevelSegments:1,curveSegments:10});
  g.translate(0,0,-depth/2);g.computeVertexNormals();
  return g; // star in the XY plane, normal +Z
}
// brushed steel: fine straight streaks over a light grey
function brushedTexture(){
  const S=256,c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d');
  g.fillStyle='#a9a9a5';g.fillRect(0,0,S,S);
  for(let i=0;i<900;i++){const y=Math.random()*S,v=Math.random()<.5?255:40;
    g.strokeStyle=`rgba(${v},${v},${v},${.04+Math.random()*.08})`;g.lineWidth=Math.random()*1.4+.3;
    g.beginPath();const x=Math.random()*S;g.moveTo(x-80,y);g.lineTo(x+80,y+(Math.random()-.5)*3);g.stroke();}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(4,4);t.rotation=.6;return t;
}

export function createShuriken({scene,noInk,combat,groundH,solids,size=18}){
  const geo=shurikenGeometry();
  const mat=new THREE.MeshPhongMaterial({color:0xe2e2dc,specular:0xc8c8c0,shininess:60,emissive:0x3a3a38,map:brushedTexture()});
  // NOT in noInk: a solid object must be in the outline pass, else the edges of whatever is
  // behind it get drawn over it
  const root=new THREE.Group();scene.add(root);
  const make=()=>{const m=new THREE.Mesh(geo,mat);m.castShadow=true;m.visible=false;m.rotation.order='YXZ';root.add(m);return m;};
  const hand=make();
  // faint flat motion streak behind each flying star (it's small and fast), an FX in noInk
  const fx=new THREE.Group();scene.add(fx);noInk&&noInk.push(fx);
  const tailGeo=new THREE.PlaneGeometry(.17,1,1,1);tailGeo.rotateX(-Math.PI/2);tailGeo.translate(0,0,-.5);
  const tailMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:'varying vec2 vu;void main(){vu=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 vu;void main(){float e=1.-abs(vu.x-.5)*2.;float a=1.-vu.y;gl_FragColor=vec4(1.,.98,.92,a*a*e*.55);}'}); // vu.y=0 at the star
  const pool=[];for(let i=0;i<size;i++)pool.push({tail:(()=>{const t=new THREE.Mesh(tailGeo,tailMat);t.visible=false;t.frustumCulled=false;fx.add(t);return t;})(),m:make(),v:new THREE.Vector3(),prev:new THREE.Vector3(),age:0,state:'off',spin:0,
    life:0,att:null,tgt:null,off:new THREE.Vector3()});
  let pi=0;const _p=new THREE.Vector3(),_d=new THREE.Vector3(),GRAV=3.2,SPIN=38;

  // the star in the hand during the wind-up (q = world orientation, null hides it)
  function held(pos,q){hand.visible=!!pos;if(!pos)return;hand.position.copy(pos);hand.quaternion.copy(q);hand.scale.setScalar(1);}
  function throwOne(p,dir,att,speed=26){
    const s=pool[pi++%pool.length];
    s.state='fly';s.age=0;s.att=att;s.tgt=null;s.v.copy(dir).normalize().multiplyScalar(speed);
    s.m.position.copy(p);s.prev.copy(p);s.m.visible=true;s.m.scale.setScalar(1);
    s.yaw=Math.atan2(dir.x,dir.z);s.bank=(Math.random()-.5)*.25;s.spin=Math.random()*6;
    return s;
  }
  // first point of segment a->b inside a target's hit cylinder
  function segHit(a,b,t,out){
    for(let i=1;i<=5;i++){out.lerpVectors(a,b,i/5);const y=out.y-t.pos.y;
      if(y>t.h[0]-.1&&y<t.h[1]+.05&&Math.hypot(out.x-t.pos.x,out.z-t.pos.z)<t.r+.12)return true;}
    return false;
  }
  function stick(s,life){s.state='stuck';s.age=0;s.life=life;s.tail.visible=false;}
  function update(dt){
    for(const s of pool){
      if(s.state==='off')continue;const m=s.m;s.age+=dt;
      if(s.state==='fly'){
        s.prev.copy(m.position);s.v.y-=GRAV*dt;m.position.addScaledVector(s.v,dt);s.spin+=SPIN*dt;
        // flat, spinning about its own axis, banked a little and pitched along the flight path
        m.rotation.set(-Math.PI/2+Math.atan2(s.v.y,Math.hypot(s.v.x,s.v.z))*.6+s.bank,s.yaw,s.spin);
        s.tail.visible=true;s.tail.position.copy(m.position);s.tail.rotation.set(0,Math.atan2(s.v.x,s.v.z),0);
        s.tail.scale.set(1,1,Math.min(1.3,s.age*s.v.length()));
        let hit=null;
        for(const t of combat.targets){if(!t.alive()||s.att.hit.has(t))continue;if(segHit(s.prev,m.position,t,_p)){hit=t;break;}}
        if(hit){
          _d.copy(s.v).setY(0).normalize();
          m.position.copy(_p).addScaledVector(_d,-.04);combat.hit(s.att,hit,_p.clone(),_d.clone());
          s.tgt=hit;s.off.subVectors(m.position,hit.pos);stick(s,.9);continue;
        }
        const gy=groundH(m.position.x,m.position.z);
        if(m.position.y<=gy+.03&&m.position.y>gy-.6){ // into the ground, tilted along the flight
          m.position.y=gy+.03;m.rotation.x=-Math.PI/2+.45;stick(s,2.2);continue;}
        let blocked=false;for(const c of solids){if(c.r>.05&&Math.hypot(m.position.x-c.x,m.position.z-c.z)<c.r&&m.position.y<gy+2.6){blocked=true;break;}}
        if(blocked){m.position.copy(s.prev);stick(s,2.2);continue;}
        if(s.age>2.5){s.state='off';m.visible=false;s.tail.visible=false;}
      }else{ // stuck: ride along with the target, then shrink away
        if(s.tgt){if(!s.tgt.alive())s.age=Math.max(s.age,s.life-.2);m.position.addVectors(s.tgt.pos,s.off);}
        const k=Math.min(1,(s.life-s.age)/.25);m.scale.setScalar(Math.max(0,k));
        if(s.age>=s.life){s.state='off';m.visible=false;}
      }
    }
  }
  function reset(){for(const s of pool){s.state='off';s.m.visible=false;s.tail.visible=false;}hand.visible=false;}
  return{held,throw:throwOne,update,reset,geo,mat};
}
