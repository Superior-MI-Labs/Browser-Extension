import test from "node:test";
import assert from "node:assert/strict";
import {createWebCapabilityProvider,createMediaPreview,WEB_OPERATIONS} from "../extension/web-capability-provider.js";
function fixture(){
 const calls=[];
 let file={name:"notes.txt",size:4,text:async()=>"test"};
 const env={isSecureContext:true,document:{visibilityState:"visible"},navigator:{
  clipboard:{readText:async()=>"fixture",writeText:async t=>calls.push(["clipboard",t])},
  geolocation:{getCurrentPosition:ok=>ok({coords:{latitude:10,longitude:20,accuracy:30}})},
  usb:{requestDevice:async q=>{calls.push(["usb",q]);return {productName:"Fixture USB",serialNumber:"private",open:()=>{throw Error("forbidden");}};}},
  serial:{requestPort:async()=>{calls.push(["serial"]);return {open:()=>{throw Error("forbidden");}};}},
  hid:{requestDevice:async q=>{calls.push(["hid",q]);return [{productName:"Fixture HID",open:()=>{throw Error("forbidden");}}];}},
  bluetooth:{requestDevice:async q=>{calls.push(["bluetooth",q]);return {name:"Fixture Bluetooth",id:"private"};}},
  requestMIDIAccess:async q=>{calls.push(["midi",q]);return {inputs:new Map([[1,{}]]),outputs:new Map()};},
  xr:{isSessionSupported:async name=>name==="immersive-ar"}
 },showOpenFilePicker:async()=>[{getFile:async()=>file}],showSaveFilePicker:async()=>({createWritable:async()=>({write:async t=>calls.push(["write",t]),close:async()=>calls.push(["close"]),abort:async()=>calls.push(["abort"])})}),
 queryLocalFonts:async()=>Array.from({length:51},(_,i)=>({family:"Font "+i,postscriptName:"Private"})),getScreenDetails:async()=>({screens:[{width:800,height:600,devicePixelRatio:1,label:"Private"}]})};
 return {env,calls,p:createWebCapabilityProvider(env),setFile:v=>file=v};
}
test("web operations are explicit, context-bound and unavailable without underlying API",async()=>{
 const f=fixture();assert.equal(WEB_OPERATIONS.length,15);assert.equal(new Set(WEB_OPERATIONS.map(r=>r.id)).size,15);
 assert.equal(f.p.supported("file.open"),true);assert.equal(f.p.supported("motion.read"),false);assert.equal(f.p.supported("eval"),false);
 f.env.isSecureContext=false;await assert.rejects(f.p.invoke("clipboard.read"),/does not expose/);
 f.env.isSecureContext=true;f.env.document.visibilityState="hidden";await assert.rejects(f.p.invoke("clipboard.read"),/visible/);
});
test("clipboard and user-chosen file operations are bounded and no paths are exposed",async()=>{
 const f=fixture();assert.deepEqual(await f.p.invoke("clipboard.read"),{text:"fixture"});
 await f.p.invoke("clipboard.write","hello");assert.deepEqual(f.calls.at(-1),["clipboard","hello"]);
 await assert.rejects(f.p.invoke("clipboard.write","é".repeat(2049)),/limit/);
 assert.deepEqual(await f.p.invoke("file.open"),{name:"notes.txt",bytes:4,text:"test"});
 f.setFile({name:"big.txt",size:65537,text:async()=>{throw Error("should not read");}});
 await assert.rejects(f.p.invoke("file.open"),/64 KiB/);
 f.setFile({name:"binary",size:2,text:async()=>String.fromCharCode(0)+"x"});await assert.rejects(f.p.invoke("file.open"),/text files/);
 assert.deepEqual(await f.p.invoke("file.save","text"),{saved:true});
 assert.deepEqual(f.calls.slice(-2),[["write","text"],["close"]]);
 await assert.rejects(f.p.invoke("file.save","x".repeat(65537)),/limit/);
});
test("chooser adapters return bounded human-visible labels only; no open or device commands",async()=>{
 const f=fixture();
 assert.deepEqual(await f.p.invoke("usb.choose"),{selected:"Fixture USB"});
 assert.deepEqual(await f.p.invoke("serial.choose"),{selected:true});
 assert.deepEqual(await f.p.invoke("hid.choose"),{selected:["Fixture HID"],truncated:false});
 assert.deepEqual(await f.p.invoke("bluetooth.choose"),{selected:"Fixture Bluetooth"});
 assert.deepEqual(await f.p.invoke("midi.inspect"),{inputs:1,outputs:0,systemExclusiveRequested:false});
 assert.deepEqual(f.calls.at(-1),["midi",{sysex:false}]);
 assert.equal(f.calls.length,5);
});
test("own-context local observations omit device identifiers and bound font/display coverage",async()=>{
 const f=fixture();assert.deepEqual(await f.p.invoke("location.read"),{latitude:10,longitude:20,accuracyMeters:30});
 const fonts=await f.p.invoke("fonts.inspect");assert.equal(fonts.families.length,50);assert.equal(fonts.truncated,true);assert.ok(!JSON.stringify(fonts).includes("Private"));
 assert.deepEqual(await f.p.invoke("screens.inspect"),{screens:[{width:800,height:600,devicePixelRatio:1}],truncated:false});
 assert.deepEqual(await f.p.invoke("xr.inspect"),{ar:true,vr:false});
});
test("camera/microphone preview starts one track class, stops and rejects a late granted stream",async()=>{
 const calls=[];let stopped=0,resolveMedia;
 const stream={getTracks:()=>[{stop:()=>stopped++}]};
 const env={isSecureContext:true,document:{visibilityState:"visible"},navigator:{mediaDevices:{getUserMedia:constraints=>{calls.push(constraints);return new Promise(r=>resolveMedia=r);}}}};
 const p=createMediaPreview(env,20);
 const camera=p.start("camera");resolveMedia(stream);assert.equal(await camera,stream);assert.deepEqual(calls[0],{video:true,audio:false});
 p.stop();assert.equal(stopped,1);
 const mic=p.start("microphone");assert.deepEqual(calls[1],{video:false,audio:true});p.stop();resolveMedia(stream);await assert.rejects(mic,/cancelled/);assert.equal(stopped,2);
 let expiry=false;const preview=p.start("camera",()=>expiry=true);resolveMedia(stream);await preview;await new Promise(r=>setTimeout(r,35));assert.equal(stopped,3);assert.equal(expiry,true);
});
