import {CHAT_KEY,OLLAMA_ORIGIN,normalizeChat,selectModel,beginChat,progressChat,finishChat,ollama,IDLE_MS,TOTAL_MS} from "./chat.js";
let queue=Promise.resolve(),generation=null;
function enqueue(fn){const run=queue.then(fn);queue=run.catch(()=>{});return run;}
const load=async()=>normalizeChat((await chrome.storage.session.get(CHAT_KEY))[CHAT_KEY]);
const granted=()=>chrome.permissions.contains({origins:[OLLAMA_ORIGIN]});
async function save(c){await chrome.storage.session.set({[CHAT_KEY]:normalizeChat(c)});return c;}
const ready=enqueue(async()=>{
 const c=await load();
 if(!await granted())await chrome.storage.session.remove(CHAT_KEY);
 else if(c.pending)await save(finishChat(c,c.pending.id,null,"Previous request interrupted. Send again when ready."));
});
async function status(c){const allowed=await granted();return {...(allowed?c:normalizeChat(null)),granted:allowed,origin:chrome.runtime.getURL("").replace(/\/$/,"")};}
function start(c){
 const id=c.pending.id,controller=new AbortController();
 const job={id,controller,idle:null,total:null,lastWrite:0,reason:null};
 generation=job;
 const clear=()=>{clearTimeout(job.idle);clearTimeout(job.total);};
 job.clear=clear;
 const abort=reason=>{job.reason=reason;controller.abort();};
 function activity(){
  if(generation!==job||controller.signal.aborted)return;
  clearTimeout(job.idle);job.idle=setTimeout(()=>abort("No model data received for 25 seconds. Try a faster or already-loaded model."),IDLE_MS);
 }
 activity();job.total=setTimeout(()=>abort("Generation reached the two-minute limit."),TOTAL_MS);
 async function progress(partial){
  if(generation!==job||controller.signal.aborted)return;
  const now=Date.now();if(job.lastWrite&&now-job.lastWrite<250)return;
  job.lastWrite=now;
  await enqueue(async()=>{
   if(generation!==job||controller.signal.aborted||!await granted())return;
   const current=await load();if(current.pending?.id===id)await save(progressChat(current,id,partial));
  });
 }
 const complete=(output,error)=>enqueue(async()=>{
  clear();
  if(generation!==job)return;
  generation=null;
  if(!await granted()){await chrome.storage.session.remove(CHAT_KEY);return;}
  const now=await load();if(now.pending?.id===id)await save(finishChat(now,id,output,job.reason??error));
 });
 ollama.generate(c.model,[...c.messages,{role:"user",content:c.pending.text}],globalThis.fetch,controller.signal,{onActivity:activity,onProgress:progress})
  .then(output=>complete(output,null),error=>complete(null,error.message))
  .catch(e=>console.warn("Chat state update failed:",e.name));
}
function stop(){if(generation){const job=generation;generation=null;job.clear();job.controller.abort();}}
export function handleChat(m){return enqueue(async()=>{
 await ready;let c=await load();
 if(m.type==="chat.status")return {chat:await status(c)};
 if(m.type==="chat.disconnect"){
  stop();await chrome.storage.session.remove(CHAT_KEY);
  await chrome.permissions.remove({origins:[OLLAMA_ORIGIN]});
  return {chat:await status(normalizeChat(null))};
 }
 if(!await granted())throw Error("Grant local Ollama access first");
 if(m.type==="chat.cancel"){stop();if(c.pending)c=await save(finishChat(c,c.pending.id,null,"Request cancelled."));}
 else if(m.type==="chat.clear"){stop();c=await save({...c,messages:[],pending:null,error:null});}
 else if(m.type==="chat.models"){
  if(c.pending)throw Error("Cancel the current request first");
  try{
   const models=await ollama.models(),model=models.includes(c.model)?c.model:null;
   c=await save({...c,models,model,messages:model?c.messages:[],error:models.length?null:"No models found. Install a model in Ollama first."});
  }catch(e){c=await save({...c,error:e.message});}
 }else if(m.type==="chat.select"){
  if(c.pending)throw Error("Cancel the current request first");c=await save(selectModel(c,m.model));
 }else if(m.type==="chat.send"){
  c=await save(beginChat(c,m.text,crypto.randomUUID()));start(c);
 }else throw Error("Unknown chat operation");
 return {chat:await status(c)};
});}
chrome.permissions.onRemoved.addListener(p=>{
 if(!p.origins?.some(o=>o===OLLAMA_ORIGIN))return;
 enqueue(async()=>{stop();await chrome.storage.session.remove(CHAT_KEY);}).catch(()=>{});
});
