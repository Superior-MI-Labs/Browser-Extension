/** Worker-owned workspace selection. No caller-selected principal, storage key,
 * authentication provider, or executable operation. Account activation is an
 * INTERNAL adapter handoff; the storage-only build supplies no account adapter. */
export const WORKSPACE_SELECTION_KEY='smi.framework.selection.v1';
export const ACCOUNT_STATE_PREFIX='smi.framework.personal.v1.';
export const DEFAULT_LOCAL_EPOCH='local-v1';
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const subject=/^[A-Za-z0-9_-]{1,160}$/;
const changed=()=>({ok:false,code:'workspace-changed',message:'Workspace changed. Reload the desktop.'});
const locked=()=>({ok:false,code:'workspace-locked',message:'Account workspace is locked. Verify your account or explicitly choose local access.'});
const unavailable=()=>({ok:false,code:'workspace-unavailable',message:'Workspace selection is unavailable. No other workspace has been opened.'});
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const initial=Object.freeze({schema:1,mode:'local',epoch:DEFAULT_LOCAL_EPOCH});
function decodeSelection(raw){
  if(raw===undefined)return initial;
  return plain(raw)&&Object.keys(raw).length===3&&raw.schema===1&&
    ['local','account'].includes(raw.mode)&&typeof raw.epoch==='string'&&id.test(raw.epoch)?
    Object.freeze({schema:1,mode:raw.mode,epoch:raw.epoch}):null;
}
const same=(a,b)=>!!a&&!!b&&a.mode===b.mode&&a.epoch===b.epoch;
const newSelection=mode=>Object.freeze({schema:1,mode,epoch:crypto.randomUUID()});
const validPrincipal=scope=>{
  if(!plain(scope)||typeof scope.subject!=='string'||!subject.test(scope.subject)||typeof scope.issuer!=='string')return false;
  try{const u=new URL(scope.issuer);return u.protocol==='https:'&&u.origin===scope.issuer;}catch{return false;}
};
async function accountPartition(scope){
  if(!validPrincipal(scope))throw Error('Invalid account scope');
  const bytes=new TextEncoder().encode(JSON.stringify([scope.issuer,scope.subject]));
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
  return ACCOUNT_STATE_PREFIX+digest;
}
const accountRestricted=type=>type.startsWith('backup.')||type.startsWith('recovery.');
const guardRepository=(repository,check)=>{
  const out={};
  for(const key of ['load','save','loadArchive','saveArchive'])if(typeof repository[key]==='function'){
    out[key]=async(...args)=>{
      if(!check())throw Error('Workspace changed');
      const value=await repository[key](...args);
      if(!check())throw Error('Workspace changed');
      return value;
    };
  }
  return out;
};

/** One router queue coordinates scoped durable operations. Interactive OAuth
 * must run OUTSIDE it. beginAccount() persists the locked selection before
 * the provider opens; attachAccount() accepts only the session's current lease.
 * Transitions fence immediately, even while an old write is in flight. An
 * already-started write may finish in its original immutable partition only. */
