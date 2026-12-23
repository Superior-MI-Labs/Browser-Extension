import {el,button} from '../engine/dom.js';

function row(title,status,detail){
  return el('article',{class:'system-row'},
    el('div',{class:'catalog-meta'},el('strong',{text:title}),el('p',{text:detail})),
    el('span',{class:'catalog-tag',text:status}));
}

export const connections={
  id:'connections',title:'Connections',icon:'account',description:'This installation, account and connected endpoints',min:[305,245],
  version:'1.0.0',category:'System',system:true,defaultInstalled:true,legacyInstalled:true,requires:[],
  capabilities:['connection-view'],
  mount(body,ctx){
    const content=el('div',{class:'system-content'}),info=el('p',{class:'fine',role:'status'});
    let previous='';
    function render(){
      const state=ctx.connections.get(),stamp=JSON.stringify(state);
      if(stamp===previous)return;previous=stamp;
      const local=state?.installation?.status==='local';
      const id=local?el('p',{class:'installation-id','data-installation-id':'',text:state.installation.id}):null;
      content.replaceChildren(
        el('h2',{text:'This browser profile'}),
        row('Extension installation',local?'Local':'Unavailable',local?'Persistent installation identifier':'Local registration could not be read or saved.'),
        id,
        el('p',{class:'fine',text:'This identifier is local metadata, not a signed-in account or an access credential.'}),
        el('h2',{text:'Account & devices'}),
        row('Superior MI account','Not connected','Account sign-in is not enabled in this development build.'),
        row('Remote enrollment','Not enrolled','Remote device discovery is not enabled.'),
        row('DCI / native companion','Not integrated','This build does not access the local computer.'),
        row('AI connections','Unavailable','No delegated access or remote control is granted.')
      );
    }
    const refresh=button('Refresh connection status',async()=>{
      const result=await ctx.connections.refresh();info.textContent=result.ok?'Status refreshed.':result.message;
    },{className:'btn',text:'Refresh'});
    body.append(content,el('div',{class:'toolbar wrap'},refresh,info));
    const off=ctx.onChange(render);render();return off;
  }
};
