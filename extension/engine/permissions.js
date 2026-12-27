/** Grant inspection and fail-closed authorization for registered service handlers.
 * This storage-only build must have a named permissions array. An absent origins
 * array is valid for a profile with no host grants. Malformed responses are not grants. */
import {desktopAvailable} from './session.js';
const stringList=value=>Array.isArray(value)&&value.every(p=>typeof p==='string'&&p.length>0);
export function permissionReport(grants){
  const available=grants!==null&&typeof grants==='object'&&!Array.isArray(grants)&&
    stringList(grants.permissions)&&(grants.origins===undefined||stringList(grants.origins));
  return {permissions:available?[...new Set(grants.permissions)].sort():[],
    origins:available?[...new Set(grants.origins??[])].sort():[],available};
}
export function authorizeService(state,descriptor,grants){
  return desktopAvailable(state.session)&&state.installed.includes(descriptor.app)&&!state.disabled?.includes(descriptor.app)&&grants.available&&
    descriptor.permissions.every(p=>grants.permissions.includes(p))&&descriptor.origins.every(o=>grants.origins.includes(o));
}

// Security Core v1 policy contract. The worker supplies the mode and enforces
// the scope at repository/response boundaries. These predicates do not grant
// account, browser, network or device authority.
const privateFields=['principal','subject','issuer','partition','storageKey','accountKey','scope','credential','accessToken','refreshToken'];
export function validWorkspaceRequest(message){
  return !!message&&typeof message==='object'&&!Array.isArray(message)&&
    typeof message.type==='string'&&message.type.length>0&&message.type.length<=64&&
    !privateFields.some(key=>Object.hasOwn(message,key));
}
export function workspaceOperationAllowed(mode,type){
  if(!['local','account'].includes(mode)||typeof type!=='string')return {ok:false,message:'Workspace is unavailable.'};
  if(mode==='account'){
    if(type.startsWith('backup.')||type.startsWith('recovery.'))return {ok:false,message:'Account backup and recovery are not enabled.'};
    if(['session.enter','session.exit','session.pause'].includes(type))return {ok:false,message:'Use the account session controls.'};
  }
  // This is a denial overlay, not a grant: the fixed authority dispatch
  // still rejects unknown operations and validates each supported input.
  return {ok:true};
}
