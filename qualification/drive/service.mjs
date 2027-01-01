import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {nonce,origin,redirect,Issue,insist,themeRecord,parseId,digest,driveClient} from './drive.mjs';

const callback=new URL(redirect).pathname;
const cookie='smi_drive_dev';
const pageFiles=new Map([['/','index.html'],['/style.css','style.css'],['/page.js','page.js']]);
const types={html:'text/html',css:'text/css',js:'text/javascript'};
const ttl=5*60*1000;
const limit=24;
function headers(res){
  for(const [key,value] of Object.entries({
    'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Resource-Policy':'same-origin',
    'X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy':"default-src 'none'; connect-src 'self'; style-src 'self'; script-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
  }))res.setHeader(key,value);
}
function json(res,status,data){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));
}
async function body(req){
  let size=0,data=[];
  for await(const bytes of req){size+=bytes.length;insist(size<=12288,'The selected file is too large.');data.push(bytes)}
  const obj=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(data)));
  insist(obj&&typeof obj==='object'&&!Array.isArray(obj));return obj;
}
function withDeadline(promise){
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Issue('Google took too long to respond. Try again.')),20000)})])
    .finally(()=>clearTimeout(timer));
}
export function createDriveService({configuration,store,client=driveClient,testPort}){
  const local=testPort===undefined?origin:'http://127.0.0.1:'+testPort;
  insist(testPort===undefined||(client!==driveClient&&Number.isInteger(testPort)&&testPort>49151&&testPort<65536));
  const sessions=new Map();
  function clear(s){
    s.abort.abort();s.abort=new AbortController();
    s.grant=null;s.review=null;s.flow=null;s.busy=null;s.revision=nonce();s.note='';
  }
  function purge(){
    for(const [id,s] of sessions){
      if(Date.now()-s.touched>=3600000){clear(s);sessions.delete(id);continue}
      if(s.grant?.expires<=Date.now()){clear(s);s.note='The local Drive session expired.'}
      if(s.flow?.until<=Date.now())s.flow=null;
      if(s.review?.until<=Date.now())s.review=null;
    }
  }
  const timer=setInterval(purge,30000);timer.unref();
  function status(s){
    const g=s.grant,setup=configuration();
    return {ready:!!setup,project:setup?.project??null,revision:s.revision,note:s.note,connected:!!g,
      expires:g?.expires??null,
      label:g?.label??null,history:g?store.recent(g.owner):[],pending:g?store.pending(g.owner)?.id??null:null};
  }
  async function complete(s,params){
    const f=s.flow;
    if(!f||params.getAll('state').length!==1||params.get('state')!==f.state||f.until<=Date.now())return;
    s.flow=null;s.note='';
    const generation=s.revision,signal=s.abort.signal;
    const ok=()=>generation===s.revision&&s.attempt===f.attempt&&!signal.aborted&&Date.now()<f.until;
    try{
      insist(!params.has('error')&&params.getAll('code').length===1&&params.get('code')&&
        params.get('code').length<=4096&&!s.grant,'Google authorization cancelled or denied.');
      const c=configuration();
      insist(c?.id===f.config);
      const auth=await withDeadline(c.auth.redeem(params.get('code'),f.verifier));
      insist(ok());
      const identity=await client(auth,{active:ok,signal}).identity();
      insist(ok());
      clear(s);
      s.grant={...auth,...identity,project:c.project,owner:digest(JSON.stringify([c.id,identity.key]))};
    }catch(err){
      if(ok())s.note=err instanceof Issue?err.message:'Google could not verify this connection. Check the OAuth client and callback.';
    }
  }
  async function action(s,op,data){
    if(op==='status')return status(s);
    insist(data.revision===s.revision,'This view is out of date. Reload the page.');
    if(op==='end'){clear(s);s.note='Local session ended. Saved copies and Google permissions remain.';return status(s)}
    insist(!s.busy,'Another request is in progress.');
    const generation=s.revision,signal=s.abort.signal,key=nonce();
    const live=()=>generation===s.revision&&!signal.aborted;
    s.busy=key;
    try{
      if(op==='connect'){
        const c=configuration();
        insist(c&&!s.grant,'Check the Google setup and end any open session first.');
        // Replace abandoned choices and fence any older code exchange.
        s.flow=null;s.note='';
        const attempt=nonce();s.attempt=attempt;
        const state=nonce(),info=await c.auth.start(state);
        insist(live());
        s.flow={state,verifier:info.verifier,until:Date.now()+ttl,config:c.id,attempt};
        return {url:info.url};
      }
      const g=s.grant;
      const active=()=>live()&&!!g&&s.grant===g&&Date.now()<g.expires;
      insist(active(),'Connect your Google account again.');
      const api=client(g,{active,signal});
      const finish=result=>{insist(active());return result};
      const review=(kind,value)=>{
        const id=nonce();s.review={kind,id,value,until:Date.now()+ttl};
        return id;
      };
      const consume=kind=>{
        const r=s.review;
        insist(r&&r.id===data.id&&r.kind===kind&&r.until>Date.now());
        s.review=null;return r.value;
      };
      async function destination(){
        const identity=await api.identity();
        insist(active()&&identity.key===g.key&&identity.label===g.label,'Account changed. End this session and reconnect.');
        const root=await api.root();insist(active());return root;
      }
      if(op==='cancel'){if(s.review?.id===data.id)s.review=null;return status(s)}
      if(op==='preview'){
        s.review=null;
        insist(!store.pending(g.owner),'Check the previous upload first.');
        const local=themeRecord(data.file);
        return {id:review('create',local.bytes),theme:local.theme,size:Buffer.byteLength(local.bytes)};
      }
      if(op==='create'){
        const bytes=consume('create');
        insist(data.confirm===true&&!store.pending(g.owner));
        const parent=await destination(),id=await api.reserve();
        insist(active());
        store.begin(g.owner,id,parent,digest(bytes),Buffer.byteLength(bytes));
        try{
          await api.create(id,parent,bytes);insist(active());
          store.finish(g.owner,id,'matched');
        }catch{
          throw new Issue('Upload unconfirmed. Check the destination before sending another copy.');
        }
        return finish({saved:id});
      }
      if(op==='check'||op==='acknowledge'){
        const pending=store.pending(g.owner);
        insist(pending&&pending.id===data.id&&data.confirm===true);
        if(op==='acknowledge'){
          store.finish(g.owner,pending.id,'acknowledged');
          return {message:'Review closed. The previous copy may exist. Nothing was sent or removed.'};
        }
        const parent=await destination();
        insist(parent===pending.parent);
        const meta=await api.inspect(pending.id,parent);
        insist(active()&&meta.hash===pending.hash&&meta.size===pending.size,'Could not confirm an exact match. Nothing was sent.');
        store.finish(g.owner,pending.id,'matched');
        return {saved:pending.id};
      }
      if(op==='select'){
        s.review=null;
        const id=parseId(data.resource),parent=await destination();
        const meta=await api.inspect(id,parent);
        insist(active());
        return {id:review('read',{meta,parent}),resource:id,size:meta.size};
      }
      if(op==='read'){
        const {meta,parent}=consume('read');
        insist(data.confirm===true&&await destination()===parent);
        const result=await api.read(meta,parent);
        insist(active());
        return {id:review('download',result.bytes),theme:result.theme,resource:meta.id};
      }
      if(op==='download')return finish({file:consume('download')});
      throw new Issue('Unknown action.');
    }finally{if(s.busy===key)s.busy=null}
  }
  async function handle(req,res){
    headers(res);
    if(req.headers.host!==new URL(local).host||!req.url.startsWith('/')||req.url.startsWith('//')||req.url.length>8192){
      res.writeHead(403);res.end();return;
    }
    const url=new URL(req.url,local);
    if(url.origin!==local){res.writeHead(403);res.end();return}
    purge();
    const id=(req.headers.cookie??'').split('; ').find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const s=sessions.get(id);
    if(s)s.touched=Date.now();
    if(req.method==='GET'&&url.pathname===callback){
      if(s)await complete(s,url.searchParams);
      res.writeHead(303,{Location:'/'});res.end();return;
    }
    if(req.method==='GET'&&pageFiles.has(req.url)){
      const path=pageFiles.get(req.url);
      if(req.url==='/'&&!s){
        insist(sessions.size<limit,'Too many browser sessions.');
        const sid=nonce(),session={touched:Date.now(),abort:new AbortController()};
        clear(session);sessions.set(sid,session);
        res.setHeader('Set-Cookie',cookie+'='+sid+'; HttpOnly; SameSite=Lax; Path=/');
      }
      const bytes=readFileSync(new URL('./web/'+path,import.meta.url));
      res.writeHead(200,{'Content-Type':types[path.split('.').pop()]+'; charset=utf-8'});res.end(bytes);return;
    }
    if(!s||req.method!=='POST'||req.headers.origin!==local||req.headers['x-smi-drive']!=='1'||
      req.headers['content-type']!=='application/json'||!/^\/api\/[a-z]+$/.test(req.url)){
      json(res,403,{error:'Open the Drive page again.'});return;
    }
    const input=await body(req);
    const output=await action(s,req.url.slice(5),input);
    json(res,200,output);
  }
  const server=createServer({requestTimeout:20000,headersTimeout:10000,maxHeaderSize:16384},(req,res)=>{
    handle(req,res).catch(err=>{
      if(!res.headersSent)json(res,400,{error:err instanceof Issue?err.message:'Request could not be completed. Check your connection and try again.'});
      else res.destroy();
    });
  });
  server.on('close',()=>{clearInterval(timer);for(const s of sessions.values())clear(s);sessions.clear()});
  return server;
}
