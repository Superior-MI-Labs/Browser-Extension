// Only a profile-local, bounded restoration preference. Never an access token,
// refresh token, login flag or independent grant. A fresh matching provider
// receipt is required before the router will attach the account partition.
export const REMEMBERED_KEY='smi.account.remembered.v1';
export const AUTO_ATTEMPT_KEY='smi.account.restore-attempt.v1';
export const REMEMBER_MS=7*24*60*60*1000;
const partitionPattern=/^smi\.framework\.personal\.v1\.[0-9a-f]{64}$/;
export function createRememberedAccount({repository,attempts,now=Date.now}){
 let tail=Promise.resolve();
 const queue=fn=>{const result=tail.then(fn);tail=result.catch(()=>{});return result;};
 async function read(){
  const v=await repository.load(),at=now();
  return v&&Object.keys(v).length===3&&v.schema===1&&typeof v.partition==='string'&&partitionPattern.test(v.partition)&&
    Number.isSafeInteger(v.expiresAt)&&v.expiresAt>at&&v.expiresAt<=at+REMEMBER_MS?Object.freeze({...v}):null;
 }
 return Object.freeze({
  read:()=>queue(read),
  save:partition=>queue(async()=>{
   if(typeof partition!=='string'||!partitionPattern.test(partition))throw Error('Invalid account restoration preference');
   await repository.save({schema:1,partition,expiresAt:now()+REMEMBER_MS});
   await attempts.reset();
  }),
  forget:()=>queue(async()=>{
   // An acknowledged durable non-authorizing marker supersedes any prior preference.
   await repository.save({schema:1,disabled:true});
   await attempts.reset();
  }),
  claimAutomatic:()=>queue(async()=>{
   const remembered=await read();
   if(!remembered||await attempts.load()!==undefined)return null;
   await attempts.mark();
   return remembered;
  }),
  // Successful restoration does not extend the original seven-day consent.
  restored:()=>queue(()=>attempts.reset())
 });
}
