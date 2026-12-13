// 妖怪絵巻 YŌKAI EMAKI: a hand-scroll bestiary. The first kill of each foe kind paints its page (card + chime);
// pages keep a kill count. Saved in localStorage `mgEmaki` {key: kills}. Every page painted = the reward:
// 朱の軌跡, a vermilion slash trail (main.js `emakiDone`). Panel = #emaki, B or the 絵 button.
const KEY='mgEmaki';
export const PAGES=[
  {k:'shade',g:'影',name:'Ink Shade',where:'Everywhere',
    lore:'A swordsman remembered by the ink and nothing else. It walks the way he walked.',
    tell:'Its eyes flare red just before the thrust. Guard (F) on the flare.'},
  {k:'archer',g:'弓',name:'Shadow Archer',where:'High ground: the island rim, the temple stage',
    lore:'It never comes down. It never misses what stands still.',
    tell:'The red line turns solid and its eyes flare: the arrow leaves a breath later. Step aside.'},
  {k:'swift',g:'疾',name:'Hayate',where:'Elite of the plateau and the temple',
    lore:'A shade that outran its own shadow.',
    tell:'Fast and quick to swing, but light: its posture breaks soonest.'},
  {k:'iron',g:'鉄',name:'Kurogane',where:'Elite of the shrine and the peak',
    lore:'Ink poured into old armour and left to set.',
    tell:'Only skills stagger it. Wear down its posture with deflects instead.'},
  {k:'ink',g:'墨',name:'Sumizome',where:'Elite of the bamboo grove',
    lore:'Where it walks the ground stays wet for a long while.',
    tell:'Never fight in its puddles: draw it out onto dry stone.'},
  {k:'oni',g:'鬼',name:'Oni of the Last Gate',where:'The shrine courtyard',
    lore:'The gate\'s last guardian, still keeping a gate that is long gone.',
    tell:'A crouch = the leap: run sideways. A red lane = the dash: leave the lane.'},
  {k:'turtle',g:'亀',name:'Turtle Warrior',where:'The bamboo grove',
    lore:'Older than the grove. It remembers the first bamboo.',
    tell:'The jade orb brightens: Jade Tide. Get out of the green circle.'},
  {k:'kage',g:'影将軍',name:'Kage-Shogun',where:'Taki-dera, the temple stage',
    lore:'A general of shadows who swore an oath to the moon. When the moon is eaten, so is his mercy.',
    tell:'The silver fan = Crescent Cut, step behind him. When he sinks, the real one rises with red eyes, the copies with purple.'},
  {k:'raijin',g:'雷神',name:'Raijin',where:'Raiden-dake, the Thunder Peak',
    lore:'The drummer of storms. Each beat is a bolt.',
    tell:'Gold circles strike in order: stand in one that has already struck. Glowing posts = the chain lane.'},
  {k:'yuki',g:'氷晶獣',name:'The Crystal Beast',where:'Hyōketsu-ko, the Frozen Lake',
    lore:'A beast of stone the lake has grown over, crystal by crystal. Those it touches move as if through deep drifts.',
    tell:'Pale circles burst into ice spears in the order they opened. Its blows chill you: keep your distance after a hit. In the whiteout, watch your feet.'},
  {k:'kagebo',g:'影法師',name:'Kagebōshi',where:'Yomi-no-Mon, the Gate of Yomi',
    lore:'The shadow every traveller leaves behind, grown huge on the road: a demon of knotted smoke that crouches at the last gate and asks for the way back.',
    tell:'Violet circles open along the path you just walked and erupt in order: change course, do not retrace your steps. Awakened, it splits and its shadow hunts your feet.'},
];
export function emakiKey(t){
  if(!t)return null;if(t.archer)return'archer';const F=t.F0||t.F;if(!F||F.fake||F.tutor||F.kata)return null; /* 手習い practice shades */
  if(F.page)return F.page;if(F.elite)return F.elite.id;if(F.body&&PAGES.some(p=>p.k===F.body))return F.body;if(F.oni)return'oni';
  return F.name?null:'shade';}

export function createEmaki({panel,btn,onNew,onComplete,extra}){
  let book={};try{book=JSON.parse(localStorage.getItem(KEY))||{};}catch(e){}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(book));}catch(e){}};
  // the reward (朱の軌跡) is kept once earned: a scroll finished before a page was added (the lake's Yuki-onna) stays whole
  if(!book._whole&&PAGES.filter(p=>p.k!=='yuki'&&p.k!=='kagebo').every(p=>book[p.k])){book._whole=true;save();}
  const seen=()=>PAGES.filter(p=>book[p.k]).length;
  function render(){
    const n=seen();
    let h=`<div class="ebox"><h2>妖怪絵巻 <small>Yōkai Emaki &middot; ${n} / ${PAGES.length}</small></h2><div class="roll">`;
    for(const p of PAGES){const k=book[p.k];
      h+=k?`<div class="pg"><div class="eg">${p.g}</div><b>${p.name}</b><i>${p.where}</i><p>${p.lore}</p><p class="tl">見 ${p.tell}</p><span>斬 ${k}</span></div>`
          :`<div class="pg lock"><div class="eg">？</div><b>未見</b><i>Unseen</i><p>Slay it to paint this page.</p></div>`;}
    if(extra)h+=`</div><div class="erx">${extra()}`;
    h+=`</div><div class="erw">${n===PAGES.length?'朱の軌跡 &mdash; the scroll is whole: your blade leaves a vermilion trail':'Paint every page: 朱の軌跡, a vermilion blade trail'}</div>
      <div class="sbtns"><button data-a="close">Close (B / Esc)</button></div></div>`;
    panel.innerHTML=h;}
  let open=false;
  function show(on){open=on;panel.classList.toggle('open',on);if(on)render();}
  panel.addEventListener('click',e=>{if(e.target===panel||(e.target.dataset&&e.target.dataset.a==='close'))show(false);});
  // the roll scrolls sideways with the mouse wheel
  panel.addEventListener('wheel',e=>{const r=panel.querySelector('.roll');if(r){r.scrollLeft+=e.deltaY+e.deltaX;e.preventDefault();}},{passive:false});
  btn&&btn.addEventListener('click',e=>{e.stopPropagation();show(!open);});
  const label=()=>{if(btn)btn.innerHTML='絵<small>'+seen()+'/'+PAGES.length+'</small>';};label();
  return{
    get open(){return open;},show,complete:()=>!!book._whole||seen()===PAGES.length,seen,
    kill(t){const k=emakiKey(t);if(!k)return;const first=!book[k];book[k]=(book[k]||0)+1;save();
      if(first){label();const p=PAGES.find(q=>q.k===k);onNew&&onNew(p,seen());if(seen()===PAGES.length&&!book._whole){book._whole=true;save();onComplete&&onComplete();}}
      if(open)render();},
  };
}
