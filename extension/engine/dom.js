import {icon} from './icons.js';
export function el(tag,attrs={},...children){
  const n=document.createElement(tag);
  for(const [k,v] of Object.entries(attrs)){
    if(v===undefined||v===null)continue;
    if(k==='class')n.className=v;
    else if(k==='text')n.textContent=v;
    else if(k==='hidden')n.hidden=!!v;
    else n.setAttribute(k,String(v));
  }
  n.append(...children.filter(c=>c!==null&&c!==undefined));
  return n;
}
export function button(label,action,{glyph,className='',text=label,title=label}={}){
  const b=el('button',{type:'button',class:className,'aria-label':label,title},glyph?icon(glyph):null,text?el('span',{text}):null);
  if(action)b.addEventListener('click',action);
  return b;
}
