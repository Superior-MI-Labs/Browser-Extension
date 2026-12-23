import {el,button} from '../engine/dom.js';
export const lab = {
  id:'lab',title:'Window Lab',icon:'help',description:'Test application lifecycle and keyboard operations',min:[226,150],
  capabilities:[],
  mount(body){
    let count=0;
    const output=el('output',{class:'counter',text:'0','aria-live':'polite'});
    body.append(el('h2',{text:'Window lifecycle test'}),el('p',{text:'This counter stays intact when minimized. Closing the app resets it. No browser access is used.'}),
      el('div',{class:'toolbar'},button('Increment counter',()=>output.textContent=String(++count),{className:'primary',text:'Increment'}),output));
    return ()=>{count=0;};
  }
};
