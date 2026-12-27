// Dedicated identity-only IndexedDB namespace. Load never generates/replaces a key.
// All data stay inside the extension; do not expose this store to app/renderer APIs.
import {validatePair,fault} from './client.js';
const DB='smi-first-party-account-v1',STORE='key',ID='profile',MISSING=Symbol('missing');
function open(){
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open(DB,1);let failed=false;
  const fail=()=>{failed=true;reject(fault('storage'))};
  r.onupgradeneeded=()=>{if(failed){r.transaction.abort();return}r.result.createObjectStore(STORE)};
  r.onsuccess=()=>{if(failed){r.result.close();return}r.result.onversionchange=()=>r.result.close();resolve(r.result)};
  r.onerror=r.onblocked=fail;
 });
}
async function transact(mode,fn){
 const db=await open();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,mode),s=tx.objectStore(STORE);let result;
  tx.oncomplete=()=>resolve(result);tx.onabort=tx.onerror=()=>reject(fault('storage'));
  const cursor=s.openCursor(ID);cursor.onsuccess=()=>{try{result=fn(s,cursor.result===null?MISSING:cursor.result.value)}catch{tx.abort()}};
 })}finally{db.close()}
}
const read=()=>transact('readonly',(_s,v)=>v);
async function checked(v){if(v===MISSING)return null;await validatePair(v);return v}
export const profileKeys=Object.freeze({
 load:async()=>checked(await read()),
 create:async()=>{
  const existing=await read();if(existing!==MISSING)return checked(existing);
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
  await validatePair(pair);
  const selected=await transact('readwrite',(s,v)=>{if(v!==MISSING)return v;s.add(pair,ID);return pair});
  return checked(selected);
 }
});
