// 設定 SETTINGS: player options, saved in localStorage `mgSettings`. main.js reads SET live (mouse, shake,
// flashes, hit stop), audio.js gets the volumes via sfx.setVolumes, bossfx's telegraph shader gets `pattern`.
// Open: the #setBtn 設 button or F10 (the game pauses while it is open).
const KEY='mgSettings';
export const DEFAULTS={sens:1,invY:false,master:1,music:1,sfx:1,amb:1,shake:1,flash:1,hitstop:true,pattern:false};
export const SET={...DEFAULTS};
try{Object.assign(SET,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){}
for(const k in SET)if(!(k in DEFAULTS))delete SET[k];
const subs=[];
export function onSettings(fn){subs.push(fn);fn(SET);}
export function setOpt(k,v){SET[k]=v;try{localStorage.setItem(KEY,JSON.stringify(SET));}catch(e){}for(const f of subs)f(SET,k);}
export function resetSettings(){for(const k in DEFAULTS)SET[k]=DEFAULTS[k];setOpt('sens',SET.sens);}

// the panel: one row per option (sliders in %, checkboxes); built once into #settings
const ROWS=[
  ['h','操作 Controls'],
  ['sens','Mouse / look sensitivity',.3,2.5],
  ['invY','Invert vertical look'],
  ['h','音 Sound'],
  ['master','Master volume',0,1.5],['music','Music',0,1.5],['sfx','Effects',0,1.5],['amb','Ambience',0,1.5],
  ['h','画面 Comfort'],
  ['shake','Camera shake',0,1.5],
  ['flash','Flashes (lightning, hits)',0,1],
  ['hitstop','Hit stop (freeze on impact)'],
  ['pattern','Striped attack warnings (colour-blind aid)'],
];
export function buildSettings(el,onClose){
  const pct=v=>Math.round(v*100)+'%';
  let h='<div class="sbox"><h2>設定 <small>Settings</small></h2>';
  for(const r of ROWS){
    if(r[0]==='h'){h+=`<h3>${r[1]}</h3>`;continue;}
    const [k,label,lo,hi]=r;
    if(typeof DEFAULTS[k]==='boolean')h+=`<label class="srow"><span>${label}</span><input type="checkbox" data-k="${k}"></label>`;
    else h+=`<label class="srow"><span>${label}</span><input type="range" min="${lo}" max="${hi}" step=".05" data-k="${k}"><b data-v="${k}"></b></label>`;
  }
  h+='<div class="sbtns"><button data-a="reset">Reset</button><button data-a="close">Close (F10 / Esc)</button></div></div>';
  el.innerHTML=h;
  const sync=()=>{for(const i of el.querySelectorAll('input')){const k=i.dataset.k;
      if(i.type==='checkbox')i.checked=!!SET[k];else{i.value=SET[k];el.querySelector(`[data-v="${k}"]`).textContent=pct(SET[k]);}}};
  el.addEventListener('input',e=>{const i=e.target,k=i&&i.dataset.k;if(!k)return;
    setOpt(k,i.type==='checkbox'?i.checked:+i.value);if(i.type!=='checkbox')el.querySelector(`[data-v="${k}"]`).textContent=pct(+i.value);});
  el.addEventListener('click',e=>{const a=e.target.dataset&&e.target.dataset.a;
    if(a==='reset'){resetSettings();sync();}else if(a==='close')onClose();
    else if(e.target===el)onClose();});
  // keys typed on the panel must not move the player
  el.addEventListener('keydown',e=>{if(e.code!=='F10'&&e.code!=='Escape')e.stopPropagation();});
  return sync;
}
