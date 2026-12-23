import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegistry} from '../extension/engine/registry.js';
import {fitRect,toPixels,fromPixels,tiles,validRect} from '../extension/engine/geometry.js';
import {emptyWorkspace,initialWorkspace,transition,decodeWorkspace} from '../extension/engine/windows.js';
import {decodeTheme,patchTheme,presets} from '../extension/engine/theme.js';
import {createStore,KEY} from '../extension/engine/store.js';
const desc=id=>({id,title:id,description:id,min:[225,140],mount(){},capabilities:[]});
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
  legacy.windows.reverse();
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
test('shared local store persists layout/theme, takes latest snapshot and recovers invalid input',()=>{
  const data=new Map();const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const a=createStore(storage,registry),b=createStore(storage,registry);
  a.dispatch({type:'open',id:'lab'},B);b.theme({preset:'forest'});
  const c=createStore(storage,registry);
  assert.equal(c.get().theme.preset,'forest');assert.ok(c.get().workspace.windows.some(w=>w.id==='lab'));
  storage.setItem(KEY,'broken');assert.equal(createStore(storage,registry).get().theme.preset,'harbor');
});
test('task order persists, including first upgrade from a 0.5.0 snapshot and cross-surface writes',()=>{
  const data=new Map();const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const legacy=initialWorkspace(registry);delete legacy.taskOrder;
  const theme=decodeTheme({preset:'azure'});
  storage.setItem(KEY,JSON.stringify({schema:1,workspace:legacy,theme}));
  const target=new EventTarget(),a=createStore(storage,registry,target),b=createStore(storage,registry);
  a.dispatch({type:'open',id:'lab'},B);b.dispatch({type:'task',id:'workspace'},B);
  const event=new Event('storage');Object.assign(event,{key:KEY,newValue:storage.getItem(KEY),storageArea:storage});
  target.dispatchEvent(event);
  for(const store of [a,b,createStore(storage,registry)]){
    assert.deepEqual(store.get().workspace.taskOrder,['workspace','apps','lab']);
    assert.equal(store.get().workspace.active,'workspace');
    assert.equal(store.get().theme.preset,theme.preset);
  }
});
test('storage write failure leaves functional in-memory state and signals not saved',()=>{
  const s=createStore({getItem(){return null},setItem(){throw new Error('quota')}},registry);
  s.dispatch({type:'open',id:'lab'},B);s.theme({preset:'frost'});
  assert.equal(s.isPersistent(),false);assert.equal(s.get().theme.preset,'frost');assert.ok(s.get().workspace.windows.some(w=>w.id==='lab'));
});
