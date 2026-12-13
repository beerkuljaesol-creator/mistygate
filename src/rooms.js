// Rooms for the plain web build (GitHub Pages, localhost): friends join with a 5-letter code and their
// browsers talk straight to each other over WebRTC, so no game server is needed. Only the introduction
// ("signalling") goes through the public PeerJS broker: it speaks JSON over a WebSocket
// ({type,src,dst,payload}), which is all this file uses (no library).
// Shape: a STAR. The player who makes the room is the host (broker id PREFIX+code); every guest opens one
// data channel to the host, which relays each guest's packet to the others AS IT ARRIVES (so a host whose tab
// is in the background, where timers crawl, still relays). Packets are the absolute presence states of
// online.js, so the channel is unordered and never resends.
//   guest -> host: JSON(state)          host -> guest: {id, s:state, you} | {bye:id}
// A guest keeps knocking until the host answers; a reload keeps the room (sessionStorage).
// THE ROOM OUTLIVES ITS HOST: the broker lets only one player hold the id PREFIX+code, so it is the lock. When the broker
// says nobody holds it (EXPIRE), a guest claims it and is the new host of the same code (after HEIR, the lowest id first);
// whoever finds it taken (ID-TAKEN: a slower heir, the old host coming back) joins as a guest. A host whose line died
// without a goodbye keeps the id until the broker gives up on it (about a minute): until then he can simply return.
// The last room is remembered (localStorage mgLast, KEEP) for a Rejoin button after the browser was closed.
// Everything from the network is untrusted: size-capped here, validated field by field in online.js.
const BROKER='wss://0.peerjs.com/peerjs',PREFIX='mistygate-v1-';
// STUN only: no free TURN relay to fall back on (PeerJS's old ones no longer resolve), so two strict NATs
// (some mobile carriers, offices) cannot meet -> msg 'blocked'
const ICE=[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}];
export const ROOM={max:8,stale:6,retry:5,beat:5,bytes:16000,silent:8};
const HEIR={wait:4,step:1.5,empty:9},KEEP=12*3600e3; // s after losing the host (+ step per lower id) / s before an empty room is opened by its first visitor
const ABC='ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I L O 0 1
const rnd=n=>{const u=crypto.getRandomValues(new Uint8Array(n));let s='';for(const b of u)s+=ABC[b%ABC.length];return s;};
export const cleanCode=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5);
const ss={get(k){try{return sessionStorage.getItem(k);}catch{return null;}},set(k,v){try{v===null?sessionStorage.removeItem(k):sessionStorage.setItem(k,v);}catch{}}};

