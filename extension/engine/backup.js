/** Portable desktop configuration only. Never serialize arbitrary worker state,
 * app data, notices, sessions, credentials, installation IDs or browser grants. */
import {decodeInstalled,decodeDisabled,installedRegistry} from './applications.js';
import {decodeWorkspace} from './windows.js';
import {decodeProfiles} from './workspaces.js';
import {decodeDesktops} from './desktops.js';
import {decodeTheme} from './theme.js';
import {decodeSettings} from './settings.js';

export const BACKUP_FORMAT='superior-mi-desktop-configuration';
export const BACKUP_VERSION=1;
export const MAX_BACKUP_CHARS=512000;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fail=message=>({ok:false,message});
const fields=['installed','disabled','workspace','desktops','profiles','theme','settings'];
function sameCanonical(value,canonical){
  if(canonical===null||typeof canonical!=='object')return value===canonical;
  if(Array.isArray(canonical))return Array.isArray(value)&&value.length===canonical.length&&canonical.every((item,i)=>sameCanonical(value[i],item));
  return record(value)&&Object.keys(value).length===Object.keys(canonical).length&&
    Object.keys(canonical).every(key=>Object.hasOwn(value,key)&&sameCanonical(value[key],canonical[key]));
}
export function createBackup(state){
  return JSON.stringify({format:BACKUP_FORMAT,version:BACKUP_VERSION,configuration:Object.fromEntries(fields.map(key=>[key,state[key]]))},null,2);
}
// Only the retired, read-only Connections system descriptor participates in
// validation of a historical canonical backup. It cannot be mounted or installed.
function withRetiredConnections(registry){
  const retired=Object.freeze({id:'connections',system:true,requires:[],defaultInstalled:true,legacyInstalled:true});
  return {list:()=>[...registry.list(),retired],has:id=>id==='connections'||registry.has(id),get:id=>id==='connections'?retired:registry.get(id)};
}
function decodeConfiguration(c,registry){
  const installed=decodeInstalled(c.installed,registry),disabled=decodeDisabled(c.disabled,registry,installed);
  const active=installedRegistry(registry,installed,disabled),all=installedRegistry(registry,installed);
  const workspace=decodeWorkspace(c.workspace,active);
  return workspace?{installed,disabled,workspace,desktops:decodeDesktops(c.desktops,active),profiles:decodeProfiles(c.profiles,all),
    theme:decodeTheme(c.theme),settings:decodeSettings(c.settings)}:null;
}
export function validateBackup(text,registry){
  if(typeof text!=='string'||text.length>MAX_BACKUP_CHARS)return fail('Choose a desktop backup JSON file within the size limit.');
  let raw;
  try{raw=JSON.parse(text);}catch{return fail('Invalid desktop backup JSON.');}
  if(!record(raw)||raw.format!==BACKUP_FORMAT||raw.version!==BACKUP_VERSION||
    Object.keys(raw).length!==3||!record(raw.configuration))return fail('Unsupported desktop backup format or version.');
  const c=raw.configuration;
  if(Object.keys(c).length!==fields.length||fields.some(key=>!Object.hasOwn(c,key)))return fail('Incomplete or unexpected backup fields.');
  const configuration=decodeConfiguration(c,registry);
  if(!configuration)return fail('Invalid backup window arrangement.');
  // A retired placeholder is the ONLY exception to the canonical check.
  // First prove that the entire old backup was canonical under the old registry;
  // then decode with the current registry. No other unknown apps or malformed
  // fields are silently dropped. The source backup is never modified.
  let retiredConnections=false;
  if(!sameCanonical(c,configuration)){
    const legacy=!registry.has('connections')&&Array.isArray(c.installed)&&c.installed.includes('connections')?
      decodeConfiguration(c,withRetiredConnections(registry)):null;
    if(!legacy||!sameCanonical(c,legacy))return fail('Backup does not match this build’s supported desktop configuration. No changes made.');
    retiredConnections=true;
  }
  return {ok:true,configuration,summary:{applications:configuration.installed.length,disabled:configuration.disabled.length,
    desktops:1+configuration.desktops.inactive.length,layouts:configuration.profiles.length,themes:configuration.settings.savedThemes.length,...(retiredConnections?{retiredConnections:true}:{})}};
}
