/** Local entry/pause state only. No principal, credential or account authority.
 * Existing snapshots enter the desktop without losing their privacy pause;
 * only a genuinely new installation starts at the welcome screen. */
export function decodeSession(raw,{fresh=false}={}){
  const entryRequired=fresh||raw?.entryRequired===true;
  return {mode:'local',entryRequired,paused:!entryRequired&&raw?.paused===true};
}
export const sessionStage=session=>!session||session.mode!=='local'||session.entryRequired===true?'entry':session.paused===true?'paused':'desktop';
export const desktopAvailable=session=>sessionStage(session)==='desktop';
const operations=new Set(['session.enter','session.exit','session.pause','session.resume']);
export const isSessionOperation=type=>operations.has(type);
export function changeSession(session,message){
  const stage=sessionStage(session);
  let next;
  switch(message.type){
    case 'session.enter':
      if(message.mode!=='local')return {ok:false,message:'Only local access is available in this build.'};
      if(stage==='paused')return {ok:false,message:'Resume the paused workspace first.'};
      next='desktop';break;
    case 'session.exit':next='entry';break;
    case 'session.pause':
      if(stage==='entry')return {ok:false,message:'Enter the local workspace first.'};
      next='paused';break;
    case 'session.resume':
      if(stage==='entry')return {ok:false,message:'Enter the local workspace first.'};
      next='desktop';break;
    default:return {ok:false,message:'Unknown session operation.'};
  }
  return {ok:true,session:next===stage?session:{mode:'local',entryRequired:next==='entry',paused:next==='paused'}};
}
