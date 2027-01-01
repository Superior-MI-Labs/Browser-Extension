// Offline comparison only. No provider calls or credential handling.
// Expected values come from the original owner-approved create. A separate
// user choice permits a metadata check. A matching object proves presence,
// not who wrote it, and never grants permission to open or replace it.
import {THEME_FILE_LIMIT} from '../../extension/engine/theme-file.js';

const same=(a,b)=>typeof a==='string'&&a.length>0&&a===b;
export function checkDriveCopy(expected,observation){
  if(!expected||!observation||observation.approvedCheck!==true||
    observation.currentAuthority!==true||observation.httpStatus!==200||
    !['project','account','connection','resource'].every(k=>same(expected[k],observation[k])))
    return 'unconfirmed';
  const file=observation.metadata;
  if(!file||!same(expected.resource,file.id)||file.trashed!==false||file.shared!==false||
    file.ownedByMe!==true||file.driveId!==undefined||file.shortcutDetails!==undefined||
    file.mimeType!=='application/json'||file.name!=='superior-mi-theme.json'||
    !same(expected.parent,file.parents?.[0])||!Array.isArray(file.parents)||file.parents.length!==1||
    typeof file.headRevisionId!=='string'||file.headRevisionId.length===0)return 'unconfirmed';
  if(!Number.isSafeInteger(expected.size)||expected.size<1||expected.size>THEME_FILE_LIMIT||
    typeof expected.sha256!=='string'||!/^[a-f0-9]{64}$/.test(expected.sha256))return 'unconfirmed';
  if(typeof file.sha256Checksum!=='string'||!/^[a-f0-9]{64}$/.test(file.sha256Checksum)||
    typeof file.size!=='string'||!/^\d+$/.test(file.size))return 'unconfirmed';
  return file.size===String(expected.size)&&file.sha256Checksum===expected.sha256?'matching-copy':'different-copy';
}
