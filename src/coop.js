// 共闘 Co-op: friends in a room (src/rooms.js, transport 'p2p') fight the SAME foes.
// Per area one player LEADS: their enemies.js runs the real simulation with the friends as extra targets and
// puts a snapshot in every presence packet; the others FOLLOW (enemies.js setFollow/apply). No server and no
// fixed host: whoever is in the area first leads; if they leave, pause, freeze (no packet for `stale` s) or
// drop out, the next one takes over from the bodies as they stand. Two leaders at once (two worlds that just
// met, a hiccup): the higher `term` keeps it, then the longer reign, then the lower id.
//   x = {cy (輪廻 cycle), z (area), al (alive), aw (paused), kf (Kekkai field), kp (Kage-nui pins), L: {t:term, a:seconds led, ...snapshot}|0,
//        up (on their feet, a cutscene included), dn: seconds left lying fallen and waiting for a friend | 0, rv: [id, 0..1] lifting that friend | 0,
//        k: {area: bit mask of the slain, arc: archers}, q: [[n, type, area, ...], ...]}
// q = messages, repeated for `keep` s because the channel drops packets; each receiver takes every n once.
//   to the leader: h hit, p parried, a posture, b bell      from the leader: H blow on a player, x effect, s sound, d deathblow
//   to everyone in the area: r hit on a shadow archer
// The slain are a union over the room (nobody re-forms), so gates open for all. A blow on a friend goes to THEIR
// playerAPI.hurt: parry, dodge, Mikiri, Iai and Kawarimi work on their own screen. Only players on the same 輪廻
// cycle share foes. Everything from a peer is untrusted: numbers checked, names whitelisted, amounts capped.
import * as THREE from 'three';

export const COOP={stale:1.5,vacant:.4,keep:.7,maxQ:60,bossHp:.5,maxHit:400,maxBlow:150};
const num=(x,d=0)=>Number.isFinite(x)?x:d;

