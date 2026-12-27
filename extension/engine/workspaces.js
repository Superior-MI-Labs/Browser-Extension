import {decodeWorkspace} from './windows.js';
export const MAX_PROFILES=8;
export const profileName=value=>typeof value==='string'&&value.trim().length>0&&value.trim().length<=32&& !/[\x00-\x1f\x7f]/.test(value)?value.trim():null;
export function decodeProfiles(raw,registry){
  const profiles=[],seen=new Set();
  for(const item of Array.isArray(raw)?raw.slice(0,MAX_PROFILES):[]){
    const name=profileName(item?.name),workspace=decodeWorkspace(item?.workspace,registry);
    if(!name||!workspace||seen.has(name.toLowerCase()))continue;
    seen.add(name.toLowerCase());profiles.push({name,workspace});
  }
  return profiles;
}
export function changeProfile(state,action,registry,profileRegistry=registry){
  const name=profileName(action.name);
  if(!name)return {ok:false,message:'Use a layout name of 1–32 characters.'};
  const profiles=decodeProfiles(state.profiles,profileRegistry),index=profiles.findIndex(p=>p.name.toLowerCase()===name.toLowerCase());
  if(action.type==='profile.save'){
    if(index<0&&profiles.length>=MAX_PROFILES)return {ok:false,message:'Eight saved layouts maximum.'};
    if(index>=0&&action.replace!==true)return {ok:false,message:'That layout already exists. Choose Replace to overwrite it.'};
    const item={name,workspace:decodeWorkspace(state.workspace,registry)};
    if(index<0)profiles.push(item);else profiles[index]=item;
    return {ok:true,state:{...state,profiles}};
  }
  if(index<0)return {ok:false,message:'Saved layout not found.'};
  if(action.type==='profile.restore')return {ok:true,state:{...state,workspace:decodeWorkspace(profiles[index].workspace,registry)}};
  if(action.type==='profile.delete')return {ok:true,state:{...state,profiles:profiles.filter((_,i)=>i!==index)}};
  return {ok:false,message:'Unknown layout action.'};
}
