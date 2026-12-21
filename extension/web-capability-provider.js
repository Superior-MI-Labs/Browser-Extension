// Shared website/extension-page provider. No extension APIs, remote transport,
// background polling, credential collection, or hidden device I/O.
const MAX_FILE=65536,MAX_CLIPBOARD=4096;
const bytes=text=>new TextEncoder().encode(text).byteLength;
const boundedText=(text,max)=>{if(typeof text!=="string"||bytes(text)>max)throw Error("Text exceeds the local operation limit.");return text;};
const name=value=>typeof value==="string"?value.slice(0,100):"Selected device";
const finite=value=>Number.isFinite(value)?value:null;
const count=value=>Number.isSafeInteger(value)&&value>=0?value:0;
export const WEB_OPERATIONS=Object.freeze([
 ["clipboard.read","Read clipboard","Read up to 4 KiB of text into this page."],
 ["clipboard.write","Write clipboard","Copy the text below to the clipboard."],
 ["file.open","Open text file","Choose and read a local text file up to 64 KiB."],
 ["file.save","Save text file","Choose a file destination for the text below."],
 ["location.read","Get location","Display a one-time position, if approved by the browser."],
 ["motion.read","Read motion","Read one motion sample on a supported device."],
 ["usb.choose","Choose USB device","Browser device chooser only; do not open or send data."],
 ["serial.choose","Choose serial port","Browser port chooser only; do not open the port."],
 ["hid.choose","Choose HID device","Browser device chooser only; do not open or send reports."],
 ["bluetooth.choose","Choose Bluetooth device","Browser chooser only; no connection."],
 ["midi.inspect","Inspect MIDI availability","Request basic MIDI access, without system-exclusive messages."],
 ["fonts.inspect","Inspect fonts","Display up to 50 local font family names after browser consent."],
 ["screens.inspect","Inspect displays","Display dimensions of browser-authorized screens, not desktop app windows."],
 ["xr.inspect","Check AR/VR support","Query browser session support; do not start a session."],
 ["notifications.test","Show test notification","Show a fixed local notification after browser permission."]
].map(row=>Object.freeze({id:row[0],label:row[1],note:row[2]})));
export function createWebCapabilityProvider(env=globalThis){
 const nav=env.navigator;
 let notification=null;
 const supported=id=>{
  if(!env.isSecureContext)return false;
  switch(id){
   case "clipboard.read":return typeof nav?.clipboard?.readText==="function";
   case "clipboard.write":return typeof nav?.clipboard?.writeText==="function";
   case "file.open":return typeof env.showOpenFilePicker==="function";
   case "file.save":return typeof env.showSaveFilePicker==="function";
   case "location.read":return typeof nav?.geolocation?.getCurrentPosition==="function";
   case "motion.read":return typeof env.DeviceMotionEvent==="function"&&typeof env.addEventListener==="function";
   case "usb.choose":return typeof nav?.usb?.requestDevice==="function";
   case "serial.choose":return typeof nav?.serial?.requestPort==="function";
   case "hid.choose":return typeof nav?.hid?.requestDevice==="function";
   case "bluetooth.choose":return typeof nav?.bluetooth?.requestDevice==="function";
   case "midi.inspect":return typeof nav?.requestMIDIAccess==="function";
   case "fonts.inspect":return typeof env.queryLocalFonts==="function";
   case "screens.inspect":return typeof env.getScreenDetails==="function";
   case "xr.inspect":return typeof nav?.xr?.isSessionSupported==="function";
   case "notifications.test":return typeof env.Notification?.requestPermission==="function";
   default:return false;
  }
 };
 const active=()=>env.document?.visibilityState===undefined||env.document.visibilityState==="visible";
 async function motion(){
  if(typeof env.DeviceMotionEvent.requestPermission==="function"&&await env.DeviceMotionEvent.requestPermission()!=="granted")throw Error("Motion permission was not granted.");
  if(!active())throw Error("The page is no longer visible.");
  return new Promise((resolve,reject)=>{
   let timer;
   const cleanup=()=>{env.removeEventListener("devicemotion",read);env.document?.removeEventListener?.("visibilitychange",visibility);clearTimeout(timer);};
   const read=event=>{cleanup();const a=event.acceleration;resolve({acceleration:a?{x:finite(a.x),y:finite(a.y),z:finite(a.z)}:null,interval:finite(event.interval)});};
   const visibility=()=>{if(!active()){cleanup();reject(Error("The page is no longer visible."));}};
   env.addEventListener("devicemotion",read,{once:true});env.document?.addEventListener?.("visibilitychange",visibility);
   timer=setTimeout(()=>{cleanup();reject(Error("No motion sample received."));},8000);
  });
 }
 async function invoke(id,input=null){
  if(!supported(id))throw Error("This browser or context does not expose the operation.");
  if(!active())throw Error("The page must be visible.");
  // Call permission- and chooser-gated APIs immediately from the local click
  // path. No artificial user gesture or background permission request.
  switch(id){
   case "clipboard.read":{
    const text=await nav.clipboard.readText();
    return {text:boundedText(text,MAX_CLIPBOARD)};
   }
   case "clipboard.write":await nav.clipboard.writeText(boundedText(input,MAX_CLIPBOARD));return {copied:true};
   case "file.open":{
    const handles=await env.showOpenFilePicker({multiple:false,types:[{description:"Text files",accept:{"text/plain":[".txt",".md",".json",".csv",".log",".js",".py",".html",".css"]}}]});
    if(handles.length!==1)throw Error("Select one file.");
    const file=await handles[0].getFile();
    if(!Number.isFinite(file.size)||file.size<0||file.size>MAX_FILE)throw Error("Choose a text file no larger than 64 KiB.");
    const text=boundedText(await file.text(),MAX_FILE);
    if(text.includes("\u0000"))throw Error("Only text files can be displayed.");
    return {name:name(file.name),bytes:file.size,text};
   }
   case "file.save":{
    const text=boundedText(input,MAX_FILE),handle=await env.showSaveFilePicker({suggestedName:"superior-mi-notes.txt",types:[{description:"Text",accept:{"text/plain":[".txt"]}}]});
    if(!active())throw Error("The page is no longer visible.");
    const writer=await handle.createWritable();
    try{if(!active())throw Error("The page is no longer visible.");await writer.write(text);await writer.close();}catch(error){try{await writer.abort();}catch{}throw error;}
    return {saved:true};
   }
   case "location.read":return new Promise((resolve,reject)=>nav.geolocation.getCurrentPosition(p=>resolve({latitude:finite(p.coords.latitude),longitude:finite(p.coords.longitude),accuracyMeters:finite(p.coords.accuracy)}),()=>reject(Error("Location unavailable or not granted.")),{enableHighAccuracy:false,maximumAge:0,timeout:8000}));
   case "motion.read":return motion();
   case "usb.choose":{const device=await nav.usb.requestDevice({filters:[]});return {selected:name(device.productName)};}
   case "serial.choose":await nav.serial.requestPort();return {selected:true};
   case "hid.choose":{const devices=await nav.hid.requestDevice({filters:[]});return {selected:devices.slice(0,8).map(d=>name(d.productName)),truncated:devices.length>8};}
   case "bluetooth.choose":{const device=await nav.bluetooth.requestDevice({acceptAllDevices:true});return {selected:name(device.name)};}
   case "midi.inspect":{const midi=await nav.requestMIDIAccess({sysex:false});return {inputs:count(midi.inputs?.size),outputs:count(midi.outputs?.size),systemExclusiveRequested:false};}
   case "fonts.inspect":{const fonts=await env.queryLocalFonts();const families=[...new Set(fonts.map(f=>name(f.family)))];return {families:families.slice(0,50),truncated:families.length>50};}
   case "screens.inspect":{const details=await env.getScreenDetails();return {screens:[...details.screens].slice(0,12).map(s=>({width:finite(s.width),height:finite(s.height),devicePixelRatio:finite(s.devicePixelRatio)})),truncated:details.screens.length>12};}
   case "xr.inspect":{const [ar,vr]=await Promise.all([nav.xr.isSessionSupported("immersive-ar"),nav.xr.isSessionSupported("immersive-vr")]);return {ar:ar===true,vr:vr===true};}
   case "notifications.test":{
    if(await env.Notification.requestPermission()!=="granted")throw Error("Notification permission was not granted.");
    if(!active())throw Error("The page is no longer visible.");
    notification?.close();notification=new env.Notification("Superior MI", {body:"Local notification test."});
    const current=notification;setTimeout(()=>{current.close();if(notification===current)notification=null;},5000);
    return {shown:true};
   }
   default:throw Error("Unsupported web operation.");
  }
 }
 return {supported,invoke,clear(){notification?.close();notification=null;}};
}
// Visible, user-started, expiring media preview. No recording, transfer,
// media device enumeration, persistent stream or credentials.
export function createMediaPreview(env=globalThis,leaseMs=20000){
 let stream=null,epoch=0,timer;
 const supported=()=>Boolean(env.isSecureContext&&env.navigator?.mediaDevices?.getUserMedia);
 const stop=()=>{epoch++;clearTimeout(timer);if(stream){for(const track of stream.getTracks())track.stop();stream=null;}};
 async function start(kind,onExpire=()=>{}){
  if(!supported()||!["camera","microphone"].includes(kind))throw Error("Media preview is unavailable.");
  if(env.document?.visibilityState!=="visible")throw Error("The page must be visible.");
  stop();const token=epoch;
  const result=await env.navigator.mediaDevices.getUserMedia(kind==="camera"?{video:true,audio:false}:{video:false,audio:true});
  if(token!==epoch||env.document?.visibilityState!=="visible"){for(const track of result.getTracks())track.stop();throw Error("Media preview was cancelled.");}
  stream=result;timer=setTimeout(()=>{stop();onExpire();},leaseMs);
  return stream;
 }
 return {supported,start,stop};
}
