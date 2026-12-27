/** Recovery of an unreadable framework envelope, not repair of arbitrary data.
 * Unknown schemas are NEVER overwritten. Archive the exact bounded local JSON
 * first, verify it, then replace the still-matching damaged record. */
import {validateBackup} from './backup.js';
export const RECOVERY_KEY='smi.framework.recovery.v1';
export const MAX_ARCHIVE_BYTES=512000;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export const validEpoch=value=>typeof value==='string'&&uuid.test(value);
export function storedStateStatus(raw){
  if(raw===undefined)return 'missing';
  if(object(raw)&&Object.hasOwn(raw,'schema')&&raw.schema!==2)return 'unsupported';
  return object(raw)&&raw.schema===2&&Number.isSafeInteger(raw.revision)&&raw.revision>=0&&
    (!Object.hasOwn(raw,'recoveryEpoch')||raw.recoveryEpoch===null||validEpoch(raw.recoveryEpoch))?'ready':'damaged';
}
const fail=(message,code='recovery-denied')=>({ok:false,message,code});
const operations=new Set(['recovery.inspect','recovery.preview','recovery.commit']);
export const isRecoveryOperation=type=>operations.has(type);
async function capture(raw){
  try{
    const snapshot=JSON.stringify(raw);
    if(typeof snapshot!=='string'||snapshot.length>MAX_ARCHIVE_BYTES)return null;
    const bytes=new TextEncoder().encode(snapshot);
    if(bytes.byteLength>MAX_ARCHIVE_BYTES)return null;
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
    return {schema:1,digest,snapshot};
  }catch{return null;}
}
const matches=(record,source)=>object(record)&&Object.keys(record).length===3&&record.schema===1&&record.digest===source.digest&&record.snapshot===source.snapshot;
const summaryFor=configuration=>({applications:configuration.installed.length,disabled:configuration.disabled.length,
  desktops:1+configuration.desktops.inactive.length,layouts:configuration.profiles.length,themes:configuration.settings.savedThemes.length});
export async function runRecovery({raw,message,registry,repository,makeState}){
  const status=storedStateStatus(raw),available=typeof repository.loadArchive==='function'&&typeof repository.saveArchive==='function';
  let source=null,archiveStatus='unavailable';
  if(status==='damaged'&&available){
    source=await capture(raw);
    if(source){
      try{const archive=await repository.loadArchive();
        archiveStatus=archive===undefined?'empty':matches(archive,source)?'preserved':'occupied';
      }catch{archiveStatus='unavailable';}
    }
  }
  const canRecover=status==='damaged'&&!!source&&['empty','preserved'].includes(archiveStatus);
  if(message.type==='recovery.inspect')return {ok:true,recovery:{status,canRecover,archiveStatus}};
  if(!canRecover)return fail(status==='unsupported'?'This storage schema is not supported by this build. It has not been changed.':'Recovery is unavailable. The original record was not changed.');
  let configuration=null;
  if(message.mode==='backup'){
    const result=validateBackup(message.backup,registry);if(!result.ok)return fail(result.message);
    configuration=result.configuration;
  }else if(message.mode!=='defaults')return fail('Choose a compatible backup or a fresh desktop.');
  const next=makeState(configuration,message.type==='recovery.commit');
  if(message.type==='recovery.preview')return {ok:true,preview:{digest:source.digest,mode:message.mode,summary:summaryFor(next)}};
  if(message.confirm!==true||message.expectedDigest!==source.digest)return fail('The damaged record changed or recovery was not confirmed. Review again.');
  try{
    if(archiveStatus==='empty')await repository.saveArchive(source);
    if(!matches(await repository.loadArchive(),source))return fail('Could not verify the preserved record. No replacement was attempted.');
    // Re-read the actual damaged source before replacing it, including retries
    // after a previous archive-only write. No raw storage is returned to the UI.
    const current=await repository.load();
    if(storedStateStatus(current)!=='damaged'||!matches(await capture(current),source))return fail('Storage changed. Original record was preserved; no replacement was attempted.');
    await repository.save(next);
    return {ok:true,recovered:true};
  }catch{return fail('Recovery could not finish. Retry inspection; the original record or its preserved copy has not been intentionally removed.','recovery-storage');}
}
