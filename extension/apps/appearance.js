import {el,button} from '../engine/dom.js';
import {presets,colors} from '../engine/theme.js';
const labels={back:'Desktop',surface:'Windows',title:'Title bars',accent:'Accent',ink:'Text',edge:'Borders',gold:'Highlight'};
export const appearance = {
  id:'appearance',title:'Appearance',icon:'settings',description:'Themes, color, glass and wallpaper',min:[265,230],
  version:'1.0.0',category:'System',system:true,defaultInstalled:true,legacyInstalled:true,requires:[],
  capabilities:['appearance'],
  mount(body,ctx){
    const presetButtons=new Map(),inputs=new Map(),outputs=new Map();
    const grid=el('div',{class:'theme-grid'});
    for(const [id,p] of Object.entries(presets)){
      const sw=el('span',{class:'theme-swatch','aria-hidden':'true'});
      ['back','accent','gold'].forEach((k,i)=>sw.style.setProperty('--sw'+(i+1),p[k]));
      const b=button(p.name,()=>ctx.setTheme({preset:id}),{className:'theme-choice',text:''});
      b.append(sw,el('span',{class:'theme-name',text:p.name}));grid.append(b);presetButtons.set(id,b);
    }
    const settings=el('div',{class:'theme-settings'});
    for(const key of colors){
      const input=el('input',{type:'color','aria-label':labels[key]+' color'});input.addEventListener('input',()=>ctx.setTheme({[key]:input.value}));inputs.set(key,input);
      settings.append(el('label',{},labels[key],el('span',{class:'picker'},input)));
    }
    for(const [key,label,options] of [['frame','Window style',[['bevel','Retro bevel'],['flat','Digital flat'],['glass','Soft glass']]],['wall','Wallpaper',[['harbor','Pixel Harbor'],['grid','Digital grid'],['solid','Solid color']]]]){
      const input=el('select',{class:'field','aria-label':label},...options.map(([value,text])=>el('option',{value,text})));input.addEventListener('change',()=>ctx.setTheme({[key]:input.value}));inputs.set(key,input);
      settings.append(el('label',{},label,input));
    }
    const controls=[];
    for(const [key,label,min,max] of [['opacity','Window opacity',75,100],['text','Text size',90,125]]){
      const input=el('input',{type:'range',min,max,'aria-label':label});input.addEventListener('input',()=>ctx.setTheme({[key]:+input.value}));inputs.set(key,input);
      const out=el('output');outputs.set(key,out);controls.push(el('label',{class:'range-row'},label,input,out));
    }
    body.append(el('h2',{text:'Desktop themes'}),grid,el('h2',{text:'Customize'}),settings,...controls,button('Restore default appearance',()=>ctx.setTheme({reset:true}),{className:'quiet',text:'Restore defaults'}));
    function sync(){
      const t=ctx.getTheme();
      for(const [k,b] of presetButtons)b.setAttribute('aria-pressed',String(t.preset===k));
      for(const [k,i] of inputs)if(String(i.value)!==String(t[k]))i.value=String(t[k]);
      for(const [k,o] of outputs)o.textContent=t[k]+'%';
    }
    sync();return ctx.onChange(sync);
  }
};
