import {node,button,text} from "../dom.js";
import {accountStateLabel,accountExpiryLabel} from "../../account-status.js";
export function mountAccount(host,{account,openPage}){
 const state=node("p",{role:"status"}),expiry=text("","small");
 host.append(state,expiry,button("Open account sign-in / management ↗",()=>openPage("gateway.html"),{className:"primary"}),text("Local desktop apps do not require an account. Existing account management owns authentication, verification and sign-out.","small"));
 return account.subscribe(value=>{state.textContent=accountStateLabel(value);expiry.textContent=value?accountExpiryLabel(value):"Unable to verify account status.";});
}
