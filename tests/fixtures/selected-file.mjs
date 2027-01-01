// Offline model for one user-approved transfer. Only the test harness can
// supply the trusted selection, clock, active session and upstream adapter.
// No persisted grants, provider credentials or network requests.
import {readTheme,exportTheme} from '../../extension/engine/theme-file.js';

const keys=['subject','session','workspace','app','provider','account','resource','action','revision'];
const problem=status=>({ok:false,status});
const plainId=s=>typeof s==='string'&&s.length>0&&s.trim()===s&&s!=='*';
export function selectedFile(selection,{current,now,adapter}){
  const grant=Object.freeze({...selection}),created=now();
  const read=grant.action==='open';
  if(!Number.isSafeInteger(created)||!Number.isSafeInteger(grant.expires)||created>=grant.expires||
    grant.version!==1||grant.confirmed!==true||grant.app!=='appearance'||
    !keys.every(k=>plainId(grant[k]))||(!read&&grant.action!=='create')||
    (read?grant.revision==='absent':grant.revision!=='absent')||
    (read?grant.file!==undefined:!readTheme(grant.file).ok))throw Error('Invalid file selection');
  let state='ready',disconnected=false,revocation='none';
  const allowed=()=>{
    const context=current(),time=now();
    return !disconnected&&Number.isSafeInteger(time)&&time>=created&&time<grant.expires&&
      context?.active===true&&keys.every(key=>context[key]===grant[key]);
  };
  const stop=()=>{state='ended';return problem('stopped')};
  // A queued transfer is a one-shot closure. It accepts no caller-selected
  // destination or replacement contents. Check again before dispatch and
  // before handing data to the view, including after asynchronous replies.
  function queue(){
    if(state!=='ready'||!allowed()){if(state==='ready')stop();return null}
    state='queued';
    return async function run(){
      if(state!=='queued')return problem('stopped');
      if(!allowed())return stop();
      state='sent';
      const {provider,account,resource,revision}=grant;
      const ref={provider,account,resource,revision};
      let result;
      try{
        result=read?await adapter.open(ref):await adapter.create(ref,grant.file);
      }catch{
        state='ended';
        return problem(read?'unavailable':'check-destination');
      }
      state='ended';
      if(!allowed())return problem(read?'stopped':'check-destination');
      if(result?.status==='conflict')return problem('choose-again');
      if(result?.status!=='ok'||!plainId(result.revision)||result.revision==='absent')
        return problem(read?'unavailable':'check-destination');
      if(!read)return {ok:true,status:'created'};
      if(result.revision!==revision)return problem('choose-again');
      const parsed=readTheme(result.file);
      return parsed.ok?{ok:true,status:'preview',file:exportTheme(parsed.theme)}:problem('invalid');
    };
  }
  async function disconnect(){
    disconnected=true;
    if(state!=='sent')state='ended';
    if(revocation==='revoked'||revocation==='revoking')return;
    if(revocation==='review-required'||adapter.revocationMode!=='exact-idempotent'){
      revocation='review-required';return;
    }
    revocation='revoking';
    try{
      const ok=await adapter.revoke({provider:grant.provider,account:grant.account});
      revocation=ok===true?'revoked':'pending';
    }catch{revocation='pending'}
  }
  return Object.freeze({queue,disconnect,inspect:()=>({state,disconnected,revocation})});
}
