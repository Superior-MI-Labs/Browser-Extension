// Test-only stdio fixture: load the exact plugin reference implementation.
// No network or actual authentication is represented by the synthetic binding.
import {createInterface} from "node:readline";
import {pathToFileURL} from "node:url";
const pin=process.env.SMI_PLUGIN_SESSION_FIXTURE;
if(!pin)throw Error("Missing pinned plugin fixture");
const {createEchoSession}=await import(pathToFileURL(pin).href);
const owner={principal:"fixture-user",installation:"fixture-install",session:"fixture-auth",expiresAt:Date.now()+120000};
const emit=event=>process.stdout.write(JSON.stringify(event)+"\n");
const jobs=new Map();
const session=createEchoSession({binding:owner,send:frame=>emit({event:"frame",frame}),disconnect:()=>emit({event:"closed"})});
const input=createInterface({input:process.stdin,crlfDelay:Infinity});
input.on("line",line=>{
 try{
  const cmd=JSON.parse(line);
  if(cmd.type==="receive")session.receive(cmd.frame);
  else if(cmd.type==="status")emit({event:"status",status:session.status(owner)});
  else if(cmd.type==="echo"){
   const ctrl=new AbortController();jobs.set(cmd.id,ctrl);
   const actor=cmd.foreign?{...owner,principal:"different"}:owner;
   session.echo(actor,cmd.text,{signal:ctrl.signal}).then(output=>emit({event:"settled",id:cmd.id,ok:true,output}),error=>emit({event:"settled",id:cmd.id,ok:false,code:error.code??"unavailable"})).finally(()=>jobs.delete(cmd.id));
  }else if(cmd.type==="cancel")jobs.get(cmd.id)?.abort();
  else if(cmd.type==="close")session.close();
  else throw Error("Unknown fixture command");
 }catch(e){emit({event:"fixture-error",error:e.message});}
});
input.on("close",()=>{session.close();});
