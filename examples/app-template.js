// Copy into extension/apps/ and register the reviewed descriptor in catalog.js.
// This example is not registered or packaged with the development extension.
import {el,button} from '../engine/dom.js';
export const example = {
  apiVersion:1,id:'example',title:'Example',description:'Non-sensitive local example',
  icon:'apps',version:'1.0.0',category:'Utilities',min:[226,150],
  system:false,defaultInstalled:false,legacyInstalled:false,requires:[],
  capabilities:['app-storage'],
  data:{version:1,decode(value){
    return typeof value?.label==='string'&&value.label.length<=80?{label:value.label}:null;
  }},
  mount(body,ctx){
    const input=el('input',{'aria-label':'Example value',class:'field',maxlength:80});
    input.value=ctx.storage.get()?.label??'';
    const status=el('p',{role:'status',class:'fine'});
    const saved=el('p',{class:'fine'});
    let active=true;
    const render=()=>{saved.textContent='Saved: '+(ctx.storage.get()?.label??'—');};
    const unsubscribe=ctx.onChange(render);
    render();
    body.append(input,button('Save example value',async()=>{
      const result=await ctx.storage.save({label:input.value});
      if(active)status.textContent=result.ok?'Saved':result.message??'Could not save.';
    },{text:'Save',className:'btn primary'}),saved,status);
    return ()=>{active=false;unsubscribe();};
  }
};
