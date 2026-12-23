import {el,button} from '../engine/dom.js';
export const workspace = {
  id:'workspace',title:'Workspace',icon:'layout',description:'Desktop layout and window controls',min:[235,160],
  version:'1.0.0',category:'System',system:true,defaultInstalled:true,legacyInstalled:true,requires:[],
  capabilities:['arrange','workspace-profiles'],
  mount(body,ctx){
    body.append(el('h2',{text:'Your desktop'}),el('p',{text:'Drag a title bar, resize from the lower-right corner, or use the window controls.'}));
    const toolbar=el('div',{class:'toolbar wrap'},
      button('Tile windows',()=>ctx.arrange('tile'),{glyph:'layout',text:'Tile'}),
      button('Cascade windows',()=>ctx.arrange('cascade'),{text:'Cascade'}),
      button('Show desktop',()=>ctx.arrange('show'),{text:'Show desktop'}));
    body.append(toolbar,el('div',{class:'workspace-info'},el('span',{class:'status-light','aria-hidden':'true'}),el('span',{text:'Local desktop · no connected services'})));
    body.append(button('Reset workspace layout',()=>ctx.arrange('reset'),{className:'quiet',text:'Reset window layout'}));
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
    const off=ctx.onChange(()=>render());render(true);return off;
  }
};
