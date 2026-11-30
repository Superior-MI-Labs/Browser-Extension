// Explicit human handoff. No page inspection or clipboard reading.
export const HANDOFF_ENDPOINT="provider-handoff";
export const HANDOFF_TIMEOUT=300000;
export const CHAT_SERVICES=Object.freeze([
 {id:"chatgpt",name:"ChatGPT",origin:"https://chatgpt.com"},
 {id:"gemini",name:"Gemini",origin:"https://gemini.google.com"},
 {id:"grok",name:"Grok",origin:"https://grok.com"},
 {id:"claude",name:"Claude",origin:"https://claude.ai"}
].map(Object.freeze));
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
