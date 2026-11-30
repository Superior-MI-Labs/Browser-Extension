// Explicit, read-only active-page inspection. No arbitrary code or remote tool access.
export const MAX_SELECTION=4000;
function pageURL(value){
 try{const u=new URL(value);return ["http:","https:"].includes(u.protocol)&&!u.username&&!u.password?u:null;}catch{return null;}
}
// Serialized by chrome.scripting into the top frame's isolated world.
// Do not close over imports or accept executable code.
export function readPage(expected,includeSelection){
 if(location.href!==expected||!["http:","https:"].includes(location.protocol))return null;
 let text="",truncated=false;
 if(includeSelection){
  const selection=window.getSelection();
  const editable=node=>{const el=node?.nodeType===1?node:node?.parentElement;return !!el?.closest("input,textarea,select,[contenteditable]");};
  if(selection&&selection.rangeCount&&!selection.isCollapsed&&!editable(selection.anchorNode)&&!editable(selection.focusNode)&&!editable(document.activeElement)){
   // A selection can cross an editable element even if both endpoints are outside it.
   // Reject ranges intersecting any editable subtree; bound scanning and fail closed.
   const edits=document.querySelectorAll("input,textarea,select,[contenteditable]");
   let safe=selection.rangeCount<=8&&edits.length<=5000;
   for(let i=0;safe&&i<selection.rangeCount;i++){
    const range=selection.getRangeAt(i);
    for(const element of edits)if(range.intersectsNode(element)){safe=false;break;}
   }
   if(safe){const value=selection.toString();truncated=value.length>4000;text=value.slice(0,4000);}
  }
 }
 return {title:document.title.slice(0,300),origin:location.origin,selection:text,truncated};
}
export async function inspectActivePage(api,mode){
 if(!["details","selection"].includes(mode))throw Error("Unknown inspection mode");
 const active=async()=>{const [tab]=await api.tabs.query({active:true,lastFocusedWindow:true});return tab;};
 const tab=await active(),url=pageURL(tab?.url);
 if(!Number.isInteger(tab?.id)||tab.incognito||!url)throw Error("Open the toolbar on an ordinary web page to grant temporary access.");
 let results;
 try{results=await api.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:"ISOLATED",func:readPage,args:[url.href,mode==="selection"]});}
 catch{throw Error("Page inspection unavailable. Open the toolbar on the page and try again.");}
 const current=await active();
 if(current?.id!==tab.id||current.url!==tab.url||current.incognito)throw Error("Active page changed; inspect it again.");
 const result=results?.length===1&&results[0].frameId===0?results[0].result:null;
 if(!result||result.origin!==url.origin||typeof result.title!=="string"||typeof result.selection!=="string"||typeof result.truncated!=="boolean")throw Error("Page changed or inspection was unavailable.");
 return {title:result.title.slice(0,300),origin:url.origin,selection:mode==="selection"?result.selection.slice(0,MAX_SELECTION):"",truncated:mode==="selection"&&(result.truncated||result.selection.length>MAX_SELECTION)};
}
