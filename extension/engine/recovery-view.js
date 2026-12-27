import {el,button} from './dom.js';
import {icon} from './icons.js';
import {MAX_BACKUP_CHARS} from './backup.js';

/** Startup-only recovery surface. The raw damaged record is never read by the
 * view. All preservation and replacement is performed by the worker. */
export async function mountRecovery(mount,api,reload=()=>location.reload()){
  const status=el('p',{role:'status',class:'recovery-status',text:'Checking storage…'});
  const controls=el('div',{hidden:true,'class':'recovery-controls'});
  const review=el('section',{class:'backup-summary',hidden:true,'aria-label':'Recovery review'});
  let prepared=null,text=null,busy=false,selection=0,workspaceEpoch;
  const mode=el('select',{class:'field','aria-label':'Recovery source'},
    el('option',{value:'defaults',text:'Fresh desktop (defaults)'}),el('option',{value:'backup',text:'Restore compatible backup'}));
  const file=el('input',{type:'file',accept:'.json,application/json','aria-label':'Recovery backup file',hidden:true});
  const request=async message=>{
    try{const result=await api.runtime.sendMessage({channel:'smi.framework.v2',...message,workspaceEpoch});
      if(message.type==='recovery.inspect'&&result?.workspace)workspaceEpoch=result.workspace.epoch;
      return result;}
    catch{return {ok:false,message:'Storage service unavailable. Retry when it is available.'};}
  };
  function clear(){prepared=null;review.hidden=true;review.replaceChildren();confirm.disabled=true;}
  function sync(){file.hidden=mode.value!=='backup';file.disabled=busy;mode.disabled=busy;preview.disabled=busy||(mode.value==='backup'&&!text);}
  const confirm=button('Confirm storage recovery',async()=>{
    if(!prepared||busy)return;
    const {digest,mode:chosen,backup}=prepared;busy=true;clear();sync();status.textContent='Preserving the original record and recovering…';
    const result=await request({type:'recovery.commit',mode:chosen,backup,expectedDigest:digest,confirm:true});
    if(result?.ok&&result.recovered){status.textContent='Local configuration recovered. Opening welcome…';reload();return;}
    busy=false;sync();status.textContent=result?.message??'Recovery did not finish. Review again.';
  },{className:'btn primary',text:'Confirm recovery'});
  confirm.disabled=true;
  const preview=button('Review storage recovery',async()=>{
    if(busy||preview.disabled)return;
    const chosen=mode.value,backup=chosen==='backup'?text:undefined;
    busy=true;clear();sync();status.textContent='Validating recovery…';
    const result=await request({type:'recovery.preview',mode:chosen,backup});
    busy=false;sync();
    if(!result?.ok||!result.preview){status.textContent=result?.message??'Recovery review unavailable.';return;}
    prepared={digest:result.preview.digest,mode:chosen,backup};
    const s=result.preview.summary;
    review.replaceChildren(el('strong',{text:'Review replacement configuration'}),
      el('p',{text:s.applications+' installed applications · '+s.desktops+' virtual desktops · '+s.layouts+' saved layouts · '+s.themes+' saved themes'}),
      el('p',{text:'The damaged record will be preserved in a separate local storage slot first. Application data and prior notices will not be recovered into the new desktop. Local welcome will be shown; the installation identity is unchanged.'}),confirm);
    review.hidden=false;confirm.disabled=false;status.textContent='Review complete. Confirm only if you want to replace the unreadable desktop configuration.';
  },{className:'btn',text:'Review recovery'});
  mode.addEventListener('change',()=>{selection++;clear();if(!file.hidden)file.value='';text=null;sync();});
  file.addEventListener('change',async()=>{
    const current=++selection;clear();text=null;sync();const selected=file.files?.[0];if(!selected)return;
    if(selected.size>MAX_BACKUP_CHARS){status.textContent='Backup file is too large.';return;}
    try{const value=await selected.text();if(current!==selection)return;text=value;sync();status.textContent=text?'Backup selected. Review before recovering.':'Backup file is empty.';}
    catch{if(current===selection)status.textContent='Could not read backup file.';}
  });
  controls.append(el('p',{text:'Choose a fresh desktop or restore a compatible configuration backup. The damaged record is preserved locally; no application data is recovered into the new desktop.'}),
    el('label',{},'Recovery source',mode),file,el('div',{class:'toolbar wrap'},preview),review);
  mount.replaceChildren(el('section',{class:'boot-error recovery-screen','aria-label':'Desktop recovery'},
    el('header',{class:'recovery-brand'},icon('harbor'),el('h2',{text:'Desktop unavailable'})),
    el('p',{text:'The local framework could not initialize. Your existing data has not been cleared.'}),
    status,controls,button('Retry',reload,{className:'btn',text:'Retry'})));
  const result=await request({type:'recovery.inspect'});
  if(!result?.ok){status.textContent=result?.message??'Storage inspection unavailable.';return;}
  const r=result.recovery;
  if(r.canRecover){controls.hidden=false;sync();status.textContent=r.archiveStatus==='preserved'?'The damaged record was already preserved. Recovery can be retried.':'A damaged configuration was found. Recovery is available.';}
  else status.textContent=r.status==='unsupported'?'This configuration belongs to an unsupported version. Install a compatible build; no changes were made.':
    r.status==='ready'||r.status==='missing'?'Storage can be initialized. Retry the desktop.':
    r.archiveStatus==='occupied'?'A previous preserved record occupies the recovery slot. No replacement is allowed.':'The damaged record could not be safely preserved. No replacement is allowed.';
}
