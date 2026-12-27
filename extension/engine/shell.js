import {el,button} from './dom.js';
import {icon} from './icons.js';
import {applyTheme} from './theme.js';
import {createWindowView} from './window-view.js';
import {commands} from './commands.js';
import {desktopList} from './desktops.js';
import {desktopAvailable} from './session.js';
import {createSessionView} from './session-view.js';
export function mountDesktop(mount,registry,store,surface){
  const root=el('div',{id:'desktop-app','data-frame':'bevel'});
  const brand=el('div',{class:'brand'},icon('harbor'),el('span',{text:'Superior MI'}),el('small',{text:'— Desktop'}));
  const header=el('header',{class:'brandbar'},brand,el('div',{class:'grow'}));
  const area=el('main',{class:'area','aria-label':'Desktop workspace','data-wall':'harbor'});
  const wall=el('div',{class:'wall','aria-hidden':'true'}),shortcuts=el('nav',{class:'desktop-icons','aria-label':'Desktop shortcuts'}),layer=el('div',{class:'window-layer'});
  area.append(wall,shortcuts,layer);
  const tasks=el('div',{class:'tasks','aria-label':'Running applications'});
  const tray=el('div',{class:'tray'});
  const start=button('Start menu',()=>setMenu(menu.hidden||commandMode),{glyph:'apps',className:'start-btn',text:'Start'});
  start.setAttribute('aria-expanded','false');start.setAttribute('aria-controls','launcher');
  const clock=el('time',{class:'clock','aria-label':'Local time'}),status=el('span',{class:'desktop-status',text:'Local',title:'Local framework build'});
  const tile=button('Tile open windows',()=>dispatch({type:'tile'}),{className:'tray-button',text:'▦'});
  const show=button('Show desktop or restore windows',()=>dispatch({type:'show'}),{className:'tray-button',text:'▱'});
  const notices=button('Open System center',()=>open('system'),{className:'tray-button',text:'System'});
  tray.append(tile,show,notices,status,clock);
  const footer=el('footer',{class:'taskbar'},start,tasks,tray);
  const menu=el('section',{class:'launcher',id:'launcher',hidden:true,'aria-label':'Start menu'},el('header',{},icon('harbor'),el('span',{text:'Superior MI'})));
  const search=el('input',{type:'search',class:'field app-search',placeholder:'Find an application…','aria-label':'Search applications'});
  const list=el('div',{class:'launcher-list'});
  menu.append(el('div',{class:'inner'},search,list,el('div',{class:'actions'},button('Tile windows',()=>{dispatch({type:'tile'});setMenu(false);}),button('Cascade',()=>{dispatch({type:'cascade'});setMenu(false);}),button('Reset layout',()=>{dispatch({type:'reset'});setMenu(false);}))));
  const sessionView=createSessionView(store,surface);
  root.append(header,area,footer,menu,sessionView.entry,sessionView.curtain);mount.append(root);
  const desktopPicker=el('select',{class:'desktop-picker','aria-label':'Virtual desktop',title:'Switch virtual desktop'});
  desktopPicker.addEventListener('change',async()=>{
    desktopPicker.disabled=true;
    const result=await store.desktop('switch',desktopPicker.value);
    desktopPicker.value=store.get().desktops.active.id;
    desktopPicker.title=result.ok?'Switch virtual desktop':result.message;
    desktopPicker.disabled=false;
  });
  header.append(desktopPicker);
  const paletteButton=button('Command palette',()=>setMenu(true,false,true),{className:'chrome-action',text:'Ctrl+K'});
  paletteButton.setAttribute('aria-controls','launcher');paletteButton.setAttribute('aria-expanded','false');header.append(paletteButton);
  header.append(button('Appearance settings',()=>open('appearance'),{glyph:'settings',className:'chrome-action',text:'Theme'}));
  if(surface==='popup'){
    const expand=el('a',{class:'chrome-action expand','aria-label':'Expand to full desktop',title:'Open the same workspace in a full browser tab',href:'desktop.html',target:'_blank',rel:'noopener'},'↗',el('span',{text:'Expand'}));
    header.append(expand);
  }else header.append(el('span',{class:'surface-label',text:'Full desktop'}));
  const views=new Map();
  const taskButtons=new Map();
  let timer,previousInstalled='',previousDesktops='',renderedDesktop=null,commandMode=false;
  function bounds(){return {w:Math.max(1,area.clientWidth),h:Math.max(1,area.clientHeight)};}
  function dispatch(a){return store.dispatch(a,bounds());}
  async function open(id){
    const prior=document.activeElement,desktopId=store.get().desktops.active.id;
    setMenu(false);
    const result=await store.dispatch({type:'open',id},bounds(),desktopId);
    if(result.ok&&desktopAvailable(store.get().session)&&store.get().desktops.active.id===desktopId&&
      store.get().workspace.active===id&&(document.activeElement===prior||document.activeElement===document.body))views.get(id)?.focusTitle();
  }
  function appButton(a,klass){return button('Open '+a.title,()=>open(a.id),{glyph:a.icon,text:a.title,className:klass,title:a.description});}
  function installedApps(){const ids=new Set(store.enabled());return registry.list().filter(a=>ids.has(a.id));}
  function renderMenu(){
    const matches=commands(registry,store.enabled(),search.value,{includeActions:commandMode});
    list.replaceChildren(...(matches.length?matches.map(c=>c.app?appButton(registry.get(c.app),'launcher-app'):
      button(c.title,()=>runCommand(c.action),{className:'launcher-app'})):[el('p',{text:'No matching commands.'})]));
  }
  async function runCommand(action){
    const desktopId=store.get().desktops.active.id,prior=document.activeElement;
    setMenu(false);
    if(action==='pause')return store.pause();
    if(action==='exit')return store.exitLocal();
    const result=await store.dispatch({type:action},bounds(),desktopId);
    if(result.ok&&['next','previous'].includes(action)&&desktopAvailable(store.get().session)&&
      store.get().desktops.active.id===desktopId&&(document.activeElement===prior||document.activeElement===document.body))views.get(store.get().workspace.active)?.focusTitle();
  }
  function setMenu(open,restore=false,palette=false){if(open&&!desktopAvailable(store.get().session))return;commandMode=palette;menu.hidden=!open;start.setAttribute('aria-expanded',String(open&&!palette));paletteButton.setAttribute('aria-expanded',String(open&&palette));if(open){search.value='';search.setAttribute('aria-label',palette?'Search commands':'Search applications');search.placeholder=palette?'Find a command…':'Find an application…';renderMenu();search.focus();}else if(restore)start.focus();}
  search.addEventListener('input',renderMenu);
  search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();const b=list.querySelector('button');if(b)b.click();}});
  root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){setMenu(false,true);e.preventDefault();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setMenu(true,false,true);}});
  root.addEventListener('pointerdown',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!start.contains(e.target)&&!e.target.closest('[aria-label="Command palette"]'))setMenu(false);});
  function render(state,persistent=store.isPersistent()){
    const {workspace:s,theme,desktops,settings}=state;
    const priorFocus=document.activeElement,focusedWindow=layer.contains(priorFocus)?priorFocus.closest('[data-window]')?.dataset.window:null;
    applyTheme(root,area,theme);
    root.dataset.desktopIcons=settings.display.desktopIcons;root.dataset.taskbar=settings.display.taskbar;root.dataset.clock=settings.display.clock;tick();
    const desktopId=desktops.active.id;
    const list=desktopList(desktops),desktopKey=JSON.stringify(list.map(({id,name})=>[id,name]));
    if(desktopKey!==previousDesktops){
      previousDesktops=desktopKey;
      desktopPicker.replaceChildren(...list.map(d=>el('option',{value:d.id,text:d.name})));
    }
    if(desktopPicker.value!==desktopId)desktopPicker.value=desktopId;
    // Open application instances are scoped to one virtual desktop. Same app
    // ID in another workspace must never inherit a live view or pending gesture.
    const switched=renderedDesktop!==null&&renderedDesktop!==desktopId;
    if(switched){
      setMenu(false);
      for(const view of views.values())view.dispose();
      views.clear();
      for(const b of taskButtons.values())b.remove();
      taskButtons.clear();
    }
    renderedDesktop=desktopId;
    status.textContent=persistent?'Local':'Not saved';
    notices.textContent='System'+(state.notices.some(n=>!n.read)?' '+state.notices.filter(n=>!n.read).length:'');
    const blocked=!desktopAvailable(state.session);
    header.inert=area.inert=footer.inert=blocked;
    if(blocked)setMenu(false);
    const visibleWindows=blocked?{windows:[],taskOrder:[],active:null}:s;
    const installedKey=JSON.stringify([state.installed,state.disabled]);
    if(installedKey!==previousInstalled){
      previousInstalled=installedKey;
      const focused=document.activeElement?.dataset.shortcut;
      shortcuts.replaceChildren(...installedApps().map(a=>{
        const b=appButton(a,'shortcut');b.dataset.shortcut=a.id;return b;
      }));
      if(focused)[...shortcuts.children].find(b=>b.dataset.shortcut===focused)?.focus({preventScroll:true});
      if(!menu.hidden)renderMenu();
    }
    for(const [id,v] of views)if(!visibleWindows.windows.some(w=>w.id===id)){v.dispose();views.delete(id);}
    const contextFor=app=>{
      const c={},caps=new Set(app.capabilities),subscriptions=new Set();
      let active=true;
      const unavailable={ok:false,message:'Application is no longer open.'};
      if(caps.has('catalog'))c.apps=()=>active?installedApps().map(({id,title,description,icon})=>({id,title,description,icon})):[];
      if(caps.has('launch'))c.open=id=>{if(active)open(id);};
      if(caps.has('arrange'))c.arrange=type=>{if(active&&['tile','cascade','show','reset'].includes(type))dispatch({type});};
      if(caps.has('appearance'))Object.assign(c,{setTheme:patch=>active?store.theme(patch):unavailable,getTheme:()=>active?({...store.get().theme}):null});
      if(caps.has('settings'))c.settings=Object.freeze({get:()=>active?store.settings():null,
        display:patch=>active?store.display(patch):unavailable,
        theme:(type,name,replace)=>active?store.savedTheme(type,name,replace):unavailable});
      if(caps.has('manage-apps'))Object.assign(c,{
        catalog:()=>active?store.catalog():[],
        installation:(id,install,options)=>active?store.installation(id,install,options):unavailable,
        activation:(id,enabled)=>active?store.activation(id,enabled):unavailable
      });
      if(caps.has('app-storage'))c.storage=Object.freeze({
        get:()=>active?store.appData(app.id):null,
        save:value=>active?store.saveAppData(app.id,value):unavailable
      });
      if(caps.has('workspace-profiles'))c.profiles=Object.freeze({
        list:()=>active?structuredClone(store.get().profiles):[],action:(type,name,replace)=>active?store.profile(type,name,replace):unavailable
      });
      if(caps.has('workspace-desktops'))c.desktops=Object.freeze({
        list:()=>active?desktopList(store.get().desktops):[],
        action:(type,id,name)=>active?store.desktop(type,id,name,desktopId):unavailable
      });
      if(caps.has('system-view'))c.system=Object.freeze({
        get:()=>({notices:structuredClone(store.get().notices),diagnostics:structuredClone({grants:store.diagnostics()?.grants,services:store.diagnostics()?.services}),
          apps:registry.list().filter(a=>store.get().installed.includes(a.id)).map(({id,title,capabilities})=>({id,title,enabled:!store.get().disabled.includes(id),capabilities:[...capabilities]}))}),
        notices:(type,id)=>active?store.notices(type,id):unavailable,pause:()=>active?store.pause():unavailable,exit:()=>active?store.exitLocal():unavailable
      });
      if(caps.has('backup'))c.backup=Object.freeze({
        export:()=>active?store.exportBackup():unavailable,
        preview:text=>active?store.previewBackup(text):unavailable,
        restore:(text,revision)=>active?store.restoreBackup(text,revision):unavailable
      });
      if(caps.has('connection-view'))c.connections=Object.freeze({
        get:()=>active?structuredClone(store.diagnostics()?.connections):null,
        refresh:()=>active?store.refresh():unavailable
      });
      if(caps.has('service-probe'))c.probe=()=>active?store.probe(app.id):unavailable;
      if(['appearance','settings','manage-apps','app-storage','workspace-profiles','workspace-desktops','system-view','connection-view'].some(cap=>caps.has(cap)))c.onChange=fn=>{
        if(!active)return ()=>{};
        const off=store.subscribe((...args)=>{if(active)fn(...args);});
        subscriptions.add(off);return ()=>{off();subscriptions.delete(off);};
      };
      return {context:Object.freeze(c),revoke(){active=false;for(const off of subscriptions)off();subscriptions.clear();}};
    };
    visibleWindows.windows.forEach((w,i)=>{
      if(!views.has(w.id)){
        const app=registry.get(w.id);
        const scope=contextFor(app);
        const view=createWindowView({app,layer,dispatch:action=>store.dispatch(action,bounds(),desktopId),bounds,context:scope.context,stateFor:()=>store.get().workspace});
        views.set(w.id,{...view,dispose(){scope.revoke();view.dispose();}});
      }
      views.get(w.id).render(w,s.active===w.id,i+1);
    });
    // Keep button DOM identity and keyboard focus when activity changes.
    // Window stacking has no influence on this independent launch order.
    const byId=new Map(visibleWindows.windows.map(w=>[w.id,w]));
    for(const [id,b] of taskButtons)if(!byId.has(id)){b.remove();taskButtons.delete(id);}
    const focused=document.activeElement;
    visibleWindows.taskOrder.forEach((id,i)=>{
      const w=byId.get(id),a=registry.get(id);
      const label=(w.min?'Restore ':s.active===id?'Minimize ':'Activate ')+a.title;
      let b=taskButtons.get(id);
      if(!b){
        b=button(label,()=>store.dispatch({type:'task',id},bounds(),desktopId),{glyph:a.icon,text:a.title,className:'task',title:a.title});
        b.dataset.task=id;taskButtons.set(id,b);
      }
      const activity=w.min?'minimized':s.active===id?'active':'open';
      if(b.dataset.state!==activity)b.dataset.state=activity;
      if(b.getAttribute('aria-label')!==label)b.setAttribute('aria-label',label);
      if(tasks.children[i]!==b)tasks.insertBefore(b,tasks.children[i]??null);
    });
    if(focused&&tasks.contains(focused)&&document.activeElement!==focused)focused.focus({preventScroll:true});
    root.dataset.session=blocked?(state.session.entryRequired?'entry':'paused'):'desktop';
    const {stage,changed}=sessionView.render(state.session);
    if(stage==='desktop'){
      if(changed&&priorFocus!==document.body&&!root.contains(priorFocus))start.focus({preventScroll:true});
      else if(changed&&priorFocus?.closest('.entry-screen,.privacy-curtain'))start.focus({preventScroll:true});
      else if(focusedWindow&&(!priorFocus.isConnected||priorFocus.closest('[hidden]'))){
        // Do not strand keyboard focus on a removed/minimized window.
        const target=switched?desktopPicker:taskButtons.get(focusedWindow)??taskButtons.get(s.active)??start;
        target.focus({preventScroll:true});
      }
    }
  }
  const tick=()=>{const date=new Date();clock.textContent=date.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',hour12:store.get().settings.display.clock==='12h'});clock.dateTime=date.toISOString();};
  tick();timer=setInterval(tick,15000);
  const resize=()=>render(store.get());
  const off=store.subscribe(render), observer=new ResizeObserver(resize);
  window.addEventListener('resize',resize);observer.observe(area);render(store.get());
  return ()=>{clearInterval(timer);observer.disconnect();window.removeEventListener('resize',resize);off();for(const v of views.values())v.dispose();store.dispose();root.remove();};
}
