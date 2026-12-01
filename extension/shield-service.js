import {SHIELD_KEY,OWNED_RULE_IDS,normalizeShield,shieldRules,changeShield,shieldStatus} from "./shield.js";
let queue=Promise.resolve(),startupError=null;
const load=async()=>normalizeShield((await chrome.storage.local.get(SHIELD_KEY))[SHIELD_KEY]);
const rules=async()=>chrome.declarativeNetRequest.getDynamicRules();
async function applyRules(config){
 const current=await rules(),old=current.filter(r=>OWNED_RULE_IDS.includes(r.id));
 await chrome.declarativeNetRequest.updateDynamicRules({removeRuleIds:old.map(r=>r.id),addRules:shieldRules(config)});
 return old;
}
function enqueue(fn){const run=queue.then(fn);queue=run.catch(()=>{});return run;}
const ready=enqueue(async()=>{try{await applyRules(await load());}catch(e){startupError=String(e.message??e).slice(0,200);}});
export function handleShield(message){return enqueue(async()=>{
 await ready;let config=await load();
 if(message.type==="shield.configure"){
  const next=changeShield(config,message.operation),old=await applyRules(next);
  try{await chrome.storage.local.set({[SHIELD_KEY]:next});}
  catch(e){try{await chrome.declarativeNetRequest.updateDynamicRules({removeRuleIds:[...OWNED_RULE_IDS],addRules:old});}catch(rollback){startupError="Rule rollback failed: "+String(rollback.message).slice(0,150);}throw e;}
  config=next;startupError=null;
 }else if(message.type!=="shield.status")throw Error("Unknown Shield operation");
 return {shield:shieldStatus(config,await rules(),startupError)};
});}
