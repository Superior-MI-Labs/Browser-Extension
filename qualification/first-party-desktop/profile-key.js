// Dedicated identity-only IndexedDB namespace. Load never generates/replaces a key.
// All data stay inside the extension; do not expose this store to app/renderer APIs.
import {validatePair,fault,exact} from './client.js';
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
async function transact(mode,fn,id=ID){
 const db=await open();
 try{return await new Promise((resolve,reject)=>{
  const options=id!==ID&&mode==='readwrite'?{durability:'strict'}:undefined;
  const tx=db.transaction(STORE,mode,options),s=tx.objectStore(STORE);let result;
  tx.oncomplete=()=>resolve(result);tx.onabort=tx.onerror=()=>reject(fault('storage'));
  const cursor=s.openCursor(id);cursor.onsuccess=()=>{try{result=fn(s,cursor.result===null?MISSING:cursor.result.value)}catch{tx.abort()}};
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

// An independent write path for a failed stop. No key material, grant,
// subject or account settings. Only the session worker reads this slot.
const STOP='interrupted-stop-v8';
export const interruptions=Object.freeze({
 load:()=>transact('readonly',(_s,v)=>{
  if(v===MISSING)return null;
  if(v===null||v===undefined)throw fault('storage');
  return v;
 },STOP),
 replace:(before,after)=>transact('readwrite',(store,value)=>{
  const same=before===null?value===MISSING:exact(value,['schema','kind','tag'])&&
   value.schema===before.schema&&value.kind===before.kind&&value.tag===before.tag;
  if(!same)throw fault('storage');
  if(after===null)store.delete(STOP);
  else store.put(after,STOP);
 },STOP)
});
