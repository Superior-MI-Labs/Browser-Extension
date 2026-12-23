/** Grant inspection and fail-closed authorization for registered service handlers. */
export function permissionReport(grants){
  const permissions=Array.isArray(grants?.permissions)?[...new Set(grants.permissions.filter(p=>typeof p==='string'))].sort():[];
  const origins=Array.isArray(grants?.origins)?[...new Set(grants.origins.filter(p=>typeof p==='string'))].sort():[];
  return {permissions,origins,available:grants!==null&&typeof grants==='object'};
}
export function authorizeService(state,descriptor,grants){
  return !state.session.paused&&state.installed.includes(descriptor.app)&&grants.available&&
    descriptor.permissions.every(p=>grants.permissions.includes(p))&&descriptor.origins.every(o=>grants.origins.includes(o));
}
