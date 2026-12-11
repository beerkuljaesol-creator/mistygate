// Sound (音): everything is synthesised with WebAudio at run time, no sound files.
// `sfx` is a module singleton so any module can `import {sfx} from './audio.js'` and call
// sfx.play(name,{at,vol,pitch}). Nothing makes a sound until unlock() runs from a user gesture
// (main.js hooks the first pointerdown/keydown). main.js calls sfx.listen(...) and
// sfx.update(dt,{zone,night,storm,boss}) every frame: listener for distance/pan, ambience
// (wind, rain, water, crickets) and the generative music (koto plucks in a Japanese scale,
// a breathy shakuhachi now and then, taiko under boss fights). M mutes (localStorage mgMute).
const KEY='mgMute';
const SC={yo:[0,2,5,7,9],in:[0,1,5,7,8],min:[0,3,5,7,10]};

let unlocked=false,an=null,ctx=null,master=null,sfxG=null,musG=null,ambG=null,verb=null,NB=null,voices=0;
const VOL={master:1,music:1,sfx:1,amb:1}; // settings multipliers (sfx.setVolumes) over the base gains below
let muted=localStorage.getItem(KEY)==='1';
const L={x:0,y:0,z:0,rx:1,rz:0}; // listener: position + camera right (xz)
const now=()=>ctx.currentTime;
const rnd=(a,b)=>a+Math.random()*(b-a);

function impulse(sec,decay){const n=Math.floor(ctx.sampleRate*sec),b=ctx.createBuffer(2,n,ctx.sampleRate);
  for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,decay);}return b;}

function init(){
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return false;
  ctx=new AC();
  const comp=ctx.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;comp.attack.value=.004;comp.release.value=.2;
  master=ctx.createGain();master.gain.value=muted?0:.9*VOL.master;master.connect(comp);comp.connect(ctx.destination);
  an=ctx.createAnalyser();an.fftSize=1024;comp.connect(an);
  sfxG=ctx.createGain();sfxG.gain.value=.8*VOL.sfx;sfxG.connect(master);
  musG=ctx.createGain();musG.gain.value=.32*VOL.music;musG.connect(master);
  ambG=ctx.createGain();ambG.gain.value=.3*VOL.amb;ambG.connect(master);
  verb=ctx.createConvolver();verb.buffer=impulse(2.6,2.4);const vg=ctx.createGain();vg.gain.value=.55;verb.connect(vg);vg.connect(master);
  NB=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  buildAmb();if(muted)ctx.suspend();return true;}

// ---- voice building blocks ------------------------------------------------------------------
// out(): a per-sound bus = gain (distance) → panner → sfx bus (+ reverb send)
function bus(o={}){
  let g=o.vol??1,pan=0;
  if(o.at){const dx=o.at.x-L.x,dz=o.at.z-L.z,dy=(o.at.y??L.y)-L.y,dd=Math.hypot(dx,dy,dz);
    g*=1/(1+Math.max(0,dd-2)/(o.ref||7));if(dd>(o.max||60))return null;
    pan=dd>.5?Math.max(-1,Math.min(1,(dx*L.rx+dz*L.rz)/dd))*.75:0;}
  if(g<.01)return null;
  if(voices>48)return null;voices++;
  const G=ctx.createGain();G.gain.value=g;
  const nodes=[G];let head=G;if(ctx.createStereoPanner&&pan){const P=ctx.createStereoPanner();P.pan.value=pan;G.connect(P);head=P;nodes.push(P);}
  head.connect(o.dest||sfxG);
  if(o.wet){const s=ctx.createGain();s.gain.value=o.wet;head.connect(s);s.connect(verb);nodes.push(s);}
  const life=(o.life||1)+(o.delay||0)+.3;setTimeout(()=>{voices--;for(const n of nodes)try{n.disconnect();}catch(e){}},life*1000);
  return G;}
function env(param,t,a,peak,d,curve='exp'){param.setValueAtTime(.0001,t);param.linearRampToValueAtTime(peak,t+a);
  if(curve==='exp')param.exponentialRampToValueAtTime(.0001,t+a+d);else param.linearRampToValueAtTime(0,t+a+d);}
