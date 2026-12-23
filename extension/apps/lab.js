import {el,button} from '../engine/dom.js';
export const lab = {
  id:'lab',title:'Window Lab',icon:'help',description:'Test application lifecycle and keyboard operations',min:[226,150],
  version:'1.0.0',category:'Development',system:false,defaultInstalled:false,legacyInstalled:true,requires:[],
  capabilities:['app-storage','service-probe'],
  data:{version:1,decode(value){
    return typeof value?.label==='string'&&value.label.length<=80?{label:value.label}:null;
  }},
  mount(body,ctx){
    let count=0;
    const output=el('output',{class:'counter',text:'0','aria-live':'polite'});
    const label=el('input',{class:'field',id:'lab-test-label',maxlength:80,placeholder:'A non-sensitive test value'});
    label.value=ctx.storage.get()?.label??'';
    const status=el('p',{role:'status',class:'fine'});
    const saved=el('p',{class:'fine','data-saved-label':'',text:'Saved value: '+(ctx.storage.get()?.label??'—')});
    const save=button('Save test value',async()=>{
      const result=await ctx.storage.save({label:label.value});
      status.textContent=result.ok?'Saved':result.message;
      if(result.ok)saved.textContent='Saved value: '+label.value;
    },{className:'btn',text:'Save'});
    body.append(el('h2',{text:'Window lifecycle test'}),el('p',{text:'This counter stays intact when minimized. Closing the app resets it.'}),
      el('div',{class:'toolbar'},button('Increment counter',()=>output.textContent=String(++count),{className:'primary',text:'Increment'}),output),
      el('hr',{class:'divider'}),el('label',{for:'lab-test-label',text:'Persistent test value'}),label,
      el('div',{class:'toolbar'},save),saved,status,
      el('hr',{class:'divider'}),button('Probe local service',async()=>{
        const result=await ctx.probe();status.textContent=result.message??(result.ok?'Service responded.':'Service unavailable.');
      },{className:'btn',text:'Probe local service'}));
    const off=ctx.onChange(()=>{
      const value=ctx.storage.get()?.label;
      saved.textContent='Saved value: '+(value??'—');
    });
    return ()=>{off();count=0;};
  }
};
