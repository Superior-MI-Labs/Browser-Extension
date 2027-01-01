// Disposable Desktop/Platform qualification only. Nothing here serves a route,
// accepts browser messages, connects a provider or belongs in a runtime bundle.
// The harness supplies independently verified synthetic observations. The real
// Platform policy and transaction handles are pinned in paired-connections.mjs.
import {createHash} from 'node:crypto';
import {selectedFile} from './selected-file.mjs';

const ref='fixture:appearance-transfers:v1';
const hash=value=>createHash('sha256').update(value,'utf8').digest('hex');
const valid=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(value);
const match=(a,b,fields)=>fields.every(k=>a[k]===b[k]);
const owner=['environment','subject','client','audience','provider','account'];
const scope=[...owner,'consent','session','workspace','app','resource','action','revision'];
const stopped=()=>({ok:false,status:'stopped'});
const unknown=()=>({ok:false,status:'check-destination'});
function requireThat(value){if(!value)throw Error('Unavailable or unapproved trial operation')}
function binding(c){
  return {environment:c.environment,account:c.subject,client:c.client,audience:c.audience,
    consent:c.consent,context:'personal',owner:c.app,resource:c.resource,
    operation:c.action,installation:null};
}
function active(c,time){
  return c?.active===true&&c.authority?.identity===true&&c.authority?.accountActive===true&&
    Number.isSafeInteger(c.tokenExpiresAt)&&c.tokenExpiresAt>time&&
    owner.every(k=>valid(c[k]))&&c.provider==='memory'&&valid(c.consent);
}

