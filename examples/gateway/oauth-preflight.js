// Development fixture only. Package and source tests resolve the same canonical SDK module.
import {CALLBACK_PATH,redirectFor,verifyRedirect as check,validatePublicClient as validate,createPkceTransaction as transaction} from "../../website/sdk/oauth-preflight.js";
export {CALLBACK_PATH};
export const DEV_COMPANION_ID="bakopgdliifmlicbakeolfafgbhelekp";
export const DEV_REDIRECT=redirectFor(DEV_COMPANION_ID);
export const verifyRedirect=value=>check(value,DEV_COMPANION_ID);
export const validatePublicClient=config=>validate(config,DEV_COMPANION_ID);
export const createPkceTransaction=config=>transaction(config,DEV_COMPANION_ID);
