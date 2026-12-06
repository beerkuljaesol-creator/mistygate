// Online play: everyone who has the game open sees the others as live avatars.
// Transport: the Claude artifact `room` capability (presence = each player's latest state, sent
// ~10 times a second); without it (local dev server) a BroadcastChannel between tabs of the same
// browser stands in, so two tabs on localhost play together. Nothing about enemies is shared:
// each player fights their own copy of the world; other players' stars are drawn but harmless.
// Presence packet (all absolute, so a dropped one costs nothing):
//   {v, who, name, zone, p:[x,y,z], b:[bx,by,bz,pitch,yaw], h:[hips x,y,z], q:'base64 int8 quats',
//    n:boneCount, k:[katana px,py,pz,qx,qy,qz,qw]|0, s:[[id,px,py,pz,dx,dy,dz,speed],...]}
// Values from other players are untrusted: numbers are clamped/validated, the name is set with
// textContent and cut to 16 characters.
import * as THREE from 'three';

export const ONLINE={rate:10,stale:4,smooth:16,maxShots:10,tagUp:{wanderer:.42,shinobi:.32}};

const b64=u8=>{let s='';for(let i=0;i<u8.length;i++)s+=String.fromCharCode(u8[i]);return btoa(s);};
const unb64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;};
const num=(x,d=0)=>Number.isFinite(x)?x:d;
const r3=x=>Math.round(x*1000)/1000;

// a transport with presence(state) and onPeers(fn(list of {id,you,state}))
async function openRoom(){
  try{
    if(window.claude&&typeof window.claude.use==='function'){
      const room=await window.claude.use('room');
      if(room){
        const norm=raw=>{
          const arr=Array.isArray(raw)?raw:raw&&typeof raw==='object'?Object.entries(raw).map(([id,v])=>Object.assign({id},v&&typeof v==='object'?v:{})):[];
          return arr.map(p=>{if(!p||typeof p!=='object')return null;
            const st=p.presence??p.state??p.data??p.value??p;
            return{id:String(p.id??p.peerId??p.peer??p.connectionId??p.clientId??p.key??p.sessionId??''),you:!!(p.you??p.self??p.isSelf??p.me??p.mine),state:st};}).filter(Boolean);
        };
        return{kind:'room',presence:s=>{try{const r=room.presence(s);r&&r.catch&&r.catch(()=>{});}catch{}},
          onPeers:fn=>room.onPeers(raw=>fn(norm(raw)))};
      }
    }
  }catch(e){console.warn('room unavailable',e);}
  // local stand-in: tabs of this browser on the same origin
  if(typeof BroadcastChannel==='undefined')return null;
  const ch=new BroadcastChannel('misty-gate-online'),me=Math.random().toString(36).slice(2),seen=new Map();let cb=null,mine=null;
  const emit=()=>{if(!cb)return;const now=performance.now(),list=[{id:me,you:true,state:mine}];
    for(const [id,v] of seen){if(now-v.t>ONLINE.stale*1000){seen.delete(id);continue;}list.push({id,you:false,state:v.s});}cb(list);};
  ch.onmessage=e=>{const m=e.data;if(!m||m.id===me)return;if(m.bye)seen.delete(m.id);else seen.set(m.id,{s:m.s,t:performance.now()});emit();};
  addEventListener('pagehide',()=>ch.postMessage({id:me,bye:true}));
  setInterval(emit,1000);
  return{kind:'local',presence:s=>{mine=s;ch.postMessage({id:me,s});},onPeers:fn=>{cb=fn;}};
}

