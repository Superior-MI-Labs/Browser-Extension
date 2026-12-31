import {el,button} from '../engine/dom.js';
import {mountThemeTransfer} from './theme-transfer.js';
import {presets,colors,contrastReport,improveInk} from '../engine/theme.js';
const labels={back:'Desktop',surface:'Windows',title:'Title bars',accent:'Accent',ink:'Text',edge:'Borders',gold:'Highlight'};
const wallOptions=[['harbor','Pixel Harbor'],['grid','Digital grid'],['contours','Superior depth contours'],['stars','Starfield'],['scanlines','Retro scanlines'],['solid','Solid color']];
const displayControls=[
  ['desktopIcons','Desktop shortcuts',[['regular','Regular'],['compact','Compact'],['hidden','Hidden (use Start)']]],
  ['taskbar','Taskbar buttons',[['labels','Icons and labels'],['icons','Icons only']]],
  ['clock','Taskbar clock',[['24h','24-hour'],['12h','12-hour'],['hidden','Hidden']]]
];
function select(label,options,fn){
  const input=el('select',{class:'field','aria-label':label},...options.map(([value,text])=>el('option',{value,text})));
  input.addEventListener('change',()=>fn(input.value));return input;
}
function swatch(theme){
  const sw=el('span',{class:'theme-swatch','aria-hidden':'true'});
  ['back','accent','gold'].forEach((k,i)=>sw.style.setProperty('--sw'+(i+1),theme[k]));return sw;
}
export const appearance={
  id:'appearance',title:'Appearance',icon:'settings',description:'Desktop display, themes, custom colors and saved themes',min:[265,230],
  version:'1.2.0',category:'System',system:true,defaultInstalled:true,legacyInstalled:true,requires:[],
  capabilities:['appearance','settings'],
  mount(body,ctx){
    const tabs=el('div',{class:'catalog-tabs appearance-tabs'}),panels=new Map(),tabButtons=new Map();
    const themePanel=el('div'),libraryPanel=el('div',{hidden:true}),displayPanel=el('div',{hidden:true});
    const status=el('p',{class:'appearance-status',role:'status'});let operation=0,disposed=false;
    const presetButtons=new Map(),inputs=new Map(),outputs=new Map(),displayInputs=new Map(),editing=new Set(),pending=new Map();
    function chooseTab(id){
      for(const [key,panel] of panels)panel.hidden=key!==id;
      for(const [key,b] of tabButtons)b.setAttribute('aria-pressed',String(key===id));
    }
    for(const [id,title,panel] of [['theme','Themes',themePanel],['library','My themes',libraryPanel],['display','Desktop',displayPanel]]){
      panels.set(id,panel);
      const b=button(title,()=>chooseTab(id),{className:'btn'});tabs.append(b);tabButtons.set(id,b);
    }
    async function operate(fn,success='Updated.'){
      const seq=++operation;status.textContent='Saving…';
      let result;
      try{result=await fn();}catch{result={ok:false,message:'Settings could not be saved.'};}
      if(!disposed&&seq===operation)status.textContent=result?.ok?success:(result?.message??'Settings unavailable.');
      return result;
    }
    const grid=el('div',{class:'theme-grid'});
    for(const [id,p] of Object.entries(presets)){
      const b=button(p.name,()=>operate(()=>ctx.setTheme({preset:id}),'Theme applied.'),{className:'theme-choice',text:''});
      b.append(swatch(p),el('span',{class:'theme-name',text:p.name}));grid.append(b);presetButtons.set(id,b);
    }
    const fields=el('div',{class:'theme-settings'});
    // Continuous input updates the local picker readout, not durable storage.
    // Commit only on change, so dragging a slider doesn't enqueue dozens of
    // writes or snap back due to a concurrent view notification.
    function editable(key,input,output,parse,format){
      inputs.set(key,input);outputs.set(key,output);
      const show=()=>{output.textContent=format(input.value);};
      input.addEventListener('input',()=>{editing.add(key);show();});
      input.addEventListener('change',async()=>{
        const value=parse(input.value),token=Symbol(key);
        editing.delete(key);pending.set(key,token);show();
        await operate(()=>ctx.setTheme({[key]:value}),'Appearance updated.');
        if(pending.get(key)===token)pending.delete(key);
        sync();
      });
      input.addEventListener('blur',()=>{editing.delete(key);sync();});
    }
    for(const key of colors){
      const input=el('input',{type:'color','aria-label':labels[key]+' color'});
      const out=el('output',{class:'color-value','aria-hidden':'true'});
      editable(key,input,out,x=>x,x=>x.toUpperCase());
      fields.append(el('label',{},labels[key],el('span',{class:'picker'},input,out)));
    }
    for(const [key,label,options] of [['frame','Window style',[['bevel','Retro bevel'],['flat','Digital flat'],['glass','Soft glass']]],['wall','Wallpaper',wallOptions]]){
      const input=select(label,options,value=>operate(()=>ctx.setTheme({[key]:value}),'Appearance updated.'));inputs.set(key,input);
      fields.append(el('label',{},label,input));
    }
    const controls=[];
    for(const [key,label,min,max] of [['opacity','Window opacity',75,100],['text','Text size',90,125]]){
      const input=el('input',{type:'range',min,max,'aria-label':label});
      const out=el('output');editable(key,input,out,Number,x=>x+'%');
      controls.push(el('label',{class:'range-row'},label,input,out));
    }
    const contrast=el('p',{class:'contrast-report','aria-label':'Base text contrast'});
    const improve=button('Improve text contrast',()=>{const t=ctx.getTheme();if(!t)return;const ink=improveInk(t);
      if(ink===t.ink){status.textContent='Automatic text correction cannot improve this palette. Adjust the background colors if needed.';return;}
      operate(()=>ctx.setTheme({ink}),'Text color updated.');},{className:'btn',text:'Improve text contrast'});
    themePanel.append(el('h2',{text:'Desktop themes'}),grid,el('h2',{text:'Customize'}),fields,...controls,
      el('section',{class:'contrast-panel'},el('h2',{text:'Readability'}),contrast,improve,
        el('small',{text:'Checks base text against three solid colors; transparency and gradients still need visual review.'})),
      button('Restore default appearance',()=>operate(()=>ctx.setTheme({reset:true}),'Default appearance restored.'),{className:'quiet',text:'Restore defaults'}));
    const name=el('input',{class:'field',maxlength:32,placeholder:'Theme name','aria-label':'Theme name'});
    const rows=el('div',{class:'catalog-list','aria-label':'Saved themes'});let previousLibrary='',confirm=null;
    async function saved(type,name,replace=false){
      const result=await operate(()=>ctx.settings.theme(type,name,replace),type==='apply'?'Theme applied.':type==='delete'?'Theme deleted.':'Theme saved.');
      if(result?.ok){confirm=null;renderLibrary(true);}
    }
    function renderLibrary(force=false){
      if(disposed)return;
      const list=ctx.settings.get()?.savedThemes??[],stamp=JSON.stringify(list);
      if(!force&&stamp===previousLibrary)return;previousLibrary=stamp;
      // A changed snapshot cancels pending destructive confirmation.
      if(confirm&&!list.some(item=>item.name===confirm.name&&JSON.stringify(item.theme)===confirm.stamp))confirm=null;
      const focused=document.activeElement?.dataset.themeAction;
      const children=list.map(item=>{
        const {name,theme}=item,token=JSON.stringify(theme);
        const action=(label,fn,text)=>{
          const b=button(label+' '+name,fn,{className:'btn',text});b.dataset.themeAction=label+':'+name;return b;
        };
        const actions=confirm?.name===name?
          el('div',{class:'catalog-actions'},action(confirm.type==='delete'?'Confirm delete':'Confirm replace',()=>saved(confirm.type==='delete'?'delete':'save',name,true),'Confirm'),action('Cancel',()=>{confirm=null;renderLibrary(true);},'Cancel')):
          el('div',{class:'catalog-actions'},action('Apply theme',()=>saved('apply',name),'Apply'),
            action('Replace theme',()=>{confirm={name,stamp:token,type:'replace'};renderLibrary(true);},'Replace'),
            action('Delete theme',()=>{confirm={name,stamp:token,type:'delete'};renderLibrary(true);},'Delete'));
        return el('article',{class:'system-row theme-library-row'},swatch(theme),el('strong',{text:name}),actions);
      });
      rows.replaceChildren(...children);
      if(!list.length)rows.append(el('p',{text:'No saved themes yet.'}));
      if(focused)[...rows.querySelectorAll('button')].find(b=>b.dataset.themeAction===focused)?.focus({preventScroll:true});
      if(confirm&&force)rows.querySelector('[data-theme-action^="Confirm"]')?.focus({preventScroll:true});
    }
    const disposeTransfer=mountThemeTransfer(libraryPanel,ctx.settings);
    libraryPanel.append(el('h2',{text:'My themes'}),el('p',{text:'Save up to twelve custom themes on this desktop.'}),name,
      el('div',{class:'toolbar'},button('Save current theme',()=>saved('save',name.value),{className:'btn primary',text:'Save theme'})),rows);
    const displayFields=el('div',{class:'theme-settings display-settings'});
    for(const [key,label,options] of displayControls){
      const input=select(label,options,value=>operate(()=>ctx.settings.display({[key]:value}),'Desktop updated.'));displayInputs.set(key,input);
      displayFields.append(el('label',{},label,input));
    }
    displayPanel.append(el('h2',{text:'Desktop display'}),displayFields,
      el('p',{text:'These settings apply to both desktop sizes. Small windows may automatically condense the taskbar. Start remains available when desktop shortcuts are hidden.'}),
      button('Restore default display settings',()=>operate(()=>ctx.settings.display({reset:true}),'Display defaults restored.'),{className:'quiet',text:'Restore display defaults'}));
    body.append(tabs,themePanel,libraryPanel,displayPanel,status);
    function sync(){
      if(disposed)return;
      const t=ctx.getTheme(),settings=ctx.settings.get();if(!t||!settings)return;
      for(const [k,b] of presetButtons)b.setAttribute('aria-pressed',String(t.preset===k));
      for(const [k,input] of inputs){
        if(editing.has(k)||pending.has(k))continue;
        if(String(input.value)!==String(t[k]))input.value=String(t[k]);
        const out=outputs.get(k);if(out)out.textContent=colors.includes(k)?t[k].toUpperCase():t[k]+'%';
      }
      for(const [k,input] of displayInputs)if(input.value!==settings.display[k])input.value=settings.display[k];
      const report=contrastReport(t),low=report.some(x=>x.ratio<4.5);
      contrast.textContent=(low?'Low contrast detected: ':'Base text contrast: ')+report.map(x=>labels[x.key]+' '+x.ratio.toFixed(1)+':1').join(' · ');
      contrast.dataset.low=String(low);
      renderLibrary();
    }
    chooseTab('theme');sync();const off=ctx.onChange(sync);
    return ()=>{disposed=true;disposeTransfer();off();};
  }
};
