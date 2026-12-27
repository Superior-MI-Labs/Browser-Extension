import {registry} from './catalog.js';
import {createStore} from './engine/store.js';
import {mountDesktop} from './engine/shell.js';
import {mountRecovery} from './engine/recovery-view.js';
import {desktopAvailable} from './engine/session.js';
import {DURABLE_KEY,VOLATILE_KEY} from './account/record-keys.js';
import {mountEntry,mountAccountMenu,request} from './account/entry-view.js';
const mount=document.getElementById('mount');
const surface=document.documentElement.dataset.mode;
let navigating=false,disposeView=()=>{},disposeShell=()=>{},unsubscribe=()=>{};
function reload(){
 if(navigating)return;navigating=true;
 unsubscribe();disposeView();disposeShell();mount.replaceChildren();location.reload();
}
mountEntry(mount,{surface,starting:true});
try{
 const store=await createStore(chrome,registry,localStorage,{onInvalidated:reload,accountInvalidationKeys:{local:[DURABLE_KEY],session:[VOLATILE_KEY]}});
 const r=await request('status').catch(()=>null);
 if(!navigating){
  const ready=desktopAvailable(store.get().session);
  if(!ready||r?.busy||store.workspaceMode()==='account'&&r?.status!=='signed-in'){
   const epoch=store.workspaceEpoch();
   store.dispose();
   disposeView=mountEntry(mount,{surface,epoch,desktopReady:ready,onReady:reload});
  }else{
   mount.replaceChildren();
   disposeShell=mountDesktop(mount,registry,store,surface,{managedEntry:true});
   unsubscribe=store.subscribe(state=>{if(!desktopAvailable(state.session))reload();});
   disposeView=mountAccountMenu(mount.querySelector('.brandbar'),{surface,store,onTransition:reload});
  }
 }else store.dispose();
}catch(error){
 if(!navigating){
  const repairable=error.workspace?.mode==='local'&&['storage-damaged','storage-unsupported'].includes(error.code);
  disposeView=mountEntry(mount,{surface,epoch:error.workspace?.epoch??null,bootError:error.code,onReady:reload,
   onRepair:repairable?()=>{disposeView();void mountRecovery(mount,chrome);}:null});
 }
}
window.addEventListener('pagehide',()=>{unsubscribe();disposeView();disposeShell();},{once:true});