function noise(out,t,o){ // o: dur,a,vol,type,f0,f1,q
  const s=ctx.createBufferSource();s.buffer=NB;s.loop=true;s.playbackRate.value=o.rate||1;
  const f=ctx.createBiquadFilter();f.type=o.type||'bandpass';f.Q.value=o.q??1;
  f.frequency.setValueAtTime(o.f0||1000,t);if(o.f1)f.frequency.exponentialRampToValueAtTime(o.f1,t+(o.sweep||o.dur));
  const g=ctx.createGain();env(g.gain,t,o.a??.005,o.vol??1,o.dur);
  s.connect(f);f.connect(g);g.connect(out);s.start(t,Math.random()*1.5);s.stop(t+(o.a??.005)+o.dur+.05);}
function tone(out,t,o){ // o: f0,f1,dur,a,vol,type,sweep
  const s=ctx.createOscillator();s.type=o.type||'sine';s.frequency.setValueAtTime(o.f0,t);
  if(o.f1)s.frequency.exponentialRampToValueAtTime(o.f1,t+(o.sweep||o.dur));
  if(o.vib){const l=ctx.createOscillator(),lg=ctx.createGain();l.frequency.value=o.vib[0];lg.gain.value=o.vib[1];l.connect(lg);lg.connect(s.frequency);l.start(t);l.stop(t+(o.a||.005)+o.dur+.05);}
  let n=s;if(o.lp){const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.setValueAtTime(o.lp,t);if(o.lp1)f.frequency.exponentialRampToValueAtTime(o.lp1,t+o.dur);s.connect(f);n=f;}
  const g=ctx.createGain();env(g.gain,t,o.a??.005,o.vol??1,o.dur,o.curve);n.connect(g);g.connect(out);
  s.start(t);s.stop(t+(o.a??.005)+o.dur+.05);}
// metal: inharmonic partials (clang, bell, tick)
function metal(out,t,f,parts,dur,vol,a=.002){parts.forEach(([m,v,dm])=>tone(out,t,{f0:f*m,dur:dur*(dm||1),vol:vol*v,a}));}

