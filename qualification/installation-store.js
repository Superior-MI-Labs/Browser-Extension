// Qualification-only isolated store port; never loaded by the packaged desktop.
// Worker-owned installation storage. No direct message handler or key export.
// IndexedDB structured clone preserves nonextractable CryptoKey objects.
import {createInstallationSigner} from "./installation-proof.js";
const DB="smi-rebuild-fixture-installation-v1",STORE="keys",ID="installation";
const MISSING=Symbol("missing");
const exact=(value,keys)=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const validGeneration=value=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
function open(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1);
  let failed=false;
  function fail(){failed=true;reject(Error("Installation storage unavailable"))}
  req.onupgradeneeded=()=>{if(failed){req.transaction.abort();return}req.result.createObjectStore(STORE)};
  req.onsuccess=()=>{
   const db=req.result;
   if(failed){db.close();return}
   db.onversionchange=()=>db.close();
   resolve(db);
  };
  req.onerror=fail;
  req.onblocked=fail;
 });
}
async function transaction(mode,action){
 const db=await open();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);
  let result;tx.oncomplete=()=>resolve(result);
  tx.onabort=tx.onerror=()=>reject(Error("Installation storage unavailable"));
  try{action(store,v=>{result=v},()=>tx.abort())}catch{tx.abort()}
 });}finally{db.close()}
}
// A cursor distinguishes an absent record from every stored value, including
// null and undefined. Never replace corrupted state with a fresh identity.
function lookup(store,done){
 const req=store.openCursor(ID);
 req.onsuccess=()=>done(req.result===null?MISSING:req.result.value);
}
const read=()=>transaction("readonly",(store,done)=>lookup(store,done));
function validateRecord(record){
 if(!exact(record,["generation","pair"])||!validGeneration(record.generation)||!exact(record.pair,["privateKey","publicKey"]))throw Error("Invalid installation record");
 return record;
}
async function restore(record,options){
 validateRecord(record);
 const signer=await createInstallationSigner(record.pair,options);
 return Object.freeze({generation:record.generation,...signer});
}
// Missing is distinguishable from corruption. A load never generates a key.
export async function loadInstallation(options){
 const record=await read();return record===MISSING?null:restore(record,options);
}
// Explicit caller-controlled creation. Concurrent first creates use the
// committed winner, never overwrite an existing key or repair invalid data.
export async function createInstallation(options){
 const existing=await read();if(existing!==MISSING)return restore(existing,options);
 const pair=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},false,["sign","verify"]);
 const candidate={generation:crypto.randomUUID(),pair};
 // Validate through the same canonical signer before any persistent write.
 // An invalid configuration or key must not leave a prepared identity.
 const checked=await restore(candidate,options);checked.close();
 const record=await transaction("readwrite",(store,done)=>{
  lookup(store,existing=>{
   if(existing!==MISSING){done(existing);return}
   store.add(candidate,ID);done(candidate);
  });
 });
 return restore(record,options);
}
// Reset requires current generation, never silently deletes a newer key.
// Caller MUST close its signer/cancel outstanding account work before reset.
// This only removes local key; remote revocation and recovery are separate.
export async function resetInstallation(expectedGeneration){
 if(typeof expectedGeneration!=="string"||!expectedGeneration)throw Error("Invalid installation generation");
 return transaction("readwrite",(store,done,abort)=>{
  lookup(store,record=>{
   if(record===MISSING){done(false);return}
   try{validateRecord(record)}catch{abort();return}
   if(record.generation!==expectedGeneration){done(false);return}
   store.delete(ID);done(true);
  });
 });
}
