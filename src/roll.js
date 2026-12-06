// Procedural dodge roll (the Shinobi's passive): no clip, same scheme as death.js. Crouch and
// tuck (thighs to the chest, heels to the seat, back rounded, chin in, arms hugging the shins),
// one full forward somersault of the root about the tucked ball's centre, then unfold and stand.
// root(t) -> {pitch (rad about the body's left axis, + = forward), up, fwd (m, body frame)},
// pose(t,face) bends bones in WORLD space after mixer.update; undo() before the next one.
import * as THREE from 'three';

const cl=x=>x<0?0:x>1?1:x;
const ease=x=>{x=cl(x);return x*x*(3-2*x);};
// timing (s): tuck in, the turn, unfold
export const ROLL={dur:.62,tuck:[0,.13],spin:[.07,.5],open:[.44,.62],h:.95,drop:.55,dist:2.3};

export function createRoll(model){
  const B={},want={lUp:/LeftUpLeg$/,rUp:/RightUpLeg$/,lLow:/LeftLeg$/,rLow:/RightLeg$/,
    spine:/Spine$/,spine1:/Spine1$/,spine2:/Spine2$/,neck:/Neck$/,head:/Head$/,
    lArm:/LeftArm$/,rArm:/RightArm$/,lFore:/LeftForeArm$/,rFore:/RightForeArm$/};
  model.traverse(o=>{if(o.isBone)for(const k in want)if(!B[k]&&want[k].test(o.name))B[k]=o;});
  const feet=[],v=new THREE.Vector3();model.traverse(o=>{if(o.isBone&&/(Left|Right)(Foot|ToeBase)$/.test(o.name))feet.push(o);});
  const saved=[],pq=new THREE.Quaternion(),wq=new THREE.Quaternion(),q=new THREE.Quaternion(),ax=new THREE.Vector3();
  function rot(bone,a){
    if(!bone||Math.abs(a)<1e-5)return;
    saved.push([bone,bone.quaternion.clone()]);
    bone.parent.getWorldQuaternion(pq);bone.getWorldQuaternion(wq);
    q.setFromAxisAngle(ax,a);bone.quaternion.copy(pq.invert().multiply(q.multiply(wq)));
  }
  const R=ROLL;
  // how tucked (0..1) and how far round (0..2π) at time t
  const tuckW=t=>ease((t-R.tuck[0])/(R.tuck[1]-R.tuck[0]))*(1-ease((t-R.open[0])/(R.open[1]-R.open[0])));
  const spinA=t=>2*Math.PI*ease((t-R.spin[0])/(R.spin[1]-R.spin[0]));
  return{
    undo(){for(let i=saved.length-1;i>=0;i--)saved[i][0].quaternion.copy(saved[i][1]);saved.length=0;},
    // the root turns about a point R.h up (the tucked ball's centre), which sinks by R.drop
    root(t){const th=spinA(t),w=tuckW(t);
      return{pitch:th,up:R.h*(1-Math.cos(th))-R.drop*w,fwd:-R.h*Math.sin(th)};},
    // forward speed (m/s) along the roll at time t: a sine bump over the spin, integrating to R.dist
    speed(t){const a=R.spin[0]-.03,T=R.spin[1]-a+.06;return t>a&&t<a+T?R.dist*Math.PI/(2*T)*Math.sin((t-a)/T*Math.PI):0;},
    // coming out of the turn the feet must meet the ground: weight for that (0..1) and the
    // lowest foot's world height after pose()
    ground(t){return ease((spinA(t)/(2*Math.PI)-.8)/.2);},
    footY(){model.updateMatrixWorld(true);let y=1e9;for(const b of feet){b.getWorldPosition(v);y=Math.min(y,v.y);}return y;},
    pose(t,face){
      ax.set(Math.cos(face),0,-Math.sin(face));   // the body's left: + bends forward / swings a limb back
      const w=tuckW(t);if(w<1e-3)return;
      for(const s of['l','r']){rot(B[s+'Up'],-1.75*w);rot(B[s+'Low'],2.2*w);}
      rot(B.spine,.45*w);rot(B.spine1,.4*w);rot(B.spine2,.3*w);rot(B.neck,.35*w);rot(B.head,.45*w);
      rot(B.lArm,-.9*w);rot(B.rArm,-.9*w);   // reach down round the shins
    },
  };
}
