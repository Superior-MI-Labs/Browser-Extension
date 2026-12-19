// Intentional local inputs only. No device discovery, remote transport, persistent
// recording or upload. The caller renders an explicit review surface.
export const MAX_REVIEW_TEXT=4000,MAX_TEXT_BYTES=16000,MAX_PNG_BYTES=4*1024*1024;
const control=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
export function appendReviewedText(draft,review){
 if(typeof draft!=="string"||typeof review!=="string"||!review.trim()||control.test(review))return null;
 const next=[draft,review.trim()].filter(Boolean).join("\n\n");
 return next.length<=MAX_REVIEW_TEXT?next:null;
}
export async function readReviewedText(file){
 if(!file||typeof file.name!=="string"||!/\.(txt|md)$/i.test(file.name)||!["","text/plain","text/markdown","text/x-markdown"].includes(file.type)||
    !Number.isInteger(file.size)||file.size<1||file.size>MAX_TEXT_BYTES)throw Error("Choose a small UTF-8 .txt or .md file.");
 let text;try{text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());}catch{throw Error("This file is not valid UTF-8 text.");}
 if(!text.trim()||text.length>MAX_REVIEW_TEXT||control.test(text))throw Error("Text is empty, invalid, or exceeds 4000 characters.");
 return text;
}
export async function checkReviewedPng(file){
 if(!file||typeof file.name!=="string"||!/\.png$/i.test(file.name)||!["","image/png"].includes(file.type)||
    !Number.isInteger(file.size)||file.size<33||file.size>MAX_PNG_BYTES)throw Error("Choose a PNG image no larger than 4 MiB.");
 const bytes=new Uint8Array(await file.slice(0,24).arrayBuffer());
 if(bytes.length!==24||![137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82].every((b,i)=>bytes[i]===b))throw Error("This file is not a valid PNG image.");
 const header=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),width=header.getUint32(16),height=header.getUint32(20);
 if(width<1||height<1||width>4096||height>4096)throw Error("PNG dimensions must be 1–4096 pixels per side.");
 return Object.freeze({width,height});
}
export function reviewedPageContext(page){
 if(!page||typeof page.title!=="string"||typeof page.origin!=="string"||typeof page.selection!=="string"||typeof page.truncated!=="boolean")return null;
 let origin;try{const u=new URL(page.origin);if(!["http:","https:"].includes(u.protocol)||u.origin!==page.origin||u.username||u.password)return null;origin=u.origin;}catch{return null;}
 if(page.title.length>300||page.selection.length>MAX_REVIEW_TEXT)return null;
 return ["Page title: "+(page.title||"(Untitled)"),"Site origin: "+origin,...(page.selection?["Reviewed selected text"+(page.truncated?" (truncated)":"")+":\n"+page.selection]:[])].join("\n");
}

// One user-triggered phrase at a time. Require the browser's local-only API and
// an already available language pack. Unsupported browsers have no cloud fallback.
export function createDeviceDictation({Recognition,language,canListen,onStatus,onTranscript,setTimer=setTimeout,clearTimer=clearTimeout}){
 let state="unchecked",active=null,epoch=0;
 const emit=(phase,message)=>{state=phase;onStatus(phase,message);};
 const supported=()=>typeof Recognition==="function"&&typeof Recognition.available==="function"&&!!Recognition.prototype&&"processLocally" in Recognition.prototype;
 const ready=()=>emit("ready","On-device dictation ready. Press Start to speak one phrase.");
 function finish(job,phase,message,abort=false){
  if(active!==job)return false;
  active=null;if(job.timer!==null)clearTimer(job.timer);
  if(abort)try{job.recognizer.abort();}catch{}
  emit(phase,message);return true;
 }
 function discard(){
  epoch++;const job=active;
  if(job){finish(job,"unchecked","Dictation discarded. Check availability to start again.",true);return;}
  emit("unchecked","Check on-device speech availability. Device dictation is also available through your operating system.");
 }
 async function check(){
  if(active)return;
  const seq=++epoch;
  if(!supported()){emit("unavailable","On-device recognition is not supported here. Use device dictation or type.");return;}
  emit("checking","Checking installed on-device speech support…");
  let result;try{result=await Recognition.available({langs:[language],processLocally:true});}catch{}
  if(seq!==epoch)return;
  if(result==="available")ready();
  else emit("unavailable","No ready local recognition pack for "+language+". Use device dictation or type.");
 }
 function stop(){
  const job=active;if(!job||state==="stopping")return;
  if(job.timer!==null)clearTimer(job.timer);
  emit("stopping","Stopping dictation…");
  job.timer=setTimer(()=>finish(job,"unchecked","Dictation timed out and was discarded.",true),2000);
  try{job.recognizer.stop();}catch{finish(job,"unchecked","Dictation could not finish and was discarded.",true);}
 }
 function start(){
  if(state!=="ready"||active||!canListen())return;
  let r;try{
   r=new Recognition();if(!("processLocally" in r))throw Error();
   r.processLocally=true;if(r.processLocally!==true)throw Error();
   r.lang=language;r.continuous=false;r.interimResults=false;r.maxAlternatives=1;
  }catch{emit("unavailable","Local recognition could not be initialized. Use device dictation or type.");return;}
  const job={recognizer:r,timer:null,text:""};active=job;
  r.onstart=()=>{if(active!==job)return;if(!canListen()){discard();return;}emit("listening","Listening locally — press Stop when finished.");};
  r.onresult=event=>{
   if(active!==job)return;if(!canListen()){discard();return;}
   let transcript="";const results=event.results;
   if(!results||results.length>32){finish(job,"unchecked","Dictation exceeded the local review limit and was discarded.",true);return;}
   for(let i=0;i<results.length;i++)if(results[i]?.isFinal&&typeof results[i][0]?.transcript==="string")transcript+=(transcript?" ":"")+results[i][0].transcript.trim();
   if(transcript.length>MAX_REVIEW_TEXT||control.test(transcript)){finish(job,"unchecked","Dictation exceeded the local review limit and was discarded.",true);return;}
   job.text=transcript;
  };
  r.onerror=()=>finish(job,"unchecked","On-device dictation unavailable or permission declined. Nothing was sent.",true);
  r.onend=()=>{
   if(active!==job)return;
   const text=canListen()?job.text:"";
   if(finish(job,"ready",text?"Dictation finished. Review the transcript before inserting.":"No transcript captured. Press Start to try again.")&&text)onTranscript(text);
  };
  emit("starting","Starting on-device dictation…");
  job.timer=setTimer(stop,20000);
  try{r.start();}catch{finish(job,"unchecked","On-device dictation could not start. Nothing was sent.",true);}
 }
 return Object.freeze({check,start,stop,discard});
}