// zones: {area: ()=>its createEnemies set or null}; me(): {zone, alive, away, kf:[x,z]|0, kp:[[x,z,share]]|0}
export function createCoop({zones,me,online,cycle=0,kekkai={r:0,slow:1},onHurt,onSlain,onDeathblow,onGift,onTogether}){
  let cur='',leads=false,term=1,since=0,vacant=0,clash=0,mates=[],proxies=[],leader=null,alone=true,n=Date.now(),arc=null,remoteHit=false,met=false;
  const q=[],slain={},gifted={},_d=new THREE.Vector3();
  const rank=id=>id==='host'?'':id; // the room's host first
  const send=(type,z,...a)=>{if(!mates.length)return;q.push([++n,type,z,...a]);q[q.length-1].at=performance.now();if(q.length>COOP.maxQ)q.shift();};
  // what a createEnemies set needs (its `net`)
  const net=z=>({leading:()=>leads&&z===cur&&mates.length>0,players:()=>leads&&z===cur?proxies:[],
    bossK:()=>z===cur?1/(1+COOP.bossHp*mates.length):1,send:(type,...a)=>{if(z===cur)send(type,z,...a);}});
  // a friend as a target of our foes
  function proxy(P){const C=P.co;if(!C.px)C.px={remote:true,id:P.id,pos:new THREE.Vector3(),alive:()=>!!C.live,
      hurt(amt,p,dir,src){const s=zones[cur]&&zones[cur](),i=s?s.list.indexOf(src):-1;if(i<0)return;
        send('H',cur,P.id,i,Math.round(amt),dir?1:0,dir?Math.round(dir.x*100)/100:0,dir?Math.round(dir.z*100)/100:0);}};
    return C.px;}
  // our side of the presence packet (online.js send)
  function pack(){
    const M=me(),now=performance.now();while(q.length&&now-q[0].at>COOP.keep*1000)q.shift();
    const set=zones[cur]&&zones[cur](),k={};
    for(const z in zones){const s=zones[z]();const m=(slain[z]||0)|(s?s.deadMask():0);if(m)k[z]=m;}
    if(arc){const m=(slain.arc||0)|arcMask();if(m)k.arc=m;}
    return{cy:cycle,z:M.zone,al:M.alive?1:0,aw:M.away?1:0,kf:M.kf||0,kp:M.kp||0,up:M.up?1:0,dn:M.dn||0,rv:M.rv||0,k,q:q.slice(),
      L:leads&&set&&cur===M.zone?{t:term,a:Math.round((now-since)/100)/10,...(mates.length?set.snapshot():{})}:0};}
  const arcMask=()=>arc.list.reduce((m,a,i)=>a.alive()?m:m|1<<i,0);
  const claim=P=>P.co.x.L&&typeof P.co.x.L==='object'&&P.co.x.z===cur?P.co.x.L:null;
  // does claim (t,a,id) beat (t2,a2,id2)?
  const beats=(t,a,id,t2,a2,id2)=>t!==t2?t>t2:Math.abs(a-a2)>3?a>a2:rank(id)<rank(id2);
  // the slain of a friend: they fall (or are simply gone) here too
  function bury(z,mask,P,first){
    if(z!=='arc'&&!Object.prototype.hasOwnProperty.call(zones,z))return;mask=num(mask)|0;
    const here=!first&&mates.length>0; // someone is fighting beside us, whoever's packet brings the news
    slain[z]=(slain[z]||0)|mask;
    if(z==='arc'){if(arc)arc.list.forEach((a,i)=>{if(!(mask>>i&1)||!a.alive())return;
        if(a.zone===cur){arcHit(a,9999,_d.set(0,0,1).clone(),true);if(here)onSlain(a);}
        else{a.hp=0;a.state='dead';a.st=99;a.landed=a.melt=true;a.solid.r=0;}});return;}
    const s=zones[z]();if(!s)return; // not built yet (Taki-dera): settle() buries them later
    for(let i=0;i<s.list.length;i++){if(!(mask>>i&1))continue;const e=s.slay(i,z===cur);if(!e)continue;
      if(z===cur&&here)onSlain(e);else{gifted[z]=true;if(z!==cur&&e.name)onGift(e,z);}}}
  function settle(){for(const z in zones){const s=zones[z](),m=slain[z]||0;if(!s||!m)continue;const d=m&~s.deadMask();if(!d)continue;
      for(let i=0;i<s.list.length;i++)if(d>>i&1){const e=s.slay(i,z===cur);if(e){gifted[z]=true;if(e.name)onGift(e,z);}}}}
  function arcHit(a,amt,dir,big){remoteHit=true;try{a.hurt(amt,a.pos,dir,big);}finally{remoteHit=false;}}
  function take(P,m){ // one message
    const type=m[1],set=zones[cur]&&zones[cur]();if(m[2]!==cur||!set)return;
    const at=(l,i)=>Number.isInteger(i)&&l[i]||null,e=at(set.list,m[3]),dir=(x,z)=>{const v=new THREE.Vector3(num(x),0,num(z));return v.lengthSq()>1e-4?v.normalize():v.set(0,0,1);};
    if(type==='r'){const a=arc&&at(arc.list,m[3]);if(a&&a.zone===cur&&a.alive()){arcHit(a,Math.max(0,Math.min(COOP.maxHit,num(m[4]))),dir(m[6],m[7]),!!m[5]);if(!a.alive())onSlain(a);}return;}
    if(leads){
      if(type==='b'){set.alarm(o=>!o.F0.fake&&!o.name,Math.max(0,Math.min(15,num(m[3]))),proxy(P));return;}
      if(!e||!e.alive())return;
      if(type==='h'){const amt=Math.max(0,Math.min(COOP.maxHit,num(m[4]))),p=e.pos.clone();p.y+=1.1*e.S;
        e.show=3;e.hurt(amt,p,dir(m[6],m[7]),!!m[5],{by:proxy(P),auto:!!m[8],pst:Math.max(.1,Math.min(3,num(m[9],1)))});
        if(!e.alive()&&e.state==='dead')onSlain(e);}
      else if(type==='p')e.parried(dir(m[4],m[5]),!!m[6]);
      else if(type==='a')e.addPosture(Math.max(0,Math.min(60,num(m[4]))));
    }else if(P===leader){
      if(type==='H'){if(m[3]!==online().myId)return;const f=at(set.list,m[4]);if(f)onHurt(Math.max(0,Math.min(COOP.maxBlow,num(m[5]))),m[6]?dir(m[7],m[8]):null,f);}
      else if(type==='x')set.event(['x',m[3],m[4]]);
      else if(type==='s')set.event(['s',...m.slice(3)]);
      else if(type==='d'&&e&&m[6]===online().myId)onDeathblow(e,!!m[4],Math.max(0,Math.min(9999,num(m[5]))));}
  }
  function leave(z){const s=zones[z]&&zones[z]();if(!s)return;const was=s.follow;s.held=false;s.setFollow(false);if(was)s.reset(false);}
  function update(dt){
    const M=me(),O=online(),now=performance.now(),id=O&&O.myId,on=!!O&&O.kind==='p2p'&&!!id;
    if(M.zone!==cur){if(cur)leave(cur);cur=M.zone;leads=false;leader=null;vacant=0;clash=0;met=false;}
    for(const P of mates)P.co.live=false; // whoever left the area or the room is no target any more
    const set=zones[cur]&&zones[cur]();mates=[];const news=[];
    if(on)for(const P of O.peers.values()){const s=P.state,x=s&&s.x;if(!x||typeof x!=='object'||x.cy!==cycle)continue;
      const C=P.co||(P.co={t:-1,at:0,n:0,first:true,x:null});const t=num(s.t);
      if(t!==C.t&&!(t<C.t&&C.t-t<40)){C.t=t;C.at=now;C.x=x;news.push(P);}
      if(!C.x||now-C.at>COOP.stale*1000){C.live=false;continue;}
      C.live=C.x.z===cur&&!!C.x.al&&!C.x.aw;
      if(C.x.z===cur){mates.push(P);if(Array.isArray(s.p))proxy(P).pos.set(num(s.p[0]),num(s.p[1]),num(s.p[2]));}}
    // who leads here
    if(set){
      let best=null;for(const P of mates){const c=claim(P);if(c&&(!best||beats(num(c.t),num(c.a),P.id,num(claim(best).t),num(claim(best).a),best.id)))best=P;}
      const bc=best&&claim(best);
      clash=leads&&bc?clash+dt:0; // both claim it for over a second (a near tie read differently): the id alone decides
      if(leads){
        if(bc&&clash>1?rank(best.id)<rank(id):bc&&beats(num(bc.t),num(bc.a),best.id,term,(now-since)/1000,id))leads=false;
        else if(M.away&&mates.some(P=>!P.co.x.aw))leads=false; // paused: a friend carries on
      }
      if(!leads){
        if(best){vacant=0;term=Math.max(term,Math.min(1e6,num(bc.t)));}
        else{ // nobody leads: alone at once, else the first in line after a moment
          vacant+=dt;const first=!mates.some(P=>!P.co.x.aw&&(M.away||rank(P.id)<rank(id)));
          if(!mates.length||vacant>COOP.vacant&&first||vacant>COOP.vacant*4&&!M.away){leads=true;if(mates.length||set.follow)term++;since=now;vacant=0;}}}
      leader=leads?null:best;
      set.setFollow(!leads);set.held=mates.some(P=>P.co.live);
    }
    proxies=mates.map(proxy);
    for(const P of news){const C=P.co,x=C.x;try{
      if(x.k&&typeof x.k==='object')for(const z in x.k)bury(z,x.k[z],P,C.first);
      if(P===leader&&set&&x.L&&x.L.f)set.apply(x.L);
      if(Array.isArray(x.q)){let top=C.n;for(const m of x.q.slice(-COOP.maxQ)){if(!Array.isArray(m)||!(num(m[0])>C.n))continue;top=Math.max(top,m[0]);if(!C.first)take(P,m);}C.n=top;}
      }catch(err){if(!C.bad){C.bad=true;console.warn('co-op packet',err);}if(Array.isArray(x.q))for(const m of x.q)if(Array.isArray(m))C.n=Math.max(C.n,num(m[0]));} // a bad packet must not stop the game loop
      C.first=false;}
    settle();
    if(mates.length&&!met){met=true;onTogether(mates.length);}else if(!on)met=false;
  }
  return{net,pack,update,gifted:z=>!!gifted[z],
    // a friend is here and still standing: no reset when we fall
    busy(){const s=zones[cur]&&zones[cur]();return !!s&&(s.follow||s.held);},
    // 助け起こし (main.js RESCUE): is a friend here still on their feet; who lies here; how far our helper has come (0..1)
    standing:()=>mates.some(P=>P.co.x.up),
    fallen:()=>mates.filter(P=>num(P.co.x.dn)>0).map(P=>({id:P.id,name:String(P.state&&P.state.name||'Your friend').slice(0,16),pos:proxy(P).pos,left:Math.min(99,num(P.co.x.dn))})),
    lifted(id,pos){let k=0;for(const P of mates){const r=P.co.x.rv;if(P.co.x.up&&Array.isArray(r)&&r[0]===id&&proxy(P).pos.distanceTo(pos)<5)k=Math.max(k,Math.min(1,num(r[1])));}return k;},
    get shared(){return mates.length>0;},get leads(){return leads;},get mates(){return mates;},get leader(){return leader;},get term(){return term;},
    // friends' Kekkai fields slow the foes we lead
    slowAt(x,z){let k=1;if(leads)for(const P of mates){const f=P.co.x.kf;if(Array.isArray(f)&&Math.hypot(x-num(f[0],1e9),z-num(f[1],1e9))<kekkai.r)k=Math.min(k,kekkai.slow);
      if(Array.isArray(P.co.x.kp))for(const q of P.co.x.kp.slice(0,6))if(Array.isArray(q)&&Math.hypot(x-num(q[0],1e9),z-num(q[1],1e9))<.7)k=Math.min(k,Math.max(.1,Math.min(1,num(q[2],1))));}return k;},
    // the shadow archers stay each player's own shooters, but share their wounds and deaths
    archers(a){arc=a;a.list.forEach((o,i)=>{const own=o.hurt;o.hurt=function(amt,p,dir,big,att){const was=this.alive();own.call(this,amt,p,dir,big,att);
      if(!remoteHit&&was&&this.zone===cur)send('r',cur,i,Math.round(amt),big?1:0,Math.round(dir.x*100)/100,Math.round(dir.z*100)/100);};});}};
}
