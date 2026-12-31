import {decodeTheme} from './theme.js';
import {profileName} from './workspaces.js';

export const MAX_SAVED_THEMES=12;
export const displayOptions=Object.freeze({
  desktopIcons:Object.freeze(['regular','compact','hidden']),
  taskbar:Object.freeze(['labels','icons']),
  clock:Object.freeze(['24h','12h','hidden'])
});
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const error=message=>({ok:false,message});
export function decodeDisplay(raw){
  return Object.fromEntries(Object.entries(displayOptions).map(([key,values])=>[key,values.includes(raw?.[key])?raw[key]:values[0]]));
}
export function decodeSavedThemes(raw){
  const result=[],names=new Set();
  for(const item of Array.isArray(raw)?raw.slice(0,MAX_SAVED_THEMES):[]){
    const name=profileName(item?.name);
    if(!name||!plain(item.theme)||names.has(name.toLowerCase()))continue;
    names.add(name.toLowerCase());result.push({name,theme:decodeTheme(item.theme)});
  }
  return result;
}
export function decodeSettings(raw){return {display:decodeDisplay(raw?.display),savedThemes:decodeSavedThemes(raw?.savedThemes)};}
export function updateDisplay(state,patch){
  if(!plain(patch))return error('Invalid display settings.');
  if(patch.reset===true&&Object.keys(patch).length===1){
    return {ok:true,state:{...state,settings:{...state.settings,display:decodeDisplay(null)}}};
  }
  const keys=Object.keys(patch);
  if(!keys.length||keys.some(key=>!Object.hasOwn(displayOptions,key)||!displayOptions[key].includes(patch[key])))return error('Invalid display setting.');
  return {ok:true,state:{...state,settings:{...state.settings,display:decodeDisplay({...state.settings.display,...patch})}}};
}
export function changeSavedTheme(state,action){
  const name=profileName(action.name);
  if(!name)return error('Use a theme name of 1–32 characters.');
  const savedThemes=decodeSavedThemes(state.settings.savedThemes),index=savedThemes.findIndex(x=>x.name.toLowerCase()===name.toLowerCase());
  if(action.type==='theme.save'){
    if(index<0&&savedThemes.length>=MAX_SAVED_THEMES)return error('Twelve saved themes maximum.');
    if(index>=0&&action.replace!==true)return error(action.copyOnly?'That name is taken. Choose another name.':'That theme already exists. Choose Replace to overwrite it.');
    const item={name,theme:decodeTheme(state.theme)};
    if(index<0)savedThemes.push(item);else savedThemes[index]=item;
    return {ok:true,state:{...state,settings:{...state.settings,savedThemes}}};
  }
  if(index<0)return error('Saved theme not found.');
  if(action.type==='theme.apply')return {ok:true,state:{...state,theme:decodeTheme(savedThemes[index].theme)}};
  if(action.type==='theme.delete'){
    savedThemes.splice(index,1);
    return {ok:true,state:{...state,settings:{...state.settings,savedThemes}}};
  }
  return error('Unknown theme action.');
}
