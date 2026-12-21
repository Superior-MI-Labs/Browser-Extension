// Catalog for the browser's site settings panel. A browser setting is not an
// extension manifest permission, and a query result does not authorize a call.
// Keep this declarative table separate from privileged operations.
const setting=(id,label,api,values,changes,note,query=null)=>({id,label,api,values,changes,note,query});
const web=(id,label,note,query=null)=>setting(id,label,null,[],[],note,query);
export const SITE_PERMISSIONS=Object.freeze([
 setting("location","Location","location",["allow","block","ask"],["block","ask"],"Geolocation requires the browser's separate permission.",{name:"geolocation"}),
 setting("camera","Camera","camera",["allow","block","ask"],["block","ask"],"MediaDevices; use browser consent to enable camera access.",{name:"camera"}),
 setting("microphone","Microphone","microphone",["allow","block","ask"],["block","ask"],"MediaDevices; use browser consent to enable microphone access.",{name:"microphone"}),
 web("motion","Motion sensors","Sensor availability and permission vary by context.",{name:"accelerometer"}),
 setting("notifications","Notifications","notifications",["allow","block","ask"],["block","ask"],"Web Notifications; permission to display messages is separate.",{name:"notifications"}),
 setting("javascript","JavaScript","javascript",["allow","block"],["allow","block"],"Controls ordinary site scripts, not arbitrary extension code."),
 setting("images","Images","images",["allow","block"],["allow","block"],"Controls image loading on the selected top-level site."),
 setting("popups","Pop-ups and redirects","popups",["allow","block"],["allow","block"],"Controls pop-up policy; redirect behavior is not a general navigation grant."),
 web("ads","Intrusive ads","Browser-managed enforcement; Shield is a separate request-filtering feature."),
 web("backgroundSync","Background sync","Service worker Background Sync where supported.",{name:"background-sync"}),
 web("sound","Sound","Browser media playback and tab mute are separate from site sound settings."),
 setting("automaticDownloads","Automatic downloads","automaticDownloads",["allow","block","ask"],["block","ask"],"Separate from starting or inspecting a download."),
 web("midi","MIDI device control & reprogram","Web MIDI with system-exclusive access requires its own consent.",{name:"midi",sysex:true}),
 web("usb","USB devices","WebUSB device chooser; no access to every attached USB device."),
 web("serial","Serial ports","Web Serial chooser and selected port grants."),
 web("files","File editing","File System Access picker and individual file/directory handles."),
 web("hid","HID devices","WebHID chooser and selected device grants."),
 web("protectedContent","Protected content IDs","Encrypted Media Extensions and browser-managed DRM."),
 setting("clipboard","Clipboard","clipboard",["allow","block","ask"],["block","ask"],"Async Clipboard is context- and gesture-dependent.",{name:"clipboard-read"}),
 web("payment","Payment handlers","Payment Request/Handler flows; browser-specific support.",{name:"payment-handler"}),
 web("insecureContent","Insecure content","Browser mixed-content policy; no weakening of transport security."),
 web("optimization","JavaScript optimization & security","Browser-managed runtime/security policy; no general setter."),
 web("thirdPartySignIn","Third-party sign-in","Federated Credential Management where supported; browser account consent."),
 web("ar","Augmented reality","WebXR immersive AR session; device and user consent."),
 web("vr","Virtual reality","WebXR immersive VR session; device and user consent."),
 web("deviceUse","Your device use","Browser-managed device activity permission; Idle Detection where supported.",{name:"idle-detection"}),
 web("windowManagement","Window management","Window Management API where supported; not arbitrary OS windows.",{name:"window-management"}),
 web("fonts","Fonts","Local Font Access where supported.",{name:"local-fonts"}),
 web("autoPip","Automatic picture-in-picture","Browser Media Session/Picture-in-Picture support; no generic policy setter."),
 web("sharedTabControl","Scrolling and zooming shared tabs","Capture controller capabilities depend on an explicitly selected shared tab."),
 web("webAppInstall","Web app installations","Browser-managed PWA install prompt; not arbitrary app installation."),
 web("localNetwork","Local network","Browser local-network access prompt and origin-scoped network rules; no scanning."),
 web("appsOnDevice","Apps on device","Browser-managed installed-app/protocol interaction; no arbitrary OS app enumeration.")
].map(row=>Object.freeze({...row,values:Object.freeze(row.values),changes:Object.freeze(row.changes),query:row.query&&Object.freeze(row.query)})));
export const CONTENT_SETTING_IDS=Object.freeze(SITE_PERMISSIONS.filter(row=>row.api).map(row=>row.id));
export const sitePermission=id=>SITE_PERMISSIONS.find(row=>row.id===id)??null;