// makeAvatar(who) -> Promise<Object3D> (the character, like the player's own, with a katana or not);
// local() -> this player's state; shuriken = the pool (visual stars); labels = HTML container
export function createOnline({scene,cam,makeAvatar,local,shuriken,labels,statusEl}){
  let tr=null,seq=0,sendT=0,shotId=1;const shots=[];
  const peers=new Map(); // id -> {who, av, root, bod, bones, katana, tag, state, lastShot, loading}
  const NO_HIT={hit:{has:()=>true,add(){}},dmg:[0,0]}; // other players' stars never hit our foes
  const _v=new THREE.Vector3(),_q=new THREE.Quaternion(),_d=new THREE.Vector3();
  let count=1;
  function setStatus(){if(!statusEl)return;statusEl.textContent=!tr?'Offline':(tr.kind==='local'?'Local test':'Online')+' · '+count+(count===1?' player':' players');
    statusEl.classList.toggle('on',!!tr);}
  openRoom().then(t=>{tr=t;setStatus();if(!tr)return;tr.onPeers(list=>{
    const live=new Set();count=1;
    for(const p of list){if(p.you||!p.id)continue;const s=p.state;if(!s||s.v!==1)continue;live.add(p.id);count++;
      let P=peers.get(p.id);if(!P){P={id:p.id,lastShot:0,state:null};peers.set(p.id,P);}
      P.state=s;P.seen=performance.now();}
    for(const [id,P] of peers)if(!live.has(id))drop(P);
    setStatus();});});
  function drop(P){if(P.root)scene.remove(P.root);if(P.tag)P.tag.remove();peers.delete(P.id);}
  function build(P,who){
    P.who=who;P.loading=true;if(P.root){scene.remove(P.root);P.root=null;}
    makeAvatar(who).then(obj=>{
      if(!peers.has(P.id)||P.who!==who)return;
      const root=new THREE.Group(),bod=new THREE.Group();bod.rotation.order='YXZ';root.add(bod);bod.add(obj);scene.add(root);
      const bones=[];let katana=null;obj.traverse(o=>{if(o.isBone)bones.push(o);if(o.userData&&o.userData.isKatana)katana=o;});
      const head=bones.find(x=>/Head$/.test(x.name))||null;
      Object.assign(P,{root,bod,obj,bones,katana,head,loading:false,tq:null});
      if(!P.tag){P.tag=document.createElement('div');P.tag.className='ptag';labels&&labels.appendChild(P.tag);}
    }).catch(e=>{console.warn('avatar',e);P.loading=false;});
  }
  // our own state out, ~ONLINE.rate a second
  function send(dt){
    if(!tr)return;sendT-=dt;if(sendT>0)return;sendT=1/ONLINE.rate;
    const L=local();if(!L)return;
    const n=L.bones.length,u=new Int8Array(n*4);
    for(let i=0;i<n;i++){const q=L.bones[i].quaternion,o=i*4;u[o]=Math.round(q.x*127);u[o+1]=Math.round(q.y*127);u[o+2]=Math.round(q.z*127);u[o+3]=Math.round(q.w*127);}
    const k=L.katana?[...L.katana.position.toArray(),...L.katana.quaternion.toArray()].map(r3):0;
    tr.presence({v:1,who:L.who,name:L.name,zone:L.zone,p:L.pos.toArray().map(r3),
      b:[r3(L.body.position.x),r3(L.body.position.y),r3(L.body.position.z),r3(L.body.rotation.x),r3(L.body.rotation.y)],
      h:L.hips?L.hips.position.toArray().map(r3):0,q:b64(new Uint8Array(u.buffer)),n,k,s:shots.slice(),t:++seq});
  }
  // a star we threw: listed in the next few packets so the others draw it too
  function shot(p,d,speed){shots.push([shotId++,...p.toArray().map(r3),...d.toArray().map(r3),r3(speed)]);if(shots.length>ONLINE.maxShots)shots.shift();}
  function update(dt){
    send(dt);
    const L=local(),myZone=L&&L.zone,k=1-Math.exp(-dt*ONLINE.smooth);
    for(const P of peers.values()){
      const s=P.state;if(!s)continue;
      const who=s.who==='shinobi'?'shinobi':'wanderer';
      if(P.who!==who&&!P.loading)build(P,who);
      if(!P.root)continue;
      const here=s.zone===myZone;P.root.visible=here;
      if(P.tag){P.tag.textContent=String(s.name||'Player').slice(0,16);P.tag.style.display=here?'':'none';}
      if(!here)continue;
      // stars they threw (visual only)
      if(Array.isArray(s.s))for(const a of s.s){if(!Array.isArray(a)||a.length<8)continue;const id=num(a[0]);if(id<=P.lastShot)continue;
        if(P.primed)shuriken.throw(_v.set(num(a[1]),num(a[2]),num(a[3])).clone(),_d.set(num(a[4]),num(a[5]),num(a[6])).normalize().clone(),NO_HIT,Math.min(40,Math.max(5,num(a[7],26))));
        P.lastShot=Math.max(P.lastShot,id);}
      P.primed=true; // the first packet only marks stars already in flight as seen
      // position + body transform, smoothed
      const p=Array.isArray(s.p)?s.p:[0,0,0],b=Array.isArray(s.b)?s.b:[0,0,0,0,0];
      _v.set(num(p[0]),num(p[1]),num(p[2]));
      if(P.root.position.distanceToSquared(_v)>36||!P.placed){P.root.position.copy(_v);P.placed=true;}else P.root.position.lerp(_v,k);
      P.bod.position.lerp(_v.set(num(b[0]),num(b[1]),num(b[2])),k);
      P.bod.rotation.x+= (num(b[3])-P.bod.rotation.x)*k;
      const dy=Math.atan2(Math.sin(num(b[4])-P.bod.rotation.y),Math.cos(num(b[4])-P.bod.rotation.y));P.bod.rotation.y+=dy*k;
      // pose: every bone slerped toward the packet
      if(typeof s.q==='string'&&num(s.n)===P.bones.length){
        let u;try{u=new Int8Array(unb64(s.q).buffer);}catch{u=null;}
        if(u&&u.length>=P.bones.length*4)for(let i=0;i<P.bones.length;i++){const o=i*4;_q.set(u[o],u[o+1],u[o+2],u[o+3]);
          if(_q.lengthSq()<1)continue;_q.normalize();P.bones[i].quaternion.slerp(_q,k);}
      }
      if(Array.isArray(s.h)){const hips=P.bones.find(x=>/Hips$/.test(x.name));if(hips)hips.position.lerp(_v.set(num(s.h[0]),num(s.h[1]),num(s.h[2])),k);}
      if(P.katana&&Array.isArray(s.k)&&s.k.length===7){P.katana.position.lerp(_v.set(num(s.k[0]),num(s.k[1]),num(s.k[2])),k);
        _q.set(num(s.k[3]),num(s.k[4]),num(s.k[5]),num(s.k[6],1));if(_q.lengthSq()>.5){_q.normalize();P.katana.quaternion.slerp(_q,k);}}
      // name tag just over the head: follows the head bone (jumps, rolls, crouches), lifted
      // past the skull (+ the Wanderer's jingasa)
      if(P.tag){if(P.head){P.head.getWorldPosition(_v);_v.y+=ONLINE.tagUp[P.who]||.3;}else{_v.copy(P.root.position);_v.y+=2;}
        _v.project(cam);
        const on=_v.z<1&&Math.abs(_v.x)<1.1&&Math.abs(_v.y)<1.1;P.tag.style.visibility=on?'visible':'hidden';
        if(on)P.tag.style.transform=`translate(${((_v.x+1)/2*innerWidth).toFixed(1)}px,${((1-_v.y)/2*innerHeight).toFixed(1)}px) translate(-50%,-100%)`;}
    }
  }
  return{update,shot,get count(){return count;},get kind(){return tr&&tr.kind;}};
}
