import test from "node:test";
import assert from "node:assert/strict";
import {normalizeInstructionHistory,rememberInstruction,localSpeechVoices,PERSONALITY_PRESETS,MAX_INSTRUCTION_HISTORY} from "../extension/composer-preferences.js";
test("instruction history stays bounded, unique and validated",()=>{
 const rows=Array.from({length:15},(_,i)=>"Instruction "+i);
 const history=normalizeInstructionHistory([null,"   ","x".repeat(1001),"Instruction 0",...rows]);
 assert.equal(history.length,MAX_INSTRUCTION_HISTORY);
 assert.equal(history[0],"Instruction 0");
 assert.equal(history[9],"Instruction 9");
 assert.deepEqual(rememberInstruction(["A","B","C"]," B "),["B","A","C"]);
 assert.deepEqual(rememberInstruction(["A"],""),["A"]);
 assert.deepEqual(normalizeInstructionHistory({}),[]);
});
test("default writing style adds no instructions; speech voices are local only",()=>{
 assert.equal(PERSONALITY_PRESETS.default,"");
 const a={name:"Local",localService:true},b={name:"Remote",localService:false},c={name:"Unknown"};
 assert.deepEqual(localSpeechVoices([a,b,c,null,{localService:true,name:""}]),[a]);
 assert.deepEqual(localSpeechVoices(null),[]);
});
