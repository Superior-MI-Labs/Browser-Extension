import {colors,decodeTheme,presets} from './theme.js';
import {changeSavedTheme} from './settings.js';

// The file format is independent of the private workspace schema. Display
// names and CSS filters always come from the packaged preset catalog.
export const THEME_FILE_LIMIT=4096;
export const THEME_FILE_FORMAT='superior-mi-theme';
export const themeFields=Object.freeze(['preset',...colors,'wall','frame','opacity','text']);
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&
  Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const error=message=>({ok:false,message});
const invalid=()=>error('Choose a valid Superior MI theme file.');
export function exportTheme(theme){
  const current=decodeTheme({...theme,preset:typeof theme?.preset==='string'?theme.preset:'harbor'});
  const values=Object.fromEntries(themeFields.map(k=>[k,current[k]]));
  return JSON.stringify({format:THEME_FILE_FORMAT,version:1,theme:values},null,2)+'\n';
}
export function readTheme(text){
  if(typeof text!=='string'||!text||text.length>THEME_FILE_LIMIT)return invalid();
  // All v1 keys and values are ASCII tokens or numbers. No escapes,
  // duplicate keys, embedded whitespace in tokens or lossy conversions.
  if(/[^\x09\x0a\x0d\x20-\x7e]/.test(text)||text.includes('\\'))return invalid();
  let data;
  try{data=JSON.parse(text)}catch{return invalid()}
  if(!exact(data,['format','version','theme'])||data.format!==THEME_FILE_FORMAT)return invalid();
  if(data.version!==1)return error('This theme file version is unsupported.');
  const raw=data.theme;
  if(!exact(raw,themeFields)||typeof raw.preset!=='string'||!Object.hasOwn(presets,raw.preset))return invalid();
  const decoded=decodeTheme(raw);
  if(themeFields.some(key=>raw[key]!==decoded[key]))return invalid();
  // All allowed string values are whitespace-free. Comparing to the
  // parsed representation rejects repeated keys without relying on order.
  if(text.replace(/\s/g,'')!==JSON.stringify(data))return invalid();
  return {ok:true,theme:decoded};
}
export function reviewTheme(state,text){
  const result=readTheme(text);
  if(!result.ok)return result;
  return {ok:true,preview:{revision:state.revision,incoming:result.theme,current:decodeTheme(state.theme)}};
}
export function addThemeCopy(state,message){
  if(message.confirm!==true||message.expectedRevision!==state.revision)
    return error('The desktop changed. Review the theme again.');
  const result=readTheme(message.file);
  if(!result.ok)return result;
  // Use the same name, capacity and case rules as Save current theme,
  // without ever applying or replacing an existing theme.
  const changed=changeSavedTheme({...state,theme:result.theme},{type:'theme.save',name:message.name,replace:false,copyOnly:true});
  if(!changed.ok)return changed;
  return {ok:true,state:{...state,settings:changed.state.settings}};
}
