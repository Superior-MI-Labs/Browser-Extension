// Fixed, packaged entry points. A descriptor is never a permission grant.
// Page launchers preserve existing authorized control surfaces while their
// app views are migrated. No runtime URL registration or remote app loading.
const windowApp=(id,title,icon,description,size,min,shortcut=true)=>Object.freeze({id,title,icon,description,kind:"window",size:Object.freeze(size),min:Object.freeze(min),shortcut});
const pageApp=(id,title,icon,description,path,shortcut=false)=>Object.freeze({id,title,icon,description,kind:"page",path,shortcut});
export const APPS=Object.freeze([
 pageApp("ai","AI Workspace","✦","Compose, review and share with your chosen provider.","index.html#chat",true),
 windowApp("shield","Shield","⬟","Local domain blocking and exclusions.",[400,390],[290,220]),
 pageApp("browser","Browser","◫","Browser tab and window workbench.","browser-workbench.html",true),
 pageApp("connect","Connect","⌘","Connection Atlas and authorized adapters.","index.html#connections",true),
 pageApp("device","Device","▣","Optional local computer companion.","index.html#local",true),
 windowApp("appearance","Settings","⚙","Themes, layout and desktop preferences.",[470,450],[300,230]),
 windowApp("account","Account","●","Account status and existing sign-in.",[355,285],[260,180]),
 pageApp("site-settings","Site permissions","⚿","Site settings and browser permission controls.","site-permissions.html"),
 pageApp("capabilities","Device capabilities","◇","Browser-context device capabilities.","web-capabilities.html"),
 pageApp("developer","Developer tools","⌨","Command center and diagnostics.","index.html#developer"),
 pageApp("workspaces","Launch sets","▤","Existing saved application launch sets.","index.html#workspaces"),
 pageApp("updates","Updates","↻","Installed extension update information.","index.html#updates"),
 pageApp("classic","Classic workspace","▦","All existing extension controls.","index.html")
]);
export const windowApps=Object.freeze(APPS.filter(a=>a.kind==="window"));
export const getApp=id=>APPS.find(a=>a.id===id);
export function findApps(query=""){const needle=String(query).trim().toLowerCase().slice(0,100);return APPS.filter(app=>(app.title+" "+app.description).toLowerCase().includes(needle));}
