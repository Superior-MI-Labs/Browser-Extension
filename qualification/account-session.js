// Historical synthetic qualification only. Not included in the personal desktop.
import {createSession,passed,exact} from "./session-core.js";
export {createPersonalAccountSession,PERSONAL_ACCOUNT_SESSION_KEY} from "./personal-session.js";
export const ACCOUNT_SESSION_KEY="smi.account.session.v1";
const legacyPolicy=Object.freeze({
 key:ACCOUNT_SESSION_KEY,
 valid:v=>exact(v,["accessToken","expiresAt","verifiedAt"]),
 same:()=>true,
 principal:r=>passed(r)?{}:null,
 keep:()=>({})
});
// Only the existing synthetic fixtures use the historical boolean diagnostic.
// This does not authenticate a principal and must not be composed into the desktop.
export function createAccountSession(options){return createSession(options,legacyPolicy);}

