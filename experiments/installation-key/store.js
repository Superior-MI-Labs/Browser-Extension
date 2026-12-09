// Worker-owned candidate. Not packaged or reachable via extension messages.
// IndexedDB structured clone preserves nonextractable CryptoKey objects.
import {createInstallationSigner} from "../../website/sdk/installation-proof.js";
const DB="smi-installation-identity-v1",STORE="keys",ID="installation";
function open(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1);
  req.onupgradeneeded=()=>req.result.createObjectStore(STORE);
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(Error("Installation storage unavailable"));
  req.onblocked=()=>reject(Error("Installation storage blocked"));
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
const read=()=>transaction("readonly",(store,done)=>{const req=store.get(ID);req.onsuccess=()=>done(req.result??null)});
async function restore(record,options){
 if(!record||typeof record.generation!=="string"||!record.pair)throw Error("Invalid installation record");
 const signer=await createInstallationSigner(record.pair,options);
 return Object.freeze({generation:record.generation,...signer});
}
// Missing is distinguishable from corruption. A load never generates a key.
export async function loadInstallation(options){
 const record=await read();return record===null?null:restore(record,options);
}
// Explicit caller-controlled creation. Concurrent first creates use the
// committed winner, never overwrite an existing key or repair invalid data.
export async function createInstallation(options){
 const existing=await read();if(existing!==null)return restore(existing,options);
 const pair=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},false,["sign","verify"]);
 const candidate={generation:crypto.randomUUID(),pair};
 const record=await transaction("readwrite",(store,done)=>{
  const req=store.get(ID);req.onsuccess=()=>{
   if(req.result!==undefined){done(req.result);return;}
   store.add(candidate,ID);done(candidate);
  };
 });
 return restore(record,options);
}
// Reset requires current generation, never silently deletes a newer key.
// Caller MUST close its signer/cancel outstanding account work before reset.
// This only removes local key; remote revocation and recovery are separate.
export async function resetInstallation(expectedGeneration){
 if(typeof expectedGeneration!=="string"||!expectedGeneration)throw Error("Invalid installation generation");
 return transaction("readwrite",(store,done)=>{
  const req=store.get(ID);req.onsuccess=()=>{
   if(!req.result||req.result.generation!==expectedGeneration){done(false);return;}
   store.delete(ID);done(true);
  };
 });
}