export function createRooms(){
  const ok=typeof RTCPeerConnection!=='undefined'&&typeof WebSocket!=='undefined'&&typeof crypto!=='undefined'
    &&!(window.claude&&typeof window.claude.use==='function'); // the hosted artifact has its own room
  let st='off',role='',code='',msg='',ws=null,wsTry=0,beat=0,knock=0,gen=0,hostSeen=0,myId='',mine=null,cb=null,emitAt=0;
  let fresh=false,since=0,rank=0,was=false,heard=0,hid=0; // fresh: a brand-new code (taken = pick another); since/rank/was: when we began knocking, our place in line, whether we were in
  const links=new Map(); // broker id -> {pc, dc, sid, q:[candidates], t}
  const seen=new Map();  // player id -> {s, t}
  const subs=new Set();
  const set=(s,m='')=>{if(st===s&&msg===m)return;st=s;msg=m;for(const f of subs)f();};
  const sig=o=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify(o));};

  function unlink(id){const l=links.get(id);if(!l)return;links.delete(id);try{l.dc&&l.dc.close();}catch{}try{l.pc.close();}catch{}
    if(role==='host'){seen.delete(id);sendAll({bye:id});emit();}}
  function sendAll(o,skip){const j=JSON.stringify(o);for(const [id,l] of links)if(id!==skip)raw(l,j);}
  // a slow link drops packets instead of piling them up
  function raw(l,j){if(l.dc&&l.dc.readyState==='open'&&l.dc.bufferedAmount<64000)try{l.dc.send(j);}catch{}}

  function link(id,sid){
    unlink(id);const pc=new RTCPeerConnection({iceServers:ICE}),l={pc,dc:null,sid,q:[],t:performance.now()};links.set(id,l);
    pc.onicecandidate=e=>{if(e.candidate&&links.get(id)===l)sig({type:'CANDIDATE',dst:id,payload:{candidate:e.candidate.toJSON(),type:'data',connectionId:sid}});};
    pc.onconnectionstatechange=()=>{if(links.get(id)!==l)return;
      if(pc.connectionState==='failed'||pc.connectionState==='closed'){const open=l.open;unlink(id);if(role==='guest')lost(open?'lost':'blocked');}};
    return l;}
  function channel(id,l,dc){l.dc=dc;
    dc.onopen=()=>{if(links.get(id)!==l)return;l.open=true;hostSeen=performance.now();
      if(role==='guest'){was=true;set('on');remember();if(mine)raw(l,JSON.stringify(mine));}
      else if(l.full){for(let i=0;i<4;i++)setTimeout(()=>raw(l,'{"full":1}'),i*150);setTimeout(()=>{if(links.get(id)===l)unlink(id);},900);}
      else{if(mine)raw(l,JSON.stringify({id:'host',s:mine,you:id}));for(const [k,v] of seen)if(k!==id)raw(l,JSON.stringify({id:k,s:v.s,you:id}));}};
    dc.onclose=()=>{if(links.get(id)!==l)return;unlink(id);if(role==='guest')lost();};
    dc.onmessage=e=>{if(links.get(id)!==l||typeof e.data!=='string'||e.data.length>ROOM.bytes)return;
      let m;try{m=JSON.parse(e.data);}catch{return;}if(!m||typeof m!=='object')return;
      const now=performance.now();
      if(role==='host'){if(m.v!==1||l.full)return;seen.set(id,{s:m,t:now});for(const [k,o] of links)if(k!==id)raw(o,JSON.stringify({id,s:m,you:k}));}
      else{hostSeen=now;if(typeof m.you==='string')myId=m.you;
        if(m.full){stop('full');return;}
        if(m.bye==='host'){unlink(id);lost();return;}
        if(typeof m.bye==='string')seen.delete(m.bye);
        else if(typeof m.id==='string'&&m.id&&m.s&&m.s.v===1&&(seen.has(m.id)||seen.size<ROOM.max))seen.set(m.id,{s:m.s,t:now});}
      emit();};}
  function lost(why='lost'){if(myId)rank=[...seen.keys()].filter(k=>k!=='host'&&k<myId).length;if(st==='on')since=performance.now();
    myId='';seen.clear();emit();if(st!=='off'){set('joining',why);knock=1;if(!ws)wsTry=-1e9;}}
  // change sides without leaving the room: the same code, new links
  function turn(r,why=st==='on'?'lost':msg){gen++;if(role==='host')sendAll({bye:'host'});for(const [id,l] of [...links]){links.delete(id);try{l.pc.close();}catch{}}
    hang();role=r;fresh=false;myId='';seen.clear();since=performance.now();save();emit();set('joining',why);dial();for(const f of subs)f();}
  const hang=()=>{if(ws){const w=ws;ws=null;try{w.close();}catch{}}wsTry=-1e9;};
  function remember(){try{localStorage.setItem('mgLast',JSON.stringify({code,t:Date.now()}));}catch{}}
  function last(){try{const o=JSON.parse(localStorage.getItem('mgLast')),c=cleanCode(o&&o.code);return c.length===5&&Date.now()-o.t<KEEP?c:'';}catch{return'';}}

  // guest: offer ourselves to the host
  async function call(){const g=gen,id=PREFIX+code,sid=rnd(8),l=link(id,sid);
    channel(id,l,l.pc.createDataChannel('mg',{ordered:false,maxRetransmits:0}));
    try{const o=await l.pc.createOffer();await l.pc.setLocalDescription(o);
      if(g===gen&&links.get(id)===l)sig({type:'OFFER',dst:id,payload:{sdp:{type:o.type,sdp:o.sdp},type:'data',connectionId:sid,label:sid,reliable:false,serialization:'json'}});}
    catch(e){console.warn('room offer',e);}}
  async function onSignal(m){
    const id=m.src,p=m.payload;if(typeof id!=='string'||!id.startsWith('mistygate-')||!p||typeof p.connectionId!=='string')return;
    const sid=p.connectionId;
    try{
      if(m.type==='OFFER'&&role==='host'&&p.sdp){
        const full=!links.has(id)&&links.size>=ROOM.max-1;if(links.size>ROOM.max+3)return;
        const l=link(id,sid);l.full=full;l.pc.ondatachannel=e=>channel(id,l,e.channel);
        await l.pc.setRemoteDescription(p.sdp);await flush(l);const a=await l.pc.createAnswer();await l.pc.setLocalDescription(a);
        if(links.get(id)===l)sig({type:'ANSWER',dst:id,payload:{sdp:{type:a.type,sdp:a.sdp},type:'data',connectionId:sid}});return;}
      const l=links.get(id);if(!l||l.sid!==sid)return;
      if(m.type==='ANSWER'&&role==='guest'){if(p.sdp&&!l.ready){await l.pc.setRemoteDescription(p.sdp);await flush(l);}}
      else if(m.type==='CANDIDATE'&&p.candidate){if(l.ready)await l.pc.addIceCandidate(p.candidate);else if(l.q.length<40)l.q.push(p.candidate);}
    }catch(e){console.warn('room signal',m.type,e);}}
  async function flush(l){l.ready=true;for(const c of l.q.splice(0))try{await l.pc.addIceCandidate(c);}catch{}}

  function dial(){ // the broker
    const g=gen,id=role==='host'?PREFIX+code:(ss.get('mgGuest')||(()=>{const v='mistygate-g-'+rnd(12);ss.set('mgGuest',v);return v;})());
    let tok=ss.get('mgTok');if(!tok){tok=rnd(12);ss.set('mgTok',tok);} // the same token may take its own id back after a reload
    let w;try{w=new WebSocket(`${BROKER}?key=peerjs&id=${id}&token=${tok}&version=1.5.4`);}catch{set(st,'broker');return;}
    ws=w;wsTry=heard=performance.now();
    w.onmessage=e=>{if(g!==gen||ws!==w)return;heard=performance.now();let m;try{m=JSON.parse(e.data);}catch{return;}
      if(m.type==='OPEN'){if(role==='host'){const heir=!fresh&&st!=='on';set('on',heir?'heir':st==='on'?msg:'');fresh=false;remember();}else if(st!=='on'){set('joining',msg==='broker'?'':msg);knock=performance.now()+ROOM.retry*3000;call();}}
      else if(m.type==='ID-TAKEN'){if(role==='guest'){ss.set('mgGuest',null);w.close();}else if(fresh){code=rnd(5);save();hang();for(const f of subs)f();}else turn('guest');}
      else if(m.type==='EXPIRE'){if(role==='guest'&&st==='joining'){const now=performance.now(),t=(now-since)/1000;unlink(PREFIX+code);
        if(t>(was?HEIR.wait+HEIR.step*Math.min(rank,ROOM.max):HEIR.empty))turn('host');else{knock=now+2000;set('joining',was?'lost':'nohost');}}}
      else if(m.type==='OFFER'||m.type==='ANSWER'||m.type==='CANDIDATE')onSignal(m);};
    w.onerror=()=>{if(g===gen&&ws===w&&st!=='on')set(st,'broker');};
    w.onclose=()=>{if(ws===w)ws=null;};}

  // once a second: keep the broker line, knock again, drop the silent
  function tick(){if(st==='off')return;const now=performance.now();
    // a line that went dead without closing (network changed, phone asleep): nothing heard from the broker though we knocked
    if(ws&&(ws.readyState===0&&now-wsTry>10000||st==='joining'&&now-heard>20000))hang();
    if(!ws&&now-wsTry>3000&&(role==='host'||st==='joining'))dial(); // a connected guest no longer needs the broker
    if(ws&&ws.readyState===1&&now-beat>ROOM.beat*1000){beat=now;sig({type:'HEARTBEAT'});}
    if(role==='guest'&&st==='joining'&&ws&&ws.readyState===1&&(now>knock||links.size&&!links.get(PREFIX+code)?.ready&&now-links.get(PREFIX+code).t>6000)){knock=now+ROOM.retry*3000;call();}
    if(role==='guest'&&st==='on'&&now-hostSeen>ROOM.silent*1000){unlink(PREFIX+code);lost();}
    if(role==='host'){sendAll({hb:1});for(const [id,l] of links)if(!l.open&&now-l.t>25000)unlink(id);}
    emit();}
  function emit(){if(!cb)return;const now=performance.now();emitAt=now;
    const list=[];if(st==='on'&&(role==='host'||myId))list.push({id:role==='host'?'host':myId,you:true,state:mine});
    for(const [id,v] of seen)if(now-v.t<ROOM.stale*1000)list.push({id,you:false,state:v.s});cb(list);}
  function save(){ss.set('mgRoom',st==='off'&&!role?null:role+':'+code);
    try{const u=new URL(location.href);if(role==='guest')u.searchParams.set('room',code);else u.searchParams.delete('room');history.replaceState(history.state,'',u);}catch{}}
  function start(r,c,isNew){stop();role=r;code=c;gen++;st='joining';fresh=!!isNew;was=false;rank=0;since=performance.now();msg='';save();dial();for(const f of subs)f();}
  function stop(why=''){gen++;role==='host'&&sendAll({bye:'host'});for(const id of [...links.keys()]){const l=links.get(id);links.delete(id);try{l.pc.close();}catch{}}
    seen.clear();myId='';mine=null;if(ws){const w=ws;ws=null;try{w.close();}catch{}}role='';st='off';msg=why;code='';save();emit();for(const f of subs)f();}
  // back from another network or from sleep: a new line to the broker at once, and the silent host is found out by tick()
  const wake=()=>{if(st==='off')return;hang();tick();};
  if(ok){setInterval(tick,1000);addEventListener('online',wake);
    document.addEventListener('visibilitychange',()=>{const now=performance.now();if(document.hidden)hid=now;else if(hid&&now-hid>20000&&(st!=='on'||role==='host'||now-hostSeen>3000))wake();});}

  return{ok,get state(){return st;},get role(){return role;},get code(){return code;},get msg(){return msg;},
    get link(){const u=new URL(location.origin+location.pathname);u.searchParams.set('room',code);return u.href;},
    onChange(f){subs.add(f);},
    host(){start('host',rnd(5),true);},
    get last(){return st==='off'?last():'';},rejoin(){const c=last();if(c)start('host',c);}, // its host if nobody is there, else turn('guest')
    join(c){c=cleanCode(c);if(c.length!==5)return false;start('guest',c);return true;},
    leave(){try{localStorage.removeItem('mgLast');}catch{}stop();},
    // after a reload (⇄ Character) or from an invite link ?room=CODE
    resume(){if(!ok)return;const m=/^(host|guest):([A-Z0-9]{5})$/.exec(ss.get('mgRoom')||''),q=cleanCode(new URLSearchParams(location.search).get('room'));
      if(q.length===5&&!(m&&m[1]==='host'&&m[2]===q))start('guest',q);else if(m)start(m[1],m[2]);},
    // the transport online.js plays over
    transport:{kind:'p2p',presence(s){if(st==='off')return;mine=s;
        if(role==='guest'){const l=links.get(PREFIX+code);if(l)raw(l,JSON.stringify(s));}
        else for(const [id,l] of links)raw(l,JSON.stringify({id:'host',s,you:id}));
        if(performance.now()-emitAt>250)emit();},
      onPeers(fn){cb=fn;emit();},close(){cb=null;}}};
}