// ---- the sound list ---------------------------------------------------------------------------
const S={
  swish(o,t,p){const b=bus({...o,life:.5,wet:.08});if(!b)return;const k=o.k||1;
    noise(b,t,{type:'bandpass',f0:2600*p,f1:600*p,q:1.6,dur:.16*k+.04,a:.03,vol:.95*k});
    noise(b,t+.02,{type:'highpass',f0:4500,dur:.08,vol:.25*k});},
  hit(o,t,p){const b=bus({...o,life:.6,wet:.12});if(!b)return;const big=o.big;
    tone(b,t,{f0:140*p,f1:42,dur:big?.32:.18,vol:big?.9:.6});
    noise(b,t,{type:'lowpass',f0:big?2400:1800,f1:300,dur:big?.2:.1,vol:big?.8:.55});
    noise(b,t,{type:'bandpass',f0:900*p,q:.8,dur:.05,vol:.5});
    if(big)noise(b,t+.01,{type:'highpass',f0:3000,dur:.12,vol:.25});},
  hurt(o,t,p){const b=bus({...o,life:.6,wet:.1});if(!b)return;
    tone(b,t,{f0:110*p,f1:50,dur:.26,vol:.8});noise(b,t,{type:'lowpass',f0:900,f1:200,dur:.22,vol:.7});
    tone(b,t+.02,{type:'sawtooth',f0:180*p,f1:120,dur:.14,vol:.08,lp:900});},
  clang(o,t,p){const b=bus({...o,life:1.6,wet:.35});if(!b)return;
    metal(b,t,1180*p,[[1,.35,1],[1.48,.25,.8],[2.31,.2,.6],[3.37,.12,.4],[4.1,.08,.3]],1.1,.9);
    noise(b,t,{type:'highpass',f0:2500,dur:.06,vol:.6});tone(b,t,{f0:220,f1:90,dur:.12,vol:.4});},
  tick(o,t,p){const b=bus({...o,life:.4});if(!b)return;metal(b,t,2400*p,[[1,.4],[1.7,.25],[2.6,.15]],.12,.6);},
  throw(o,t,p){const b=bus({...o,life:.4,wet:.05});if(!b)return;
    noise(b,t,{type:'bandpass',f0:3800*p,f1:1800*p,q:3,dur:.12,a:.01,vol:.65});
    for(let i=0;i<3;i++)noise(b,t+.04+i*.035,{type:'bandpass',f0:5200*p,q:6,dur:.025,vol:.12});},
  whoosh(o,t,p){const b=bus({...o,life:1.2,wet:.2});if(!b)return;const k=o.k||1;
    noise(b,t,{type:'bandpass',f0:300*p,f1:1800*p,q:.9,dur:.45*k,a:.18*k,vol:.85,sweep:.3*k});},
  poof(o,t,p){const b=bus({...o,life:.9,wet:.25});if(!b)return;
    noise(b,t,{type:'lowpass',f0:1400*p,f1:200,dur:.5,a:.01,vol:.8});tone(b,t,{f0:90,f1:45,dur:.25,vol:.5});
    noise(b,t+.03,{type:'bandpass',f0:2500,f1:800,q:2,dur:.25,vol:.15});},
  knock(o,t,p){const b=bus({...o,life:.5,wet:.2});if(!b)return;tone(b,t,{f0:520*p,f1:300,dur:.09,vol:.5,type:'triangle'});noise(b,t,{type:'bandpass',f0:1200,q:4,dur:.04,vol:.4});},
  jump(o,t,p){const b=bus({...o,life:.4});if(!b)return;noise(b,t,{type:'bandpass',f0:500*p,f1:1200,q:1,dur:.18,a:.03,vol:.45});},
  land(o,t,p){const b=bus({...o,life:.4});if(!b)return;tone(b,t,{f0:80*p,f1:40,dur:.12,vol:.4});noise(b,t,{type:'lowpass',f0:700,dur:.08,vol:.35});},
  step(o,t,p){const b=bus({...o,life:.3});if(!b)return;
    noise(b,t,{type:o.soft?'lowpass':'bandpass',f0:(o.soft?500:1500)*p*rnd(.85,1.15),q:.7,dur:.06,a:.004,vol:o.soft?.4:.3});},
  thunder(o,t,p){const far=o.far;const b=bus({...o,life:4.5,wet:far?.6:.35,ref:30,max:400});if(!b)return;
    if(!far){noise(b,t,{type:'highpass',f0:1800,dur:.12,a:.001,vol:1});noise(b,t,{type:'lowpass',f0:3000,f1:400,dur:.4,vol:.9});
      tone(b,t,{f0:70,f1:28,dur:.8,vol:.9});}
    const d=far?rnd(.3,1.2):.08;
    for(let i=0;i<4;i++)noise(b,t+d+i*rnd(.12,.35),{type:'lowpass',f0:far?220:420,q:.5,dur:rnd(1.2,2.6),a:.08,vol:(far?.5:.6)*(1-i*.18),rate:.5});},
  drum(o,t,p){const b=bus({...o,life:1.2,wet:.3,ref:12});if(!b)return;
    tone(b,t,{f0:(o.ka?420:95)*p,f1:o.ka?380:48,dur:o.ka?.07:.55,vol:o.ka?.35:1.1,sweep:.25});
    noise(b,t,{type:'lowpass',f0:o.ka?4000:600,dur:o.ka?.04:.12,vol:o.ka?.35:.6});},
  bell(o,t,p){const b=bus({...o,life:9,wet:.5,ref:20,max:300});if(!b)return;
    metal(b,t,98*p,[[1,.5,1],[2.0,.32,.8],[2.76,.22,.6],[5.4,.12,.35],[8.9,.06,.2],[.5,.4,1.2]],7,.9,.004);
    tone(b,t,{f0:97*p,dur:7,vol:.25,vib:[1.6,.8]});noise(b,t,{type:'lowpass',f0:500,dur:.08,vol:.6});},
  gong(o,t,p){const b=bus({...o,life:5,wet:.5});if(!b)return;
    metal(b,t,72*p,[[1,.5,1],[1.42,.3,.8],[2.05,.25,.6],[2.9,.15,.4]],3.5,.9,.02);
    tone(b,t,{f0:150*p,f1:72*p,dur:.4,vol:.3});},
  roar(o,t,p){const b=bus({...o,life:2.5,wet:.4,ref:14});if(!b)return;
    tone(b,t,{type:'sawtooth',f0:75*p,f1:52*p,dur:1.6,a:.15,vol:.35,lp:700,lp1:250,vib:[7,5]});
    noise(b,t,{type:'bandpass',f0:420,f1:200,q:.8,dur:1.4,a:.15,vol:.6});},
  zan(o,t,p){const b=bus({...o,life:3,wet:.5});if(!b)return;
    noise(b,t,{type:'bandpass',f0:5000,f1:900,q:1.5,dur:.22,a:.01,vol:.9});
    metal(b,t+.05,1500,[[1,.2],[1.53,.15],[2.4,.1]],1.6,.8);
    tone(b,t+.08,{f0:60,f1:30,dur:1.8,vol:.9});noise(b,t+.08,{type:'lowpass',f0:300,dur:1.4,vol:.5,a:.02});},
  chime(o,t,p){const b=bus({...o,life:3,wet:.45});if(!b)return;
    [0,4,7,12,16].forEach((n,i)=>tone(b,t+i*.09,{type:'triangle',f0:660*Math.pow(2,n/12)*p,dur:1.4,vol:.22,lp:3000}));},
  seal(o,t,p){const b=bus({...o,life:2.5,wet:.4});if(!b)return; // the ink seal burns
    noise(b,t,{type:'bandpass',f0:400,f1:2400,q:.7,dur:1.6,a:.4,vol:.5,sweep:1.6});
    for(let i=0;i<14;i++)noise(b,t+rnd(0,1.6),{type:'highpass',f0:3000,dur:.02,vol:rnd(.1,.3)});
    tone(b,t+1.4,{f0:180,f1:90,dur:.6,vol:.25});},
  card(o,t,p){const b=bus({...o,life:4,wet:.6});if(!b)return; // area title: a soft koto chord
    [0,7,12].forEach((n,i)=>pluck(b,t+i*.06,146.8*Math.pow(2,n/12)*p,.32,2.6));},
  death(o,t,p){const b=bus({...o,life:4,wet:.6});if(!b)return;
    tone(b,t,{f0:110,f1:40,dur:2.5,vol:.6,a:.05});metal(b,t+.2,72,[[1,.5],[1.42,.3],[2.05,.2]],3,.6,.03);},
  splat(o,t,p){const b=bus({...o,life:.8,wet:.15});if(!b)return; // an ink body bursts
    noise(b,t,{type:'lowpass',f0:1100*p,f1:180,dur:.45,a:.01,vol:.8});tone(b,t,{f0:70,f1:35,dur:.3,vol:.5});
    for(let i=0;i<5;i++)noise(b,t+rnd(.05,.4),{type:'bandpass',f0:rnd(600,1500),q:3,dur:.05,vol:.2});},
  slam(o,t,p){const b=bus({...o,life:2,wet:.35,ref:12});if(!b)return;
    tone(b,t,{f0:90*p,f1:30,dur:.9,vol:1});noise(b,t,{type:'lowpass',f0:1800,f1:120,dur:.7,a:.005,vol:.9});
    noise(b,t+.05,{type:'bandpass',f0:2400,f1:900,q:1,dur:.3,vol:.3});},
  twang(o,t,p){const b=bus({...o,life:.8,wet:.15,ref:10});if(!b)return;
    tone(b,t,{type:'triangle',f0:190*p,f1:160,dur:.35,vol:.4,lp:1600});noise(b,t+.02,{type:'bandpass',f0:3000,f1:1200,q:2,dur:.25,vol:.25});},
  creak(o,t,p){const b=bus({...o,life:1.2,ref:8});if(!b)return;
    for(let i=0;i<7;i++)noise(b,t+i*.11,{type:'bandpass',f0:rnd(700,1000)*p,q:8,dur:.05,vol:.12});},
  charge(o,t,p){const b=bus({...o,life:2,wet:.3,ref:12});if(!b)return; // a skill winds up (crackle/hum)
    tone(b,t,{type:'sawtooth',f0:60*p,f1:120*p,dur:o.dur||1.2,a:.3,vol:.12,lp:600,lp1:2000,sweep:o.dur||1.2});
    for(let i=0;i<10;i++)noise(b,t+rnd(0,o.dur||1.2),{type:'highpass',f0:4000,dur:.015,vol:rnd(.05,.2)});},
  ui(o,t,p){const b=bus({...o,life:.3});if(!b)return;tone(b,t,{type:'triangle',f0:880*p,dur:.08,vol:.15});},
};

