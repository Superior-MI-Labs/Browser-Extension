// Explicit human handoff. No page inspection or clipboard reading.
export const HANDOFF_ENDPOINT="provider-handoff";
export const HANDOFF_TIMEOUT=300000;
export const CHAT_SERVICES=Object.freeze([
 {id:"chatgpt",name:"ChatGPT",origin:"https://chatgpt.com"},
 {id:"gemini",name:"Gemini",origin:"https://gemini.google.com"},
 {id:"grok",name:"Grok",origin:"https://grok.com"},
 {id:"claude",name:"Claude",origin:"https://claude.ai"}
].map(Object.freeze));
// Toolbar-initiated discovery uses the active tab's origin only. No URL,
// title, conversation identifier, credential, or other page data is retained.
export function chatServiceForTab(tab){
 if(!tab||tab.incognito||typeof tab.url!=="string")return null;
 try{
  const url=new URL(tab.url);
  if(url.protocol!=="https:"||url.username||url.password)return null;
  return CHAT_SERVICES.find(service=>service.origin===url.origin)??null;
 }catch{return null;}
}
export function chatSetupPath(id){
 if(!CHAT_SERVICES.some(service=>service.id===id))throw Error("Select a supported chat service");
 return "index.html?provider="+id+"#chat";
}
export function chatSetupProvider(search){
 const params=new URLSearchParams(search);
 if([...params.keys()].length!==1)return null;
 return CHAT_SERVICES.find(service=>service.id===params.get("provider"))??null;
}
export function selectChatService(id,link=""){
 const service=CHAT_SERVICES.find(s=>s.id===id);
 if(!service)throw Error("Select a supported chat service");
 if(typeof link!=="string"||link.length>1500)throw Error("Invalid chat link");
 if(!link.trim())return {id:service.id,name:service.name,url:service.origin+"/"};
 let url;try{url=new URL(link.trim());}catch{throw Error("Enter a valid HTTPS chat link");}
 if(url.origin!==service.origin||url.username||url.password||url.search||url.hash)throw Error("Use a link on the selected service, without query parameters or fragments");
 return {id:service.id,name:service.name,url:url.href};
}
export function reviewedReply(value){
 if(typeof value!=="string"||!value.trim()||value.length>8000)throw Error("Enter a reviewed reply of 1–8000 characters");
 return value;
}


// Local status only: a detected provider is not a connected chat or plugin.
// The existing handoff registry exposes metadata; never inspect a chat's contents.
export function contextualHandoffStatus(service,lab){
 if(!CHAT_SERVICES.some(s=>s.id===service?.id))return null;
 if(!lab||!Array.isArray(lab.endpoints))return "Local handoff status unavailable. Manual draft copy still works.";
 if(lab.enabled!==true)return "Local relay off. Manual draft copy still works.";
 const endpoint=lab.endpoints.find(e=>e.id===HANDOFF_ENDPOINT&&e.mode==="handoff"&&e.status==="connected");
 if(!endpoint)return "No reviewed local handoff active. No connection is needed to copy a draft.";
 const other=CHAT_SERVICES.find(s=>endpoint.name===s.name+" · handoff");
 return other?.id===service.id?"Reviewed local handoff active for "+service.name+". This does not connect to the chat website.":other?"Reviewed local handoff active for "+other.name+". Keep it or disconnect it in the workspace.":"Reviewed local handoff active. Manage it in the workspace.";
}
export const HOSTED_DIAGNOSTIC_REQUEST="Please run the Superior MI Hosted diagnostic if that integration is available in this conversation. Report only the integration status and whether the browser bridge is connected. Do not request credentials, device access, or personal data.";
