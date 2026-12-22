// All data is rendered as text, never interpolated into HTML.
export function node(tag,props={},...children){
 const e=document.createElement(tag);
 for(const [k,v] of Object.entries(props)){
  if(k==="className")e.className=v;
  else if(k==="text")e.textContent=v;
  else if(k==="on")for(const [event,fn] of Object.entries(v))e.addEventListener(event,fn);
  else if(["disabled","checked","hidden"].includes(k))e[k]=Boolean(v);
  else if(v!==undefined&&v!==null)e.setAttribute(k,String(v));
 }
 for(const child of children.flat())if(child!==null&&child!==undefined)e.append(child);
 return e;
}
export const button=(label,fn,props={})=>node("button",{type:"button",text:label,...props,on:{click:fn}});
export const text=(value,cls)=>node("p",{text:value,className:cls??""});