// koto-ish pluck: two detuned triangles + an octave sine through a closing lowpass
function pluck(out,t,f,vol,dur=1.8){
  tone(out,t,{type:'triangle',f0:f,dur,vol:vol*.6,a:.003,lp:f*8,lp1:f*1.5});
  tone(out,t,{type:'triangle',f0:f*1.004,dur:dur*.7,vol:vol*.3,a:.003,lp:f*6,lp1:f*1.2});
  tone(out,t,{f0:f*2,dur:dur*.4,vol:vol*.15,a:.002});
  noise(out,t,{type:'bandpass',f0:f*4,q:4,dur:.02,vol:vol*.3});}
function shaku(out,t,f,dur,vol){ // shakuhachi: breathy sine with a slow vibrato + air
  tone(out,t,{f0:f*.985,f1:f,sweep:.25,dur,a:.35,vol,curve:'lin',vib:[5,f*.008]});
  noise(out,t,{type:'bandpass',f0:f*2,q:2,dur,a:.3,vol:vol*.35});}

// ---- ambience + music -------------------------------------------------------------------------
const A={};
function loopNoise(type,f,q,rate=1){const s=ctx.createBufferSource();s.buffer=NB;s.loop=true;s.playbackRate.value=rate;
  const fl=ctx.createBiquadFilter();fl.type=type;fl.frequency.value=f;fl.Q.value=q;const g=ctx.createGain();g.gain.value=0;
  s.connect(fl);fl.connect(g);g.connect(ambG);s.start();return{g,fl};}
