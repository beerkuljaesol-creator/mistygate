// Online play: everyone who has the game open sees the others as live avatars.
// Transport: the Claude artifact `room` capability (presence = each player's latest state, sent
// ~10 times a second); without it (local dev server) a BroadcastChannel between tabs of the same
// browser stands in, so two tabs on localhost play together; a friends room (src/rooms.js, WebRTC) takes over while joined. In a friends room the foes are shared too (`x`, src/coop.js);
// over the other transports each player fights their own copy of the world. Other players' stars are drawn but harmless.
// Presence packet (all absolute, so a dropped one costs nothing):
//   {v, who, name, zone, p:[x,y,z], b:[bx,by,bz,pitch,yaw], h:[hips x,y,z], q:'base64 int8 quats',
//    n:boneCount, k:[katana px,py,pz,qx,qy,qz,qw]|0, s:[[id,px,py,pz,dx,dy,dz,speed],...]}
// Values from other players are untrusted: numbers are clamped/validated, the name is set with
// textContent and cut to 16 characters.
import * as THREE from 'three';

export const ONLINE={rate:10,stale:4,smooth:16,maxShots:10,maxFx:16,tagUp:{wanderer:.42,shinobi:.38,archer:.46,onmyoji:.54,rasetsu:.62}};
// 決闘 duels: both players press G near each other (DUEL.ask m) -> countdown -> a fight on a separate duel HP
// (DUEL.hp; the real HP is untouched). Hits are decided by the ATTACKER (its blade/arrows/stars hit the
// opponent's avatar, which is a combat target while the duel is on) and listed in its presence `d.hits`;
// the defender applies them through its own playerAPI.hurt (parry / dodge / Mikiri / Iai / Kawarimi all
// work, a little late). At 0 the loser sends st 'lost'. Leaving the zone, going stale or > DUEL.leash m = abandoned.
export const DUEL={hp:200,ask:5,leash:40,count:3,maxHits:12,keepLost:2.5,dps:150};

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
export function createOnline({scene,cam,makeAvatar,local,shuriken,labels,statusEl,combat=null,onDuel=null,onDuelHit=null,rooms=null,onFx=null}){
  let myId='';
  const D={st:'',to:'',hp:DUEL.hp,t:0,n:0,hits:[],asked:new Set()};
  const duelReset=()=>{D.st='';D.drew=false;D.to='';D.hp=DUEL.hp;D.t=0;D.hits.length=0;};
  // the opponent as a combat target (one object, re-pointed at the current opponent)
  const foe={pos:new THREE.Vector3(),r:.38,h:[.1,1.85],hp:DUEL.hp,max:DUEL.hp,barH:2.2,enemy:true,duel:true,
    alive(){return D.st==='on'&&peers.has(D.to);},
    hurt(amt,p,dir,big){if(D.st!=='on')return;D.hits.push([++D.n,D.to,Math.max(0,Math.min(120,Math.round(amt))),big?1:0,r3(dir.x),r3(dir.z)]);if(D.hits.length>DUEL.maxHits)D.hits.shift();}};
  if(combat)combat.addTarget(foe);
  // what the defender's hurt() sees as the attacker
  const srcOf=P=>({duel:true,name:String(P.state&&P.state.name||'Player').slice(0,16),pos:P.root?P.root.position:foe.pos,face:P.bod?P.bod.rotation.y:0,r:.38,
    alive:()=>true,parried(){},addPosture(){}});
  let tr=null,seq=0,sendT=0,shotId=1,fxId=1;const shots=[],fxs=[]; // fxs: [[id,kind,...numbers]] effects the others draw (visual only)
  const peers=new Map(); // id -> {who, av, root, bod, bones, katana, tag, state, lastShot, loading}
  const NO_HIT={hit:{has:()=>true,add(){}},dmg:[0,0]}; // other players' stars never hit our foes
  const _v=new THREE.Vector3(),_q=new THREE.Quaternion(),_d=new THREE.Vector3();
  let count=1;
  function setStatus(){if(!statusEl)return;const away=tr&&tr.kind==='p2p'&&rooms.state!=='on';
    statusEl.textContent=away?(rooms.msg==='lost'?'Reconnecting to ':'Joining ')+rooms.code+'…':!tr?(rooms&&rooms.ok?'Play with friends':'Offline'):(tr.kind==='local'?'Local test':tr.kind==='p2p'?'Room '+rooms.code:'Online')+' · '+count+(count===1?' player':' players');
    statusEl.classList.toggle('on',!!tr&&!away);}
  // the friends room (src/rooms.js) takes over from the base transport while one is joined
  let base=null;
  function use(t){if(tr===t){setStatus();return;}if(tr&&tr.close)tr.close();for(const P of [...peers.values()])drop(P);if(D.st)duelReset();myId='';count=1;tr=t;setStatus();if(t)t.onPeers(list=>tr===t&&onList(list));}
  const pick=()=>use(rooms&&rooms.state!=='off'?rooms.transport:base);
  openRoom().then(t=>{base=t;pick();});
  if(rooms){rooms.onChange(pick);pick();}
  function onList(list){
    const live=new Set();count=1;
    for(const p of list){if(p.you&&p.id)myId=p.id;if(p.you||!p.id)continue;const s=p.state;if(!s||s.v!==1)continue;live.add(p.id);count++;
      let P=peers.get(p.id);if(!P){P={id:p.id,lastShot:0,state:null};peers.set(p.id,P);}
      P.state=s;P.seen=performance.now();}
    for(const [id,P] of peers)if(!live.has(id))drop(P);
    setStatus();}
  // take an avatar out and free its GPU memory (a geometry still used elsewhere is simply uploaded again)
  function unroot(P){if(!P.root)return;scene.remove(P.root);P.root.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.skeleton&&o.skeleton.boneTexture){o.skeleton.boneTexture.dispose();o.skeleton.boneTexture=null;}});P.root=null;}
  function drop(P){unroot(P);if(P.tag)P.tag.remove();peers.delete(P.id);}
  function build(P,who){
    P.who=who;P.loading=true;unroot(P);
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
    const L=local(true);if(!L)return;
    const n=L.bones.length,u=new Int8Array(n*4);
    for(let i=0;i<n;i++){const q=L.bones[i].quaternion,o=i*4;u[o]=Math.round(q.x*127);u[o+1]=Math.round(q.y*127);u[o+2]=Math.round(q.z*127);u[o+3]=Math.round(q.w*127);}
    const k=L.katana?[...L.katana.position.toArray(),...L.katana.quaternion.toArray()].map(r3):0;
    tr.presence({v:1,who:L.who,name:L.name,zone:L.zone,p:L.pos.toArray().map(r3),
      b:[r3(L.body.position.x),r3(L.body.position.y),r3(L.body.position.z),r3(L.body.rotation.x),r3(L.body.rotation.y)],
      h:L.hips?L.hips.position.toArray().map(r3):0,q:b64(new Uint8Array(u.buffer)),n,k,s:shots.slice(),e:fxs.slice(),x:L.x||0,d:D.st?{to:D.to,st:D.st,hp:Math.max(0,Math.round(D.hp)),hits:D.hits.slice()}:0,t:++seq});
  }
  // a star we threw: listed in the next few packets so the others draw it too
  function shot(p,d,speed){shots.push([shotId++,...p.toArray().map(r3),...d.toArray().map(r3),r3(speed)]);if(shots.length>ONLINE.maxShots)shots.shift();}
  function fx(k,a){fxs.push([fxId++,k,...a.map(r3)]);if(fxs.length>ONLINE.maxFx)fxs.shift();}
  function update(dt){
    send(dt);
    const L=local(),myZone=L&&L.zone,k=1-Math.exp(-dt*ONLINE.smooth);
    duelTick(dt,L,myZone);
    for(const P of peers.values()){
      const s=P.state;if(!s)continue;
      const who=['shinobi','archer','onmyoji','rasetsu'].includes(s.who)?s.who:'wanderer';
      if(P.who!==who&&!P.loading)build(P,who);
      const here=s.zone===myZone;
      if(Array.isArray(s.e)){for(const a of s.e.slice(-ONLINE.maxFx)){if(!Array.isArray(a)||a.length<2)continue;const id=num(a[0]);if(id<=(P.lastFx||0))continue;P.lastFx=id;
        if(here&&P.root&&P.fxPrimed&&onFx&&typeof a[1]==='string'){try{onFx(a[1],a.slice(2,10).map(v=>num(v)),P);}catch(e){console.warn('fx',e);}}}P.fxPrimed=true;} // effects they made: each once, drawn only in the same zone (seen even while their body loads)
      if(!P.root)continue;P.root.visible=here;
      if(P.tag){P.tag.textContent=String(s.name||'Player').slice(0,16)+(s.x&&num(s.x.dn)>0?' · 助 '+Math.ceil(Math.min(99,num(s.x.dn))):'');P.tag.classList.toggle('down',!!(s.x&&num(s.x.dn)>0));P.tag.style.display=here?'':'none';}
      if(!here)continue;
      // stars they threw (visual only)
      if(Array.isArray(s.s))for(const a of s.s.slice(-ONLINE.maxShots)){if(!Array.isArray(a)||a.length<8)continue;const id=num(a[0]);if(id<=P.lastShot)continue;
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
  // ---- 決闘 -------------------------------------------------------------------------------
  const dOf=P=>{const d=P&&P.state&&P.state.d;return d&&typeof d==='object'?d:null;};
  function near(L,maxD){let best=null,bd=maxD;for(const P of peers.values()){if(!P.root||!P.state||P.state.zone!==L.zone)continue;
    const d=P.root.position.distanceTo(L.pos);if(d<bd){bd=d;best=P;}}return best;}
  // G: challenge the nearest player (or accept their challenge); again = withdraw
  function duelAsk(){const L=local();if(!L||!myId)return'offline';
    if(D.st==='on'||D.st==='count'||D.st==='lost')return'busy';
    if(D.st==='ask'){duelReset();onDuel&&onDuel('withdraw');return'withdraw';}
    let P=null;for(const Q of peers.values()){const d=dOf(Q);if(d&&d.to===myId&&d.st==='ask'&&Q.root&&Q.state.zone===L.zone&&Q.root.position.distanceTo(L.pos)<DUEL.ask){P=Q;break;}} // accept a pending challenge first
    P=P||near(L,DUEL.ask);if(!P){onDuel&&onDuel('none');return'none';}
    D.st='ask';D.to=P.id;D.hits.length=0;onDuel&&onDuel('ask',srcOf(P).name);return'ask';}
  function duelTick(dt,L,zone){
    const now0=performance.now();
    // challenges addressed to us (a card once per challenger until they withdraw)
    for(const P of peers.values()){const d=dOf(P);const asking=d&&d.to===myId&&d.st==='ask'&&P.state.zone===zone;
      if(asking&&!D.st&&!D.asked.has(P.id)&&now0-(P.askCard||-1e9)>10000){D.asked.add(P.id);P.askCard=now0;onDuel&&onDuel('asked',srcOf(P).name);} // one card per challenger per 10 s
      if(!asking)D.asked.delete(P.id);}
    if(!D.st)return;
    const P=peers.get(D.to),d=dOf(P);
    const gone=!P||!P.root||!L||P.state.zone!==zone||performance.now()-(P.seen||0)>ONLINE.stale*1000||P.root.position.distanceTo(L.pos)>(D.st==='ask'?12:DUEL.leash);
    if(D.st==='lost'){ // both fell at once: their packet says 'lost' too -> a draw
      if(!D.drew&&d&&d.to===myId&&d.st==='lost'){D.drew=true;onDuel&&onDuel('draw',srcOf(P).name);}
      D.t-=dt;if(D.t<=0)duelReset();return;}
    if(gone){const was=D.st;duelReset();if(was!=='ask')onDuel&&onDuel('abandon');return;}
    if(D.st==='ask'){if(d&&d.to===myId&&(d.st==='ask'||d.st==='count')){D.st='count';D.t=DUEL.count;D.hp=DUEL.hp;P.lastHit=Math.max(0,...(Array.isArray(d.hits)?d.hits.map(h=>num(h[0])):[0]));onDuel&&onDuel('count',srcOf(P).name);}return;}
    if(D.st==='count'){if(!d||d.to!==myId||!['ask','count','on'].includes(d.st)){duelReset();onDuel&&onDuel('abandon');return;}D.t-=dt;if(D.t<=0){D.st='on';onDuel&&onDuel('start',srcOf(P).name);}return;}
    // on: the opponent as a target, their hits on us, their defeat
    D.cap=Math.min(DUEL.dps*1.6,(D.cap??DUEL.dps)+dt*DUEL.dps);
    foe.pos.copy(P.root.position);foe.hp=Math.max(0,Math.min(DUEL.hp,num(d&&d.hp,DUEL.hp)));
    if(!d||d.to!==myId||!d.st){duelReset();onDuel&&onDuel('abandon');return;}
    if(d.st==='lost'){duelReset();onDuel&&onDuel('win',srcOf(P).name);return;} // (if we fall in the same moment, our 'lost' makes theirs a draw)
    if(Array.isArray(d.hits))for(const h of d.hits.slice(-DUEL.maxHits)){if(!Array.isArray(h)||h.length<6)continue;const n=num(h[0]);if(n<=(P.lastHit||0))continue;P.lastHit=n;
      if(String(h[1])!==myId)continue;let amt=Math.max(0,Math.min(120,num(h[2])));amt=Math.min(amt,D.cap);D.cap-=amt;if(amt<=0)continue; // trust-based: at most DUEL.dps a second gets through
      onDuelHit&&onDuelHit(amt,!!h[3],new THREE.Vector3(num(h[4]),0,num(h[5])),srcOf(P));}
  }
  // our duel HP takes a blow (main.js playerAPI.hurt routes duel blows here)
  // we died (to a foe, a fall...) mid-duel: that is a loss
  function duelForfeit(){if(D.st==='on'||D.st==='count'){D.st='lost';D.t=DUEL.keepLost;onDuel&&onDuel('lose');}}
  function duelDamage(amt){if(D.st!=='on')return;D.hp=Math.max(0,D.hp-amt);if(D.hp<=0){D.st='lost';D.t=DUEL.keepLost;onDuel&&onDuel('lose');}}
  return{update,shot,fx,duelAsk,duelDamage,duelForfeit,canDuel(){const L=local();return !!(L&&myId&&(D.st==='ask'||(!D.st&&near(L,DUEL.ask))));},get duel(){return{st:D.st,hp:D.hp,foeHp:foe.hp,to:D.to,t:D.t};},get myId(){return myId;},get peers(){return peers;},get count(){return count;},get kind(){return tr&&tr.kind;}};
}
