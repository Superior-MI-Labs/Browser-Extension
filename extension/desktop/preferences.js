import {normalizeTheme} from "./appearance.js";
import {restoreState} from "./window-state.js";
export const THEME_KEY="smi.desktop.appearance.v1",WELCOME_KEY="smi.desktop.welcome.v1";
export const layoutKey=surface=>"smi.desktop.layout.v1."+(surface==="popup"?"popup":"full");
const read=(storage,key)=>{try{return JSON.parse(storage.getItem(key)??"null");}catch{return null;}};
const write=(storage,key,value)=>{try{storage.setItem(key,JSON.stringify(value));return true;}catch{return false;}};
// DOM-local extension storage for presentation only. Popup and expanded desktop
// share appearance, but geometry is separate. No worker/credential keys touched.
export const readTheme=storage=>normalizeTheme(read(storage,THEME_KEY));
export const saveTheme=(storage,theme)=>write(storage,THEME_KEY,normalizeTheme(theme));
export const welcomeSeen=storage=>read(storage,WELCOME_KEY)===true;
export const saveWelcome=(storage,seen)=>write(storage,WELCOME_KEY,seen===true);
export const readLayout=(storage,surface)=>restoreState(read(storage,layoutKey(surface)));
export const saveLayout=(storage,surface,state)=>write(storage,layoutKey(surface),restoreState(state));
