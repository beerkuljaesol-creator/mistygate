// 設定 SETTINGS: player options, saved in localStorage `mgSettings`. main.js reads SET live (mouse, shake,
// flashes, hit stop), audio.js gets the volumes via sfx.setVolumes, bossfx's telegraph shader gets `pattern`.
// Open: the #setBtn 設 button or F10 (the game pauses while it is open).
const KEY='mgSettings';
export const DEFAULTS={gfx:'auto',sens:1,invY:false,master:1,music:1,sfx:1,amb:1,shake:1,flash:1,hitstop:true,pattern:false,cine:true};
export const SET={...DEFAULTS};
try{Object.assign(SET,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){}
for(const k in SET)if(!(k in DEFAULTS))delete SET[k];
export const OPT={gfx:['auto','low','medium','high']}; // choice settings: a stored value outside the list (or of the wrong type) falls back
for(const k in SET)if(typeof SET[k]!==typeof DEFAULTS[k]||OPT[k]&&!OPT[k].includes(SET[k]))SET[k]=DEFAULTS[k];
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
  ['h','画質 Graphics'],
  ['gfx','Quality (auto lowers it when the frame rate drops)',OPT.gfx],
  ['h','画面 Comfort'],
  ['shake','Camera shake',0,1.5],
  ['flash','Flashes (lightning, hits)',0,1],
  ['hitstop','Hit stop (freeze on impact)'],
  ['cine','Cutscenes (bosses, new areas)'],
  ['pattern','Striped attack warnings (colour-blind aid)'],
];
export function buildSettings(el,onClose){
  const pct=v=>Math.round(v*100)+'%';
  let h='<div class="sbox"><h2>設定 <small>Settings</small></h2>';
  for(const r of ROWS){
    if(r[0]==='h'){h+=`<h3>${r[1]}</h3>`;continue;}
    const [k,label,lo,hi]=r;
    if(Array.isArray(lo)){h+=`<label class="srow"><span>${label}</span><select data-k="${k}">${lo.map(o=>`<option value="${o}">${o}</option>`).join('')}</select></label>`;continue;}
    if(typeof DEFAULTS[k]==='boolean')h+=`<label class="srow"><span>${label}</span><input type="checkbox" data-k="${k}"></label>`;
    else h+=`<label class="srow"><span>${label}</span><input type="range" min="${lo}" max="${hi}" step=".05" data-k="${k}"><b data-v="${k}"></b></label>`;
  }
  h+='<div class="sbtns"><button data-a="tut">手習い Replay lessons</button><button data-a="reset">Reset</button><button data-a="close">Close (F10 / Esc)</button></div></div>';
  el.innerHTML=h;
  const sync=()=>{for(const i of el.querySelectorAll('input,select')){const k=i.dataset.k;
      if(i.type==='checkbox')i.checked=!!SET[k];else if(i.tagName==='SELECT')i.value=SET[k];else{i.value=SET[k];el.querySelector(`[data-v="${k}"]`).textContent=pct(SET[k]);}}};
  el.addEventListener('input',e=>{const i=e.target,k=i&&i.dataset.k;if(!k)return;
    if(i.tagName==='SELECT'){setOpt(k,i.value);return;}
    setOpt(k,i.type==='checkbox'?i.checked:+i.value);if(i.type!=='checkbox')el.querySelector(`[data-v="${k}"]`).textContent=pct(+i.value);});
  el.addEventListener('click',e=>{const a=e.target.dataset&&e.target.dataset.a;
    if(a==='tut'){dispatchEvent(new Event('mg-tenarai'));onClose();return;}
    if(a==='reset'){resetSettings();sync();}else if(a==='close')onClose();
    else if(e.target===el)onClose();});
  // keys typed on the panel must not move the player
  el.addEventListener('keydown',e=>{if(e.code!=='F10'&&e.code!=='Escape')e.stopPropagation();});
  return sync;
}
