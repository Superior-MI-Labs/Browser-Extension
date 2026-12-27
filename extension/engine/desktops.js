/** Virtual desktops own independent window arrangements, not separate accounts,
 * app installations, grants or app-data stores. The active workspace lives only
 * at state.workspace; inactive layouts are parked here, avoiding two writers. */
import {decodeWorkspace,emptyWorkspace} from './windows.js';
import {profileName} from './workspaces.js';
export const MAX_DESKTOPS=6;
const idPattern=/^(?:main|desktop-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/;
const defaultActive=()=>({id:'main',slot:1,name:'Desktop 1'});
function descriptor(value){
  const name=profileName(value?.name);
  return name&&typeof value.id==='string'&&idPattern.test(value.id)&&Number.isInteger(value.slot)&&value.slot>=1&&value.slot<=MAX_DESKTOPS?
    {id:value.id,slot:value.slot,name}:null;
}
export function decodeDesktops(raw,registry){
  const active=descriptor(raw?.active)??defaultActive(),inactive=[];
  const ids=new Set([active.id]),slots=new Set([active.slot]),names=new Set([active.name.toLowerCase()]);
  for(const item of Array.isArray(raw?.inactive)?raw.inactive.slice(0,MAX_DESKTOPS-1):[]){
    const d=descriptor(item),workspace=decodeWorkspace(item?.workspace,registry);
    if(!d||!workspace||ids.has(d.id)||slots.has(d.slot)||names.has(d.name.toLowerCase()))continue;
    ids.add(d.id);slots.add(d.slot);names.add(d.name.toLowerCase());inactive.push({...d,workspace});
  }
  return {active,inactive:inactive.sort((a,b)=>a.slot-b.slot)};
}
export function desktopList(desktops){
  return [
    {...desktops.active,active:true},
    ...desktops.inactive.map(({id,slot,name})=>({id,slot,name,active:false}))
  ].sort((a,b)=>a.slot-b.slot);
}
const deny=message=>({ok:false,message});
export function changeDesktop(state,action,registry,newId=()=>crypto.randomUUID()){
  const d=decodeDesktops(state.desktops,registry),list=desktopList(d);
  const result=(active,inactive,workspace=state.workspace)=>({ok:true,state:{...state,workspace,desktops:{active,inactive:inactive.sort((a,b)=>a.slot-b.slot)}}});
  const target=action.id===d.active.id?d.active:d.inactive.find(item=>item.id===action.id);
  if(action.type==='desktop.switch'){
    if(!target)return deny('Desktop no longer exists.');
    if(target.id===d.active.id)return {ok:true,state};
    const {workspace,...active}=target;
    return result(active,[...d.inactive.filter(x=>x.id!==active.id),{...d.active,workspace:decodeWorkspace(state.workspace,registry)??emptyWorkspace()}],workspace);
  }
  if(action.type==='desktop.delete'){
    if(!target)return deny('Desktop no longer exists.');
    if(target.id===d.active.id)return deny('Switch to another desktop before deleting this one.');
    return result(d.active,d.inactive.filter(x=>x.id!==target.id));
  }
  const name=profileName(action.name);
  if(!name)return deny('Use a desktop name of 1–32 characters.');
  if(action.type==='desktop.create'){
    if(list.length>=MAX_DESKTOPS)return deny('Six virtual desktops maximum.');
    if(list.some(x=>x.name.toLowerCase()===name.toLowerCase()))return deny('That desktop name is already in use.');
    const slot=Array.from({length:MAX_DESKTOPS},(_,i)=>i+1).find(i=>!list.some(x=>x.slot===i));
    const active=descriptor({id:'desktop-'+newId(),slot,name});
    if(!active||list.some(x=>x.id===active.id))return deny('Could not create desktop identity.');
    return result(active,[...d.inactive,{...d.active,workspace:decodeWorkspace(state.workspace,registry)??emptyWorkspace()}],emptyWorkspace());
  }
  if(action.type==='desktop.rename'){
    if(!target)return deny('Desktop no longer exists.');
    if(list.some(x=>x.id!==target.id&&x.name.toLowerCase()===name.toLowerCase()))return deny('That desktop name is already in use.');
    return target.id===d.active.id?result({...d.active,name},d.inactive):result(d.active,d.inactive.map(x=>x.id===target.id?{...x,name}:x));
  }
  return deny('Unknown desktop action.');
}
