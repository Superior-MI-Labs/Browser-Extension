import {registry} from './catalog.js';
import {createStore} from './engine/store.js';
import {mountDesktop} from './engine/shell.js';
import {el,button} from './engine/dom.js';
const mount=document.getElementById('mount');
try{
  const store=await createStore(chrome,registry,localStorage);
  const dispose=mountDesktop(mount,registry,store,document.documentElement.dataset.mode);
  window.addEventListener('pagehide',e=>{if(!e.persisted)dispose();},{once:true});
}catch{
  mount.append(el('section',{class:'boot-error'},el('h2',{text:'Desktop unavailable'}),el('p',{text:'The local framework could not initialize. Your existing data was not cleared.'}),button('Retry',()=>location.reload(),{className:'btn'})));
}
