import {el,button} from '../engine/dom.js';
import {createHealthPanel} from './system-health.js';
import {createBackupPanel} from './system-backup.js';
export const system={
  id:'system',title:'System',icon:'account',description:'System health, notices, permissions, workspace and services',min:[285,230],
  version:'1.2.0',category:'System',system:true,defaultInstalled:true,legacyInstalled:true,requires:[],
  capabilities:['system-view','backup'],
  mount(body,ctx){
    const tabs=el('div',{class:'catalog-tabs system-tabs'}),content=el('div',{class:'system-content'});
    const buttons=new Map();let selected='notices',previous='',backupPanel=null,healthPanel=null;
    const info=el('p',{role:'status',class:'fine'});
    const account=ctx.system.get()?.workspaceMode==='account';
    for(const [id,title] of [['notices','Notices'],['health','Health'],['permissions','Permissions'],['services','Services'],['session','Session'],['backup','Backup']]){
      if(account&&id==='backup')continue;
      const b=button(title,()=>{if(selected==='backup'&&id!=='backup'){backupPanel?.dispose();backupPanel=null;}if(selected==='health'&&id!=='health'){healthPanel?.dispose();healthPanel=null;}selected=id;render(true);},{className:'btn'});
      buttons.set(id,b);tabs.append(b);
    }
    async function operate(fn){const result=await fn();info.textContent=result.ok?'Updated.':result.message;}
    function render(force=false){
      if(selected==='backup'){
        for(const [id,b] of buttons)b.setAttribute('aria-pressed',String(id===selected));
        if(!backupPanel){backupPanel=createBackupPanel(ctx.backup);content.replaceChildren(backupPanel.node);}
        previous='';return;
      }
      if(selected==='health'){
        for(const [id,b] of buttons)b.setAttribute('aria-pressed',String(id===selected));
        if(!healthPanel){healthPanel=createHealthPanel(ctx.system);content.replaceChildren(healthPanel.node);}
        else healthPanel.update(ctx.system.get()?.health);
        previous='';return;
      }
      const state=ctx.system.get();if(!state)return;const stamp=JSON.stringify([selected,state.notices,state.diagnostics,state.apps]);
      if(!force&&stamp===previous)return;previous=stamp;
      for(const [id,b] of buttons)b.setAttribute('aria-pressed',String(id===selected));
      const children=[];
      if(selected==='notices'){
        children.push(el('div',{class:'toolbar wrap'},button('Mark all notifications read',()=>operate(()=>ctx.system.notices('readAll')),{text:'Mark all read'}),
          button('Clear notifications',()=>operate(()=>ctx.system.notices('clear')),{text:'Clear all'})));
        if(!state.notices.length)children.push(el('p',{text:'No notifications.'}));
        for(const n of state.notices){
          children.push(el('article',{class:'system-row','data-notice':n.id},
            el('div',{class:'catalog-meta'},el('strong',{text:(n.read?'':'• ')+n.title}),el('p',{text:n.detail}),
            el('small',{text:new Date(n.at).toLocaleString()})),
            button('Dismiss notification '+n.id,()=>operate(()=>ctx.system.notices('dismiss',n.id)),{className:'btn',text:'Dismiss'})));
        }
      }
      if(selected==='permissions'){
        children.push(el('h2',{text:'Current browser grants'}),el('p',{text:state.diagnostics?.grants?.available?'Reported by the browser.':'Grant information unavailable.'}));
        for(const permission of state.diagnostics?.grants?.permissions??[])children.push(el('article',{class:'system-row'},el('strong',{text:permission}),el('span',{class:'catalog-tag',text:permission==='storage'?'Required · framework':'Granted'})));
        children.push(el('h2',{text:'Website access'}),el('p',{text:state.diagnostics?.grants?.available?((state.diagnostics.grants.origins??[]).join(', ')||'No host grants.'):'Host grant information unavailable.'}),
          el('p',{text:'Packaged applications cannot request additional browser privileges.'}),
          el('h2',{text:'Installed application capabilities'}));
        const labels={'catalog':'Application catalog','launch':'Launch apps','arrange':'Arrange windows','appearance':'Appearance preferences',
          'manage-apps':'Installation management','app-storage':'Own local preferences','workspace-profiles':'Saved layouts',
          'workspace-desktops':'Virtual desktop arrangements','settings':'Desktop display and saved themes','backup':'Local configuration backup','system-view':'Framework diagnostics','service-probe':'Local service probe'};
        for(const app of state.apps){
          const requirements=(state.diagnostics?.services??[]).filter(service=>service.app===app.id).flatMap(service=>[...service.permissions,...service.origins]);
          children.push(el('article',{class:'system-row','data-permission-app':app.id},
            el('div',{class:'catalog-meta'},el('strong',{text:app.title+(app.enabled?'':' · Disabled')}),el('p',{text:app.capabilities.map(c=>labels[c]??c).join(' · ')||'No framework capabilities'}),
              el('small',{text:requirements.length?'Service grant requirements: '+requirements.join(', '):'No privileged service grants'}))));
        }
      }
      if(selected==='services'){
        children.push(el('h2',{text:'Event-driven local services'}),el('p',{text:'The browser wakes our background worker for requests; no continuous process is claimed.'}));
        if(!Array.isArray(state.diagnostics?.services))children.push(el('p',{text:'Service status unavailable. Reopen or refresh the desktop.'}));
        for(const service of state.diagnostics?.services??[])children.push(el('article',{class:'system-row'},
          el('div',{class:'catalog-meta'},el('strong',{text:service.title}),el('p',{text:service.mode})),
          el('span',{class:'catalog-tag',text:service.available?'Available':service.faulted?'Faulted':'Inactive'})));
      }
      if(selected==='session'&&account){
        children.push(el('h2',{text:'Superior MI account workspace'}),
          el('p',{text:'This desktop is attached to a verified personal account. Use Account in the desktop header to manage sign-in, switching, locking and sign-out.'}),
          el('p',{class:'fine',text:'No linked external services or remote device access are enabled in this build.'}));
      }
      if(selected==='session'&&!account){
        children.push(el('h2',{text:'Local workspace'}),el('p',{text:'Guest access. This workspace is independent of any signed-in account.'}),
          el('p',{text:'Pause hides both desktop surfaces and blocks application requests until resumed. Returning to welcome closes the local session without deleting saved data. Neither is authentication.'}),
          el('div',{class:'toolbar wrap'},button('Pause workspace',()=>operate(ctx.system.pause),{className:'btn',text:'Pause workspace'}),
            button('Return to welcome screen',()=>operate(ctx.system.exit),{className:'btn',text:'Return to welcome'})));
      }
      content.replaceChildren(...children);
    }
    body.append(tabs,content,info);const off=ctx.onChange(()=>render());render(true);return ()=>{backupPanel?.dispose();healthPanel?.dispose();off();};
  }
};
