// Oni samurai armour for the Shrine Guardian, built in code like the hat and katana.
// Every piece is modelled in the rig's REST pose (T-pose, facing +z, metres, root at the
// origin and unscaled), placed around the bones' rest world positions, then parented with
// bone.attach(), which keeps that world placement. So no bone-axis guessing: a piece made
// around the upper arm in the T-pose (arm along ±x) follows the arm wherever it goes.
//   hannya mask over the whole head (see hannya() below): red crackled face, swept dark
//           hair, ridged silver horns, tusks, teeth, third eye (its eye glow = the enemy's
//           eye sprites, pushed into the sockets: eyeFwd), 3-layer shikoro neck guard
//   red-laced (odoshi) armour after the user's photo: do = laced upper chest + black lower
//   plate with a crest, collar, watagami straps; red rope belt with knot, cords and tassel;
//   big laced sode; green brocade kote with black splints and tekko; long laced kusazuri;
//   red hakama on the thighs, black suneate with red cross-lacing; sashimono banner on the back.
//   Textures are canvases (armourTextures()); uvs() tiles them per piece.
// Returns {mask, mats}: the mask material (glows in phase 2) and every material (per call,
// so the enemy can fade them on death).
import * as THREE from 'three';

export function dressOni(model,opt={}){ // opt.glyph: the sashimono's character (Raijin: 雷)
  const B={};
  const want=[['head',/Head$/],['chest',/Spine2$/],['hips',/Hips$/],['lArm',/LeftArm$/],['rArm',/RightArm$/],
    ['lFore',/LeftForeArm$/],['rFore',/RightForeArm$/],['lHand',/LeftHand$/],['rHand',/RightHand$/],
    ['lLeg',/LeftUpLeg$/],['rLeg',/RightUpLeg$/],['lLow',/LeftLeg$/],['rLow',/RightLeg$/],['lFoot',/LeftFoot$/],['rFoot',/RightFoot$/]];
  model.traverse(o=>{if(o.isBone)for(const [k,re] of want)if(!B[k]&&re.test(o.name))B[k]=o;});
  model.updateMatrixWorld(true);
  const P=k=>B[k].getWorldPosition(new THREE.Vector3());
  const L=(c,o={})=>new THREE.MeshLambertMaterial({color:c,...o});
  const T=armourTextures(),DS=THREE.DoubleSide;
  const M={black:L(0x1a1615,{side:DS}),red:L(0x8e1b15,{side:DS}),gold:L(0xc49a3a),lace:L(0x7a1712,{side:DS}),
    odoshi:L(0xffffff,{map:T.odoshi,side:DS}),brocade:L(0xffffff,{map:T.brocade,side:DS}),sune:L(0xffffff,{map:T.sune,side:DS}),
    cloth:L(0xffffff,{map:T.cloth,side:DS}),rope:L(0xffffff,{map:T.rope}),tassel:L(0x141010),wood:L(0x6b5536),
    flag:L(0xffffff,{map:T.flag})};
  if(opt.glyph)M.flag=L(0xffffff,{map:flagTexture(opt.glyph,opt.glyphCol||'#e0b43a')});
  // tile a texture su × sv times over a geometry's uvs
  const uvs=(g,su,sv)=>{const a=g.attributes.uv;for(let i=0;i<a.count;i++)a.setXY(i,a.getX(i)*su,a.getY(i)*sv);return g;};
  // cylinder-ish geometry stretched between world points a and b (its +y along a->b)
  const seg=(bone,geo,mat,a,b)=>{const m=new THREE.Mesh(geo,mat);m.position.copy(a).add(b).multiplyScalar(.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize());
    m.castShadow=true;m.updateMatrixWorld(true);bone.attach(m);return m;};
  const ring=(r,len)=>Math.max(1,Math.round(r*Math.PI*2/.11));      // lacing tiles round a circumference
  // a mesh at world position p (+ rotation), attached to bone
  const put=(bone,geo,mat,p,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1)=>{
    const m=new THREE.Mesh(geo,mat);m.position.copy(p);m.rotation.set(rx,ry,rz);m.scale.set(sx,sy,sz);
    m.castShadow=true;m.updateMatrixWorld(true);bone.attach(m);return m;};
  const V=(a,x,y,z)=>a.clone().add(new THREE.Vector3(x,y,z));

  // ---- head: hannya mask over the whole head + shikoro neck guard ---------------------
  {const h=P('head'),hb=B.head;
    for(let i=0;i<3;i++){const y=.03-i*.055,rt=.15+i*.028,rb=.19+i*.032;                                // shikoro
      put(hb,new THREE.CylinderGeometry(rt,rb,.06,22,1,true,1.15,Math.PI*2-2.3),M.black,V(h,0,y,-.012));
      put(hb,new THREE.CylinderGeometry(rb+.002,rb+.004,.012,22,1,true,1.15,Math.PI*2-2.3),M.lace,V(h,0,y-.03,-.012));}
    const head=hannya();head.group.position.copy(V(h,...HANNYA_C));head.group.updateMatrixWorld(true);
    head.group.traverse(o=>{if(o.isMesh)o.castShadow=true;});hb.attach(head.group);
    M.mask=head.mask;M.silver=head.silver;M.eyeDark=head.dark;
  }
  // ---- torso: do = red-laced upper chest + black lacquered lower plate with a crest -----
  {const c=P('chest'),cb=B.chest,Z=.8;
    put(cb,uvs(new THREE.CylinderGeometry(.19,.178,.17,26,1,true),ring(.17),4),M.odoshi,V(c,0,.065,.012),0,0,0,1,1,Z);
    put(cb,new THREE.CylinderGeometry(.178,.165,.17,26,1,true),M.black,V(c,0,-.105,.012),0,0,0,1,1,Z);
    put(cb,new THREE.TorusGeometry(.179,.006,6,30),M.gold,V(c,0,-.02,.012),Math.PI/2,0,0,1,Z,1);           // trim between
    put(cb,uvs(new THREE.TorusGeometry(.165,.026,8,30),ring(.165),1),M.odoshi,V(c,0,.155,.012),Math.PI/2,0,0,1,Z,1); // collar
    put(cb,new THREE.CylinderGeometry(.042,.042,.008,22),M.black,V(c,0,-.1,.156),Math.PI/2-.12);          // crest
    put(cb,new THREE.TorusGeometry(.042,.006,6,22),M.gold,V(c,0,-.1,.159),-.12);
    for(const s of[-1,1]){                                                                                // chest cords
      put(cb,new THREE.CylinderGeometry(.007,.007,.16,6),M.red,V(c,s*.05,.04,.158),.08,0,s*.12);
      put(cb,new THREE.SphereGeometry(.014,8,6),M.red,V(c,s*.04,-.035,.162));}
    // watagami: black lacquered shoulder straps
    for(const s of[-1,1])put(cb,new THREE.BoxGeometry(.07,.012,.26),M.black,V(c,s*.1,.17,.0),0,0,-s*.25);
  }
  // ---- red rope belt, knot, hanging cords and a black tassel ----------------------------
  {const hp=P('hips'),hb=B.hips;
    put(hb,uvs(new THREE.TorusGeometry(.175,.03,10,34),14,1),M.rope,V(hp,0,.07,.0),Math.PI/2,0,0,1,.82,1);
    put(hb,new THREE.SphereGeometry(.04,10,8),M.rope,V(hp,.07,.06,.15));                                   // knot
    for(const [x,l,r] of[[.06,.2,.12],[.09,.17,-.1]])
      put(hb,uvs(new THREE.CylinderGeometry(.013,.011,l,8),1,3),M.rope,V(hp,x,.06-l/2,.16),0,0,r);
    put(hb,new THREE.CylinderGeometry(.008,.008,.08,6),M.tassel,V(hp,-.03,.0,.165));                       // tassel
    put(hb,new THREE.ConeGeometry(.03,.14,10,1,true),M.tassel,V(hp,-.03,-.1,.165),Math.PI);
  }
  // ---- sode: big red-laced plates over the upper arms (T-pose: arm along ±x) -------------
  // + kote: green brocade sleeves with black splints, black tekko over the backs of the hands
  for(const [arm,fore,hand,s] of[['lArm','lFore','lHand',1],['rArm','rFore','rHand',-1]]){
    const a=P(arm),f=P(fore),hd=P(hand),d=f.clone().sub(a).normalize(),t0=(s>0?-Math.PI/2:Math.PI/2)-1.45;
    put(B[arm],new THREE.CylinderGeometry(.112,.112,.016,16,1,true,t0,2.9),M.black,a.clone().addScaledVector(d,.045),0,0,-s*Math.PI/2);
    for(let i=0;i<5;i++){const r=.1+i*.009,p=a.clone().addScaledVector(d,.075+i*.05);
      put(B[arm],uvs(new THREE.CylinderGeometry(r,r+.01,.056,16,1,true,t0,2.9),Math.max(1,Math.round(2.9*r/.11)),1),M.odoshi,p,0,0,-s*Math.PI/2);}
    seg(B[arm],uvs(new THREE.CylinderGeometry(.056,.05,a.distanceTo(f),14,1,true),3,4),M.brocade,a.clone().addScaledVector(d,.03),f);
    seg(B[fore],uvs(new THREE.CylinderGeometry(.048,.04,f.distanceTo(hd),14,1,true),3,4),M.brocade,f,hd);
    const top=s>0?Math.PI*1.5:Math.PI*.5;                                                                  // splints on the outside
    for(const o of[-.55,0,.55])seg(B[fore],new THREE.CylinderGeometry(.052,.045,f.distanceTo(hd)*.8,4,1,true,top+o-.1,.2),M.black,
      f.clone().lerp(hd,.12),hd.clone().lerp(f,.08));
    put(B[hand],new THREE.BoxGeometry(.075,.01,.07),M.black,V(hd,s*.045,.028,0));                         // tekko
  }
  // ---- kusazuri: long red-laced tassets round the hips, carried by the thighs -------------
  {const hp=P('hips');
    for(const a of[-2.55,-1.55,-.5,.5,1.55,2.55]){const x=Math.sin(a),bone=x>=0?B.lLeg:B.rLeg;
      put(bone,new THREE.CylinderGeometry(.2,.202,.02,6,1,true,a-.42,.84),M.black,V(hp,0,.0,0));
      for(let i=0;i<5;i++){const y=-.04-i*.068,r=.2+i*.014;
        put(bone,uvs(new THREE.CylinderGeometry(r,r+.014,.072,6,1,true,a-.42,.84),2,1),M.odoshi,V(hp,0,y,0));}}
  }
  // ---- legs: red hakama over the thighs, black suneate with red cross-lacing on the shins ---
  for(const [up,low,foot] of[['lLeg','lLow','lFoot'],['rLeg','rLow','rFoot']]){
    const a=P(up),k=P(low),ft=P(foot);
    seg(B[up],uvs(new THREE.CylinderGeometry(.1,.125,a.distanceTo(k)+.04,14,1,true),3,3),M.cloth,a.clone().add(new THREE.Vector3(0,.03,0)),k.clone().add(new THREE.Vector3(0,-.04,0)));
    const kb=k.clone().add(new THREE.Vector3(0,-.05,.012));
    seg(B[low],uvs(new THREE.CylinderGeometry(.062,.052,kb.distanceTo(ft)-.02,14,1,true,-2.2,4.4),1,1),M.sune,kb,ft.clone().add(new THREE.Vector3(0,.04,.012)));
    put(B[low],new THREE.SphereGeometry(.06,12,8,0,Math.PI*2,0,Math.PI/2),M.black,V(k,0,-.03,.03),Math.PI/2.4,0,0,1,1,.55); // knee guard
    for(const t of[.08,.9])put(B[low],new THREE.TorusGeometry(.058-t*.008,.006,6,20),M.red,kb.clone().lerp(ft,t),Math.PI/2);
  }
  // ---- sashimono: black war banner on a pole from the back ---------------------------------
  {const c=P('chest'),cb=B.chest,base=V(c,0,-.12,-.17),top=V(c,0,1.15,-.2);
    seg(cb,new THREE.CylinderGeometry(.009,.011,base.distanceTo(top),6),M.wood,base,top);
    seg(cb,new THREE.CylinderGeometry(.007,.007,.34,6),M.wood,V(top,0,-.02,0),V(top,.34,-.02,0));
    const fl=new THREE.PlaneGeometry(.32,.72,6,1);
    {const p=fl.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,Math.sin(p.getX(i)*14)*.018);fl.computeVertexNormals();}
    put(cb,fl,M.flag,V(top,.17,-.39,.001));put(cb,fl,M.flag,V(top,.17,-.39,-.001),0,Math.PI,0);   // two sides, never mirrored
  }
  return{mask:M.mask,mats:Object.values(M)};
}

