import {el,button} from '../engine/dom.js';
export const workspace = {
  id:'workspace',title:'Workspace',icon:'layout',description:'Desktop layout and window controls',min:[235,160],
  version:'1.0.0',category:'System',system:true,defaultInstalled:true,legacyInstalled:true,requires:[],
  capabilities:['arrange'],
  mount(body,ctx){
    body.append(el('h2',{text:'Your desktop'}),el('p',{text:'Drag a title bar, resize from the lower-right corner, or use the window controls.'}));
    const toolbar=el('div',{class:'toolbar wrap'},
      button('Tile windows',()=>ctx.arrange('tile'),{glyph:'layout',text:'Tile'}),
      button('Cascade windows',()=>ctx.arrange('cascade'),{text:'Cascade'}),
      button('Show desktop',()=>ctx.arrange('show'),{text:'Show desktop'}));
    body.append(toolbar,el('div',{class:'workspace-info'},el('span',{class:'status-light','aria-hidden':'true'}),el('span',{text:'Local desktop · no connected services'})));
    body.append(button('Reset workspace layout',()=>ctx.arrange('reset'),{className:'quiet',text:'Reset window layout'}));
  }
};
