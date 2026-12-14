// Procedural death animations for the Kachujin rig (player and ink shades share it; there
// is no Mixamo death clip). Three styles:
//   'fwd'   stagger, knees buckle to a kneel, then pitch forward onto the face
//   'back'  reel back a step, knees give, fall flat on the back with the arms thrown up
//   'kneel' (the Oni) stagger, sink onto one knee, head bowed, and stay there
// root(t) gives the root's pitch (about the body's left axis, + = forward), drop (m down) and
// slide (m along the facing); the caller applies them (root.rotation.order = 'YXZ',
// rotation.x = pitch). pose(t,face) bends bones in WORLD space about that same axis, on top
// of whatever the mixer left, so call it after mixer.update and call undo() before the next
// one (r128's mixer skips unchanged bones, so offsets would pile up otherwise).
import * as THREE from 'three';

const cl=x=>x<0?0:x>1?1:x;
const ease=x=>{x=cl(x);return x*x*(3-2*x);};
const eIn=x=>{x=cl(x);return x*x;};
const eOut=x=>{x=cl(x);return 1-(1-x)*(1-x);};
const bump=(t,a,d,h)=>t>a&&t<a+d?h*Math.sin((t-a)/d*Math.PI):0;   // the bounce on impact
// when each style hits the ground (callers use it for the impact splash)
export const DEATH_LAND={fwd:1.25,back:.92,kneel:.95};

export function createDeath(model){
  const B={},want={lUp:/LeftUpLeg$/,rUp:/RightUpLeg$/,lLow:/LeftLeg$/,rLow:/RightLeg$/,lFoot:/LeftFoot$/,
    spine:/Spine$/,spine1:/Spine1$/,spine2:/Spine2$/,neck:/Neck$/,head:/Head$/,lArm:/LeftArm$/,rArm:/RightArm$/};
  model.traverse(o=>{if(o.isBone)for(const k in want)if(!B[k]&&want[k].test(o.name))B[k]=o;});
  const saved=[],pq=new THREE.Quaternion(),wq=new THREE.Quaternion(),q=new THREE.Quaternion(),ax=new THREE.Vector3();
  const v1=new THREE.Vector3(),v2=new THREE.Vector3();
  function rot(bone,a){
    if(!bone||Math.abs(a)<1e-5)return;
    saved.push([bone,bone.quaternion.clone()]);
    bone.parent.getWorldQuaternion(pq);bone.getWorldQuaternion(wq);
    q.setFromAxisAngle(ax,a);bone.quaternion.copy(pq.invert().multiply(q.multiply(wq)));
  }
  let style='fwd',shin=.45;
  return{
    get style(){return style;},
    start(st){style=st;B.lLow.getWorldPosition(v1);B.lFoot.getWorldPosition(v2);shin=v1.distanceTo(v2);},
    undo(){for(let i=saved.length-1;i>=0;i--)saved[i][0].quaternion.copy(saved[i][1]);saved.length=0;},
    root(t){
      if(style==='fwd'){const k=ease((t-.15)/.5),p=eIn((t-.75)/.5);
        return{pitch:1.3*p-bump(t,1.25,.28,.07),drop:shin*.9*k*(1-.35*p),slide:.15*p};}
      if(style==='back'){const s=eOut(t/.35),p=eIn((t-.3)/.62),k=ease((t-.2)/.5);
        return{pitch:-1.42*p+bump(t,.92,.26,.08),drop:shin*.3*k,slide:-.35*s-.1*p};}
      const s=eOut(t/.4),k=ease((t-.3)/.6);                                 // kneel
      return{pitch:.1*k+bump(t,.9,.25,.04),drop:shin*.92*k,slide:-.25*s};
    },
    pose(t,face,reach=0){ // reach: 'kneel' with the left hand held out (lifting a friend, main.js RESCUE)
      ax.set(Math.cos(face),0,-Math.sin(face));   // the body's left: + bends forward / swings a limb back
      if(style==='fwd'){const k=ease((t-.15)/.5),p=eIn((t-.75)/.5),r=Math.sin(cl(t/.3)*Math.PI)*.3;
        for(const s of['l','r']){rot(B[s+'Up'],-.25*k);rot(B[s+'Low'],1.5*k);}
        rot(B.spine,.25*k*(1-p)-r);rot(B.spine1,.2*k*(1-.6*p));rot(B.spine2,.1*k);
        rot(B.neck,.2*k);rot(B.head,.25*k-.6*p);
        rot(B.lArm,.35*p);rot(B.rArm,.25*p);
      }else if(style==='back'){const s=eOut(t/.35),p=eIn((t-.3)/.62),k=ease((t-.2)/.5);
        for(const [sd,f] of[['l',1],['r',.8]]){rot(B[sd+'Up'],-.85*k*f);rot(B[sd+'Low'],1.2*k*f);}
        rot(B.spine,-.3*s*(1-p)+.15*p);rot(B.spine1,.12*p);rot(B.neck,-.2*s+.15*p);rot(B.head,-.25*s*(1-p)+.2*p);
        rot(B.lArm,-1.1*p);rot(B.rArm,-.8*p);
      }else{const k=ease((t-.3)/.6),r=Math.sin(cl(t/.4)*Math.PI)*.3;
        rot(B.lUp,-.15*k);rot(B.lLow,1.5*k);                                  // left knee down
        rot(B.rUp,-1.35*k);rot(B.rLow,1.4*k);                                 // right knee up
        rot(B.spine,.3*k-r);rot(B.spine1,.25*k);rot(B.spine2,.12*k);rot(B.neck,.25*k);rot(B.head,.4*k);
        rot(B.lArm,-(.15+.95*reach)*k);
      }
    },
  };
}