// ---- armour textures (canvas, built once) ---------------------------------------------
// odoshi: one lame of red silk lacing (8 braided columns over dark lacquer, black cross-knots,
// lacquer edge with a gold line); brocade: green kote sleeve cloth; sune: black splints with
// red cross-lacing and gold studs; cloth: patterned red hakama; rope: twisted red cord;
// flag: the sashimono (black, gold mon ring, red 鬼).
let TEX=null;
function flagTexture(glyph,col){return canvasTex(128,288,(c,w,h)=>{
    c.fillStyle='#131010';c.fillRect(0,0,w,h);
    c.strokeStyle='#c9a24a';c.lineWidth=7;c.beginPath();c.arc(w/2,72,40,0,7);c.stroke();
    c.lineWidth=3;c.beginPath();c.arc(w/2,72,28,0,7);c.stroke();
    c.fillStyle=col;c.font='bold 74px serif';c.textAlign='center';c.textBaseline='middle';c.fillText(glyph,w/2,190);
    c.fillStyle='#c9a24a';c.fillRect(0,h-8,w,8);
  },false);}
function canvasTex(w,h,draw,wrap=true){const cv=document.createElement('canvas');cv.width=w;cv.height=h;draw(cv.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(cv);if(wrap)t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t;}
function armourTextures(){
  if(TEX)return TEX;
  const odoshi=canvasTex(256,128,(c,w,h)=>{
    c.fillStyle='#2e0907';c.fillRect(0,0,w,h);
    const n=8,cw=w/n,lh=h*.84;
    for(let i=0;i<n;i++){const x=i*cw+3,bw=cw-6;
      const g=c.createLinearGradient(x,0,x+bw,0);g.addColorStop(0,'#7e1610');g.addColorStop(.5,'#d33a2c');g.addColorStop(1,'#7e1610');
      c.fillStyle=g;c.fillRect(x,0,bw,lh);
      c.save();c.beginPath();c.rect(x,0,bw,lh);c.clip();c.strokeStyle='rgba(55,6,4,.5)';c.lineWidth=1.6;
      for(let y=-bw;y<lh+bw;y+=5){c.beginPath();c.moveTo(x,y);c.lineTo(x+bw,y+bw*.45);c.stroke();}
      c.restore();}
    c.fillStyle='#200605';c.fillRect(0,lh,w,h-lh);c.fillStyle='#b8913e';c.fillRect(0,lh,w,2);
    c.fillStyle='#120807';
    for(let i=0;i<n;i++){c.save();c.translate(i*cw+cw/2,h*.2);c.rotate(Math.PI/4);c.fillRect(-6,-1.6,12,3.2);c.fillRect(-1.6,-6,3.2,12);c.restore();}
  });
  const brocade=canvasTex(128,128,(c,w,h)=>{
    c.fillStyle='#25331b';c.fillRect(0,0,w,h);
    c.strokeStyle='rgba(10,14,8,.8)';c.lineWidth=1.2;                       // chain-mail lattice
    for(let i=-w;i<w*2;i+=8){c.beginPath();c.moveTo(i,0);c.lineTo(i+h,h);c.stroke();c.beginPath();c.moveTo(i,h);c.lineTo(i+h,0);c.stroke();}
    const cols=['#8a8a3a','#b39a48','#5d6b2e','#9a3a24'];
    for(let y=0;y<h;y+=8)for(let x=(y/8%2)*4;x<w;x+=8){c.fillStyle=cols[(x*7+y*3)%4];c.fillRect(x+2,y+2,3,3);}
  });
  const sune=canvasTex(128,256,(c,w,h)=>{
    c.fillStyle='#0d0b0a';c.fillRect(0,0,w,h);
    for(let i=0;i<4;i++){const x=i*w/4+3,g=c.createLinearGradient(x,0,x+w/4-6,0);
      g.addColorStop(0,'#141110');g.addColorStop(.5,'#3a3532');g.addColorStop(1,'#141110');c.fillStyle=g;c.fillRect(x,6,w/4-6,h-12);}
    c.strokeStyle='#c22e22';c.lineWidth=6;c.lineCap='round';
    for(let y=36;y<h-20;y+=58){c.beginPath();c.moveTo(10,y);c.lineTo(w-10,y+34);c.moveTo(w-10,y);c.lineTo(10,y+34);c.stroke();}
    c.fillStyle='#d6b25a';for(let y=20;y<h;y+=58)for(const x of[w*.125,w*.375,w*.625,w*.875]){c.beginPath();c.arc(x,y,3.5,0,7);c.fill();}
    c.fillStyle='#a8261c';c.fillRect(0,0,w,6);c.fillRect(0,h-6,w,6);
  });
  const cloth=canvasTex(128,128,(c,w,h)=>{
    c.fillStyle='#8c2a22';c.fillRect(0,0,w,h);
    c.strokeStyle='rgba(60,12,10,.45)';c.lineWidth=2;
    for(let y=0;y<h;y+=16)for(let x=(y/16%2)*8;x<w;x+=16){c.beginPath();c.moveTo(x,y+4);c.lineTo(x+4,y);c.lineTo(x+8,y+4);c.lineTo(x+4,y+8);c.closePath();c.stroke();}
    for(let i=0;i<500;i++){c.fillStyle=`rgba(${Math.random()<.5?40:170},20,15,.12)`;c.fillRect(Math.random()*w,Math.random()*h,2,1);}
  });
  const rope=canvasTex(64,64,(c,w,h)=>{
    c.fillStyle='#8e1b14';c.fillRect(0,0,w,h);
    for(let i=-w;i<w*2;i+=16){const g=c.createLinearGradient(i,0,i+16,0);g.addColorStop(0,'#5a0e0a');g.addColorStop(.5,'#d8402f');g.addColorStop(1,'#5a0e0a');
      c.fillStyle=g;c.beginPath();c.moveTo(i,0);c.lineTo(i+12,0);c.lineTo(i+12+h*.6,h);c.lineTo(i+h*.6,h);c.closePath();c.fill();}
  });
  const flag=flagTexture('鬼','#b8261c');
  return TEX={odoshi,brocade,sune,cloth,rope,flag};
}

// ---- hannya mask ------------------------------------------------------------------------
// One shell over the whole head (a displaced ellipsoid: ph = angle round the head, 0 = front
// (+z); th = angle down from the crown), painted by a canvas: swept dark hair with a widow's
// peak, red face with black crackle veins, silver brows and teardrops, black sockets and mouth.
// Meshes on top: ridged silver horns, four tusks, rows of teeth, the silver third eye.
// Local frame = head centre; returns {group, mask, silver, dark}.
const sm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const ga=x=>Math.exp(-x*x);
const R0=.134,SX=.93,SY=1.15,TH0=.02,TH1=2.55;
export const HANNYA_C=[0,.07,.012];   // shell centre relative to the head bone (rest pose)
const hairline=ph=>.58+.14*ga(ph/.11)+1.6*sm(.45,2.3,Math.abs(ph));  // th where the hair ends (widow's peak)
const browTh=ph=>1.07-.28*Math.min(Math.abs(ph),.55);                // V brows: low at the centre
const mouthQ=(ph,th)=>(ph/.42)**2+((th-1.85)/.085)**2;               // <1 inside the open mouth
const socket=(ph,th)=>ga((Math.abs(ph)-.29)/.11)*ga((th-1.25)/.075);
function disp(ph,th){
  const a=Math.abs(ph),hl=hairline(ph),face=1-sm(1.1,1.5,a);
  let d=.014*(1-sm(hl-.04,hl+.04,th));                               // hair volume
  d+=.075*ga((th-.75)/.5)*sm(.9,2.4,a)                               // mane swept back (covers the rig's topknot)
    +.03*ga((th-.3)/.35)*sm(.2,1.4,a)                                // crown
    +.03*ga(ph/.55)*ga((th-.9)/.28);                                 // forehead (covers the rig's fringe)
  d+=face*(
    .02*ga((th-browTh(ph))/.055)*(1-sm(.5,.75,a))                    // brow ridge
    -.015*socket(ph,th)                                              // eye sockets
    +.032*ga(ph/.085)*sm(1.1,1.55,th)*(1-sm(1.57,1.67,th))           // nose
    +.012*ga(ph/.17)*ga((th-1.57)/.05)                               // nostril flare
    +.02*ga((a-.42)/.14)*ga((th-1.56)/.12)                           // snarling cheeks
    +.016*ga(ph/.25)*ga((th-2.17)/.11));                             // chin
  const q=mouthQ(ph,th);
  d+=-.05*sm(0,.4,1-q)+.008*ga((q-1)/.3);                            // open mouth + raised lips
  return d;
}
const taper=th=>1-.28*sm(1.85,2.55,th);
function shellPoint(ph,th,extra=0){
  const r=(R0+disp(ph,th)+extra)*taper(th);
  return new THREE.Vector3(r*Math.sin(th)*Math.sin(ph)*SX,r*Math.cos(th)*SY,r*Math.sin(th)*Math.cos(ph));
}
function hash(x,y){const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s);}
// distance between the two nearest cell points (small = on a crack)
function crack(x,y){
  const ix=Math.floor(x),iy=Math.floor(y);let d1=9,d2=9;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const cx=ix+i,cy=iy+j;
    const px=cx+hash(cx,cy),py=cy+hash(cy+7.3,cx-3.1),d=Math.hypot(px-x,py-y);
    if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}
  return d2-d1;
}
function maskTexture(){
  const N=512,cv=document.createElement('canvas');cv.width=cv.height=N;
  const ctx=cv.getContext('2d'),img=ctx.createImageData(N,N),D=img.data;
  for(let y=0;y<N;y++){const th=TH0+(y+.5)/N*(TH1-TH0),st=Math.sin(th);
    for(let x=0;x<N;x++){const ph=((x+.5)/N-.5)*Math.PI*2,a=Math.abs(ph);
      let r,g,b;
      const hl=hairline(ph),hair=1-sm(hl-.015,hl+.015,th);
      // red face with black crackle (coarse + fine), shaded into the recesses
      const u=ph*st*14,v=th*14;
      const c1=crack(u,v),c2=crack(u*2.3+5,v*2.3+1);
      let k=1-.85*(1-sm(.03,.075,c1))-.5*(1-sm(.02,.05,c2));
      k*=.88+.24*hash(Math.floor(u*6),Math.floor(v*6));
      k*=Math.min(1.25,Math.max(.45,1+disp(ph,th)*7));
      r=150*k;g=28*k;b=22*k;
      // silver brows: feathered band just under the brow ridge
      const bt=browTh(ph),bb=(th-bt-.035)/.035;
      if(a>.06&&a<.62&&Math.abs(bb)<1){const f=.75+.25*Math.sin(ph*160+th*30);const w=(1-bb*bb)*(1-sm(.5,.62,a));
        r=r*(1-w)+205*f*w;g=g*(1-w)+205*f*w;b=b*(1-w)+212*f*w;}
      // silver teardrops either side of the third eye
      {const dy=(th-.93)/.075,dx=(a-.2)*st;
        if(Math.abs(dy)<1&&Math.abs(dx)<.03*Math.sqrt(1-dy*dy)*(.35+.65*(dy+1)/2)){r=215;g=215;b=222;}}
      // eye sockets: black hole with a gold-silver rim
      const so=socket(ph,th);
      if(so>.55){const w=sm(.55,.62,so);r=r*(1-w)+190*w;g=g*(1-w)+180*w;b=b*(1-w)+150*w;}
      if(so>.7){r=12;g=6;b=6;}
      // open mouth: black inside, dark red lips
      const q=mouthQ(ph,th);
      if(q<1.15){const w=sm(1.15,.95,q);r=r*(1-w)+75*w;g=g*(1-w)+10*w;b=b*(1-w)+8*w;}
      if(q<.9){r=14;g=5;b=5;}
      // hair: dark grey strands swept back from the hairline
      if(hair>0){const sw=ph*55+Math.sin(th*4+ph*2)*4+th*ph*6;   // strands swept back from the face
        const s=.5+.5*Math.sin(sw)*(.5+.5*hash(Math.floor(sw/6.283),3.1))-.2*hash(x,y);
        const hv=(26+26*s)*(1-.3*sm(hl-.15,hl,th));
        r=r*(1-hair)+hv*hair;g=g*(1-hair)+hv*hair;b=b*(1-hair)+(hv+4)*hair;}
      const o=(y*N+x)*4;D[o]=r;D[o+1]=g;D[o+2]=b;D[o+3]=255;}}
  ctx.putImageData(img,0,0);
  const t=new THREE.CanvasTexture(cv);t.anisotropy=4;return t;
}
// tapered tube along a curve, ridged (rings) and coloured darker in the grooves
function hornGeo(pts,r0,{seg=40,sides=12,ridges=0,ridge=.12,tipPow=.85}={}){
  const curve=new THREE.CatmullRomCurve3(pts),fr=curve.computeFrenetFrames(seg,false);
  const pos=[],col=[],idx=[],P=new THREE.Vector3();
  for(let i=0;i<=seg;i++){const u=i/seg;curve.getPointAt(u,P);
    const rg=ridges?Math.sin(u*Math.PI*2*ridges):0,r=Math.max(.0006,r0*Math.pow(1-u,tipPow))*(1+ridge*rg);
    const shade=ridges?.8+.2*rg:1;
    for(let j=0;j<=sides;j++){const a=j/sides*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a);
      const N=fr.normals[i],Bn=fr.binormals[i];
      pos.push(P.x+r*(ca*N.x+sa*Bn.x),P.y+r*(ca*N.y+sa*Bn.y),P.z+r*(ca*N.z+sa*Bn.z));
      const c=shade*(1-.15*u);col.push(c,c,c*1.03);}}
  for(let i=0;i<seg;i++)for(let j=0;j<sides;j++){const a=i*(sides+1)+j,b=a+sides+1;idx.push(a,a+1,b,a+1,b+1,b);}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.setIndex(idx);g.computeVertexNormals();return g;
}
function hannya(){
  const group=new THREE.Group();
  const tex=maskTexture();
  const mask=new THREE.MeshLambertMaterial({map:tex,emissive:0x000000,emissiveMap:tex});
  const silver=new THREE.MeshLambertMaterial({color:0xd4d4da,vertexColors:true,emissive:0x1a1a1e});
  const dark=new THREE.MeshLambertMaterial({color:0x120807});
  // the shell
  const NS=96,NT=64,pos=[],uv=[],idx=[];
  for(let j=0;j<=NT;j++){const t=j/NT,th=TH0+t*(TH1-TH0);
    for(let i=0;i<=NS;i++){const s=i/NS,p=shellPoint((s-.5)*Math.PI*2,th);pos.push(p.x,p.y,p.z);uv.push(s,1-t);}}
  for(let j=0;j<NT;j++)for(let i=0;i<NS;i++){const a=j*(NS+1)+i,b=a+NS+1;idx.push(a,b,a+1,a+1,b,b+1);}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();
  // weld the seam at the back (ph = ±π) so its normals match
  {const n=g.attributes.normal;for(let j=0;j<=NT;j++){const a=j*(NS+1),b=a+NS;
    const x=(n.getX(a)+n.getX(b))/2,y=(n.getY(a)+n.getY(b))/2,z=(n.getZ(a)+n.getZ(b))/2;n.setXYZ(a,x,y,z);n.setXYZ(b,x,y,z);}}
  group.add(new THREE.Mesh(g,mask));
  const add=(geo,mat,p,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1)=>{const m=new THREE.Mesh(geo,mat);m.position.copy(p);m.rotation.set(rx,ry,rz);m.scale.set(sx,sy,sz);group.add(m);return m;};
  const V3=(x,y,z)=>new THREE.Vector3(x,y,z);
  for(const s of[-1,1]){
    // big horns: from the upper temples, out and up, tips curling back in
    const b=shellPoint(s*1.1,.78,-.01);
    add(hornGeo([b,b.clone().add(V3(s*.045,.025,.01)),b.clone().add(V3(s*.085,.085,0)),b.clone().add(V3(s*.095,.16,-.02)),b.clone().add(V3(s*.065,.22,.005))],
      .022,{ridges:7,ridge:.13}),silver,V3(0,0,0));
    // tusks at the mouth corners: upper ones curve out and down, lower ones out and up
    const u=shellPoint(s*.38,1.79,-.004),l=shellPoint(s*.38,1.93,-.004);
    add(hornGeo([u,u.clone().add(V3(s*.008,-.006,.012)),u.clone().add(V3(s*.02,-.024,.02)),u.clone().add(V3(s*.02,-.045,.02))],.0065,{seg:14,sides:8,tipPow:1}),silver,V3(0,0,0));
    add(hornGeo([l,l.clone().add(V3(s*.008,.006,.012)),l.clone().add(V3(s*.024,.02,.018)),l.clone().add(V3(s*.028,.042,.014))],.007,{seg:14,sides:8,tipPow:1}),silver,V3(0,0,0));
  }
  // teeth along both lips, pointing into the mouth
  const tooth=new THREE.ConeGeometry(.0075,.02,5);
  for(let ph=-.3;ph<=.301;ph+=.075){const e=.085*Math.sqrt(Math.max(0,1-(ph/.42)**2));
    const up=shellPoint(ph,1.85-e+.012,-.006),lo=shellPoint(ph,1.85+e-.012,-.006);
    add(tooth,silver,up,Math.PI-.25,ph,0);add(tooth,silver,lo,.25,ph,0);}
  // silver third eye with a dark pupil
  const te=shellPoint(0,.88,.002),tilt=-(Math.PI/2-.88);
  add(new THREE.SphereGeometry(1,16,10),silver,te,tilt,0,0,.026,.012,.008);
  add(new THREE.SphereGeometry(1,12,8),dark,shellPoint(0,.88,.009),tilt,0,0,.009,.009,.004);
  return{group,mask,silver,dark};
}