export function createWorkspaceRouter({selectionRepository,localRepository,accountRepository,makeAuthority,accountSession=null}){
  let tail=Promise.resolve(),selection=null,current=null,generation=0,pending=0,faulted=false;
  const queue=fn=>{const p=tail.then(fn);tail=p.catch(()=>{});return p;};
  const close=()=>{const prior=current;current=null;prior?.authority.suspend();};
  function fence(){generation++;close();return generation;}
  async function readSelection(){
    let raw;
    try{raw=await selectionRepository.load();}
    catch(e){fence();throw e;} // A transient read failure must dispose the active account.
    const next=decodeSelection(raw);
    if(!next||selection&&!same(selection,next)){fence();faulted=true;throw Error('Workspace selection changed unexpectedly');}
    selection=next;return next;
  }
  const isCurrent=ctx=>!!ctx&&current===ctx&&ctx.generation===generation&&pending===0&&!faulted&&
    (ctx.mode==='local'||accountSession?.scopeIsCurrent(ctx.scope)===true);
  function open(mode,repo,scope=null){
    const ctx={mode,generation,scope,authority:null};
    current=ctx;
    const access=()=>isCurrent(ctx);
    try{ctx.authority=makeAuthority({repository:guardRepository(repo,access),access,mode});}
    catch(e){current=null;throw e;}
    return ctx;
  }
  function transition(mode,fn){
    const epoch=fence();pending++;
    return queue(async()=>{
      try{
        // Multiple rapidly requested transitions do not race storage writes.
        if(epoch!==generation)return changed();
        if(mode==='account'&&(!accountSession||typeof accountRepository!=='function'))return locked();
        if(faulted)return unavailable();
        await readSelection();
        if(epoch!==generation)return changed();
        await fn?.();
        if(epoch!==generation)return changed();
        const next=newSelection(mode);
        await selectionRepository.save(next);
        selection=next;faulted=false;
        if(epoch!==generation)return changed();
        return {ok:true,workspace:{mode,epoch:next.epoch}};
      }catch{faulted=true;return unavailable();}
      finally{pending--;}
    });
  }
  // Internal only. No message handler may invoke either account transition.
  function beginAccount(){return accountSession?transition('account',()=>accountSession.signOut()):Promise.resolve(locked());}
  function lockAccount(){return accountSession?transition('account',()=>accountSession.signOut()):Promise.resolve(locked());}
  function attachAccount(){
    const epoch=fence();pending++;
    return queue(async()=>{
      try{
        if(epoch!==generation||faulted||!accountSession||typeof accountRepository!=='function')return locked();
        const selected=await readSelection();
        if(selected.mode!=='account'||epoch!==generation)return locked();
        const scope=await accountSession.acquireScope();
        if(!scope||!validPrincipal(scope)||!accountSession.scopeIsCurrent(scope)||epoch!==generation)return locked();
        const key=await accountPartition(scope);
        if(!accountSession.scopeIsCurrent(scope)||epoch!==generation)return locked();
        const repo=accountRepository(key);
        const next=newSelection('account');
        await selectionRepository.save(next);selection=next;
        if(!accountSession.scopeIsCurrent(scope)||epoch!==generation)return locked();
        open('account',repo,scope);
        return {ok:true,workspace:{mode:'account',epoch:next.epoch}};
      }catch{faulted=true;close();return unavailable();}
      finally{pending--;}
    });
  }
  function returnLocal(){
    return transition('local',async()=>{if(accountSession)await accountSession.signOut();});
  }
  function run(message){
    // Reject attempts to supply authority or scope through the renderer channel.
    if(!plain(message)||typeof message.type!=='string'||
      ['principal','subject','issuer','partition','storageKey','accountKey'].some(key=>Object.hasOwn(message,key)))
      return Promise.resolve({ok:false,message:'Invalid workspace request.'});
    // This explicit path is only for a verified-current locked-screen ticket.
    if(message.type==='workspace.useLocal'){
      const requestedGeneration=generation;
      // The worker can be stopped while a user is viewing the locked screen.
      // Re-read the durable marker rather than relying on a prior boot in this
      // worker. No account partition is read during this check.
      return queue(async()=>{
        if(faulted||pending||current||requestedGeneration!==generation)return false;
        try{
          const marker=await readSelection();
          return marker.mode==='account'&&message.workspaceEpoch===marker.epoch&&
            requestedGeneration===generation&&!pending&&!current;
        }catch{return false;}
      }).then(valid=>valid&&requestedGeneration===generation&&!pending&&!current?returnLocal():changed());
    }
    const requestedGeneration=generation;
    return queue(async()=>{
      if(pending||requestedGeneration!==generation)return changed();
      if(faulted)return unavailable();
      let chosen;
      try{chosen=await readSelection();}catch{return unavailable();}
      if(pending||requestedGeneration!==generation)return changed();
      const workspace={mode:chosen.mode,epoch:chosen.epoch};
      // A fresh worker MUST NOT implicitly open the former user's account
      // or show local workspace data. Only the trusted adapter may attach.
      if(chosen.mode==='account'){
        if(!current||current.mode!=='account'||!isCurrent(current)){
          close();return {...locked(),workspace};
        }
        let scope;
        try{scope=await accountSession.acquireScope();}catch{scope=null;}
        if(pending||requestedGeneration!==generation)return changed();
        if(!scope||!isCurrent(current)||scope.issuer!==current.scope.issuer||scope.subject!==current.scope.subject){
          fence();return {...locked(),workspace};
        }
      }
      if(pending||requestedGeneration!==generation)return changed();
      // Boot and recovery inspection can discover the current ticket. Every
      // subsequent command/read, including recovery writes, must present it.
      if(!['boot','recovery.inspect'].includes(message.type)&&message.workspaceEpoch!==chosen.epoch)return changed();
      if(chosen.mode==='account'&&accountRestricted(message.type))
        return {ok:false,message:'Account backup and recovery are not enabled.',workspace};
      // Account exit is handled by the separate identity lane, not local entry.
      if(chosen.mode==='account'&&['session.enter','session.exit'].includes(message.type))
        return {ok:false,message:'Use the account session controls.',workspace};
      if(!current){
        if(chosen.mode!=='local')return {...locked(),workspace};
        try{open('local',localRepository);}catch{return unavailable();}
      }
      const ctx=current;
      let result;
      try{result=await ctx.authority.run(message);}catch{return unavailable();}
      if(!isCurrent(ctx)){close();return changed();}
      return {...result,workspace};
    });
  }
  return Object.freeze({run,beginAccount,attachAccount,lockAccount,returnLocal});
}
