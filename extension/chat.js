// Provider contract: fixed endpoints, bounded text, no tools or arbitrary network destinations.
export const CHAT_KEY="smi.chat.session.v1";
export const OLLAMA_ORIGIN="http://127.0.0.1/*";
export const OLLAMA_BASE="http://127.0.0.1:11434";
export const MAX_INPUT=4000,MAX_OUTPUT=8000,MAX_TURNS=6;
export const IDLE_MS=25000,TOTAL_MS=120000,MAX_BYTES=524288;
const modelId=v=>typeof v==="string"&&v.length>0&&v.length<=200&&/^[a-zA-Z0-9][a-zA-Z0-9._:/-]*$/.test(v);
export function discoverModels(data){
 if(!Array.isArray(data?.models))throw Error("Invalid Ollama model list");
 return [...new Set(data.models.slice(0,200).map(m=>m?.name??m?.model).filter(modelId))].sort();
}
export function normalizeChat(raw){
 const models=Array.isArray(raw?.models)?[...new Set(raw.models.slice(0,200).filter(modelId))]:[];
 const model=models.includes(raw?.model)?raw.model:null;
 const messages=[];
 if(model&&Array.isArray(raw?.messages))for(let i=0;i+1<raw.messages.length&&i<MAX_TURNS*2;i+=2){
  const u=raw.messages[i],a=raw.messages[i+1];
  if(u?.role==="user"&&a?.role==="assistant"&&typeof u.content==="string"&&typeof a.content==="string")messages.push({role:"user",content:u.content.slice(0,MAX_INPUT)},{role:"assistant",content:a.content.slice(0,MAX_OUTPUT)});
 }
 const pending=model&&typeof raw?.pending?.id==="string"&&typeof raw.pending.text==="string"?{id:raw.pending.id.slice(0,80),text:raw.pending.text.slice(0,MAX_INPUT),partial:typeof raw.pending.partial==="string"?raw.pending.partial.slice(0,MAX_OUTPUT):""}:null;
 return {provider:"ollama",models,model,messages,pending,error:typeof raw?.error==="string"?raw.error.slice(0,300):null};
}
export function selectModel(raw,model){
 const c=normalizeChat(raw);if(!c.models.includes(model))throw Error("Select a discovered model");
 return model===c.model?c:{...c,model,messages:[],pending:null,error:null};
}
export function beginChat(raw,text,id){
 const c=normalizeChat(raw);if(!c.model||c.pending)throw Error("Select a model and wait for the current response");
 if(typeof text!=="string"||!text.trim()||text.length>MAX_INPUT)throw Error("Enter a message of 1–4000 characters");
 return {...c,pending:{id,text:text.trim(),partial:""},error:null};
}
export function progressChat(raw,id,partial){
 const c=normalizeChat(raw);
 if(c.pending?.id!==id||typeof partial!=="string")return c;
 if(!partial.startsWith(c.pending.partial))return c;
 return {...c,pending:{...c.pending,partial:partial.slice(0,MAX_OUTPUT)}};
}
export function finishChat(raw,id,output,error=null){
 const c=normalizeChat(raw);if(c.pending?.id!==id)return c;
 if(error)return {...c,pending:null,error:String(error).slice(0,300)};
 if(typeof output!=="string"||!output.trim())return {...c,pending:null,error:"The model returned no text."};
 return {...c,messages:[...c.messages,{role:"user",content:c.pending.text},{role:"assistant",content:output.slice(0,MAX_OUTPUT)}].slice(-MAX_TURNS*2),pending:null,error:null};
}
async function request(path,options,fetcher,signal){
 let r;
 try{r=await fetcher(OLLAMA_BASE+path,{...options,signal,credentials:"omit",redirect:"error",cache:"no-store"});}
 catch(e){if(signal?.aborted)throw Error("Request cancelled or timed out");throw Error("Cannot reach Ollama at 127.0.0.1:11434. Check that it is running and allows this extension origin.");}
 if(!r.ok)throw Error("Ollama returned HTTP "+r.status+". Check the model and server origin settings.");
 return r;
}
async function requestJSON(path,options,fetcher,signal){
 const r=await request(path,options,fetcher,signal);
 const reader=r.body?.getReader();
 if(!reader)throw Error("Empty provider response");
 const decoder=new TextDecoder();let size=0,text="";
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>262144){await reader.cancel();throw Error("Provider response exceeds the size limit");}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}
 finally{reader.releaseLock();}
 try{return JSON.parse(text);}catch{throw Error("Invalid JSON response from Ollama");}
}
// NDJSON is decoded incrementally: network chunks need not coincide with records
// or UTF-8 character boundaries. Only assistant content is exposed.
export async function readChatStream(response,{onProgress=async()=>{},onActivity=()=>{}}={}){
 const reader=response.body?.getReader();if(!reader)throw Error("Empty provider response");
 const decoder=new TextDecoder("utf-8",{fatal:true});let buffer="",output="",bytes=0,done=false;
 async function record(line){
  if(!line.trim())return;
  let data;try{data=JSON.parse(line);}catch{throw Error("Invalid Ollama stream record");}
  if(!data||typeof data!=="object"||data.error)throw Error("Ollama reported a generation error");
  if(typeof data.done!=="boolean"||data.message?.role!=="assistant"||typeof data.message.content!=="string")throw Error("Invalid Ollama stream record");
  if(done)throw Error("Unexpected data after stream completion");
  output+=data.message.content;
  if(output.length>MAX_OUTPUT)throw Error("Model response exceeded the display limit");
  done=data.done;
  await onProgress(output);
 }
 try{
  while(!done){
   const next=await reader.read();if(next.done){buffer+=decoder.decode();if(buffer.trim())await record(buffer);break;}
   bytes+=next.value.byteLength;if(bytes>MAX_BYTES)throw Error("Provider response exceeds the size limit");
   onActivity();buffer+=decoder.decode(next.value,{stream:true});
   let pos;while((pos=buffer.indexOf("\n"))!==-1){const line=buffer.slice(0,pos);buffer=buffer.slice(pos+1);await record(line);}
  }
  if(!done)throw Error("Ollama stream ended before completion");
  if(!output.trim())throw Error("The model returned no text");
  return output;
 }finally{try{await reader.cancel();}catch{}reader.releaseLock();}
}
export const ollama=Object.freeze({
 id:"ollama",
 async models(fetcher=globalThis.fetch,signal=AbortSignal.timeout(6000)){return discoverModels(await requestJSON("/api/tags",{method:"GET"},fetcher,signal));},
 async generate(model,messages,fetcher=globalThis.fetch,signal=AbortSignal.timeout(TOTAL_MS),events={}){
  if(!modelId(model)||!Array.isArray(messages)||messages.length>MAX_TURNS*2+1||messages.some(m=>!["user","assistant"].includes(m.role)||typeof m.content!=="string"||m.content.length>(m.role==="user"?MAX_INPUT:MAX_OUTPUT)))throw Error("Invalid conversation");
  const response=await request("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model,messages:messages.map(({role,content})=>({role,content})),stream:true,options:{num_predict:768}})},fetcher,signal);
  events.onActivity?.();
  return readChatStream(response,events);
 }
});
