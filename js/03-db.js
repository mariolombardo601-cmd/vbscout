'use strict';
/* VBScout · db */
// ---------- IndexedDB ----------
const DB_NAME='vbscout', DB_VER=1;
let db;
function openDB(){
  return new Promise((res,rej)=>{
    const r=indexedDB.open(DB_NAME,DB_VER);
    r.onupgradeneeded=e=>{
      const d=e.target.result;
      if(!d.objectStoreNames.contains('teams'))   d.createObjectStore('teams',{keyPath:'id'});
      if(!d.objectStoreNames.contains('players')){const s=d.createObjectStore('players',{keyPath:'id'});s.createIndex('team','teamId');}
      if(!d.objectStoreNames.contains('matches')){const s=d.createObjectStore('matches',{keyPath:'id'});s.createIndex('team','teamId');}
      if(!d.objectStoreNames.contains('actions')){const s=d.createObjectStore('actions',{keyPath:'id'});s.createIndex('match','matchId');}
      if(!d.objectStoreNames.contains('meta'))    d.createObjectStore('meta',{keyPath:'k'});
    };
    r.onsuccess=e=>{db=e.target.result;res();};
    r.onerror=e=>rej(e.target.error);
  });
}
function tx(store,mode='readonly'){return db.transaction(store,mode).objectStore(store);}
function put(store,val){return new Promise((res,rej)=>{const r=tx(store,'readwrite').put(val);r.onsuccess=()=>res(val);r.onerror=()=>rej(r.error);});}
function del(store,key){return new Promise((res,rej)=>{const r=tx(store,'readwrite').delete(key);r.onsuccess=()=>res();r.onerror=()=>rej(r.error);});}
function getAll(store){return new Promise((res,rej)=>{const r=tx(store).getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
function getByIndex(store,idx,val){return new Promise((res,rej)=>{const r=tx(store).index(idx).getAll(val);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
function getOne(store,key){return new Promise((res,rej)=>{const r=tx(store).get(key);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}

const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
