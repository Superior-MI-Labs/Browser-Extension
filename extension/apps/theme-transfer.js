import {el,button} from '../engine/dom.js';
import {bestInk,contrastReport} from '../engine/theme.js';
import {THEME_FILE_LIMIT,themeFields} from '../engine/theme-file.js';

const labels={preset:'Base theme',back:'Desktop',surface:'Window',title:'Title bar',accent:'Accent',
  ink:'Text',edge:'Border',gold:'Highlight',wall:'Wallpaper',frame:'Window style',opacity:'Opacity',text:'Text size'};
const value=(t,key)=>key==='preset'?t.name:typeof t[key]==='number'?t[key]+'%':t[key];
function sample(label,t){
  const mini=el('div',{class:'transfer-mini','aria-hidden':'true'},
    el('div',{class:'transfer-window'},el('div',{class:'transfer-title'},'Desktop'),
      el('div',{class:'transfer-line'},'Aa',el('span',{},'OK'))));
  for(const key of ['back','surface','title','ink','edge','accent'])mini.style.setProperty('--preview-'+key,t[key]);
  mini.style.setProperty('--preview-label',bestInk(t.accent));
  return el('div',{},el('strong',{text:label}),mini,el('span',{text:t.name}));
}
function compare({current,incoming}){
  const changed=themeFields.filter(key=>value(current,key)!==value(incoming,key));
  const difference=el('details',{class:'transfer-details'},
    el('summary',{text:changed.length?changed.length+(changed.length===1?' difference':' differences'):'Matches the current theme'}),
    ...changed.map(key=>el('div',{},el('span',{text:labels[key]}),el('span',{text:value(current,key)+' → '+value(incoming,key)}))));
  const low=contrastReport(incoming).some(c=>c.ratio<4.5);
  return el('div',{},el('div',{class:'transfer-pair'},sample('Current',current),sample('From file',incoming)),
    difference,...(low?[el('p',{text:'Low text contrast in this theme. Check the colors before applying it.'})]:[]));
}
export function mountThemeTransfer(panel,settings){
  let disposed=false,sequence=0,selected=null,saving=false;
  const status=el('p',{class:'appearance-status',role:'status','aria-live':'polite'});
  const file=el('input',{type:'file',hidden:true,accept:'.json,application/json','aria-label':'Theme file'});
  const review=el('div',{class:'theme-review',hidden:true,role:'region','aria-label':'Theme import preview'});
  const tell=message=>{status.textContent=message;};
  const reset=()=>{
    sequence++;selected=null;file.value='';review.hidden=true;review.replaceChildren();
    save.disabled=pick.disabled=false;
  };
  const save=button('Export current theme',async()=>{
    if(disposed||saving||save.disabled)return;
    const n=++sequence;
    save.disabled=true;
    try{
      const result=await settings.exportFile();
      if(disposed||n!==sequence)return;
      if(!result.ok||!result.file){tell(result.message||'Theme export unavailable.');return}
      const url=URL.createObjectURL(new Blob([result.file],{type:'application/json'}));
      const link=el('a',{hidden:true,href:url,download:'superior-mi-theme.json'});
      try{document.body.append(link);link.click();tell('Theme download requested.')}
      finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000)}
    }catch{if(!disposed&&n===sequence)tell('Could not prepare the theme file.')}
    finally{if(!disposed&&n===sequence)save.disabled=false}
  },{className:'btn',text:'Export theme'});
  const pick=button('Import theme file',()=>{if(!disposed&&!saving){file.value='';file.click()}},
    {className:'btn',text:'Import theme'});
  async function preview(text,priorName){
    const n=++sequence;
    selected=null;
    review.hidden=true;review.replaceChildren();save.disabled=true;
    tell('Checking the theme file…');
    const result=await settings.reviewFile(text);
    if(disposed||n!==sequence)return;
    if(!result.ok||!result.preview){reset();tell(result.message||'Could not read this theme.');return}
    const data=result.preview;
    const field=el('input',{class:'field','aria-label':'Imported theme name',maxlength:32});
    field.value=priorName??data.incoming.name;
    const cancel=button('Cancel import',()=>{
      if(saving)return;reset();tell('Import cancelled.');pick.focus();
    },{className:'btn',text:'Cancel'});
    const revise=button('Review theme again',()=>preview(text,field.value),{className:'btn',text:'Review again'});
    revise.hidden=true;
    const add=button('Add to My themes',async()=>{
      if(disposed||saving||selected!==n)return;
      saving=true;field.disabled=add.disabled=pick.disabled=cancel.disabled=true;
      tell('Adding theme…');
      const result=await settings.addFile(text,field.value,data.revision);
      if(disposed||n!==sequence)return;
      saving=false;
      if(result.ok){
        reset();tell('Added to My themes. Choose Apply to use it.');pick.focus();return;
      }
      field.disabled=add.disabled=pick.disabled=cancel.disabled=false;
      revise.hidden=false;
      tell(result.message||'Could not add this theme. Review the file again.');
      field.focus();field.select();
    },{className:'btn primary'});
    selected=n;
    review.replaceChildren(compare(data),el('label',{},'Save a new copy as',field),
      el('div',{class:'toolbar'},add,cancel,revise));
    review.hidden=false;
    tell('Preview only. Adding a copy leaves your current theme unchanged.');
    field.focus();field.select();
  }
  file.addEventListener('change',async()=>{
    const input=file.files?.[0];
    if(!input||disposed||saving)return;
    reset();
    if(!input.size||input.size>THEME_FILE_LIMIT){tell('Choose a nonempty theme file up to 4 KB.');return}
    const n=sequence;save.disabled=true;
    try{
      const text=new TextDecoder('utf-8',{fatal:true}).decode(await input.arrayBuffer());
      if(!disposed&&n===sequence)await preview(text);
    }catch{if(!disposed&&n===sequence){reset();tell('Could not read this theme file.')}}
  });
  panel.append(el('section',{class:'theme-transfer','aria-label':'Theme files'},
    el('h2',{text:'Theme files'}),el('p',{text:'Download your current colors and style as a JSON file, or import a copy. No cloud connection needed.'}),
    el('div',{class:'toolbar'},save,pick,file),review,status));
  return ()=>{disposed=true;sequence++;selected=null;file.value='';review.replaceChildren()};
}
