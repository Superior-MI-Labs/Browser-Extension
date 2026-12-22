import {node,button,text} from "../dom.js";
import {SHIELD_KEY} from "../../shield.js";
// Mounts a live view of the existing service. A closed/minimized view releases
// its listeners and input; already accepted worker operations may finish.
export function mountShield(host,{openPage,api=chrome}){
 let dead=false,pending=false,sequence=0,shield=null;
 const status=node("p",{role:"status",className:"shield-status",text:"Checking browser rules…"});
 const controls=node("div",{className:"app-stack"});
 const error=node("p",{role:"alert",className:"error"});
 const enable=button("Enable protection",()=>configure("enabled",!shield?.enabled),{className:"primary",disabled:true});
 const starter=node("input",{type:"checkbox",disabled:true});
 starter.addEventListener("change",()=>configure("starter",starter.checked));
 const domainInput=node("input",{type:"text",placeholder:"example.com",maxlength:253,required:true,"aria-label":"Custom domain"});
 const exceptionInput=node("input",{type:"text",placeholder:"example.com",maxlength:253,required:true,"aria-label":"Site exception"});
 const domainList=node("ul",{className:"domain-list"}),exceptionList=node("ul",{className:"domain-list"});
 const importText=node("textarea",{rows:4,maxlength:65536,placeholder:"One DNS domain per line","aria-label":"Domains to import"});
 const importButton=button("Import domains",()=>configure("importDomains",importText.value,()=>{importText.value="";}));
 const makeForm=(input,action,label)=>{const form=node("form",{className:"inline-form"},input,node("button",{type:"submit",text:label}));form.addEventListener("submit",e=>{e.preventDefault();void configure(action,input.value,()=>{input.value="";});});return form;};
 const domainDetails=node("details",{},node("summary",{text:"Custom blocked domains"}),makeForm(domainInput,"addDomain","Add"),domainList);
 const exceptionDetails=node("details",{},node("summary",{text:"Excluded sites"}),makeForm(exceptionInput,"addException","Add"),exceptionList);
 const importDetails=node("details",{},node("summary",{text:"Import domains"}),importText,importButton,text("Plain DNS domains only, not filter-list syntax.","small"));
 const starterLabel=node("label",{className:"check-row"},starter," Use built-in starter domains");
 const counts=text("","small");
 controls.append(enable,starterLabel,counts,domainDetails,exceptionDetails,importDetails,button("Open classic protection settings ↗",()=>openPage("index.html#shield"),{className:"secondary"}));
 host.append(status,error,controls);
 function controlsEnabled(ok){for(const e of controls.querySelectorAll("button,input,textarea"))if(e.textContent!=="Open classic protection settings ↗")e.disabled=!ok;}
 function list(target,values,action){target.replaceChildren(...values.map(value=>node("li",{},node("span",{text:value}),button("Remove",()=>configure(action,value),{"aria-label":"Remove "+value,disabled:pending}))));if(!values.length)target.append(node("li",{className:"small",text:"None configured"}));}
 function render(){
  if(dead)return;
  if(!shield){status.textContent="Protection status unavailable";controlsEnabled(false);return;}
  const {enabled,active,selected,activeDomains}=shield;
  status.textContent=shield.error?"Protection needs attention":active?"Protection active":enabled?"Enabled · no active blocking rule":"Protection off";
  status.dataset.state=active&&!shield.error?"active":shield.error?"error":"inactive";
  counts.textContent=selected+" configured · "+activeDomains+" in active browser rule";
  starter.checked=shield.starter;enable.textContent=enabled?"Disable protection":"Enable protection";enable.setAttribute("aria-pressed",String(enabled));
  domainDetails.querySelector("summary").textContent="Custom blocked domains ("+shield.domains.length+")";
  exceptionDetails.querySelector("summary").textContent="Excluded sites ("+shield.exceptions.length+")";
  list(domainList,shield.domains,"removeDomain");list(exceptionList,shield.exceptions,"removeException");controlsEnabled(!pending);
 }
 async function request(message){const r=await api.runtime.sendMessage(message);if(!r?.shield||r.error)throw Error(r?.error??"Shield unavailable");return r.shield;}
 async function refresh(message=null){
  if(dead||pending)return;const turn=++sequence;
  try{const next=await request({type:"shield.status"});if(dead||turn!==sequence)return;shield=next;error.textContent=message??next.error??"";}
  catch(e){if(dead||turn!==sequence)return;shield=null;error.textContent=e.message;}
  render();
 }
 async function configure(action,value,after){
  if(dead||pending||!shield)return;pending=true;++sequence;controlsEnabled(false);error.textContent="";let rejection=null;
  try{const next=await request({type:"shield.configure",operation:{action,value}});if(dead)return;shield=next;error.textContent=next.error??"";after?.();}
  catch(e){if(dead)return;rejection=e.message;shield=null;error.textContent=rejection;}
  finally{pending=false;if(!dead){render();void refresh(rejection);}}
 }
 const changed=(changes,area)=>{if(area==="local"&&changes[SHIELD_KEY])void refresh();};
 api.storage.onChanged.addListener(changed);controlsEnabled(false);void refresh();
 return ()=>{dead=true;++sequence;api.storage.onChanged.removeListener(changed);};
}
