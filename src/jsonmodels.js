// Hosted build only: the models and clips come as plain three.js JSON (tools/export-json.js),
// because the artifact's share review can't take .fbx/.glb files. useJsonModels(map) patches
// FBXLoader/GLTFLoader.load so a mapped path ('models/Ch24.fbx' -> {kind, parts:[url...]})
// is rebuilt from JSON and handed back in the shape the real loader gives: an FBX group (with
// .animations), or a glTF result ({scene, scenes, animations}). Textures were left out of the
// JSON: each material's userData.mgTex names them, and they load through the caller's
// LoadingManager like FBXLoader's own texture requests (so URL modifiers still apply).
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// url list -> Promise<text> (Ch24 is loaded twice: player + avatars). The TEXT is cached and
// parsed per load: ObjectLoader shares userData objects with the json, so one parsed copy
// reused would leak edits (makeGrip's bone rests, the texture list) into the next model.
const cache=new Map();
async function fetchJson(parts){
  const key=parts.join('|');
  if(!cache.has(key))cache.set(key,Promise.all(parts.map(u=>fetch(u).then(r=>{if(!r.ok)throw new Error(u+' '+r.status);return r.text();})))
    .then(t=>t.join('')));
  return JSON.parse(await cache.get(key));
}
function restoreTextures(root,manager){
  const tl=new THREE.TextureLoader(manager);
  root.traverse(o=>{if(!o.material)return;
    for(const m of Array.isArray(o.material)?o.material:[o.material]){const T=m.userData&&m.userData.mgTex;if(!T)continue;
      for(const [k,d] of Object.entries(T)){const t=tl.load(d.f);
        t.wrapS=d.ws;t.wrapT=d.wt;t.repeat.fromArray(d.r);t.offset.fromArray(d.o);t.encoding=d.e;t.flipY=d.fy;m[k]=t;}
      delete m.userData.mgTex;m.needsUpdate=true;}});
}
async function build(entry,manager){
  const json=await fetchJson(entry.parts);
  if(json.kind==='anim'){const g=new THREE.Group();g.animations=json.animations.map(a=>THREE.AnimationClip.parse(a));return g;}
  const obj=new THREE.ObjectLoader(manager).parse(json.object);
  restoreTextures(obj,manager);
  if(json.kind==='gltf')return{scene:obj,scenes:[obj],animations:obj.animations||[],cameras:[],asset:{},userData:{}};
  return obj;
}
export function useJsonModels(map){
  for(const L of[FBXLoader,GLTFLoader]){const load=L.prototype.load;
    L.prototype.load=function(url,onLoad,onProgress,onError){
      const e=map[url];if(!e||typeof e!=='object')return load.call(this,url,onLoad,onProgress,onError);
      const mgr=this.manager||THREE.DefaultLoadingManager;mgr.itemStart(url);
      build(e,mgr).then(r=>{onLoad&&onLoad(r);mgr.itemEnd(url);},err=>{console.error('json model',url,err);onError?onError(err):null;mgr.itemError(url);mgr.itemEnd(url);});
    };}
}
