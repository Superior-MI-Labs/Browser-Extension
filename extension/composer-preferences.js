// Presentation-only user-authored preferences. No worker, provider or account access.
export const MAX_INSTRUCTIONS=1000;
export const MAX_INSTRUCTION_HISTORY=10;
export const INSTRUCTION_HISTORY_KEY="smi.composer.instruction-history.v1";
export const PERSONALITY_PRESETS=Object.freeze({
 default:"",
 virae:"Use a calm, imaginative and clear style. Offer practical next steps.",
 kisha:"Use a warm, supportive and approachable style. Make unfamiliar ideas easy to understand.",
 lucius:"Use a precise, analytical style. State assumptions, tradeoffs and uncertainty.",
 emerson:"Use a collaborative, pragmatic style. Prioritize actionable recommendations and candid feedback."
});
export function normalizeInstructionHistory(raw){
 if(!Array.isArray(raw))return [];
 const out=[];
 for(const value of raw){
  if(typeof value!=="string")continue;
  const text=value.trim();
  if(!text||text.length>MAX_INSTRUCTIONS||out.includes(text))continue;
  out.push(text);
  if(out.length===MAX_INSTRUCTION_HISTORY)break;
 }
 return out;
}
export function rememberInstruction(history,value){
 const text=typeof value==="string"?value.trim():"";
 if(!text||text.length>MAX_INSTRUCTIONS)return normalizeInstructionHistory(history);
 return normalizeInstructionHistory([text,...normalizeInstructionHistory(history)]);
}
export function localSpeechVoices(voices){
 return Array.from(voices??[]).filter(v=>v?.localService===true&&typeof v.name==="string"&&v.name.trim());
}
