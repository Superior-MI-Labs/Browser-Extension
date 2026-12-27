import {registry} from './catalog.js';
import {createStore} from './engine/store.js';
import {mountDesktop} from './engine/shell.js';
import {mountRecovery} from './engine/recovery-view.js';
const mount=document.getElementById('mount');
try{
  const store=await createStore(chrome,registry,localStorage,{onInvalidated:()=>{mount.replaceChildren();location.reload();}});
  const dispose=mountDesktop(mount,registry,store,document.documentElement.dataset.mode);
  window.addEventListener('pagehide',e=>{if(!e.persisted)dispose();},{once:true});
}catch{
  await mountRecovery(mount,chrome);
}
