// The installed workspace and toolbar are local authorities, not data-plane
// endpoints. Keep the sender decision independent of request payloads.
export function trustedWorkspaceSender(sender,runtime){
 if(sender?.id!==runtime.id||typeof sender.url!=="string"||sender.tab?.incognito===true)return false;
 const page=sender.url.split(/[?#]/,1)[0];
 if(![runtime.getURL("index.html"),runtime.getURL("popup.html")].includes(page))return false;
 // Native toolbar/standalone extension documents may have no tab/frame metadata.
 // When tab metadata exists, only the actual top-level document is authorized.
 return sender.frameId===0||(sender.frameId===undefined&&sender.tab===undefined);
}