// One bounded encrypted test journal per disposable store. Never use an
// account schema. Reserve enough room at admission for all terminal events.
export function fileTrial({ledger,policy,now,current,adapter}){
  function clock(){
    const n=now();requireThat(Number.isSafeInteger(n)&&n>=0);return n;
  }
  const provision=()=>ledger.run(async tx=>{
    requireThat(await tx.empty());
    await tx.put('flow',ref,{v:1,watermark:clock(),links:[],jobs:[]},Number.MAX_SAFE_INTEGER);
  });
  function transaction(fn){
    return ledger.run(async tx=>{
      const journal=await tx.get('flow',ref),time=clock();
      requireThat(journal?.v===1&&time>=journal.watermark);
      const before=JSON.stringify(journal);
      const result=fn(journal,time);
      journal.watermark=time;
      if(JSON.stringify(journal)!==before)await tx.put('flow',ref,journal,Number.MAX_SAFE_INTEGER);
      return result;
    });
  }
  function permitted(job,c,time){
    return active(c,time)&&match(job.target,c,scope)&&policy.evaluateFixture({
      ledger:{read:id=>id===job.grant.id?job.grant:null},grantId:job.grant.id,
      expectedVersion:1,binding:binding(c),now:time,tokenExpiresAt:c.tokenExpiresAt,
      authority:c.authority
    }).allowed===true;
  }
  function linkFor(j,c){return j.links.find(l=>match(l,c,[...owner,'consent']))}
  function approve(){
    // Snapshot the first-party review before any asynchronous work. Store a
    // digest of the reviewed create, never the document, credentials or token.
    const candidate=current();
    requireThat(candidate&&scope.every(k=>valid(candidate[k]))&&valid(candidate.decision));
    const {confirmed,expires,decision:id,file}=candidate;
    const target=Object.fromEntries(scope.map(k=>[k,candidate[k]]));
    const checked=selectedFile({...target,expires,confirmed,file,version:1},{now,current,adapter});
    requireThat(checked.queue());
    return transaction((j,time)=>{
      const c=current();
      requireThat(j.jobs.length<12&&!j.jobs.some(x=>x.grant.id===id)&&
        c?.decision===id&&c.confirmed===true&&c.file===file&&c.expires===expires&&c.recent===true);
      const grant=policy.createFixtureLedger().create({id,binding:binding(target),createdAt:time,expiresAt:expires},confirmed);
      const job={target,grant,body:file===undefined?null:hash(file),state:'queued',events:[['approved',time]]};
      requireThat(permitted(job,c,time));
      let link=linkFor(j,target);
      if(!link){
        // Only one owner of this upstream consent. Never attach a pending
        // disconnect to a replacement connection for the same provider account.
        requireThat(!j.links.some(l=>l.consent===c.consent||
          (l.provider===c.provider&&l.account===c.account&&l.status!=='revoked')));
        link={...Object.fromEntries(owner.map(k=>[k,target[k]])),consent:target.consent,status:'connected'};
        j.links.push(link);
      }
      requireThat(link.status==='connected');
      j.jobs.push(job);
      return id;
    });
  }
  function transition(job,state,time){
    job.state=state;job.events.push([state,time]);
  }
  async function send(id,file){
    // Committing "sent" spends the selection once, before any simulated I/O.
    // A crash at this boundary can strand a transfer, never duplicate a create.
    let claim;
    try{
      claim=await transaction((j,time)=>{
        const job=j.jobs.find(x=>x.grant.id===id);
        if(job?.state!=='queued'||linkFor(j,job.target)?.status!=='connected')return null;
        const c=current();
        // An unrelated caller cannot consume someone else's selection. A
        // negative owner observation for this selection retires it permanently.
        if(!c||!match(job.target,c,scope))return null;
        if(!permitted(job,c,time)){transition(job,'stopped',time);return null}
        if(job.body===null?file!==undefined:typeof file!=='string'||file.length>4096||hash(file)!==job.body)return null;
        transition(job,'sent',time);return job;
      });
    }catch{return stopped()}
    if(!claim)return stopped();
    const create=claim.target.action==='create';
    let result;
    try{
      const check=()=>{const c=current();return permitted(claim,c,clock())?c:null};
      const run=selectedFile({...claim.target,version:1,confirmed:true,expires:claim.grant.expiresAt,file},
        {now,current:check,adapter}).queue();
      result=run?await run():stopped();
    }catch{result=create?unknown():stopped()}
    try{
      const accepted=await transaction((j,time)=>{
        const job=j.jobs.find(x=>x.grant.id===id);
        if(job?.state!=='sent'||linkFor(j,job.target)?.status!=='connected')return false;
        const ok=permitted(job,current(),time);
        transition(job,ok?result.status:create?'check-destination':'stopped',time);
        return ok;
      });
      if(accepted&&permitted(claim,current(),clock()))return result;
    }catch{}
    return create?unknown():stopped();
  }
  function disconnect(confirmed){
    const snapshot=current();
    requireThat(confirmed===true&&active(snapshot,clock())&&snapshot.recent===true);
    const request=Object.fromEntries([...owner,'consent','session'].map(k=>[k,snapshot[k]]));
    return transaction((j,time)=>{
      const c=current();
      requireThat(active(c,time)&&valid(c.session)&&c.recent===true&&match(request,c,[...owner,'consent','session']));
      const link=linkFor(j,request);
      requireThat(link);
      if(link.status!=='connected')return link.status;
      link.status=adapter.revocationMode==='exact-idempotent'?'pending':'review-required';
      link.disconnectedAt=time;
      for(const job of j.jobs){
        if(linkFor(j,job.target)!==link)continue;
        job.grant.revoked=true;job.grant.version++;
        if(job.state==='queued')job.state='stopped';
        if(job.state==='sent')job.state=job.target.action==='create'?'check-destination':'stopped';
        job.events.push(['revoked',time]);
      }
      return link.status;
    });
  }
  // The fixture provider supports idempotent revocation of one exact consent.
  // A failed or lost response stays pending. No data operation is retried.
  let draining;
  async function drain(){
    if(adapter.revocationMode!=='exact-idempotent')return;
    const pending=await transaction(j=>j.links.filter(l=>l.status==='pending')
      .map(({provider,account,consent})=>({provider,account,consent})));
    for(const request of pending){
      if(adapter.revocationMode!=='exact-idempotent')return;
      let done=false;
      try{done=await adapter.revoke({...request})===true}catch{}
      if(!done)continue;
      await transaction((j,time)=>{
        const link=j.links.find(l=>match(l,request,['provider','account','consent']));
        if(link?.status==='pending'){link.status='revoked';link.completedAt=time}
      });
    }
  }
  function reconcile(){return draining??=drain().finally(()=>{draining=undefined})}
  function status(){
    return transaction((j,time)=>{
      const c=current();requireThat(active(c,time)&&c.authority.membership===true&&
        c.authority.clientPolicy===true&&valid(c.workspace)&&c.app==='appearance');
      const link=linkFor(j,c);
      if(!link)return {connection:'absent',transfers:[]};
      const transfers=j.jobs.filter(x=>linkFor(j,x.target)===link&&x.target.workspace===c.workspace&&x.target.app===c.app)
        .map(x=>({action:x.target.action,state:x.state==='sent'?(x.target.action==='create'?'check-destination':'stopped'):
          x.state==='queued'&&time>=x.grant.expiresAt?'expired':x.state}));
      return {connection:link.status,transfers};
    });
  }
  return Object.freeze({provision,approve,send,disconnect,reconcile,status});
}
