import {createTransaction,validateBinding} from "./oauth-core.js";
export {boundedJson} from "./oauth-core.js";
// Qualification-only port of reviewed PKCE transaction from legacy commit
// 0e0289a48c845fdcfc34ce56069653e29c1f5ee4. No packaged import.
// Synthetic and separately reserved staging bindings are fixed, private choices.
// Only the unshipped operator fixture may opt into the exact staging entrypoint.
export const CALLBACK_PATH="oauth/rebuild-qualification";
export const FIXTURE_ID="dldinpjpomibgjaphdafbbkklgidping";
export const FIXTURE_CLIENT="client_01MAT2A6FVJKWAT315RCEV98YY";
export const FIXTURE_ISSUER="https://rebuild-qualification-issuer.invalid";
export const FIXTURE_RESOURCE="https://rebuild-qualification-gateway.invalid/companion-rebuild-qualification";
// Provider environment and the reserved, suspended Render service; not discovery.
export const STAGING_ISSUER="https://organic-school-43-staging.authkit.app";
export const STAGING_RESOURCE="https://superior-mi-rebuild-qualification.onrender.com/companion-rebuild-qualification";
const SYNTHETIC=Object.freeze({issuer:FIXTURE_ISSUER,resource:FIXTURE_RESOURCE,extensionId:FIXTURE_ID,clientId:FIXTURE_CLIENT,redirect:redirectFor(FIXTURE_ID),scope:"openid"});
const STAGING=Object.freeze({...SYNTHETIC,issuer:STAGING_ISSUER,resource:STAGING_RESOURCE});
export function redirectFor(id){if(typeof id!=="string"||!/^[a-p]{32}$/.test(id))throw Error("Invalid extension ID");return "https://"+id+".chromiumapp.org/"+CALLBACK_PATH;}
export function verifyRedirect(value,expectedId){if(value!==redirectFor(expectedId))throw Error("Unexpected extension redirect");return value;}
export function validatePublicClient(config,expectedId){return validateBinding(config,expectedId,SYNTHETIC)}
export function createPkceTransaction(config,expectedId){return createTransaction(config,expectedId,SYNTHETIC)}
export function createStagingPkceTransaction(config,expectedId){return createTransaction(config,expectedId,STAGING)}
