const events={
  installed:'Application installed',uninstalled:'Application uninstalled',enabled:'Application enabled',disabled:'Application disabled',backupRestored:'Desktop backup restored',storageRecovered:'Desktop storage recovered',
  layoutSaved:'Layout saved',layoutRestored:'Layout restored',layoutDeleted:'Layout deleted',
  probe:'Local service responded'
};
const LIMIT=30;
export function decodeNotices(raw){
  const seen=new Set(),out=[];
  for(const n of Array.isArray(raw)?raw.slice(0,LIMIT):[]){
    if(!n||!Number.isSafeInteger(n.id)||n.id<1||seen.has(n.id)||!Object.hasOwn(events,n.event)||
      typeof n.detail!=='string'||n.detail.length>96||!Number.isFinite(n.at)||n.at<0||n.at>8640000000000000)continue;
    seen.add(n.id);out.push({id:n.id,event:n.event,title:events[n.event],detail:n.detail,at:n.at,read:n.read===true});
  }
  return out;
}
export function addNotice(state,event,detail,now){
  return {...state,notices:decodeNotices([{id:state.revision+1,event,detail,at:now,read:false},...state.notices])};
}
export function changeNotices(state,action){
  switch(action.type){
    case 'notice.readAll':return {...state,notices:state.notices.map(n=>({...n,read:true}))};
    case 'notice.dismiss':return {...state,notices:state.notices.filter(n=>n.id!==action.id)};
    case 'notice.clear':return {...state,notices:[]};
  }
}
