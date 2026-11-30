import test from "node:test";
import assert from "node:assert/strict";
import {BridgeClient} from "../website/sdk/client.js";
test("throwing diagnostic observer cannot strand a dedicated port",()=>{
 let count=0;const listeners={};globalThis.chrome={runtime:{connect:()=>({postMessage(){},onMessage:{addListener:fn=>listeners.message=fn},onDisconnect:{addListener:fn=>listeners.disconnect=fn},disconnect(){count++;}})}};
 try{const c=new BridgeClient("a".repeat(32),()=>{throw Error("observer")},[]);listeners.message({version:1,type:"registry",approved:true,endpoints:[]});assert.equal(c.registry.approved,true);c.disconnect();assert.equal(count,1);assert.equal(c.port,null);assert.equal(c.registry,null);}finally{delete globalThis.chrome;}
});
