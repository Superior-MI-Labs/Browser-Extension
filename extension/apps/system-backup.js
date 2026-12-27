import {el,button} from '../engine/dom.js';
import {MAX_BACKUP_CHARS} from '../engine/backup.js';

/** Local JSON import/export; the worker, not the UI, validates and commits. */
export function createBackupPanel(ctx){
  const status=el('p',{role:'status',class:'fine'});
  const file=el('input',{type:'file',accept:'.json,application/json','aria-label':'Desktop backup file'});
  const summary=el('div',{class:'backup-summary',hidden:true});
  let text=null,revision=null,selection=0,closed=false,busy=false;
  function clearPreview(){revision=null;summary.hidden=true;summary.replaceChildren();restore.disabled=true;}
  const download=button('Export desktop backup',async()=>{
    download.disabled=true;status.textContent='Preparing backup…';
    try{
      const result=await ctx.export();
      if(closed)return;
      if(!result?.ok||typeof result.backup!=='string'){status.textContent=result?.message??'Backup unavailable.';return;}
      const url=URL.createObjectURL(new Blob([result.backup],{type:'application/json'}));
      try{
        const link=el('a',{href:url,download:'superior-mi-desktop-backup.json',hidden:true});
        document.body.append(link);link.click();link.remove();
      }finally{setTimeout(()=>URL.revokeObjectURL(url),3000);}
      status.textContent='Backup download requested.';
    }catch{if(!closed)status.textContent='Could not prepare backup.';}
    finally{download.disabled=false;}
  },{className:'btn primary',text:'Export backup'});
  const preview=button('Review desktop backup',async()=>{
    if(!text||busy||closed)return;
    const current=selection;clearPreview();preview.disabled=true;status.textContent='Validating backup…';
    try{
      const result=await ctx.preview(text);
      if(closed||selection!==current)return;
      if(!result?.ok||!result.preview){status.textContent=result?.message??'Invalid backup.';return;}
      revision=result.preview.revision;
      const s=result.preview.summary;
      summary.replaceChildren(el('strong',{text:'Configuration to restore'}),
        el('p',{text:s.applications+' installed applications ('+s.disabled+' disabled) · '+s.desktops+' virtual desktops · '+s.layouts+' saved layouts · '+s.themes+' saved themes'}),
        ...(s.retiredConnections?[el('p',{text:'The retired Connections placeholder and its windows will be omitted.'})]:[]),
        el('p',{text:'This replaces your current application selections, window arrangements, layouts, themes and display settings. App data, local session and installation identity are retained.'}));
      summary.hidden=false;restore.disabled=false;status.textContent='Review complete. Confirm if you want to replace the current configuration.';
    }catch{if(!closed&&selection===current)status.textContent='Backup validation failed.';}
    finally{if(!closed&&selection===current)preview.disabled=false;}
  },{className:'btn',text:'Review backup'});
  const restore=button('Confirm restore desktop backup',async()=>{
    if(revision===null||!text||busy||closed)return;
    const expected=revision;busy=true;clearPreview();preview.disabled=file.disabled=true;status.textContent='Restoring…';
    try{
      const result=await ctx.restore(text,expected);
      if(closed)return;
      status.textContent=result?.ok?'Desktop configuration restored.':(result?.message??'Restore failed.');
      if(result?.ok){text=null;file.value='';}
    }catch{if(!closed)status.textContent='Restore failed.';}
    finally{busy=false;file.disabled=false;preview.disabled=!text;}
  },{className:'btn primary',text:'Confirm restore'});
  restore.disabled=preview.disabled=true;
  file.addEventListener('change',async()=>{
    const current=++selection;clearPreview();text=null;preview.disabled=true;status.textContent='';
    const selected=file.files?.[0];if(!selected)return;
    if(selected.size>MAX_BACKUP_CHARS){status.textContent='Backup file is too large.';return;}
    try{const value=await selected.text();if(closed||selection!==current)return;
      text=value;preview.disabled=!text;status.textContent=text?'Backup selected. Review before restoring.':'Backup file is empty.';
    }catch{if(!closed&&selection===current)status.textContent='Could not read backup file.';}
  });
  const node=el('div',{class:'backup-panel'},
    el('h2',{text:'Desktop backup'}),el('p',{text:'Export your themes, display settings, application selections and window layouts to a local JSON file. It does not include credentials, app data, notices or your installation identity.'}),
    download,el('hr',{class:'divider'}),el('h2',{text:'Restore configuration'}),
    el('p',{text:'Export your current configuration first. A restore replaces desktop settings without deleting application data. Only compatible desktop backups are accepted.'}),
    file,el('div',{class:'toolbar wrap'},preview,restore),summary,status);
  return {node,dispose(){closed=true;text=null;revision=null;selection++;}};
}
