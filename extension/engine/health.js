/** Redacted, local runtime summary. Never include state values, names, IDs,
 * arbitrary errors, timestamps, account information or raw grant lists. */
import {sessionStage} from './session.js';

export async function inspectStorage(raw,repository){
  let archive='unavailable',snapshotBytes=null;
  try{
    if(typeof repository.loadArchive==='function')archive=await repository.loadArchive()===undefined?'empty':'present';
  }catch{}
  try{const json=JSON.stringify(raw);if(typeof json==='string')snapshotBytes=new TextEncoder().encode(json).byteLength;}catch{}
  return {archive,snapshotBytes};
}

const integer=value=>Number.isSafeInteger(value)&&value>=0?value:null;
export function healthReport({state,diagnostics,reachable,responseReceived,writeStatus,version,inspection,manifest}){
  const live=reachable===true&&!!diagnostics;
  const grants=live?diagnostics.grants:null;
  const matches=(actual,expected)=>Array.isArray(actual)&&Array.isArray(expected)&&actual.length===expected.length&&
    new Set(actual).size===actual.length&&expected.every(p=>typeof p==='string'&&actual.includes(p));
  const grantStatus=grants?.available!==true?'unavailable':
    matches(grants.permissions,manifest?.permissions??['storage'])&&matches(grants.origins,manifest?.host_permissions??[])?'expected':'unexpected';
  const rows=live&&Array.isArray(diagnostics.services)?diagnostics.services:null;
  const services=rows?{
    registered:rows.length,available:rows.filter(s=>s.available===true&&s.faulted!==true).length,
    faulted:rows.filter(s=>s.faulted===true).length,inactive:rows.filter(s=>s.available!==true&&s.faulted!==true).length
  }:null;
  const storageDetails=live&&inspection?.revision===state.revision?inspection:null;
  const local=live?diagnostics.connections?.installation?.status:null;
  return {
    format:'superior-mi-desktop-health',version:1,
    build:typeof version==='string'&&/^\d+\.\d+\.\d+(?:\.\d+)?$/.test(version)?version:'unknown',
    scope:'local-only',
    worker:live?'responding':responseReceived?'responding-no-state':'unavailable',
    storage:{
      configuration:live?'readable':'cached',
      lastObservedSave:['saved','failed'].includes(writeStatus)?writeStatus:'not-observed',
      snapshotBytes:integer(storageDetails?.snapshotBytes),
      recoveryArchive:['empty','present','unavailable'].includes(storageDetails?.archive)?storageDetails.archive:'not-checked'
    },
    permissions:grantStatus,
    installation:local==='local'?'local':local==='unavailable'?'unavailable':'not-checked',
    session:live?sessionStage(state.session):'unknown',
    services,
    totals:live?{
      installed:state.installed.length,enabled:state.installed.length-state.disabled.length,
      desktops:1+state.desktops.inactive.length,layouts:state.profiles.length,
      savedThemes:state.settings.savedThemes.length,notices:state.notices.length
    }:null
  };
}
