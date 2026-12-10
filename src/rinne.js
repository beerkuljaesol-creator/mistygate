// 輪廻 RINNE (NG+): after Raiden-dake falls silent you may begin again from the plateau, every foe back
// and stronger (`diff(cycle)`: HP, speed, the damage they deal), carrying one CURSE you choose that also
// gives something back. Scrolls, ranks and the Ki gauge's rules carry over; the world (seals, the slain)
// starts fresh because it is only ever kept in memory. Saved in localStorage 'mgRinne' {cycle,curse}.
export const CURSES={
  brittle:{k:'脆',name:'Brittle',desc:'You take 35% more damage · Ki fills 50% faster'},
  hunger: {k:'飢',name:'Hunger', desc:'No HP regeneration · every kill heals 8 HP'},
  wither: {k:'枯',name:'Wither', desc:'Skill cooldowns +40% · Ougi needs only 70 気'},
};
const KEY='mgRinne';
function load(){try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&s.cycle>0)return{cycle:Math.min(9,s.cycle|0),curse:CURSES[s.curse]?s.curse:null};}catch(e){}
  return{cycle:0,curse:null};}
export const RINNE=load();
export const NUM=['一','二','三','四','五','六','七','八','九','十'];
// foes per cycle: HP ×(1+.5c), move speed ×(1+.06c), damage dealt ×(1+.25c) (main.js playerAPI.hurt)
export const diff=(c=RINNE.cycle)=>({hp:1+.5*c,speed:1+.06*c,dmg:1+.25*c});
export const cursed=id=>RINNE.curse===id;
export function beginCycle(curse){localStorage.setItem(KEY,JSON.stringify({cycle:Math.min(9,RINNE.cycle+1),curse}));}
export function endRinne(){localStorage.removeItem(KEY);}
