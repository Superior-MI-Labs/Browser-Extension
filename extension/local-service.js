// Internal one-shot native messaging diagnostic. Never route external requests here.
export const NATIVE_HOST="com.superior_mi.local_bridge";
const OPERATIONS=["diagnostic","echo","projects.list","projects.read","projects.inspect","projects.search","system.summary","projects.entries"];
export const LOCAL_MESSAGE_TYPES=["local.status",...OPERATIONS.map(op=>"local."+op)];
const permission={permissions:["nativeMessaging"]},MAX_BYTES=1000;
const fields=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const projectId=x=>typeof x==="string"&&/^[a-z0-9][a-z0-9-]{0,39}$/.test(x);
const relative=x=>typeof x==="string"&&new TextEncoder().encode(x).byteLength<=180&&x.split("/").every(p=>p&&!p.startsWith(".")&&!/[\\\x00-\x1f\x7f]/.test(p))&&!/[\uD800-\uDFFF]/u.test(x);
const boundedInt=(x,max,min=0)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const query=x=>typeof x==="string"&&new TextEncoder().encode(x).byteLength>=1&&new TextEncoder().encode(x).byteLength<=128&&!/[\x00-\x1f\x7f]/u.test(x)&&!/[\uD800-\uDFFF]/u.test(x);
const directory=x=>x===""||relative(x);
const token=x=>typeof x==="string"&&/^[a-zA-Z0-9_ -]{1,48}$/.test(x);
export function nativeRequest(operation,text,id=crypto.randomUUID()){
 if(["diagnostic","projects.list","system.summary"].includes(operation))return {version:1,id,operation};
 if(["projects.read","projects.inspect"].includes(operation)&&projectId(text?.project)&&relative(text?.file))return {version:1,id,operation,project:text.project,file:text.file};
 if(operation==="projects.entries"&&projectId(text?.project)&&directory(text?.directory))return {version:1,id,operation,project:text.project,directory:text.directory};
 if(operation==="projects.search"&&projectId(text?.project)&&query(text?.query))return {version:1,id,operation,project:text.project,query:text.query};
 if(operation==="echo"&&typeof text==="string"&&new TextEncoder().encode(text).byteLength<=MAX_BYTES&&!/[\uD800-\uDFFF]/u.test(text))return {version:1,id,operation,text};
 throw Error("Unsupported native operation or invalid input");
}
export function nativeResult(request,result){
 if(!fields(result,["version","id","output"])||result.version!==1||result.id!==request.id)throw Error("Invalid native response");
 const out=result.output;
 if(request.operation==="diagnostic"&&fields(out,["host","protocol","capabilities"])&&out.host===NATIVE_HOST&&out.protocol===1&&Array.isArray(out.capabilities)&&["diagnostic,echo","diagnostic,echo,projects.list,projects.read",OPERATIONS.join(",")].includes(out.capabilities.join(","))&&out.capabilities.every(c=>typeof c==="string"))return {host:NATIVE_HOST,protocol:1,capabilities:[...out.capabilities]};
 if(request.operation==="echo"&&fields(out,["text"])&&out.text===request.text)return {text:out.text};
 if(request.operation==="projects.list"&&fields(out,["projects"])&&Array.isArray(out.projects)&&out.projects.length<=8&&out.projects.every(p=>fields(p,["id","files"])&&projectId(p.id)&&Array.isArray(p.files)&&p.files.length>=1&&p.files.length<=12&&p.files.every(relative)&&new Set(p.files).size===p.files.length)&&new Set(out.projects.map(p=>p.id)).size===out.projects.length)return {projects:out.projects.map(p=>({id:p.id,files:[...p.files]}))};
 if(request.operation==="projects.read"&&fields(out,["project","file","text"])&&out.project===request.project&&out.file===request.file&&typeof out.text==="string"&&new TextEncoder().encode(out.text).byteLength<=4096&&!out.text.includes("\u0000")&&!/[\uD800-\uDFFF]/u.test(out.text))return {project:out.project,file:out.file,text:out.text};
 if(request.operation==="projects.inspect"&&fields(out,["project","file","bytes","lines"])&&out.project===request.project&&out.file===request.file&&boundedInt(out.bytes,4096)&&boundedInt(out.lines,out.bytes))return {project:out.project,file:out.file,bytes:out.bytes,lines:out.lines};
 if(request.operation==="projects.search"&&fields(out,["project","matches","unavailable"])&&out.project===request.project&&Array.isArray(out.matches)&&Array.isArray(out.unavailable)&&out.matches.length+out.unavailable.length<=12&&out.unavailable.every(relative)&&out.matches.every(m=>fields(m,["file","lines","truncated"])&&relative(m.file)&&Array.isArray(m.lines)&&m.lines.length>=1&&m.lines.length<=20&&m.lines.every((n,i)=>boundedInt(n,4096,1)&&(i===0||n>m.lines[i-1]))&&typeof m.truncated==="boolean")&&new Set([...out.matches.map(m=>m.file),...out.unavailable]).size===out.matches.length+out.unavailable.length)return {project:out.project,matches:out.matches.map(m=>({file:m.file,lines:[...m.lines],truncated:m.truncated})),unavailable:[...out.unavailable]};
 if(request.operation==="projects.entries"&&fields(out,["project","directory","entries","truncated"])&&out.project===request.project&&out.directory===request.directory&&typeof out.truncated==="boolean"&&Array.isArray(out.entries)&&out.entries.length<=48&&out.entries.every(e=>fields(e,["name","kind"])&&relative(e.name)&&!e.name.includes("/")&&relative(out.directory?out.directory+"/"+e.name:e.name)&&["directory","file"].includes(e.kind))&&new Set(out.entries.map(e=>e.name)).size===out.entries.length)return {project:out.project,directory:out.directory,entries:out.entries.map(e=>({name:e.name,kind:e.kind})),truncated:out.truncated};
 if(request.operation==="system.summary"&&fields(out,["os","architecture","logicalCpus"])&&token(out.os)&&token(out.architecture)&&boundedInt(out.logicalCpus,65536,1))return {os:out.os,architecture:out.architecture,logicalCpus:out.logicalCpus};
 throw Error("Invalid native response");
}
export function createLocalService(api,timeoutMs=5000){
 let active=null;
 const granted=()=>api.permissions.contains(permission);
 api.permissions.onRemoved.addListener(p=>{if(p.permissions?.includes("nativeMessaging"))active?.finish(Error("Native permission revoked"));});
 async function handle(message){
  if(message.type==="local.status")return {granted:await granted()};
  if(!LOCAL_MESSAGE_TYPES.includes(message.type))throw Error("Unsupported native operation");
  const request=nativeRequest(message.type.slice(6),message.type.startsWith("local.projects.")?{project:message.project,file:message.file,query:message.query,directory:message.directory}:message.text);
  if(!await granted())throw Error("Grant optional native messaging permission first");
  if(active)throw Error("Local diagnostic already running");
  const output=await new Promise((resolve,reject)=>{
   let port,timer,settled=false;
   const finish=(error,value)=>{
    if(settled)return;settled=true;clearTimeout(timer);active=null;
    try{port?.disconnect();}catch{}
    if(error)reject(error);else resolve(value);
   };
   active={finish};
   try{
    port=api.runtime.connectNative(NATIVE_HOST);
    port.onMessage.addListener(result=>{try{finish(null,nativeResult(request,result));}catch(e){finish(e);}});
    port.onDisconnect.addListener(()=>{void api.runtime.lastError;finish(Error("Native host unavailable. Check registration and browser support."));});
    timer=setTimeout(()=>finish(Error("Native diagnostic timed out")),timeoutMs);
    port.postMessage(request);
   }catch{finish(Error("Native host unavailable. Check registration and browser support."));}
  });
  if(!await granted())throw Error("Native permission revoked");
  return {granted:true,output};
 }
 return {handle};
}
