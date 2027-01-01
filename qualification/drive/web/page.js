'use strict';
const el=id=>document.getElementById(id);
const show=(id,on)=>{el(id).hidden=!on};
const put=(id,text)=>{el(id).textContent=text};
let state=null,review=null,busy=false,epoch=0,expiry;
const filename='superior-mi-theme.json';
function note(text='',problem=false){
  el('message').classList.toggle('problem',problem);put('message',text);show('message',!!text);
}
async function post(op,fields={}){
  const response=await fetch('/api/'+op,{method:'POST',cache:'no-store',credentials:'same-origin',
    headers:{'Content-Type':'application/json','X-SMI-Drive':'1'},
    body:JSON.stringify({...fields,revision:state?.revision})});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||'This operation could not be completed.');
  return data;
}
function erase(){
  review=null;el('resource').value='';el('input').value='';
  for(const id of ['details','title','values','reviewkind','confirm'])put(id,'');
  show('review',false);show('accept',false);
  el('swatch').getContext('2d').clearRect(0,0,760,172);
}
function layout(){
  show('start',!review&&!state.pending);
  show('recent',!review&&state.history.length>0&&!state.pending);
  show('pending',!!state.pending);
  show('review',!!review);
}
function render(s){
  if(state?.revision!==s.revision)erase();
  state=s;
  clearTimeout(expiry);
  if(s.connected)expiry=setTimeout(()=>location.reload(),Math.max(500,s.expires-Date.now()+150));
  put('state',s.connected?'Connected':s.ready?'Ready to connect':'Setup required');
  show('setup',!s.ready);show('connect',s.ready&&!s.connected);show('connected',s.connected);
  put('project',s.project||'');put('account',s.label||'');put('pendingid',s.pending||'');
  const history=el('history');history.replaceChildren();
  for(const record of s.history){
    const row=document.createElement('div'),name=document.createElement('span');
    row.className='receipt';name.textContent=new Date(record.created).toLocaleString()+
      (record.status==='matched'?' · Confirmed':' · Unconfirmed');
    const id=document.createElement('code');id.textContent=record.id;name.append(id);
    const select=document.createElement('button');select.textContent='Check file';
    select.onclick=()=>perform(()=>openRemote(record.id));row.append(name,select);history.append(row);
  }
  layout();
}
function draw(t){
  const ctx=el('swatch').getContext('2d');
  ctx.fillStyle=t.back;ctx.fillRect(0,0,760,172);
  ctx.fillStyle=t.edge;ctx.fillRect(23,20,714,132);
  ctx.fillStyle=t.surface;ctx.fillRect(25,22,710,128);
  ctx.fillStyle=t.title;ctx.fillRect(25,22,710,41);
  ctx.fillStyle=t.ink;ctx.font='bold 24px Segoe UI, sans-serif';ctx.fillText(t.name,43,51);
  ctx.font='26px Segoe UI, sans-serif';ctx.fillText('Desktop',44,114);
  [t.back,t.title,t.ink,t.gold,t.accent].forEach((v,i)=>{ctx.fillStyle=v;ctx.fillRect(430+56*i,86,43,43)});
}
function present(kind,r){
  review={kind,id:r.id};layout();
  const save=kind==='create',check=kind==='read';
  put('reviewkind',save?'Local file → My Drive':check?'My Drive → Preview':'Preview → Downloads');
  put('title',save?'Save a new copy?':check?'Read this theme?':'Download a local copy?');
  put('details',save?state.label+' · My Drive / '+filename+' · '+r.size+' bytes. Existing files stay unchanged.':
    check?state.label+' · '+filename+' · '+r.size+' bytes. File ID '+r.resource:
    'After downloading, open Appearance → My themes → Import theme in Desktop. Saving and applying are separate choices.');
  show('swatch',!!r.theme);
  if(r.theme){
    const t=r.theme;draw(t);
    put('values',t.name+' · '+t.wall+' wallpaper · '+t.frame+' frame · '+t.opacity+'% opacity · '+t.text+'% text');
  }else put('values','Only the file details have been checked so far.');
  put('confirm',save?'Save to My Drive':check?'Read and preview':'Download theme');
  el('title').focus();
}
function controls(on){
  for(const n of document.querySelectorAll('button,input'))if(n.id!=='end')n.disabled=on;
}
async function perform(fn){
  if(busy)return;
  const local=epoch;busy=true;controls(true);note();
  try{await fn(()=>local===epoch)}
  catch(e){
    if(local!==epoch)return;
    erase();
    try{const s=await post('status');if(local===epoch)render(s)}
    catch{show('connected',false);put('state','Unavailable')}
    if(local===epoch)note(e.message||'Transfer unavailable.',true);
  }finally{if(local===epoch){busy=false;controls(false)}}
}
async function refresh(){
  const s=await post('status');render(s);
  if(s.note)note(s.note);
}
async function openRemote(resource){
  const local=epoch,r=await post('select',{resource});
  if(local===epoch)present('read',r);
}
el('copy').onclick=()=>perform(async()=>{await navigator.clipboard.writeText(el('redirect').textContent);note('Redirect copied.')});
el('check').onclick=()=>perform(async()=>{await refresh();if(!state.ready)note('Client not found or callback mismatch. Check the filename and Web application redirect.',true)});
el('authorize').onclick=()=>perform(async()=>{
  const {url}=await post('connect');
  if(new URL(url).origin!=='https://accounts.google.com')throw new Error('Unexpected authorization destination.');
  location.assign(url);
});
el('end').onclick=async()=>{
  epoch++;busy=true;controls(true);el('end').disabled=true;
  erase();show('connected',false);note();
  try{const result=await post('end');render(result);note(result.note)}
  catch{note('Could not confirm the session ended. Reload this page to check.',true)}
  finally{busy=false;controls(false);el('end').disabled=false}
};
el('input').onchange=()=>perform(async live=>{
  const file=el('input').files[0];el('input').value='';
  if(!file)return;
  if(!file.size||file.size>4096)throw new Error('Select a nonempty theme file up to 4 KB.');
  const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
  if(!live())return;
  const r=await post('preview',{file:text});if(live())present('create',r);
});
el('select').onsubmit=event=>{event.preventDefault();perform(()=>openRemote(el('resource').value.trim()))};
el('cancel').onclick=()=>perform(async live=>{
  const r=await post('cancel',{id:review.id});if(!live())return;
  erase();render(r);note('Cancelled. No file was created or downloaded.');
});
async function saved(id,live){
  const s=await post('status');if(!live())return;
  erase();render(s);note('Copy confirmed in My Drive. File ID '+id);
}
el('confirm').onclick=()=>perform(async live=>{
  const {kind,id}=review;
  const result=await post(kind,{id,confirm:true});if(!live())return;
  if(kind==='read')present('download',result);
  else if(kind==='create')await saved(result.saved,live);
  else{
    const url=URL.createObjectURL(new Blob([result.file],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download=filename;
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
    erase();layout();note('Download requested. Open My themes in Desktop to import your copy.');
  }
});
el('verify').onclick=()=>perform(async live=>{
  const result=await post('check',{id:state.pending,confirm:true});if(live())await saved(result.saved,live);
});
el('ack').onclick=()=>show('accept',true);el('ackcancel').onclick=()=>show('accept',false);
el('ackconfirm').onclick=()=>perform(async live=>{
  const {message}=await post('acknowledge',{id:state.pending,confirm:true});
  if(live()){await refresh();note(message)}
});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&!busy)perform(refresh);
});
perform(refresh);
