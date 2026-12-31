import {el,button} from '../engine/dom.js';
export const workspace = {
  id:'workspace',title:'Workspace',icon:'layout',description:'Desktop layout and window controls',min:[235,160],
  version:'1.0.0',category:'System',system:true,defaultInstalled:true,legacyInstalled:true,requires:[],
  capabilities:['arrange','workspace-profiles','workspace-desktops'],
  mount(body,ctx){
    body.append(el('h2',{text:'Your desktop'}),el('p',{text:'Drag a title bar to an edge to snap a window, or use its Arrange control for exact placement.'}));
    const toolbar=el('div',{class:'toolbar wrap'},
      button('Tile windows',()=>ctx.arrange('tile'),{glyph:'layout',text:'Tile'}),
      button('Cascade windows',()=>ctx.arrange('cascade'),{text:'Cascade'}),
      button('Show desktop',()=>ctx.arrange('show'),{text:'Show desktop'}));
    body.append(toolbar,el('div',{class:'workspace-info'},el('span',{class:'status-light','aria-hidden':'true'}),el('span',{text:'Layouts and app data stay in this browser.'})));
    body.append(button('Reset workspace layout',()=>ctx.arrange('reset'),{className:'quiet',text:'Reset window layout'}));
    const desktopName=el('input',{class:'field',maxlength:32,placeholder:'Desktop name','aria-label':'Desktop name'});
    const desktopStatus=el('p',{class:'fine',role:'status'}),desktopRows=el('div',{class:'catalog-list','aria-label':'Virtual desktops'});
    let desktopStamp='',pendingDelete=null;
    async function desktopAction(type,id,name){
      const result=await ctx.desktops.action(type,id,name);
      desktopStatus.textContent=result.ok?'Desktop updated.':result.message;
      if(result.ok)pendingDelete=null;
      renderDesktops(true);
    }
    function renderDesktops(force=false){
      const desktops=ctx.desktops.list(),stamp=JSON.stringify(desktops);
      if(!force&&stamp===desktopStamp)return;desktopStamp=stamp;
      const current=desktops.find(d=>d.active);
      desktopRows.replaceChildren(...desktops.map(d=>el('article',{class:'system-row'},
        el('div',{class:'catalog-meta'},el('strong',{text:d.name}),el('small',{text:d.active?'Current desktop':'Virtual desktop'})),
        d.active?null:el('div',{class:'catalog-actions'},
          button('Switch to '+d.name,()=>desktopAction('switch',d.id),{className:'btn',text:'Switch'}),
          pendingDelete===d.id?
            el('div',{class:'catalog-actions'},button('Confirm delete '+d.name,()=>desktopAction('delete',d.id),{className:'btn',text:'Confirm delete'}),button('Cancel delete',()=>{pendingDelete=null;renderDesktops(true);},{className:'btn',text:'Cancel'})):
            button('Delete desktop '+d.name,()=>{pendingDelete=d.id;renderDesktops(true);desktopStatus.textContent='Delete this saved window arrangement? Application data is retained.';},{className:'btn',text:'Delete'})))));
      if(current&&!desktopName.value)desktopName.placeholder=current.name;
    }
    body.append(el('hr',{class:'divider'}),el('h2',{text:'Virtual desktops'}),
      el('p',{text:'Switch between independent window arrangements. Applications, themes and local data are shared.'}),
      desktopName,el('div',{class:'toolbar wrap'},
        button('Create virtual desktop',()=>desktopAction('create',null,desktopName.value),{className:'btn primary',text:'New desktop'}),
        button('Rename current desktop',()=>desktopAction('rename',ctx.desktops.list().find(d=>d.active)?.id,desktopName.value),{className:'btn',text:'Rename current'})),
      desktopRows,desktopStatus);
    const name=el('input',{class:'field',maxlength:32,placeholder:'Layout name','aria-label':'Layout name'});
    const status=el('p',{role:'status',class:'fine'}),list=el('div',{class:'catalog-list','aria-label':'Saved layouts'});
    async function action(type,value,replace=false){
      const result=await ctx.profiles.action(type,value,replace);
      status.textContent=result.ok?(type==='save'?'Layout saved.':type==='restore'?'Layout restored.':'Layout deleted.'):result.message;
    }
    let last='';
    function render(force=false){
      const profiles=ctx.profiles.list(),key=JSON.stringify(profiles.map(p=>p.name));
      if(!force&&key===last)return;last=key;
      list.replaceChildren(...profiles.map(p=>el('article',{class:'system-row'},
        el('strong',{text:p.name}),
        el('div',{class:'catalog-actions'},button('Restore layout '+p.name,()=>action('restore',p.name),{className:'btn',text:'Restore'}),
          button('Replace layout '+p.name,()=>action('save',p.name,true),{className:'btn',text:'Replace'}),
          button('Delete layout '+p.name,()=>action('delete',p.name),{className:'btn',text:'Delete'})))));
      if(!profiles.length)list.append(el('p',{text:'No saved layouts.'}));
    }
    body.append(el('hr',{class:'divider'}),el('h2',{text:'Saved layouts'}),name,
      el('div',{class:'toolbar'},button('Save current layout',()=>action('save',name.value),{className:'btn primary',text:'Save layout'})),list,status);
    const off=ctx.onChange(()=>{render();renderDesktops();});render(true);renderDesktops(true);return off;
  }
};
