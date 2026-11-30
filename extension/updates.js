import {compareVersions,validateRelease,RELEASE_URL,SITE_URL} from "./core.js";
export const UPDATE_KEY="smi.updates.v1", UPDATE_ORIGIN="https://superior-mi-labs.github.io/*", UPDATE_ALARM="smi.release-check", UPDATE_INTERVAL=360;
export const PACKAGE_URL=new URL("superior-mi-extension.zip",SITE_URL).href;
export function normalizeUpdate(raw){
 let release=null;
 try{const r=validateRelease(raw?.release);release={schema:r.schema,version:r.version,package:r.package,sha256:r.sha256};}catch{}
 return {automatic:raw?.automatic!==false,release,lastSuccess:Number.isFinite(raw?.lastSuccess)&&raw.lastSuccess>0?raw.lastSuccess:null,error:typeof raw?.error==="string"?raw.error.slice(0,200):null};
}
export function updateStatus(raw,installedVersion,granted){
 const s=normalizeUpdate(raw);
 return {...s,installedVersion,granted:!!granted,available:!!granted&&!!s.release&&compareVersions(s.release.version,installedVersion)>0};
}
export async function fetchRelease(url=RELEASE_URL,fetcher=globalThis.fetch){
 const r=await fetcher(url,{credentials:"omit",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error("Release metadata unavailable (HTTP "+r.status+")");
 const data=await r.text();if(data.length>8192)throw Error("Release metadata exceeds size limit");
 const release=validateRelease(JSON.parse(data));return {schema:release.schema,version:release.version,package:release.package,sha256:release.sha256};
}
export function successfulCheck(raw,release,now=Date.now()){return normalizeUpdate({...raw,release,lastSuccess:now,error:null});}
export function failedCheck(raw,error){return normalizeUpdate({...raw,error:String(error?.message??error).slice(0,200)});}