function buildAmb(){A.wind=loopNoise('lowpass',380,.6,.5);A.gust=loopNoise('bandpass',900,2.5,.7);
  A.rain=loopNoise('highpass',1400,.3);A.rainLo=loopNoise('lowpass',500,.4,.8);A.water=loopNoise('bandpass',700,.5);}
const M={t:2,beat:0,bt:0,root:146.8,deg:2,sh:12,boss:false,cr:0};
function music(dt,st){
  const t=now();
  // taiko under a boss fight: don . don-ka . don don ka . (at ~104 bpm)
  if(st.boss){M.bt-=dt;if(M.bt<=0){const step=.29;M.bt+=step;const pat=[2,0,1,2,0,2,1,0],h=pat[M.beat++%8];
      if(h){const b=bus({vol:.55,dest:musG,life:1,wet:.25});if(b){tone(b,t,{f0:h===2?88:400,f1:h===2?46:360,dur:h===2?.45:.06,vol:h===2?1:.3,sweep:.2});noise(b,t,{type:'lowpass',f0:h===2?500:3500,dur:.06,vol:.4});}}}}
  else M.bt=0;
  M.t-=dt;if(M.t>0)return;
  const scale=st.storm?SC.min:st.night?SC.in:SC.yo,b=bus({dest:musG,life:4,wet:.5});
  M.t=st.boss?rnd(.3,.7):rnd(1.1,3.2);if(!b)return;
  // a slow random walk over the scale, sometimes a little run of 2-3 notes
  M.deg=Math.max(0,Math.min(9,M.deg+Math.round(rnd(-2.4,2.4))));
  const run=Math.random()<.25?3:1;
  for(let i=0;i<run;i++){const d=Math.max(0,M.deg-i),f=M.root*Math.pow(2,(scale[d%5]+12*Math.floor(d/5))/12);
    pluck(b,t+i*.13,f,(st.boss?.22:.3)*(1-i*.2));}
  if(Math.random()<.25)pluck(b,t,M.root/2,.25,2.4); // the low string
  if(--M.sh<=0&&!st.boss){M.sh=Math.floor(rnd(8,16));const d=Math.floor(rnd(3,8)),f=M.root*Math.pow(2,(scale[d%5]+12*Math.floor(d/5))/12);
    const b2=bus({dest:musG,life:5,wet:.6});if(b2)shaku(b2,t+.4,f,rnd(2,3.2),.18);}}

