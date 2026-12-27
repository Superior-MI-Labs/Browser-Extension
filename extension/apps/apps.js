import {el,button} from '../engine/dom.js';
import {icon} from '../engine/icons.js';
export const apps = {
  id:'apps',title:'Apps',icon:'apps',description:'Discover, install and manage packaged applications',min:[290,205],
  version:'1.1.0',category:'System',system:true,defaultInstalled:true,legacyInstalled:true,requires:[],
  capabilities:['catalog','launch','manage-apps'],
  mount(body,ctx){
    const search=el('input',{type:'search',class:'field',placeholder:'Find an application…','aria-label':'Search app catalog'});
    const list=el('div',{class:'catalog-list','aria-label':'Application catalog'});
    const status=el('p',{role:'status',class:'catalog-status'});
    const tabs=el('div',{class:'catalog-tabs','aria-label':'Catalog filter'});
    const filters=new Map();let mode='all',pending=null,previous='';
    const confirm=el('section',{class:'catalog-confirm',hidden:true,'aria-label':'Confirm uninstall'});
    const prompt=el('p'),keep=button('Keep app data',()=>finish(false),{className:'btn',text:'Keep data'});
    const erase=button('Delete app data',()=>finish(true),{className:'btn',text:'Delete data'});
    const cancel=button('Cancel uninstall',()=>{pending=null;confirm.hidden=true;render(true);},{className:'btn',text:'Cancel'});
    confirm.append(prompt,el('div',{class:'toolbar wrap'},keep,erase,cancel));
    for(const [id,title] of [['all','Discover'],['installed','Installed'],['disabled','Disabled']]){
      const b=button(title,()=>{mode=id;pending=null;confirm.hidden=true;render(true);},{className:'btn'});
      filters.set(id,b);tabs.append(b);
    }
    async function apply(id,install,purge=false){
      const result=await ctx.installation(id,install,{erase:purge});
      pending=null;confirm.hidden=true;
      status.textContent=result.ok?(install?'Application installed.':'Application uninstalled.'):result.message;
      render(true);
    }
    async function activate(id,enabled){
      const result=await ctx.activation(id,enabled);
      status.textContent=result.ok?(enabled?'Application enabled.':'Application disabled.'):result.message;render(true);
    }
    function finish(purge){if(pending)apply(pending,false,purge);}
    function render(force=false){
      const records=ctx.catalog();
      const key=JSON.stringify(records);
      if(!force&&key===previous)return;
      previous=key;
      if(pending&&!records.some(a=>a.id===pending&&a.installed)){pending=null;confirm.hidden=true;}
      for(const [id,b] of filters)b.setAttribute('aria-pressed',String(mode===id));
      const q=search.value.trim().toLowerCase();
      const matches=records.filter(a=>(mode==='all'||(mode==='installed'&&a.installed)||(mode==='disabled'&&a.installed&&!a.enabled))&&[a.title,a.description,a.category].join(' ').toLowerCase().includes(q));
      const focused=document.activeElement?.dataset.catalogAction;
      list.replaceChildren(...matches.map(a=>{
        const meta=el('div',{class:'catalog-meta'},el('strong',{text:a.title}),el('small',{text:a.category+' · v'+a.version+(a.installed&&!a.enabled?' · Disabled':'')}),
          el('p',{text:a.description}));
        const controls=el('div',{class:'catalog-actions'});
        if(a.installed){
          const open=button('Open '+a.title,()=>ctx.open(a.id),{className:'btn',text:'Open'});open.dataset.catalogAction=a.id+':open';if(a.enabled)controls.append(open);
          if(!a.system){
            const toggle=button((a.enabled?'Disable ':'Enable ')+a.title,()=>activate(a.id,!a.enabled),{className:'btn',text:a.enabled?'Disable':'Enable'});
            toggle.dataset.catalogAction=a.id+':toggle';
            toggle.disabled=a.enabled?a.activeDependents.length>0:a.missing.length>0||a.disabledRequirements.length>0;
            if(toggle.disabled)toggle.title=a.enabled?'Required by '+a.activeDependents.join(', '):'Requires '+[...a.missing,...a.disabledRequirements].join(', ');
            controls.append(toggle);
            const remove=button('Uninstall '+a.title,()=>{
              pending=a.id;prompt.textContent='Uninstall '+a.title+'? Its windows will close in all virtual desktops.';
              erase.hidden=!a.storesData;keep.textContent=a.storesData?'Keep data':'Uninstall';
              keep.setAttribute('aria-label',a.storesData?'Keep app data':'Confirm uninstall');
              confirm.hidden=false;confirm.scrollIntoView({block:'nearest'});keep.focus();
            },{className:'btn',text:'Uninstall'});
            remove.dataset.catalogAction=a.id+':remove';remove.disabled=a.dependents.length>0;
            if(remove.disabled)remove.title='Required by '+a.dependents.join(', ');
            controls.append(remove);
          }else controls.append(el('small',{class:'catalog-tag',text:'System'}));
        }else{
          const install=button('Install '+a.title,()=>apply(a.id,true),{className:'btn primary',text:'Install'});
          install.dataset.catalogAction=a.id+':install';install.disabled=a.missing.length>0||a.disabledRequirements.length>0;
          if(install.disabled)install.title='Requires '+[...a.missing,...a.disabledRequirements].join(', ');
          controls.append(install);
        }
        return el('article',{class:'catalog-row','data-app':a.id},icon(a.icon),meta,controls);
      }));
      if(!matches.length)list.append(el('p',{text:'No matching applications.'}));
      if(focused)[...list.querySelectorAll('button')].find(b=>b.dataset.catalogAction===focused&&!b.disabled)?.focus({preventScroll:true});
    }
    search.addEventListener('input',()=>render(true));
    body.append(tabs,search,list,confirm,status);
    const off=ctx.onChange(()=>render());render(true);return off;
  }
};
