import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegistry} from '../extension/engine/registry.js';
import {fitRect,toPixels,fromPixels,tiles,validRect} from '../extension/engine/geometry.js';
import {emptyWorkspace,initialWorkspace,transition,decodeWorkspace} from '../extension/engine/windows.js';
import {decodeTheme,patchTheme,presets,contrastRatio,contrastReport,improveInk,bestInk} from '../extension/engine/theme.js';
import {decodeSettings,MAX_SAVED_THEMES} from '../extension/engine/settings.js';
import {createAuthority,decodeState,trustedSender} from '../extension/engine/authority.js';
import {createConnectionInventory} from '../extension/engine/connections.js';
import {createStore} from '../extension/engine/store.js';
import {createServiceManager} from '../extension/engine/services.js';
import {commands} from '../extension/engine/commands.js';
import {registry as productionRegistry} from '../extension/catalog.js';
import {decodeInstalled,decodeDisabled,changeInstallation,changeActivation,catalog} from '../extension/engine/applications.js';
import {validateBackup,MAX_BACKUP_CHARS} from '../extension/engine/backup.js';

const desc=id=>({id,title:id,description:id,icon:'apps',version:'1.0.0',category:'Test',system:false,defaultInstalled:true,legacyInstalled:true,requires:[],min:[225,140],mount(){},capabilities:[]});
const registry=createRegistry(['workspace','apps','appearance','lab'].map(desc));
const B={w:780,h:502};
const step=(s,type,id,rect)=>transition(s,{type,id,rect},registry,B);
test('registry rejects duplicate, malformed and undeclared capability descriptors',()=>{
  assert.throws(()=>createRegistry([desc('apps'),desc('apps')]));
  assert.throws(()=>createRegistry([desc('__proto__')]));
  assert.throws(()=>createRegistry([{...desc('test'),capabilities:['browser']}]));
  assert.ok(Object.isFrozen(registry.get('apps').capabilities));
});
test('first launch and app lifecycle; duplicate opens focus existing window',()=>{
  let s=initialWorkspace(registry);assert.equal(s.windows.length,2);
  s=step(s,'open','lab');s=step(s,'open','lab');assert.equal(s.windows.length,3);assert.equal(s.active,'lab');
  s=step(s,'minimize','lab');assert.equal(s.windows.find(w=>w.id==='lab').min,true);
  s=step(s,'task','lab');assert.equal(s.active,'lab');assert.equal(s.windows.at(-1).min,false);
  const before=s.windows.at(-1).rect;s=step(s,'maximize','lab');assert.equal(s.windows.at(-1).max,true);
  s=step(s,'rect','lab',{x:.2,y:.2,w:.3,h:.3});assert.deepEqual(s.windows.at(-1).rect,before);
  s=step(s,'maximize','lab');assert.equal(s.windows.at(-1).max,false);
  s=step(s,'close','lab');assert.equal(s.windows.length,2);
  assert.deepEqual(step(s,'open','unknown'),s);
});
test('task order is independent of z-order throughout the window lifecycle',()=>{
  let s=initialWorkspace(registry);
  s=step(s,'open','lab');s=step(s,'open','appearance');
  const order=['workspace','apps','lab','appearance'];
  assert.deepEqual(s.taskOrder,order);
  for(const [type,id,rect] of [
    ['task','apps'],['task','apps'],['task','apps'],['focus','workspace'],
    ['minimize','appearance'],['maximize','lab'],['maximize','lab'],
    ['rect','lab',{x:.2,y:.2,w:.4,h:.4}],['open','workspace'],
    ['tile'],['cascade'],['show'],['show']
  ]){
    s=step(s,type,id,rect);assert.deepEqual(s.taskOrder,order,type);
    if(['focus','open','rect','maximize'].includes(type)){
      assert.equal(s.active,id);assert.equal(s.windows.at(-1).id,id);
    }
  }
  s=step(s,'close','apps');assert.deepEqual(s.taskOrder,['workspace','lab','appearance']);
  s=step(s,'open','apps');assert.deepEqual(s.taskOrder,['workspace','lab','appearance','apps']);
  s=step(s,'reset');assert.deepEqual(s.taskOrder,['workspace','apps']);
});
test('legacy and malformed task ordering is recovered without losing valid windows',()=>{
  const legacy=initialWorkspace(registry);delete legacy.taskOrder;
  legacy.windows.sort((a,b)=>a.id.localeCompare(b.id));
  let s=decodeWorkspace(legacy,registry);
  assert.deepEqual(s.taskOrder,['apps','workspace']);
  s=step(s,'focus','apps');assert.deepEqual(s.taskOrder,['apps','workspace']);
  s=decodeWorkspace({...s,taskOrder:['workspace','unknown','workspace',null]},registry);
  assert.deepEqual(s.taskOrder,['workspace','apps']);assert.equal(s.windows.length,2);
  assert.deepEqual(decodeWorkspace(s,registry),s);
  assert.deepEqual(emptyWorkspace().taskOrder,[]);
});
test('show desktop preserves previously minimized windows and restores visible group',()=>{
  let s=step(initialWorkspace(registry),'minimize','apps');
  s=step(s,'show');assert.equal(s.active,null);assert.ok(s.windows.every(w=>w.min));
  s=step(s,'show');assert.equal(s.active,'workspace');assert.equal(s.windows.find(w=>w.id==='apps').min,true);
});
test('normalized rect scales between popup and desktop and stays within viewport',()=>{
  for(const bounds of [B,{w:1280,h:800},{w:280,h:170}]){
    const r=toPixels({x:.99,y:.98,w:.9,h:.8},bounds,[260,230]);
    assert.ok(r.x>=2&&r.y>=2&&r.x+r.w<=bounds.w-2&&r.y+r.h<=bounds.h-2);
    assert.ok(validRect(fromPixels(r,bounds)));
  }
  assert.ok(tiles(B,[[225,140],[225,140],[225,140],[225,140]],94));
  assert.equal(tiles({w:220,h:150},[[225,140],[225,140]],94),null);
  const s=step(step(initialWorkspace(registry),'open','lab'),'tile');
  assert.equal(s.windows.length,3);
});
test('bad persisted state is rejected / sanitized, unknown apps and duplicate IDs ignored',()=>{
  const s=decodeWorkspace({windows:[{id:'lab',rect:{x:2,y:-1,w:3,h:3}},{id:'lab',rect:{x:0,y:0,w:1,h:1}},{id:'unknown',rect:{x:0,y:0,w:1,h:1}},{id:'apps',rect:{x:NaN,y:0,w:1,h:1}}],active:'unknown',hidden:['unknown']},registry);
  assert.equal(s.windows.length,1);assert.equal(s.active,'lab');assert.deepEqual(s.hidden,[]);
  assert.equal(s.windows[0].rect.w,1);assert.equal(decodeWorkspace({},registry),null);
});
test('all ten palettes valid; invalid theme fields cannot produce URLs or arbitrary CSS',()=>{
  assert.equal(Object.keys(presets).length,10);
  for(const preset of Object.keys(presets)){const t=decodeTheme({preset});assert.equal(t.preset,preset);assert.match(t.accent,/^#[a-f0-9]{6}$/i);}
  const t=decodeTheme({preset:'__proto__',accent:'url(https://example.test)',filter:'url(x)',wall:'remote',frame:'x',text:999,opacity:1});
  assert.equal(t.preset,'harbor');assert.equal(t.accent,presets.harbor.accent);assert.equal(t.filter,'none');assert.equal(t.wall,'harbor');assert.equal(t.opacity,75);assert.equal(t.text,125);
  assert.equal(patchTheme(t,{preset:'arcade'}).preset,'arcade');
});

function fixture({initial=undefined,services,connections,readGrants=async()=>({permissions:['storage'],origins:[]})}={}){
  let data=initial,blocked=false;
  const repository={load:async()=>structuredClone(data),save:async next=>{if(blocked)throw Error('disk');data=structuredClone(next);}};
  const authority=createAuthority({registry:productionRegistry,repository,readGrants,services,connections,clock:()=>1700000000000});
  return {authority,repository,block:value=>blocked=value,run:message=>authority.run(message),get:()=>data};
}
const w=(type,id,rect)=>({type:'window',desktopId:'main',action:{type,id,rect},bounds:B});
const install=(id='lab',value=true,erase=false)=>({type:'installation',id,install:value,erase});
const boot={type:'boot',legacy:null};
async function start(f){const r=await f.run(boot);return r.ok&&r.state.session.entryRequired?f.run({type:'session.enter',mode:'local'}):r;}
test('theme files require a current Appearance window and a successful, confirmed write',async()=>{
  const f=fixture();await start(f);
  const command=(op,fields={})=>f.run({type:'theme.file.'+op,desktopId:'main',...fields});
  assert.equal((await command('export')).ok,false);
  await f.run(w('open','appearance'));
  const before=structuredClone(f.get());
  const {file}=await command('export');
  assert.equal(JSON.parse(file).format,'superior-mi-theme');
  assert.equal((await command('review',{file,desktopId:'other'})).ok,false);
  const {preview}=await command('review',{file});
  const fields={file,expectedRevision:preview.revision,name:'My copy'};
  assert.equal((await command('add',fields)).ok,false);
  fields.confirm=true;
  assert.equal((await command('add',{...fields,file:'{}'})).ok,false);
  f.block(true);
  assert.equal((await command('add',fields)).ok,false);
  f.block(false);
  assert.deepEqual(f.get(),before);
  const saved=await command('add',fields);
  assert.equal(saved.ok,true);
  assert.deepEqual(saved.state.theme,preview.current);
  assert.equal(saved.state.settings.savedThemes.length,1);
  assert.equal((await command('add',{...fields,name:'Late'})).ok,false);
  await f.run(w('close','appearance'));
  assert.equal((await command('review',{file})).ok,false);
});
test('worker boot is exclusive and migrates old snapshots exactly once',async()=>{
  const old={schema:1,workspace:step(initialWorkspace(registry),'open','lab'),theme:decodeTheme({preset:'forest'})};
  const f=fixture();
  let r=await f.run({...boot,legacy:JSON.stringify(old)});
  assert.ok(r.ok);assert.equal(r.state.schema,2);assert.ok(r.state.installed.includes('lab'));
  assert.ok(r.state.workspace.taskOrder.includes('lab'));assert.equal(r.state.theme.preset,'forest');
  await f.run({type:'theme',patch:{preset:'frost'}});
  r=await f.run({...boot,legacy:JSON.stringify(old)});assert.equal(r.state.theme.preset,'frost');
  const corrupt=fixture({initial:{schema:99}});assert.equal((await corrupt.run(boot)).ok,false);assert.equal(corrupt.get().schema,99);
});
test('serialized concurrent mutations and worker restart preserve all durable changes',async()=>{
  const f=fixture();await start(f);
  const results=await Promise.all([f.run(install()),f.run({type:'theme',patch:{preset:'forest'}}),f.run(w('open','lab'))]);
  assert.deepEqual(results.map(r=>r.state.revision),[2,3,4]);
  const restarted=createAuthority({registry:productionRegistry,repository:f.repository,readGrants:async()=>({permissions:['storage'],origins:[]})});
  const r=await restarted.run({type:'read'});
  assert.equal(r.state.theme.preset,'forest');assert.ok(r.state.installed.includes('lab'));assert.ok(r.state.workspace.taskOrder.includes('lab'));
});
test('installation gates launch, protected apps, saved layouts and scoped data',async()=>{
  const f=fixture();let r=await start(f);
  assert.deepEqual(r.state.installed,['workspace','apps','appearance','system']);
  assert.equal((await f.run(w('open','lab'))).ok,false);
  assert.equal((await f.run(install('shield'))).ok,false);
  assert.equal((await f.run(install('apps',false))).ok,false);
  assert.ok((await f.run(install())).ok);
  await f.run(w('open','lab'));await f.run(w('open','appearance'));
  r=await f.run({type:'profile.save',desktopId:'main',name:'Test'});assert.ok(r.ok);
  assert.deepEqual(r.state.profiles[0].workspace.taskOrder,['workspace','apps','lab','appearance']);
  assert.ok((await f.run({type:'app.data',id:'lab',value:{label:'retained',extra:'ignored'}})).ok);
  r=await f.run(install('lab',false));assert.ok(r.ok);
  assert.deepEqual(r.state.workspace.taskOrder,['workspace','apps','appearance']);
  assert.deepEqual(r.state.profiles[0].workspace.taskOrder,['workspace','apps','appearance']);
  assert.equal((await f.run({type:'app.data',id:'lab',value:{label:'stale'}})).ok,false);
  await f.run(install());r=await f.run({type:'read'});
  assert.deepEqual(r.state.appData.lab.value,{label:'retained'});
  assert.equal(r.state.workspace.windows.some(w=>w.id==='lab'),false);
  await f.run(install('lab',false,true));r=await f.run(install());
  assert.equal(Object.hasOwn(r.state.appData,'lab'),false);
});
test('optional dependencies must be installed first, required apps cannot be removed, cycles rejected',()=>{
  const core={...desc('core'),system:true},base={...desc('base'),defaultInstalled:false},client={...desc('client'),defaultInstalled:false,requires:['base']};
  const r=createRegistry([core,base,client]),s=decodeInstalled(undefined,r);
  assert.deepEqual(s,['core']);assert.equal(changeInstallation(s,r,'client',true).ok,false);
  const b=changeInstallation(s,r,'base',true).installed,c=changeInstallation(b,r,'client',true).installed;
  assert.deepEqual(c,['core','base','client']);assert.equal(changeInstallation(c,r,'base',false).ok,false);
  assert.deepEqual(decodeInstalled(['client','unknown','client'],r),['core']);
  assert.throws(()=>createRegistry([{...base,requires:['client']},client]));
  assert.throws(()=>createRegistry([{...core,requires:['base']},base]));
});
test('storage failures do not acknowledge or apply a mutation',async()=>{
  const f=fixture();await start(f);f.block(true);
  let r=await f.run(install());assert.equal(r.ok,false);assert.equal(r.state.installed.includes('lab'),false);
  f.block(false);await f.run(install());await f.run({type:'app.data',id:'lab',value:{label:'keep'}});
  f.block(true);r=await f.run(install('lab',false,true));assert.equal(r.ok,false);
  assert.deepEqual(f.get().appData.lab.value,{label:'keep'});assert.ok(f.get().installed.includes('lab'));
});
test('layout save, replace, restore, delete and limits preserve normalized state',async()=>{
  const f=fixture();await start(f);await f.run(install());await f.run(w('open','lab'));
  const saved=(await f.run({type:'profile.save',desktopId:'main',name:'Focus'})).state.workspace;
  assert.equal((await f.run({type:'profile.save',desktopId:'main',name:'focus'})).ok,false);
  await f.run(w('close','lab'));const restored=await f.run({type:'profile.restore',desktopId:'main',name:'Focus'});
  assert.deepEqual(restored.state.workspace,saved);
  await f.run(w('close','lab'));assert.ok((await f.run({type:'profile.save',desktopId:'main',name:'Focus',replace:true})).ok);
  let r=await f.run({type:'profile.restore',desktopId:'main',name:'Focus'});assert.equal(r.state.workspace.windows.some(w=>w.id==='lab'),false);
  for(let i=0;i<7;i++)assert.ok((await f.run({type:'profile.save',desktopId:'main',name:'Layout '+i})).ok);
  assert.equal((await f.run({type:'profile.save',desktopId:'main',name:'Overflow'})).ok,false);
  r=await f.run({type:'profile.delete',desktopId:'main',name:'Focus'});assert.equal(r.state.profiles.length,7);
});
test('notifications are bounded, read, dismissed and persisted; no generic event injection',async()=>{
  const f=fixture();await start(f);await f.run(install());
  for(let i=0;i<35;i++)assert.ok((await f.run({type:'service.probe',app:'lab'})).ok);
  let r=await f.run({type:'read'});assert.equal(r.state.notices.length,30);assert.equal(r.state.notices[0].event,'probe');
  const id=r.state.notices[0].id;r=await f.run({type:'notice.readAll'});assert.ok(r.state.notices.every(n=>n.read));
  r=await f.run({type:'notice.dismiss',id});assert.equal(r.state.notices.length,29);
  r=await f.run({type:'notice.clear'});assert.deepEqual(r.state.notices,[]);
  assert.equal((await f.run({type:'notice.publish',title:'fake'})).ok,false);
});
test('local pause disables services and all mutations until resume; cleanup is ordered',async()=>{
  const calls=[];
  const service={id:'lab-probe',app:'lab',title:'Probe',permissions:[],origins:[],start(){calls.push('start');return {dispose(){calls.push('stop');},probe(){calls.push('probe');return {ok:true,message:'Probed.'};}};}};
  const f=fixture({services:createServiceManager([service])});
  await start(f);assert.equal((await f.run({type:'service.probe',app:'lab'})).ok,false);
  await f.run(install());assert.ok((await f.run({type:'service.probe',app:'lab'})).ok);
  let r=await f.run({type:'session.pause'});assert.ok(r.state.session.paused);assert.equal(r.diagnostics.services[0].available,false);
  assert.equal((await f.run({type:'service.probe',app:'lab'})).ok,false);
  assert.equal((await f.run(install('lab',false))).ok,false);
  r=await f.run({type:'session.resume'});assert.equal(r.state.session.paused,false);
  await f.run(install('lab',false));assert.deepEqual(calls,['start','probe','stop','start','stop']);
});
test('service access checks actual grants, app activation, and known handlers',async()=>{
  const service={id:'lab-probe',app:'lab',title:'Probe',permissions:['example'],origins:[],start(){return {dispose(){},probe(){throw Error('not allowed');}};}};
  const f=fixture({services:createServiceManager([service])});await start(f);await f.run(install());
  assert.equal((await f.run({type:'service.probe',app:'lab'})).ok,false);
  const r=await f.run({type:'read'});assert.deepEqual(r.diagnostics.grants.permissions,['storage']);assert.equal(r.diagnostics.services[0].available,false);
});
test('command registry filters installed apps and fixed actions; message sender validation is exact',()=>{
  const installed=['workspace','apps','appearance','system'];
  assert.equal(commands(productionRegistry,installed,'Window Lab').length,0);
  assert.equal(commands(productionRegistry,[...installed,'lab'],'Window Lab')[0].app,'lab');
  assert.equal(commands(productionRegistry,installed,'tile')[0].action,'tile');
  assert.equal(commands(productionRegistry,installed,'eval(alert(1))').length,0);
  const url=p=>'chrome-extension://test/'+p;
  assert.ok(trustedSender({id:'test',url:url('desktop.html'),origin:'chrome-extension://test'},'test',url));
  for(const sender of [{id:'other',url:url('desktop.html')},{id:'test',url:'https://example.com'},{id:'test',url:url('desktop.html')+'?x'},{id:'test',url:url('desktop.html'),origin:'https://example.com'}])
    assert.equal(trustedSender(sender,'test',url),false);
});
test('bad persisted app data, installation IDs and profile contents are sanitized',()=>{
  const s=decodeState({schema:2,revision:3,installed:['lab','unknown'],appData:{lab:{version:900,value:{label:'bad'}}},
    profiles:[{name:'Test',workspace:{windows:[{id:'unknown',rect:{x:0,y:0,w:1,h:1}}]}}]},productionRegistry);
  assert.deepEqual(s.installed,['workspace','apps','appearance','lab','system']);
  assert.equal(Object.hasOwn(s.appData,'lab'),false);assert.equal(s.profiles[0].workspace.windows.length,0);
});
test('rapid relative keyboard moves are applied against the latest geometry',async()=>{
  const f=fixture();await start(f);await f.run(install());await f.run(w('open','lab'));
  const initial=(await f.run({type:'read'})).state.workspace.windows.find(v=>v.id==='lab').rect.x;
  const action={type:'window',desktopId:'main',action:{type:'nudge',id:'lab',dx:12,dy:0,resize:false},bounds:B};
  await Promise.all([f.run(action),f.run(action),f.run(action)]);
  const final=(await f.run({type:'read'})).state.workspace.windows.find(v=>v.id==='lab').rect.x;
  assert.ok(final-initial>30/B.w);
});

function connectionFixture(initial){
  let record=initial,writes=0,fail=false;
  const repository={load:async()=>structuredClone(record),save:async value=>{
    if(fail)throw Error('disk');record=structuredClone(value);writes++;
  }};
  return {repository,get:()=>record,writes:()=>writes,fail:value=>fail=value,
    service:()=>createConnectionInventory({repository})};
}
test('local installation identity is worker-generated, shared across views, and independent of workspace migration',async()=>{
  const a=connectionFixture(),f=fixture({connections:a.service()});
  const legacy=JSON.stringify({schema:1,installation:{schema:1,id:'caller-chosen'},account:'verified'});
  const results=await Promise.all([f.run({...boot,legacy,account:'verified',installationId:'caller-chosen'}),f.run(boot),f.run({type:'read'})]);
  const id=results[0].diagnostics.connections.installation.id;
  assert.match(id,/^[0-9a-f-]{36}$/);assert.equal(a.writes(),1);
  for(const result of results){
    assert.equal(result.diagnostics.connections.installation.id,id);
    assert.deepEqual(Object.keys(result.diagnostics.connections),['installation']);
    assert.equal(Object.hasOwn(result.state,'installation'),false);
  }
  const restart=createAuthority({registry:productionRegistry,repository:f.repository,
    readGrants:async()=>({permissions:['storage'],origins:[]}),connections:a.service()});
  assert.equal((await restart.run({type:'read'})).diagnostics.connections.installation.id,id);
  assert.notEqual((await connectionFixture().service().inspect()).installation.id,id);
  assert.equal(a.writes(),1);
});
test('corrupt or unwriteable installation identity fails closed without rotating or blocking the local desktop',async()=>{
  for(const invalid of [null,{schema:2,id:'bad'},{schema:1,id:'bad'},{schema:1,id:'00000000-0000-4000-8000-000000000000',account:'verified'}]){
    const a=connectionFixture(invalid),f=fixture({connections:a.service()});
    const r=await f.run(boot);
    assert.ok(r.ok);assert.deepEqual(r.diagnostics.connections.installation,{status:'unavailable'});
    assert.deepEqual(a.get(),invalid);assert.equal(a.writes(),0);
  }
  const a=connectionFixture();a.fail(true);
  const f=fixture({connections:a.service()});
  assert.deepEqual((await f.run(boot)).diagnostics.connections.installation,{status:'unavailable'});
  assert.equal(a.get(),undefined);a.fail(false);
  assert.equal((await f.run({type:'read'})).diagnostics.connections.installation.status,'local');
});
test('retired Connections application cannot be mounted, installed or grant remote authority',async()=>{
  const f=fixture({connections:connectionFixture().service()});await start(f);
  assert.equal((await f.run(install('connections',false))).ok,false);
  assert.equal((await f.run(w('open','connections'))).ok,false);
  assert.equal(productionRegistry.has('connections'),false);
  for(const type of ['connection.link','connection.enroll','account.signIn','grant','remote.execute','connections.rename']){
    const r=await f.run({type,account:{verified:true},target:'device',grant:'all'});
    assert.equal(r.ok,false);assert.deepEqual(Object.keys(r.diagnostics.connections),['installation']);
  }
  assert.throws(()=>createRegistry([{...desc('test'),capabilities:['connection-view']}]));
});


test('malformed present state and invalid durable revision are not overwritten',async()=>{
  for(const initial of [null,false,0,[],{}, {schema:2,revision:-1},{schema:2,revision:'1'},{schema:2,revision:2**53}]){
    const f=fixture({initial});const r=await f.run(boot);
    assert.equal(r.ok,false);assert.deepEqual(f.get(),initial);
  }
  const initial={...decodeState(undefined,productionRegistry),revision:Number.MAX_SAFE_INTEGER};
  const f=fixture({initial});assert.ok((await f.run(boot)).ok);
  assert.equal((await f.run(install())).ok,false);assert.deepEqual(f.get(),initial);
});
test('grant inspection failure stops active services, denies probes, and recovers explicitly',async()=>{
  let grants={permissions:['storage']},fail=false,starts=0,stops=0,probes=0;
  const service={id:'lab',app:'lab',title:'Probe',permissions:[],origins:[],start(){
    starts++;return {dispose(){stops++;},probe(){probes++;return {ok:true,message:'Probed.'};}};
  }};
  const f=fixture({services:createServiceManager([service]),readGrants:async()=>{if(fail)throw Error('unavailable');return grants;}});
  await start(f);await f.run(install());
  assert.ok((await f.run({type:'service.probe',app:'lab'})).ok);assert.equal(starts,1);
  fail=true;
  let r=await f.run({type:'read'});assert.ok(r.ok);assert.equal(r.diagnostics.grants.available,false);
  assert.equal(r.diagnostics.services[0].available,false);assert.equal(stops,1);
  assert.equal((await f.run({type:'service.probe',app:'lab'})).ok,false);
  fail=false;
  for(const malformed of [{},[],{permissions:['storage',0]},{permissions:['storage'],origins:'invalid'}]){
    grants=malformed;r=await f.run({type:'read'});assert.equal(r.diagnostics.grants.available,false);
    assert.equal(r.diagnostics.services[0].available,false);
  }
  assert.equal(starts,1);assert.equal(probes,1);
  grants={permissions:['storage'],origins:[]};
  assert.ok((await f.run({type:'service.probe',app:'lab'})).ok);assert.equal(starts,2);assert.equal(probes,2);
});
test('failed services lose dispatch authority without falsely reporting availability or obstructing other cleanup',async()=>{
  let starts=0,probes=0,disposed=0;
  const bad={id:'fault',app:'lab',title:'Fault',permissions:[],origins:[],start(){starts++;throw Error('start');}};
  const healthy={id:'healthy',app:'lab',title:'Healthy',permissions:[],origins:[],start(){
    return {dispose(){disposed++;},probe(){probes++;return {ok:true,message:'OK'};}};
  }};
  const cleanupFault={id:'cleanup',app:'lab',title:'Cleanup fault',permissions:[],origins:[],start(){
    return {dispose(){throw Error('cleanup');},probe(){throw Error('probe');}};
  }};
  const f=fixture({services:createServiceManager([bad,cleanupFault,healthy])});
  await start(f);let r=await f.run(install());
  assert.ok(r.ok);assert.equal(r.diagnostics.services[0].available,false);assert.equal(r.diagnostics.services[0].faulted,true);
  assert.equal((await f.run({type:'service.probe',app:'lab'})).ok,false);
  r=await f.run({type:'session.pause'});assert.ok(r.ok);
  assert.ok(r.diagnostics.services.every(s=>!s.available));
  assert.equal(r.diagnostics.services[1].faulted,true);assert.equal(disposed,1);
  await f.run({type:'session.resume'});assert.equal(starts,1);assert.equal(probes,0);
  r=await f.run({type:'read'});assert.equal(r.diagnostics.services[1].available,false);assert.equal(r.diagnostics.services[2].available,true);
});
test('a throwing probe is quarantined for the worker lifetime',async()=>{
  let starts=0,stops=0;
  const service={id:'lab',app:'lab',title:'Probe',permissions:[],origins:[],start(){
    starts++;return {probe(){throw Error('failure');},dispose(){stops++;}};
  }};
  const f=fixture({services:createServiceManager([service])});await start(f);await f.run(install());
  const r=await f.run({type:'service.probe',app:'lab'});assert.equal(r.ok,false);
  assert.equal(r.diagnostics.services[0].available,false);assert.equal(r.diagnostics.services[0].faulted,true);
  assert.equal((await f.run({type:'service.probe',app:'lab'})).ok,false);assert.equal(starts,1);assert.equal(stops,1);
});
test('renderer drops stale diagnostic claims on worker loss without destroying last durable workspace',async()=>{
  const f=fixture();let fail=false;
  const listener={addListener(){},removeListener(){}};
  const api={runtime:{async sendMessage(m){if(fail)throw Error('worker lost');return f.run(m);}},storage:{onChanged:listener}};
  const store=await createStore(api,productionRegistry,null);
  const original=store.get();assert.equal(store.diagnostics().grants.available,true);
  fail=true;assert.equal((await store.refresh()).ok,false);assert.equal(store.diagnostics(),undefined);
  assert.equal(store.get(),original);assert.equal(store.isPersistent(),false);
  fail=false;assert.ok((await store.refresh()).ok);assert.equal(store.diagnostics().grants.available,true);store.dispose();
});

test('snap intent preserves floating placement, task order and adaptive geometry across surfaces',async()=>{
  const {windowPixels,snapAtPoint,snapPixels}=await import('../extension/engine/geometry.js');
  let s=step(initialWorkspace(registry),'open','lab');
  const original=s.windows.at(-1).rect,order=s.taskOrder;
  s=transition(s,{type:'snap',id:'lab',zone:'left'},registry,B);
  let win=s.windows.at(-1);
  assert.equal(win.snap,'left');assert.deepEqual(win.rect,original);assert.deepEqual(s.taskOrder,order);
  const full=windowPixels(win,{w:1280,h:800},[225,140]);
  assert.ok(full.w<640&&full.x<10);
  // Tiny popup fallback keeps the window usable without changing snap intent.
  const compact=windowPixels(win,{w:300,h:220},[225,140]);
  assert.ok(compact.w>=225&&compact.x+compact.w<=300);
  assert.equal(decodeWorkspace(s,registry).windows.at(-1).snap,'left');
  s=step(s,'maximize','lab');assert.equal(s.windows.at(-1).max,true);
  s=step(s,'maximize','lab');assert.equal(s.windows.at(-1).snap,'left');
  s=step(s,'unsnap','lab');assert.equal(s.windows.at(-1).snap,null);assert.deepEqual(s.windows.at(-1).rect,original);
  assert.equal(snapAtPoint(1,1,B),'top-left');assert.equal(snapAtPoint(B.w-1,B.h-1,B),'bottom-right');
  assert.equal(snapAtPoint(B.w/2,1,B),'maximize');assert.equal(snapAtPoint(B.w/2,B.h/2,B),null);
  const slots=['top-left','top-right','bottom-left','bottom-right'].map(zone=>snapPixels(zone,B,[225,140]));
  for(const r of slots)assert.ok(r.x+r.w<=B.w-2&&r.y+r.h<=B.h-2);
  s=transition(s,{type:'snap',id:'lab',zone:'right'},registry,B);
  s=step(s,'tile');assert.ok(s.windows.every(w=>w.snap===null));
});

test('worker snap denial and placement fencing preserve newer geometry',async()=>{
  const f=fixture();let r=await start(f);
  const before=r.state.workspace.windows.find(w=>w.id==='workspace');
  const from={rect:before.rect,max:before.max,snap:before.snap};
  const act=action=>f.run({type:'window',desktopId:'main',action:{id:'workspace',...action},bounds:B});
  assert.equal((await act({type:'snap',zone:'unknown'})).ok,false);
  r=await act({type:'snap',zone:'right',from});
  assert.equal(r.state.workspace.windows.at(-1).snap,'right');
  assert.equal((await act({type:'rect',rect:{x:.1,y:.1,w:.5,h:.5},from})).ok,false);
  assert.equal(f.get().workspace.windows.at(-1).snap,'right');
  r=await act({type:'unsnap'});assert.deepEqual(r.state.workspace.windows.at(-1).rect,before.rect);
});

test('virtual desktop switching preserves exact parked layouts and rejects stale requests',async()=>{
  const {desktopList}=await import('../extension/engine/desktops.js');
  const f=fixture();await start(f);await f.run(install());
  await f.run(w('open','lab'));await f.run({type:'app.data',id:'lab',value:{label:'shared'}});
  const original=f.get().workspace;
  let r=await f.run({type:'desktop.create',desktopId:'main',name:'Development'});
  assert.ok(r.ok);const id=r.state.desktops.active.id;
  assert.equal(r.state.workspace.windows.length,0);assert.deepEqual(r.state.desktops.inactive[0].workspace,original);
  assert.deepEqual(desktopList(r.state.desktops).map(d=>d.name),['Desktop 1','Development']);
  assert.equal((await f.run({...w('open','appearance'),desktopId:'main'})).ok,false);
  const {desktopId:ignored,...missing}=w('open','appearance');assert.equal((await f.run(missing)).ok,false);
  assert.equal((await f.run({type:'profile.save',desktopId:'main',name:'stale'})).ok,false);
  await f.run({...w('open','appearance'),desktopId:id});
  const second=f.get().workspace;
  r=await f.run({type:'desktop.switch',desktopId:id,id:'main'});
  assert.deepEqual(r.state.workspace,original);assert.deepEqual(r.state.desktops.inactive[0].workspace,second);
  assert.equal(r.state.appData.lab.value.label,'shared');
  assert.deepEqual(desktopList(r.state.desktops).map(d=>d.name),['Desktop 1','Development']);
  r=await f.run({type:'desktop.switch',desktopId:'main',id});
  assert.deepEqual(r.state.workspace,second);
  // Global app activation removes references from every desktop, not only the active one.
  await f.run(install('lab',false));assert.ok(!f.get().desktops.inactive[0].workspace.windows.some(w=>w.id==='lab'));
  const restarted=createAuthority({registry:productionRegistry,repository:f.repository,readGrants:async()=>({permissions:['storage'],origins:[]})});
  r=await restarted.run({type:'read'});assert.equal(r.state.desktops.active.id,id);
  assert.equal(r.state.workspace.windows[0].id,'appearance');
});

test('virtual desktops enforce stable slots, name and count bounds, non-destructive deletion and write failure',async()=>{
  const f=fixture();await start(f);
  const action=(type,id,name)=>f.run({type:'desktop.'+type,id,name,desktopId:f.get().desktops.active.id});
  assert.equal((await action('create',null,'desktop 1')).ok,false);
  assert.equal((await action('create',null,'')).ok,false);
  let r=await action('create',null,'Two');const two=r.state.desktops.active.id;
  assert.equal((await action('delete',two)).ok,false);
  assert.equal((await action('rename',two,'Desktop 1')).ok,false);
  r=await action('rename',two,'Secondary');assert.equal(r.state.desktops.active.name,'Secondary');
  for(let i=3;i<=6;i++)assert.ok((await action('create',null,'Desk '+i)).ok);
  assert.equal((await action('create',null,'Overflow')).ok,false);
  const before=f.get();f.block(true);assert.equal((await action('switch','main')).ok,false);assert.deepEqual(f.get(),before);
  f.block(false);assert.ok((await action('switch','main')).ok);
  assert.ok((await action('delete',two)).ok);
  r=await action('create',null,'Replacement');assert.equal(r.state.desktops.active.slot,2);
  assert.notEqual(r.state.desktops.active.id,two);
  assert.equal((await action('switch',two)).ok,false);
});

test('new installations start at honest local entry; upgraded profiles retain desktop or pause',async()=>{
  const fresh=fixture();let r=await fresh.run(boot);
  assert.deepEqual(r.state.session,{mode:'local',entryRequired:true,paused:false});
  assert.equal(r.state.revision,0);
  for(const message of [w('open','appearance'),install(),{type:'theme',patch:{preset:'forest'}},{type:'session.resume'},
    {type:'session.pause'},{type:'session.enter',mode:'account',principal:'forged'},{type:'account.signIn'}]){
    assert.equal((await fresh.run(message)).ok,false);
    assert.equal(fresh.get().revision,0);
  }
  r=await fresh.run({type:'session.enter',mode:'local',principal:'forged'});
  assert.deepEqual(r.state.session,{mode:'local',entryRequired:false,paused:false});
  assert.equal(r.state.revision,1);
  assert.equal((await fresh.run({type:'session.enter',mode:'local'})).state.revision,1);
  for(const paused of [false,true]){
    const old={...decodeState(null,productionRegistry),session:{mode:'local',paused},revision:10};
    const upgraded=fixture({initial:old});r=await upgraded.run(boot);
    assert.deepEqual(r.state.session,{mode:'local',entryRequired:false,paused});
    assert.equal(r.state.revision,10);
  }
  const invalid=fixture();r=await invalid.run({...boot,legacy:'{bad json'});
  assert.equal(r.state.session.entryRequired,true);
});
test('return to welcome disposes services, preserves local state and survives restart; failures do not acknowledge',async()=>{
  const calls=[];
  const service={id:'lab',app:'lab',title:'Probe',permissions:[],origins:[],start(){calls.push('start');return {
    dispose(){calls.push('stop');},probe(){return {ok:true,message:'ok'};}
  };}};
  const services=createServiceManager([service]);
  const f=fixture({services});await start(f);await f.run(install());await f.run(w('open','lab'));
  await f.run({type:'app.data',id:'lab',value:{label:'keep'}});
  const before=f.get();
  f.block(true);let r=await f.run({type:'session.exit'});assert.equal(r.ok,false);assert.deepEqual(f.get(),before);
  assert.deepEqual(calls,['start']);
  f.block(false);r=await f.run({type:'session.exit'});
  assert.equal(r.state.session.entryRequired,true);assert.deepEqual(calls,['start','stop']);assert.equal(r.diagnostics.services[0].available,false);
  for(const key of ['workspace','appData','theme','settings','desktops','profiles','installed','disabled'])assert.deepEqual(structuredClone(r.state[key]),before[key]);
  const restarted=createAuthority({registry:productionRegistry,repository:f.repository,readGrants:async()=>({permissions:['storage']}),services});
  assert.equal((await restarted.run({type:'read'})).state.session.entryRequired,true);
  assert.equal((await restarted.run({type:'service.probe',app:'lab'})).ok,false);
  assert.equal((await restarted.run({type:'session.resume'})).ok,false);
  r=await restarted.run({type:'session.enter',mode:'local'});
  assert.equal(r.state.session.entryRequired,false);assert.deepEqual(calls,['start','stop','start']);assert.deepEqual(structuredClone(r.state.appData),before.appData);
  await restarted.run({type:'session.pause'});
  assert.equal((await restarted.run({type:'session.enter',mode:'local'})).ok,false);
  r=await restarted.run({type:'session.exit'});assert.equal(r.state.session.entryRequired,true);assert.equal(r.state.session.paused,false);
});
test('window cycle uses stable visible task order; tiling does not depend on stacking',()=>{
  let s=initialWorkspace(registry);
  assert.equal(s.windows.at(-1).id,s.active);
  s=step(s,'open','lab');s=step(s,'open','appearance');s=step(s,'minimize','apps');
  const order=[...s.taskOrder];assert.equal(s.active,'appearance');
  s=step(s,'next');assert.equal(s.active,'workspace');
  s=step(s,'next');assert.equal(s.active,'lab');
  s=step(s,'previous');assert.equal(s.active,'workspace');
  assert.deepEqual(s.taskOrder,order);assert.equal(s.windows.find(w=>w.id==='apps').min,true);
  const positions=state=>Object.fromEntries(state.windows.map(w=>[w.id,w.rect]));
  const tiled=positions(step(s,'tile'));
  s=step(s,'focus','appearance');assert.deepEqual(positions(step(s,'tile')),tiled);
  s=step(s,'show');assert.equal(s.active,null);
  const hidden=step(s,'next');assert.deepEqual(hidden,s);
});

test('display settings decode safely, persist across views and are gated by local session',async()=>{
  assert.deepEqual(decodeSettings(null),{display:{desktopIcons:'regular',taskbar:'labels',clock:'24h'},savedThemes:[]});
  assert.deepEqual(decodeSettings({display:{desktopIcons:'hidden',taskbar:'url(x)',clock:'12h'},savedThemes:[{name:'bad',theme:null}]}),
    {display:{desktopIcons:'hidden',taskbar:'labels',clock:'12h'},savedThemes:[]});
  const f=fixture();await start(f);
  const original=f.get();
  for(const patch of [null,{clock:'external'},{unknown:true},{reset:true,clock:'12h'},{}]){
    const result=await f.run({type:'settings.display',patch});assert.equal(result.ok,false);
    assert.equal(f.get().revision,original.revision);
  }
  const results=await Promise.all([f.run({type:'settings.display',patch:{clock:'12h'}}),f.run({type:'settings.display',patch:{desktopIcons:'compact',taskbar:'icons'}})]);
  assert.ok(results.every(r=>r.ok));assert.deepEqual(f.get().settings.display,{desktopIcons:'compact',taskbar:'icons',clock:'12h'});
  f.block(true);assert.equal((await f.run({type:'settings.display',patch:{reset:true}})).ok,false);
  assert.equal(f.get().settings.display.clock,'12h');f.block(false);
  await f.run({type:'session.exit'});
  assert.equal((await f.run({type:'settings.display',patch:{reset:true}})).ok,false);
  const restarted=createAuthority({registry:productionRegistry,repository:f.repository,readGrants:async()=>({permissions:['storage']})});
  assert.equal((await restarted.run({type:'read'})).state.settings.display.desktopIcons,'compact');
  await restarted.run({type:'session.enter',mode:'local'});
  const reset=await restarted.run({type:'settings.display',patch:{reset:true}});
  assert.deepEqual(reset.state.settings.display,original.settings.display);
  assert.deepEqual(reset.state.workspace,original.workspace);
  assert.throws(()=>createRegistry([{...desc('test'),capabilities:['settings']}]));
});
test('saved themes are named immutable snapshots, bounded, and apply without touching desktop settings',async()=>{
  const f=fixture();await start(f);
  await f.run({type:'settings.display',patch:{clock:'12h'}});
  await f.run({type:'theme',patch:{preset:'forest'}});
  await f.run({type:'theme',patch:{wall:'contours',accent:'#aabbcc',opacity:84}});
  const theme=f.get().theme;
  let r=await f.run({type:'theme.save',name:'Lake'});
  assert.ok(r.ok);assert.deepEqual(r.state.settings.savedThemes,[{name:'Lake',theme}]);
  assert.equal((await f.run({type:'theme.save',name:'lake'})).ok,false);
  await f.run({type:'theme',patch:{preset:'azure'}});
  r=await f.run({type:'theme.apply',name:'LAKE'});
  assert.deepEqual(r.state.theme,theme);assert.equal(r.state.settings.display.clock,'12h');
  await f.run({type:'theme',patch:{wall:'stars'}});
  assert.equal(f.get().settings.savedThemes[0].theme.wall,'contours');
  r=await f.run({type:'theme.save',name:'Lake',replace:true});assert.equal(r.state.settings.savedThemes[0].theme.wall,'stars');
  for(let n=1;n<MAX_SAVED_THEMES;n++)assert.ok((await f.run({type:'theme.save',name:'Theme '+n})).ok);
  assert.equal((await f.run({type:'theme.save',name:'Too many'})).ok,false);
  assert.equal((await f.run({type:'theme.save',name:'bad\nname'})).ok,false);
  const current=f.get().theme;
  f.block(true);assert.equal((await f.run({type:'theme.delete',name:'Lake'})).ok,false);f.block(false);
  r=await f.run({type:'theme.delete',name:'Lake'});assert.equal(r.state.settings.savedThemes.length,MAX_SAVED_THEMES-1);
  assert.deepEqual(r.state.theme,current);
  assert.equal((await f.run({type:'theme.apply',name:'missing'})).ok,false);
  const malicious=decodeSettings({savedThemes:[{name:'Local',theme:{preset:'forest',wall:'https://test.invalid',back:'url(x)'}},{name:'local',theme:{preset:'azure'}}]});
  assert.equal(malicious.savedThemes.length,1);assert.equal(malicious.savedThemes[0].theme.wall,'harbor');
  assert.equal(malicious.savedThemes[0].theme.back,presets.forest.back);
});
test('base contrast scoring and correction never worsen the weakest tested pair',()=>{
  assert.equal(contrastRatio('#000000','#ffffff'),21);
  assert.equal(contrastRatio('#aabbcc','#aabbcc'),1);
  assert.equal(bestInk('#000000'),'#ffffff');assert.equal(bestInk('#ffffff'),'#000000');
  for(const preset of Object.keys(presets)){
    const t=decodeTheme({preset}),fixed={...t,ink:improveInk(t)};
    assert.ok(Math.min(...contrastReport(fixed).map(x=>x.ratio))>=Math.min(...contrastReport(t).map(x=>x.ratio)));
  }
  for(const wall of ['contours','stars','scanlines'])assert.equal(decodeTheme({wall}).wall,wall);
});

test('disabled application lifecycle stops services and closes every desktop while retaining settings and layout profiles',async()=>{
  const calls=[];
  const service={id:'lab',app:'lab',title:'Probe',permissions:[],origins:[],start(){calls.push('start');return {
    dispose(){calls.push('stop');},probe(){return {ok:true,message:'ok'};}
  };}};
  const f=fixture({services:createServiceManager([service])});
  await start(f);await f.run(install());await f.run(w('open','lab'));
  await f.run({type:'app.data',id:'lab',value:{label:'keep on disable'}});
  await f.run({type:'profile.save',desktopId:'main',name:'Enabled layout'});
  let r=await f.run({type:'desktop.create',desktopId:'main',name:'Second'});const second=r.state.desktops.active.id;
  await f.run({...w('open','lab'),desktopId:second});
  const toggle=enabled=>f.run({type:'activation',id:'lab',enabled});
  assert.equal((await f.run({type:'activation',id:'appearance',enabled:false})).ok,false);
  f.block(true);assert.equal((await toggle(false)).ok,false);assert.deepEqual(calls,['start']);f.block(false);
  r=await toggle(false);assert.ok(r.ok);assert.deepEqual(calls,['start','stop']);
  assert.ok(r.state.installed.includes('lab'));assert.deepEqual(r.state.disabled,['lab']);
  assert.equal(r.state.workspace.windows.some(w=>w.id==='lab'),false);
  assert.equal(r.state.desktops.inactive[0].workspace.windows.some(w=>w.id==='lab'),false);
  assert.equal(r.state.profiles[0].workspace.windows.some(w=>w.id==='lab'),true);
  assert.equal(r.state.appData.lab.value.label,'keep on disable');
  assert.equal(r.diagnostics.services[0].available,false);
  assert.equal((await f.run({...w('open','lab'),desktopId:second})).ok,false);
  assert.equal((await f.run({type:'app.data',id:'lab',value:{label:'blocked'}})).ok,false);
  assert.equal((await f.run({type:'service.probe',app:'lab'})).ok,false);
  r=await f.run({type:'profile.restore',desktopId:second,name:'Enabled layout'});
  assert.equal(r.state.workspace.windows.some(w=>w.id==='lab'),false);
  assert.equal(r.state.profiles[0].workspace.windows.some(w=>w.id==='lab'),true);
  const restarted=createAuthority({registry:productionRegistry,repository:f.repository,readGrants:async()=>({permissions:['storage']})});
  r=await restarted.run({type:'read'});assert.deepEqual(r.state.disabled,['lab']);assert.equal(r.diagnostics.services[0].available,false);
  r=await toggle(true);assert.deepEqual(calls,['start','stop','start']);assert.deepEqual(r.state.disabled,[]);
  assert.equal(r.state.workspace.windows.some(w=>w.id==='lab'),false);
  r=await f.run({type:'profile.restore',desktopId:second,name:'Enabled layout'});
  assert.equal(r.state.workspace.windows.some(w=>w.id==='lab'),true);
  await toggle(false);r=await f.run(install('lab',false));
  assert.deepEqual(r.state.disabled,[]);assert.equal(r.state.profiles[0].workspace.windows.some(w=>w.id==='lab'),false);
  assert.equal(r.state.appData.lab.value.label,'keep on disable');
});
test('activation dependencies are explicit and corrupted disabled state closes transitive dependents',()=>{
  const core={...desc('core'),system:true},provider={...desc('provider'),requires:['core']},client={...desc('client'),requires:['provider']},end={...desc('end'),requires:['client']};
  const registry=createRegistry([core,provider,client,end]),installed=decodeInstalled(undefined,registry);
  assert.deepEqual(decodeDisabled(['core','provider','unknown'],registry,installed),['provider','client','end']);
  assert.equal(changeActivation(installed,[],registry,'provider',false).ok,false);
  assert.equal(changeActivation(installed,['provider','client','end'],registry,'client',true).ok,false);
  assert.equal(changeInstallation(['core','provider'],registry,'client',true,['provider']).ok,false);
  const enabled=changeActivation(installed,['provider','client','end'],registry,'provider',true);
  assert.deepEqual(enabled.disabled,['client','end']);
  assert.equal(changeInstallation(installed,registry,'provider',false,enabled.disabled).ok,false);
  const records=catalog(registry,installed,enabled.disabled);
  assert.deepEqual(records.find(x=>x.id==='client').activeDependents,[]);
  assert.deepEqual(records.find(x=>x.id==='end').disabledRequirements,['client']);
});
test('desktop backup round-trips only configuration, excludes local private records and rejects stale or failed restore',async()=>{
  const inventory=connectionFixture(),f=fixture({connections:inventory.service()});await start(f);
  await f.run(install());await f.run(w('open','lab'));await f.run({type:'app.data',id:'lab',value:{label:'private app data'}});
  await f.run({type:'theme',patch:{preset:'forest'}});await f.run({type:'theme.save',name:'Favorite'});
  await f.run({type:'settings.display',patch:{clock:'12h'}});await f.run({type:'profile.save',desktopId:'main',name:'Original'});
  let r=await f.run({type:'desktop.create',desktopId:'main',name:'Second'});const second=r.state.desktops.active.id;
  await f.run({type:'activation',id:'lab',enabled:false});
  r=await f.run({type:'backup.export'});assert.ok(r.ok);const backup=r.backup,doc=JSON.parse(backup),original=doc.configuration;
  assert.deepEqual(Object.keys(doc).sort(),['configuration','format','version']);
  assert.deepEqual(Object.keys(original).sort(),['desktops','disabled','installed','profiles','settings','theme','workspace']);
  assert.ok(!backup.includes('private app data')&&!backup.includes(inventory.get().id));
  assert.deepEqual(original.disabled,['lab']);
  assert.ok(validateBackup(backup,productionRegistry).ok);
  const preview=await f.run({type:'backup.preview',backup});assert.equal(preview.preview.summary.desktops,2);
  assert.equal(preview.preview.revision,f.get().revision);
  await f.run({type:'theme',patch:{preset:'azure'}});
  const changed=f.get();
  assert.equal((await f.run({type:'backup.restore',backup,expectedRevision:preview.preview.revision,confirm:true})).ok,false);
  assert.deepEqual(f.get(),changed);
  const expectedRevision=f.get().revision;
  assert.equal((await f.run({type:'backup.restore',backup,expectedRevision})).ok,false);
  f.block(true);assert.equal((await f.run({type:'backup.restore',backup,expectedRevision,confirm:true})).ok,false);assert.deepEqual(f.get(),changed);f.block(false);
  r=await f.run({type:'backup.restore',backup,expectedRevision,confirm:true});
  assert.ok(r.ok);for(const key of Object.keys(original))assert.deepEqual(r.state[key],original[key]);
  assert.equal(r.state.desktops.active.id,second);assert.equal(r.state.appData.lab.value.label,'private app data');
  assert.deepEqual(r.state.session,changed.session);assert.equal(r.diagnostics.connections.installation.id,inventory.get().id);
  assert.equal(r.state.notices[0].event,'backupRestored');
  await f.run({type:'session.exit'});
  assert.equal((await f.run({type:'backup.export'})).ok,false);
  assert.equal((await f.run({type:'backup.preview',backup})).ok,false);
});
test('backup import rejects unsupported or lossy configuration and extra authority fields',async()=>{
  const f=fixture();await start(f);const result=await f.run({type:'backup.export'});
  const base=JSON.parse(result.backup);
  const candidates=[
    '{bad', 'x'.repeat(MAX_BACKUP_CHARS+1),
    JSON.stringify({...base,version:99}),
    JSON.stringify({...base,credential:'claimed'}),
    JSON.stringify({...base,configuration:{...base.configuration,session:{mode:'account'}}}),
    JSON.stringify({...base,configuration:{...base.configuration,installed:[...base.configuration.installed,'unknown']}}),
    JSON.stringify({...base,configuration:{...base.configuration,disabled:['system']}}),
    JSON.stringify({...base,configuration:{...base.configuration,theme:{...base.configuration.theme,wall:'https://example.invalid/img'}}}),
    JSON.stringify({...base,configuration:{...base.configuration,workspace:{windows:[]}}})
  ];
  const before=f.get();for(const backup of candidates){
    assert.equal((await f.run({type:'backup.preview',backup})).ok,false);
    assert.equal((await f.run({type:'backup.restore',backup,expectedRevision:before.revision,confirm:true})).ok,false);
    assert.deepEqual(f.get(),before);
  }
  assert.throws(()=>createRegistry([{...desc('test'),capabilities:['backup']}]));
});

function recoveryFixture(initial,initialArchive){
  let raw=structuredClone(initial),archive=structuredClone(initialArchive),blocked=false,archiveBlocked=false,afterArchive=()=>{},archiveWrites=0;
  const repository={
    load:async()=>structuredClone(raw),save:async next=>{if(blocked)throw Error('disk');raw=structuredClone(next);},
    loadArchive:async()=>structuredClone(archive),saveArchive:async value=>{
      if(archiveBlocked||archive!==undefined)throw Error('archive');
      archive=structuredClone(value);archiveWrites++;afterArchive();
    }
  };
  const authority=createAuthority({registry:productionRegistry,repository,readGrants:async()=>({permissions:['storage'],origins:[]}),clock:()=>1700000000000});
  return {run:message=>authority.run(message),raw:()=>raw,archive:()=>archive,writes:()=>archiveWrites,
    block:v=>blocked=v,blockArchive:v=>archiveBlocked=v,change:v=>raw=v,afterArchive:fn=>afterArchive=fn};
}
const recoveryReview=(mode='defaults',backup)=>({type:'recovery.preview',mode,backup});
const commitRecovery=(preview,backup)=>({type:'recovery.commit',mode:preview.mode,backup,expectedDigest:preview.digest,confirm:true});
test('recovery excludes unknown schemas, oversized records and occupied archive slots',async()=>{
  const cases=[
    [{schema:999,opaque:'do not overwrite'},undefined,'unsupported'],
    [{schema:2,revision:-1,opaque:'λ'.repeat(300000)},undefined,'damaged'],
    [null,{schema:1,digest:'unrelated',snapshot:'old'},'damaged'],
    [undefined,undefined,'missing']
  ];
  for(const [raw,archive,status] of cases){
    const f=recoveryFixture(raw,archive),inspection=await f.run({type:'recovery.inspect'});
    assert.equal(inspection.recovery.status,status);assert.equal(inspection.recovery.canRecover,false);
    assert.equal((await f.run(recoveryReview())).ok,false);
    assert.equal((await f.run({type:'recovery.commit',mode:'defaults',confirm:true,expectedDigest:'wrong'})).ok,false);
    assert.deepEqual(f.raw(),raw);assert.deepEqual(f.archive(),archive);assert.equal(f.writes(),0);
  }
});
test('recovery preserves the exact damaged record before replacing; interrupted commit is safely retryable',async()=>{
  const raw={schema:2,revision:-1,opaque:'keep me'},f=recoveryFixture(raw);
  const inspect=await f.run({type:'recovery.inspect'});
  assert.deepEqual(inspect,{ok:true,recovery:{status:'damaged',canRecover:true,archiveStatus:'empty'}});
  const {preview}=await f.run(recoveryReview());assert.equal(preview.digest.length,64);
  assert.equal(JSON.stringify(preview).includes('keep me'),false);
  const commit=commitRecovery(preview);
  assert.equal((await f.run({...commit,confirm:false})).ok,false);
  assert.equal((await f.run({...commit,expectedDigest:'wrong'})).ok,false);
  f.blockArchive(true);assert.equal((await f.run(commit)).ok,false);assert.equal(f.archive(),undefined);
  f.blockArchive(false);f.block(true);assert.equal((await f.run(commit)).ok,false);
  assert.deepEqual(f.raw(),raw);assert.equal(f.archive().snapshot,JSON.stringify(raw));
  assert.equal(f.archive().digest,preview.digest);assert.equal(f.writes(),1);
  assert.equal((await f.run({type:'recovery.inspect'})).recovery.archiveStatus,'preserved');
  f.block(false);assert.deepEqual(await f.run(commit),{ok:true,recovered:true});
  const state=f.raw();assert.equal(state.revision,1);assert.equal(state.session.entryRequired,true);
  assert.match(state.recoveryEpoch,/^[0-9a-f-]{36}$/);assert.equal(state.notices[0].event,'storageRecovered');
  assert.equal(f.writes(),1);assert.equal(f.archive().snapshot,JSON.stringify(raw));
  assert.equal((await f.run({type:'session.enter',mode:'local'})).code,'storage-epoch-changed');
  assert.ok((await f.run({type:'session.enter',mode:'local',recoveryEpoch:state.recoveryEpoch})).ok);
  assert.equal((await f.run(commit)).ok,false);
});
test('recovery refuses changed storage even after archival verification',async()=>{
  const f=recoveryFixture(null),{preview}=await f.run(recoveryReview());
  f.afterArchive(()=>f.change({schema:55,opaque:'newer'}));
  assert.equal((await f.run(commitRecovery(preview))).ok,false);
  assert.deepEqual(f.raw(),{schema:55,opaque:'newer'});assert.equal(f.archive().snapshot,'null');
});
test('recovery restores only compatible configuration; excludes data, session and epoch from export',async()=>{
  const original=fixture();await start(original);await original.run(install());
  await original.run({type:'theme',patch:{preset:'frost'}});
  await original.run({type:'app.data',id:'lab',value:{label:'private'}});
  const {backup}=await original.run({type:'backup.export'});
  const f=recoveryFixture(null);
  assert.equal((await f.run(recoveryReview('backup','{}'))).ok,false);
  const {preview}=await f.run(recoveryReview('backup',backup));assert.equal(preview.summary.applications,5);
  assert.ok((await f.run(commitRecovery(preview,backup))).ok);
  const state=f.raw();assert.equal(state.theme.preset,'frost');assert.ok(state.installed.includes('lab'));
  assert.deepEqual(state.appData,{});assert.equal(state.session.entryRequired,true);
  assert.ok((await f.run({type:'session.enter',mode:'local',recoveryEpoch:state.recoveryEpoch})).ok);
  const exported=await f.run({type:'backup.export',recoveryEpoch:state.recoveryEpoch});
  assert.equal(JSON.stringify(JSON.parse(exported.backup)).includes('recoveryEpoch'),false);
  assert.equal(exported.backup.includes('private'),false);
});
test('renderer revokes subscriptions and refuses further writes after a storage generation change',async()=>{
  const f=fixture();let replacement=false,invalidations=0,removed=0,calls=0;
  const api={runtime:{async sendMessage(m){calls++;const r=await f.run(m);if(replacement&&r.state)r.state={...r.state,recoveryEpoch:'7fce41ca-bc54-4a88-88e8-f830428462db',revision:1};return r;}},
    storage:{onChanged:{addListener(){},removeListener(){removed++;}}}};
  const store=await createStore(api,productionRegistry,null,{onInvalidated:()=>invalidations++});
  store.subscribe(()=>assert.fail('invalidated view received state'));
  replacement=true;assert.equal((await store.refresh()).ok,false);
  assert.equal(invalidations,1);assert.equal(removed,1);assert.equal(store.isActive(),false);
  const before=calls;assert.equal((await store.theme({preset:'frost'})).ok,false);assert.equal(calls,before);
});

test('versioned application context exposes only requested methods and projected results',async()=>{
  const {APP_API_VERSION}=await import('../extension/engine/contract.js');
  const {createAppContext}=await import('../extension/engine/app-context.js');
  assert.equal(createRegistry([desc('sample')]).get('sample').apiVersion,APP_API_VERSION);
  assert.throws(()=>createRegistry([{...desc('sample'),apiVersion:2}]));
  assert.throws(()=>createRegistry([{...desc('sample'),capabilities:['backup']}]));
  const f=fixture();await start(f);await f.run(install());await f.run(w('open','lab'));await f.run(w('open','system'));
  const api={runtime:{sendMessage:m=>f.run(m)},storage:{onChanged:{addListener(){},removeListener(){}}}};
  const store=await createStore(api,productionRegistry,null);
  const scope=id=>createAppContext({app:productionRegistry.get(id),registry:productionRegistry,store,desktopId:'main',bounds:()=>B,open:app=>store.dispatch({type:'open',id:app},B,'main')});
  const lab=scope('lab'),ctx=lab.context;
  assert.ok(Object.isFrozen(ctx));assert.equal(ctx.apiVersion,APP_API_VERSION);
  assert.equal(ctx.backup,undefined);assert.equal(ctx.system,undefined);
  let changes=0;ctx.onChange((...args)=>{assert.deepEqual(args,[]);changes++;});
  assert.deepEqual(await ctx.storage.save({label:'test'}),{ok:true});
  const value=ctx.storage.get();value.label='mutated';assert.equal(ctx.storage.get().label,'test');
  assert.deepEqual(Object.keys(await ctx.probe()).sort(),['message','ok']);
  assert.ok(changes>0);
  const system=scope('system'),exported=await system.context.backup.export();
  assert.deepEqual(Object.keys(exported).sort(),['backup','ok']);
  assert.ok((await store.activation('lab',false)).ok);assert.equal(ctx.storage.get(),null);
  const before=changes;assert.equal((await ctx.storage.save({label:'denied'})).ok,false);
  lab.revoke();await store.theme({preset:'frost'});assert.equal(changes,before);
  system.revoke();assert.equal((await system.context.backup.export()).ok,false);
  store.dispose();
});

test('health inspection is local-session gated, read-only and exposes no archive contents',async()=>{
  const f=recoveryFixture(null),{preview}=await f.run(recoveryReview());
  assert.ok((await f.run(commitRecovery(preview))).ok);
  const epoch=f.raw().recoveryEpoch,request={type:'health.inspect',recoveryEpoch:epoch};
  assert.equal((await f.run(request)).ok,false);
  await f.run({type:'session.enter',mode:'local',recoveryEpoch:epoch});
  const before=structuredClone(f.raw()),result=await f.run(request);
  assert.ok(result.ok);assert.deepEqual(f.raw(),before);
  assert.deepEqual(result.inspection,{archive:'present',snapshotBytes:new TextEncoder().encode(JSON.stringify(before)).byteLength,revision:before.revision});
  assert.equal(f.writes(),1);
  const {inspectStorage}=await import('../extension/engine/health.js');
  assert.deepEqual(await inspectStorage({private:'x'},{loadArchive:async()=>{throw Error('secret');}}),
    {archive:'unavailable',snapshotBytes:15});
});

test('health report is an allowlisted projection, distinguishes normal inactivity from faults and never exposes private values',async()=>{
  const {healthReport}=await import('../extension/engine/health.js');
  const f=fixture();await start(f);await f.run(install());
  await f.run({type:'app.data',id:'lab',value:{label:'private-text'}});
  await f.run({type:'profile.save',name:'private-layout',desktopId:'main'});
  const state=f.get(),diagnostics={grants:{available:true,permissions:['storage','tabs'],origins:['https://private.test/*']},
    services:[{available:true,title:'private-title'},{faulted:true,available:false},{available:false,faulted:false}],
    connections:{installation:{status:'local',id:'private-id'},account:'private-account'}};
  const report=healthReport({state,diagnostics,reachable:true,writeStatus:'failed',version:'0.12.0',
    inspection:{archive:'present',snapshotBytes:123,revision:state.revision,snapshot:'private-archive'}});
  assert.equal(report.permissions,'unexpected');assert.equal(report.worker,'responding');
  assert.equal(report.storage.lastObservedSave,'failed');assert.equal(report.storage.recoveryArchive,'present');
  assert.deepEqual(report.services,{registered:3,available:1,faulted:1,inactive:1});
  assert.equal(report.installation,'local');assert.equal(report.totals.installed,5);
  assert.equal(JSON.stringify(report).includes('private'),false);
  const unavailable=healthReport({state,diagnostics,reachable:false,writeStatus:'failed',version:'secret'});
  assert.equal(unavailable.worker,'unavailable');assert.equal(unavailable.storage.configuration,'cached');
  assert.equal(unavailable.storage.lastObservedSave,'failed');assert.equal(unavailable.permissions,'unavailable');
  assert.equal(unavailable.services,null);assert.equal(unavailable.totals,null);assert.equal(unavailable.build,'unknown');
});

test('health preserves last failed save after reads, clears it only on observed successful write and expires an inspection on revision changes',async()=>{
  const f=fixture();await start(f);let offline=false;
  const api={runtime:{getManifest:()=>({version:'0.12.0'}),sendMessage:m=>offline?Promise.reject(Error('private')):f.run(m)},
    storage:{onChanged:{addListener(){},removeListener(){}}}};
  const store=await createStore(api,productionRegistry,null);
  assert.equal(store.health().storage.lastObservedSave,'not-observed');
  assert.ok((await store.inspectHealth()).ok);assert.ok(store.health().storage.snapshotBytes>0);
  f.block(true);assert.equal((await store.theme({preset:'frost'})).ok,false);
  assert.equal(store.health().storage.lastObservedSave,'failed');assert.equal(store.isPersistent(),false);
  assert.ok((await store.refresh()).ok);assert.equal(store.health().storage.lastObservedSave,'failed');
  assert.equal(store.health().storage.configuration,'readable');assert.equal(store.isPersistent(),false);
  f.block(false);assert.ok((await store.theme({preset:'frost'})).ok);
  assert.equal(store.health().storage.lastObservedSave,'saved');assert.equal(store.health().storage.snapshotBytes,null);
  assert.equal(store.isPersistent(),true);
  offline=true;assert.equal((await store.refresh()).ok,false);assert.equal(store.health().worker,'unavailable');
  assert.equal(store.health().services,null);assert.equal(store.health().permissions,'unavailable');
  offline=false;await store.refresh();assert.equal(store.health().worker,'responding');store.dispose();
});

test('only mounted System context exposes local health and check commands',async()=>{
  const {createAppContext}=await import('../extension/engine/app-context.js');
  const f=fixture();await start(f);await f.run(install());await f.run(w('open','lab'));await f.run(w('open','system'));
  const api={runtime:{sendMessage:m=>f.run(m)},storage:{onChanged:{addListener(){},removeListener(){}}}};
  const store=await createStore(api,productionRegistry,null);
  const scope=id=>createAppContext({app:productionRegistry.get(id),registry:productionRegistry,store,desktopId:'main',bounds:()=>B,open:()=>{}});
  const lab=scope('lab'),system=scope('system');
  assert.equal(lab.context.system,undefined);assert.equal(system.context.system.get().health.permissions,'expected');
  assert.deepEqual(await system.context.system.checkHealth(),{ok:true});
  assert.ok(system.context.system.get().health.storage.snapshotBytes>0);
  system.revoke();assert.equal(system.context.system.get(),null);assert.equal((await system.context.system.checkHealth()).ok,false);
  lab.revoke();store.dispose();
});

test('a late failed renderer read cannot replace newer health evidence',async()=>{
  const f=fixture();await start(f);let deferred=null;
  const api={runtime:{sendMessage:m=>{
    if(deferred===false){return new Promise(resolve=>{deferred=resolve;});}
    return f.run(m);
  }},storage:{onChanged:{addListener(){},removeListener(){}}}};
  const store=await createStore(api,productionRegistry,null);
  deferred=false;const slow=store.refresh();
  assert.equal(typeof deferred,'function');
  assert.ok((await store.theme({preset:'frost'})).ok);
  deferred({ok:false,message:'late unavailable'});
  await slow;
  assert.equal(store.health().worker,'responding');assert.equal(store.health().storage.lastObservedSave,'saved');
  assert.equal(store.get().theme.preset,'frost');store.dispose();
});

test('health distinguishes a responding worker with unavailable state from transport loss',async()=>{
  const f=fixture();await start(f);let failure=false;
  const api={runtime:{sendMessage:m=>failure?Promise.resolve({ok:false,message:'Framework storage or service unavailable.'}):f.run(m)},
    storage:{onChanged:{addListener(){},removeListener(){}}}};
  const store=await createStore(api,productionRegistry,null);
  failure=true;assert.equal((await store.refresh()).ok,false);
  assert.equal(store.health().worker,'responding-no-state');assert.equal(store.health().storage.configuration,'cached');
  assert.equal(store.health().permissions,'unavailable');assert.equal(store.health().services,null);
  store.dispose();
});

test('retired Connections layout and canonical historical backup migrate without losing other preferences or validating unknown apps',async()=>{
  const {createBackup,validateBackup}=await import('../extension/engine/backup.js');
  const oldRegistry=createRegistry([...productionRegistry.list(),{...desc('connections'),system:true,defaultInstalled:true,legacyInstalled:true}]);
  const raw=decodeState(null,oldRegistry);
  raw.theme.preset='forest';
  raw.workspace=transition(raw.workspace,{type:'open',id:'connections'},oldRegistry,B);
  raw.profiles=[{name:'Old layout',workspace:structuredClone(raw.workspace)}];
  raw.desktops.inactive=[{id:'desktop-12345678-1234-4123-8123-123456789abc',slot:2,name:'Old desktop',workspace:structuredClone(raw.workspace)}];
  const oldBackup=createBackup(decodeState(raw,oldRegistry));
  const result=validateBackup(oldBackup,productionRegistry);
  assert.ok(result.ok,result.message);assert.equal(result.summary.retiredConnections,true);
  const cleaned=decodeState(raw,productionRegistry);
  for(const config of [result.configuration,cleaned]){
    assert.equal(config.theme.preset,'forest');assert.equal(config.installed.includes('connections'),false);
    for(const layout of [config.workspace,config.profiles[0].workspace,config.desktops.inactive[0].workspace]){
      assert.equal(layout.taskOrder.includes('connections'),false);assert.ok(layout.windows.some(w=>w.id==='workspace'));
    }
  }
  const corrupt=JSON.parse(oldBackup);corrupt.configuration.installed.push('unknown-app');
  assert.equal(validateBackup(JSON.stringify(corrupt),productionRegistry).ok,false);
  const injected=JSON.parse(oldBackup);injected.configuration.workspace.windows.at(-1).token='secret';
  assert.equal(validateBackup(JSON.stringify(injected),productionRegistry).ok,false);
  assert.equal(validateBackup(createBackup(cleaned),productionRegistry).summary.retiredConnections,undefined);
});

test('health compares actual grants with exact packaged manifest instead of treating staging identity permissions as anomalies',async()=>{
  const {healthReport}=await import('../extension/engine/health.js');
  const state=decodeState(null,productionRegistry),manifest={permissions:['storage','identity','alarms'],host_permissions:['https://id.example.invalid/*']};
  const diagnostics={grants:{available:true,permissions:['alarms','identity','storage'],origins:['https://id.example.invalid/*']}};
  const report=()=>healthReport({state,diagnostics,reachable:true,manifest,version:'0.16.3'});
  assert.equal(report().permissions,'expected');
  diagnostics.grants.origins.push('https://unexpected.invalid/*');assert.equal(report().permissions,'unexpected');
  diagnostics.grants.origins.pop();diagnostics.grants.permissions.pop();assert.equal(report().permissions,'unexpected');
});
