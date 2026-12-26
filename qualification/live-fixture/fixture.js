// Operator-only page: no network at startup, no storage, no content scripts,
// no runtime messages or automatic connection. The browser owns the sign-in UI.
import {prepareStagingRebuildAccountCheck} from "./rebuild-account-check.js";
import {CALLBACK_PATH,FIXTURE_ID,STAGING_ISSUER,STAGING_RESOURCE,redirectFor} from "./oauth-transaction.js";
const $=id=>document.getElementById(id),run=$("run"),cancel=$("cancel"),choice=$("case"),status=$("status");
const routes=new Map([
 [STAGING_ISSUER+"/oauth2/token","POST"],
 [STAGING_RESOURCE+"/a","GET"],[STAGING_RESOURCE+"/b","GET"],
 [new URL("/.well-known/oauth-protected-resource"+new URL(STAGING_RESOURCE).pathname,STAGING_RESOURCE).href,"GET"]
]);
const actualRedirect=chrome.identity.getRedirectURL(CALLBACK_PATH);
const valid=chrome.runtime.id===FIXTURE_ID&&actualRedirect===redirectFor(FIXTURE_ID);
let used=false,controller=null;
function sync(){run.disabled=!valid||used||!["a","b"].includes(choice.value);cancel.disabled=!controller;choice.disabled=used;}
status.textContent=valid?"Ready locally. Only continue when the isolated staging window is confirmed open.":"Unexpected fixture identity; no test can run.";
choice.addEventListener("change",sync);sync();
function boundedFetch(url,options){
 if(routes.get(url)!==options.method||options.redirect!=="error"||options.credentials!=="omit")throw Error("Unexpected fixture request");
 return fetch(url,options);
}
async function signIn(url){
 const u=new URL(url);
 if(u.origin!==STAGING_ISSUER||u.pathname!=="/oauth2/authorize"||u.hash||u.username||u.password)throw Error("Unexpected qualification login");
 return chrome.identity.launchWebAuthFlow({url,interactive:true});
}
run.addEventListener("click",async()=>{
 if(run.disabled)return;
 const expectedCase=choice.value;
 used=true;controller=new AbortController();const signal=controller.signal;sync();
 try{
  await navigator.locks.request("smi-rebuild-qualification", {ifAvailable:true}, async lock=>{
  if(!lock||signal.aborted)throw Error("Another test is running or cancelled");
  status.textContent="Checking exact staging binding…";
  const check=await prepareStagingRebuildAccountCheck({runtimeId:chrome.runtime.id,actualRedirect,fetchImpl:boundedFetch,signal});
  status.textContent="Complete sign-in for the assigned account in the provider window.";
  const result=await check.run({expectedCase,launch:signIn,signal});
  if(signal.aborted)throw Error("Cancelled");
  status.textContent="PASS: profile "+result.matchedCase.toUpperCase()+" matched; opposite account case denied. No device enrolled or remote access granted.";
  });
 }catch{
  status.textContent=signal.aborted?"Cancelled. No qualification evidence recorded.":"Not qualified. Wrong account, closed window, provider or gateway error, or an unexpected receipt. Do not record a pass.";
 }finally{controller=null;sync();}
});
cancel.addEventListener("click",()=>{controller?.abort();status.textContent="Cancelled; close any remaining provider window. No qualification evidence recorded.";});
window.addEventListener("pagehide",()=>controller?.abort(),{once:true});
