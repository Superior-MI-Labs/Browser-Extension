import {el,button} from '../engine/dom.js';

const readState={responding:'Responding','responding-no-state':'Responded without state',unavailable:'Unavailable',readable:'Readable',cached:'Cached view only',
  saved:'Saved',failed:'Save failed','not-observed':'No save observed',expected:'Expected storage-only grants',
  unexpected:'Unexpected grants',local:'Local installation','not-checked':'Not checked',empty:'Empty',present:'Record present'};
const label=value=>readState[value]??'Unavailable';
function row(title,value,detail,warning=false){
  return el('article',{class:'system-row health-row'},el('div',{class:'catalog-meta'},el('strong',{text:title}),el('p',{text:detail})),
    el('span',{class:'catalog-tag'+(warning?' health-warning':''),text:value}));
}

export function createHealthPanel(ctx){
  const cards=el('div',{class:'health-cards','aria-label':'Runtime health'});
  const status=el('p',{role:'status',class:'fine'});
  let closed=false,busy=false,lastReport=null,stamp='';
  const check=button('Run health check',async()=>{
    if(closed||busy)return;busy=true;check.disabled=true;status.textContent='Checking local runtime…';
    try{const result=await ctx.checkHealth();if(closed)return;
      update(ctx.get()?.health);
      status.textContent=result.ok?'Inspection complete. No configuration test writes were performed.':(result.message??'Inspection unavailable.');
    }catch{if(!closed)status.textContent='Inspection unavailable.';}
    finally{busy=false;check.disabled=false;}
  },{className:'btn primary',text:'Run check'});
  const download=button('Download health report',()=>{
    if(closed||!lastReport)return;
    // Report is already allowlisted by the engine. No network or clipboard.
    let url;
    try{
      url=URL.createObjectURL(new Blob([JSON.stringify(lastReport,null,2)+'\n'],{type:'application/json'}));
      const link=el('a',{href:url,download:'superior-mi-desktop-health.json',hidden:true});
      document.body.append(link);link.click();link.remove();
      status.textContent='Local report download requested. Review before sharing.';
    }catch{status.textContent='Could not prepare the report.';}
    finally{if(url)setTimeout(()=>URL.revokeObjectURL(url),3000);}
  },{className:'btn',text:'Download report'});
  download.disabled=true;
  function update(report){
    if(closed||!report)return;
    lastReport=structuredClone(report);download.disabled=false;
    const next=JSON.stringify(report);if(stamp===next)return;stamp=next;
    const worker=report.worker==='responding',storage=report.storage,services=report.services;
    const children=[
      row('Background worker',label(report.worker),worker?'Event-driven runtime answered the last request.':report.worker==='responding-no-state'?'The worker answered but did not confirm a current workspace. Run a check or reopen the desktop.':'Run a check; if it remains unavailable, reopen or reload the extension.',!worker),
      row('Desktop storage',label(storage.configuration),worker?'Configuration was read; this does not prove a write will succeed.':'Showing the last readable workspace; new changes may not be saved.',!worker),
      row('Last observed save',label(storage.lastObservedSave),storage.lastObservedSave==='failed'?'Retry the intended change. A successful read does not clear a failed save.':'Status is based on this view’s own observed writes.',storage.lastObservedSave==='failed'),
      row('Browser permissions',label(report.permissions),report.permissions==='unexpected'?'Review the Permissions tab. Only storage is expected in this build.':report.permissions==='unavailable'?'Browser grants could not be confirmed.':'No host access is expected.',report.permissions!=='expected'),
      row('Local services',services?services.available+' / '+services.registered+' available':'Unavailable',services?services.inactive+' inactive · '+services.faulted+' faulted. Inactive services can be normal.':'Service availability could not be confirmed.',!services||services.faulted>0),
      row('Installation',label(report.installation),report.installation==='local'?'Profile-local identity only; not account authentication.':'Inspect Connections for local installation status.',report.installation==='unavailable'),
      row('Recovery archive',label(storage.recoveryArchive),storage.recoveryArchive==='present'?'A separate local record exists. Its content and integrity are not inspected here.':storage.recoveryArchive==='not-checked'?'Run a check to inspect the archive slot.':'The archive slot was checked without changing it.',storage.recoveryArchive==='unavailable')
    ];
    if(storage.snapshotBytes!==null)children.push(el('p',{class:'fine',text:'Serialized configuration: '+storage.snapshotBytes.toLocaleString()+' bytes (not browser quota usage).'}));
    if(report.totals){const t=report.totals;children.push(el('p',{class:'fine',text:t.enabled+' enabled of '+t.installed+' installed apps · '+t.desktops+' desktops · '+t.layouts+' saved layouts · '+t.savedThemes+' saved themes.'}));}
    cards.replaceChildren(...children);
  }
  const node=el('section',{class:'health-panel','aria-label':'System health'},el('h2',{text:'System health'}),
    el('p',{text:'Read-only local diagnostics. The report excludes account identifiers, private values, raw storage and notice contents.'}),
    el('div',{class:'toolbar wrap'},check,download),status,cards);
  update(ctx.get()?.health);
  return {node,update,dispose(){closed=true;lastReport=null;}};
}
