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
