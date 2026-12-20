import test from "node:test";
import assert from "node:assert/strict";
import {File} from "node:buffer";
import {appendReviewedText,readReviewedText,checkReviewedPng,reviewedPageContext,createDeviceDictation} from "../extension/assistant-inputs.js";

test("reviewed text stays bounded and separate until explicit insertion",async()=>{
 const file=new File(["Sample\nnotes"],"notes.txt",{type:"text/plain"});
 assert.equal(await readReviewedText(file),"Sample\nnotes");
 assert.equal(appendReviewedText("draft"," notes "),"draft\n\nnotes");
 assert.equal(appendReviewedText("x".repeat(4000),"more"),null);
 assert.equal(appendReviewedText("draft","   "),null);
 for(const f of [
  new File(["not text"],"bad.exe",{type:"text/plain"}),
  new File([Uint8Array.of(0xff)],"bad.txt",{type:"text/plain"}),
  new File(["bad\u0000text"],"bad.md",{type:"text/markdown"}),
  new File(["x".repeat(4001)],"long.txt",{type:"text/plain"}),
  new File(["x".repeat(16001)],"long.txt",{type:"text/plain"})
 ])await assert.rejects(readReviewedText(f));
});
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC","base64");
test("only user-selected bounded PNG candidates reach the local preview",async()=>{
 assert.deepEqual(await checkReviewedPng(new File([png],"sample.png",{type:"image/png"})),{width:1,height:1});
 const huge=Buffer.from(png);huge.writeUInt32BE(4097,16);
 await assert.rejects(checkReviewedPng(new File([huge],"big.png",{type:"image/png"})));
 await assert.rejects(checkReviewedPng(new File([png],"wrong.gif",{type:"image/gif"})));
 await assert.rejects(checkReviewedPng(new File([Buffer.alloc(40)],"bad.png",{type:"image/png"})));
});
test("copy context uses only reviewed title, normalized site origin and selection",()=>{
 const page={title:"Fixture",origin:"https://example.test",selection:"Reviewed text",truncated:false,url:"https://example.test/private",cookies:"secret"};
 assert.equal(reviewedPageContext(page),"Page title: Fixture\nSite origin: https://example.test\nReviewed selected text:\nReviewed text");
 assert.equal(reviewedPageContext({...page,origin:page.url}),null);
 assert.equal(reviewedPageContext({...page,origin:"file:///private"}),null);
 assert.equal(reviewedPageContext({...page,selection:"x".repeat(4001)}),null);
 assert.match(reviewedPageContext({...page,truncated:true}),/truncated/);
});
function fixture(availability="available"){
 let last,visible=true,packCalls=[],starts=0,aborts=0,stops=0,nextTimer=0;
 const phases=[],transcripts=[],timers=new Map();
 class LocalRecognition {
  static async available(options){packCalls.push(options);return availability;}
  get processLocally(){return this.local;} set processLocally(value){this.local=value;}
  constructor(){last=this;}
  start(){starts++;this.onstart();}
  stop(){stops++;}
  abort(){aborts++;}
 }
 const controller=createDeviceDictation({Recognition:LocalRecognition,language:"en-US",canListen:()=>visible,onStatus:(p)=>phases.push(p),onTranscript:t=>transcripts.push(t),setTimer:(fn,ms)=>{timers.set(++nextTimer,{fn,ms});return nextTimer;},clearTimer:id=>timers.delete(id)});
 return {controller,phases,transcripts,packCalls,timers,get last(){return last;},get starts(){return starts;},get stops(){return stops;},get aborts(){return aborts;},hide:()=>{visible=false;}};
}
const result=text=>({results:[Object.assign([{transcript:text}],{isFinal:true})]});
test("local dictation requires explicit check and start, yields one reviewed phrase on end",async()=>{
 const f=fixture();f.controller.start();assert.equal(f.starts,0);
 await f.controller.check();assert.equal(f.starts,0);assert.deepEqual(f.packCalls,[{langs:["en-US"],processLocally:true}]);
 f.controller.start();assert.equal(f.last.processLocally,true);assert.equal(f.last.continuous,false);assert.equal(f.last.interimResults,false);
 f.last.onresult(result("Review this phrase"));assert.deepEqual(f.transcripts,[]);
 f.controller.stop();assert.equal(f.stops,1);f.last.onend();assert.deepEqual(f.transcripts,["Review this phrase"]);assert.equal(f.timers.size,0);
});
test("unsupported or unready device speech never starts or falls back",async()=>{
 const f=fixture("downloadable");await f.controller.check();f.controller.start();assert.equal(f.starts,0);assert.equal(f.phases.at(-1),"unavailable");
 const phases=[];const c=createDeviceDictation({Recognition:undefined,language:"en-US",canListen:()=>true,onStatus:p=>phases.push(p),onTranscript:()=>assert.fail()});
 await c.check();c.start();assert.equal(phases.at(-1),"unavailable");
});
test("closing, visibility loss and capture timeout discard unfinished dictation",async()=>{
 const f=fixture();await f.controller.check();f.controller.start();const stale=f.last;
 stale.onresult(result("discard this"));f.controller.discard();assert.equal(f.aborts,1);
 stale.onresult(result("late event"));stale.onend();assert.deepEqual(f.transcripts,[]);
 await f.controller.check();f.controller.start();f.hide();f.last.onend();assert.deepEqual(f.transcripts,[]);
 const g=fixture();await g.controller.check();g.controller.start();
 const cap=[...g.timers.values()][0];assert.equal(cap.ms,20000);cap.fn();assert.equal(g.stops,1);
 const stop=[...g.timers.values()][0];assert.equal(stop.ms,2000);stop.fn();assert.equal(g.aborts,1);g.last.onend();assert.deepEqual(g.transcripts,[]);
});
