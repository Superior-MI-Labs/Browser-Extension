import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createProvider,metadataMatches} from '../qualification/personal-desktop/provider.js';
import {binding} from '../qualification/personal-desktop/binding.js';
import {createAccountController,ACCOUNT_CHANNEL} from '../qualification/personal-desktop/controller.js';
import {createTransaction} from '../qualification/oauth-core.js';
const metadata={resource:binding.resource,authorization_servers:[binding.issuer],scopes_supported:['openid'],bearer_methods_supported:['header'],
 smi_personal_account:{version:1,client_id:binding.clientId,redirect_uri:binding.redirect}};
const cmd=op=>({channel:ACCOUNT_CHANNEL,op});
const remembered={read:async()=>null,forget:async()=>{},save:async()=>{},claimAutomatic:async()=>null,restored:async()=>{}};
test('new desktop uses a distinct exact public binding; startup rejects legacy and fixture client substitutions',async()=>{
 assert.equal(binding.status,'pending-gateway');
 assert.equal(metadataMatches(metadata),true);
 for(const patch of [{resource:binding.resource+'/other'},{scopes_supported:['openid','offline_access']},{authorization_servers:['https://wrong.invalid']},{smi_personal_account:{...metadata.smi_personal_account,client_id:'client_wrong'}}])
  assert.equal(metadataMatches({...metadata,...patch}),false);
 const config={...binding,authorizationEndpoint:binding.issuer+'/oauth2/authorize',tokenEndpoint:binding.issuer+'/oauth2/token'};
 const tx=await createTransaction(config,binding.extensionId,binding);
 assert.equal(new URL(tx.authorizationUrl).searchParams.get('client_id'),binding.clientId);tx.close();
 await assert.rejects(createTransaction({...config,redirect:binding.redirect+'/wrong'},binding.extensionId,binding));
});
test('unactivated staging binding never contacts gateway or opens provider',async()=>{
 const fail=()=>{assert.fail('unexpected live operation')};
 const api={runtime:{id:binding.extensionId},identity:{getRedirectURL:()=>binding.redirect,launchWebAuthFlow:fail},permissions:{contains:fail}};
 const provider=createProvider({api,fetchImpl:fail});
 assert.equal(await provider.hasPermission(),false);
 await assert.rejects(provider.authenticate());
});
test('account controller blocks unqualified or popup sign-in without changing workspace',async()=>{
 const fail=()=>assert.fail('unexpected session or workspace operation');
 const session={status:async()=>({status:'signed-out'}),signIn:fail};
 const router={beginAccount:fail,attachAccount:fail};
 const c=createAccountController({session,router,remembered,enabled:()=>false});
 assert.equal((await c.run(cmd('signIn'),{full:true})).notice,'gateway-pending');
 assert.equal((await c.run(cmd('signIn'))).notice,'open-full');
 assert.equal((await c.run({...cmd('signIn'),subject:'caller-controlled'},{full:true})).notice,'invalid');
 assert.equal((await c.run(cmd('status'))).notice,'gateway-pending');
});
test('trusted lane attaches only after sign-in; cancellation fences a late provider completion',async()=>{
 let resolve,started;
 const pending=new Promise(r=>resolve=r), ready=new Promise(r=>started=r);
 let attached=0,cleared=0;
 const session={signIn:async()=>{started();await pending;},signOut:async()=>{cleared++;},status:async()=>({status:'signed-out'})};
 const router={currentAccountPartition:()=>null,inspectAccount:async()=>({mode:'local',attached:false}),beginAccount:async()=>({ok:true}),attachAccount:async()=>{attached++;return {ok:true};},signOutAccount:async()=>{await session.signOut();return {ok:true};}};
 const c=createAccountController({session,router,remembered});const job=c.run(cmd('signIn'),{full:true});await ready;
 assert.equal((await c.run(cmd('signIn'),{full:true})).notice,'busy');
 assert.equal((await c.run(cmd('cancel'),{full:true})).ok,true);
 resolve();assert.equal((await job).notice,'cancelled');assert.equal(attached,0);assert.equal(cleared,2);
});
test('account controller verifies before attachment and redacts failures',async()=>{
 const order=[];
 const session={signIn:async()=>order.push('authenticate'),signOut:async()=>order.push('clear'),status:async()=>({status:'signed-in'})};
 const router={currentAccountPartition:()=>null,signOutAccount:async()=>({ok:true}),inspectAccount:async()=>({mode:'local',attached:true}),beginAccount:async()=>{order.push('lock');return {ok:true};},attachAccount:async()=>{order.push('attach');return {ok:true};}};
 const c=createAccountController({session,router,remembered});
 assert.deepEqual(await c.run(cmd('signIn'),{full:true}),{ok:true,notice:'verified'});
 assert.deepEqual(order,['lock','authenticate','attach']);
 assert.deepEqual(await c.run(cmd('status')),{ok:true,status:'signed-in',busy:false,notice:'verified',workspaceMode:'local',remembered:false,canRecheck:false,canSignOut:true});
 session.signIn=async()=>{throw Error('private diagnostic');};
 assert.deepEqual(await c.run(cmd('signIn'),{full:true}),{ok:false,notice:'unavailable'});
 assert.equal(order.at(-1),'clear');
});

test('explicit sign-in can request account choice without changing the fixed binding or silent recovery flow',async()=>{
 const config={...binding,authorizationEndpoint:binding.issuer+'/oauth2/authorize',tokenEndpoint:binding.issuer+'/oauth2/token'};
 const interactive=await createTransaction(config,binding.extensionId,binding,{prompt:'select_account'});
 const url=new URL(interactive.authorizationUrl);
 assert.equal(url.searchParams.get('prompt'),'select_account');
 assert.equal(url.searchParams.get('client_id'),binding.clientId);
 assert.equal(url.searchParams.get('redirect_uri'),binding.redirect);
 assert.equal(url.searchParams.get('resource'),binding.resource);
 assert.equal(url.searchParams.get('code_challenge_method'),'S256');
 interactive.close();
 const silent=await createTransaction(config,binding.extensionId,binding);
 assert.equal(new URL(silent.authorizationUrl).searchParams.has('prompt'),false);silent.close();
 await assert.rejects(createTransaction(config,binding.extensionId,binding,{prompt:'login&redirect_uri=https://bad.invalid'}));
});
