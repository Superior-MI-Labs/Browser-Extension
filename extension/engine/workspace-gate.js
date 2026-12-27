import {el,button} from './dom.js';
import {icon} from './icons.js';
import {WORKSPACE_SELECTION_KEY} from './workspace-router.js';

/** A locked/unknown account workspace must never render a cached account or
 * implicitly fall through to local data. No fake sign-in or secret inputs. */
export function mountWorkspaceGate(mount,api,error,reload=()=>location.reload(),{observeSelection=true}={}){
  const locked=error.code==='workspace-locked',mode=error.workspace?.mode,status=el('p',{role:'status',class:'recovery-status',text:locked&&mode==='signed-out'?'':error.message});
  const retry=button('Retry',reload,{className:'btn',text:'Retry'});
  const local=button('Open local workspace',async()=>{
    local.disabled=true;status.textContent='Closing the account workspace…';
    try{
      const result=await api.runtime.sendMessage({channel:'smi.framework.v2',type:'workspace.useLocal',workspaceEpoch:error.workspace?.epoch});
      if(result?.ok){reload();return;}
      status.textContent=result?.message??'Could not open local workspace.';
    }catch{status.textContent='Workspace service unavailable.';}
    local.disabled=false;
  },{className:'btn primary',text:'Open local workspace'});
  mount.replaceChildren(el('section',{class:'boot-error recovery-screen','aria-label':'Workspace locked'},
    el('header',{class:'recovery-brand'},icon('harbor'),el('h2',{text:!locked?'Workspace unavailable':mode==='signed-out'?'Sign in to Superior MI':mode==='locked'?'Desktop locked':'Account workspace locked'})),
    el('p',{text:!locked?'No workspace has been substituted or cleared.':mode==='signed-out'?'You are signed out. Sign in or choose local guest access.':mode==='locked'?'Unlock with a fresh account check. Your desktop stays hidden until then.':'This account workspace is not verified in this session. Its data remains separate from your local workspace.'}),
    status,el('div',{class:'toolbar wrap'},retry,locked&&['account','locked','signed-out'].includes(error.workspace?.mode)?local:null)));
  const sync=(changes,area)=>{if(area==='local'&&Object.hasOwn(changes,WORKSPACE_SELECTION_KEY))reload();};
  if(observeSelection)api.storage.onChanged.addListener(sync);
  window.addEventListener('pagehide',()=>{if(observeSelection)api.storage.onChanged.removeListener(sync)},{once:true});
}
