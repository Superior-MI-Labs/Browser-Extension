/** Packaged application contract. This is a least-surface programming API,
 * not isolation from a malicious trusted extension script. */
export const APP_API_VERSION=1;
export const APP_CAPABILITIES=Object.freeze([
  'catalog','launch','arrange','appearance','settings','backup','manage-apps',
  'app-storage','workspace-profiles','workspace-desktops','system-view','service-probe','connection-view'
]);
export const SYSTEM_CAPABILITY_OWNERS=Object.freeze({
  settings:'appearance',backup:'system','manage-apps':'apps','system-view':'system',
  'connection-view':'connections','workspace-profiles':'workspace','workspace-desktops':'workspace'
});
