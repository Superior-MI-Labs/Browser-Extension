import {el,button} from '../engine/dom.js';
export const apps = {
  id:'apps',title:'Apps',icon:'apps',description:'Built-in application library',min:[235,140],
  capabilities:['catalog','launch'],
  mount(body,ctx){
    body.append(el('div',{class:'app-grid'},...ctx.apps().map(a=>button('Open '+a.title,()=>ctx.open(a.id),{glyph:a.icon,text:a.title,className:'app-tile',title:a.description}))));
    body.append(el('p',{class:'fine',text:'Local framework utilities. New applications will be registered here.'}));
  }
};