let lastZone='';
function ambience(dt,st){
  const t=now(),k=.6; // smoothing (s)
  const z=st.zone,storm=st.storm,night=st.night;
  const wind=storm?.7:z==='raiden'?.55:z==='lake'?.6:z==='plateau'?.5:.32,gust=storm?.35:.12+.1*Math.sin(t*.13)*Math.sin(t*.07);
  A.wind.g.gain.setTargetAtTime(wind*(.75+.25*Math.sin(t*.21)),t,k);
  A.gust.g.gain.setTargetAtTime(Math.max(0,gust)*.25,t,k);A.gust.fl.frequency.setTargetAtTime(700+400*Math.sin(t*.17),t,k);
  A.rain.g.gain.setTargetAtTime(storm?.32:0,t,1.2);A.rainLo.g.gain.setTargetAtTime(storm?.4:0,t,1.2);
  A.water.g.gain.setTargetAtTime(z==='takidera'?.22:z==='grove'?.06:0,t,1.2);
  // crickets at night / birds by day (short tone bursts)
  M.cr-=dt;if(M.cr<=0){M.cr=rnd(.4,1.4);
    if(night&&!storm){const b=bus({dest:ambG,vol:.14,life:.6});if(b){const f=rnd(4200,4700);for(let i=0;i<3;i++)tone(b,t+i*.06,{f0:f,dur:.035,vol:.5});}}
    else if(!storm&&z!=='raiden'&&z!=='lake'&&z!=='yomi'&&Math.random()<.22){const b=bus({dest:ambG,vol:.07,life:.8,wet:.3});if(b){const f=rnd(2400,3400);
      for(let i=0;i<Math.floor(rnd(2,5));i++)tone(b,t+i*.11,{f0:f,f1:f*rnd(1.1,1.4),dur:.07,vol:.6,sweep:.06});}}}
  lastZone=z;}

export const sfx={
  get ready(){return!!ctx;},
  get muted(){return muted;},
  unlock(){if(!ctx&&!init())return;if(muted||document.hidden)return;
    if(ctx.state!=='running')ctx.resume(); // suspended, or iOS 'interrupted' after a call / app switch
    if(!unlocked){unlocked=true;const b=ctx.createBufferSource();b.buffer=ctx.createBuffer(1,1,22050);b.connect(ctx.destination);b.start(0);}}, // old iOS: a sound inside the gesture
  setMuted(m){muted=m;localStorage.setItem(KEY,m?'1':'0');if(!ctx)return;master.gain.setTargetAtTime(m?0:.9*VOL.master,now(),.05);
    if(m)setTimeout(()=>muted&&ctx.suspend(),120);else if(!document.hidden)ctx.resume();}, // muted = suspended: no CPU spent
  toggle(){this.setMuted(!muted);return muted;},
  setVolumes(v){Object.assign(VOL,v);if(!ctx)return;const t=now();
    if(!muted)master.gain.setTargetAtTime(.9*VOL.master,t,.05);sfxG.gain.setTargetAtTime(.8*VOL.sfx,t,.05);
    musG.gain.setTargetAtTime(.32*VOL.music,t,.05);ambG.gain.setTargetAtTime(.3*VOL.amb,t,.05);},
  // pos = player (for distance), cam right = (rx,rz) for pan
  listen(pos,rx,rz){L.x=pos.x;L.y=pos.y;L.z=pos.z;const n=Math.hypot(rx,rz)||1;L.rx=rx/n;L.rz=rz/n;},
  play(name,o={}){if(!ctx||muted||ctx.state!=='running')return;const f=S[name];if(!f)return;
    try{f(o,now()+(o.delay||0),(o.pitch||1)*(o.jit===false?1:rnd(.96,1.04)));}catch(e){if(o.strict)throw e;}},
  names:Object.keys(S),get state(){return ctx?ctx.state:'none';},
  level(){if(!an)return 0;const d=new Float32Array(an.fftSize);an.getFloatTimeDomainData(d);let m=0;for(const v of d)m=Math.max(m,Math.abs(v));return m;}, // dev: peak output now
  update(dt,st){if(!ctx||muted||ctx.state!=='running')return;dt=Math.min(dt,.1);ambience(dt,st);music(dt,st);},
};
// a hidden tab goes quiet (rAF stops but the ambience loops would keep playing)
document.addEventListener('visibilitychange',()=>{if(!ctx)return;if(document.hidden)ctx.suspend();else if(!muted)ctx.resume();});
