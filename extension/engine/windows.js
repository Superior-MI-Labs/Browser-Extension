import {normalized,validRect,tiles,fromPixels,fitRect,windowPixels,validSnap} from './geometry.js';
export const MAX_WINDOWS=12;
const defaultRect=(i)=>({x:.16+(i%5)*.035,y:.055+(i%5)*.05,w:.48,h:.57});
export const emptyWorkspace=()=>({windows:[],taskOrder:[],active:null,hidden:[]});
export function decodeWorkspace(raw,registry){
  if(!raw||!Array.isArray(raw.windows))return null;
  const seen=new Set(), windows=[];
  for(const item of raw.windows.slice(0,MAX_WINDOWS)){
    if(!item||!registry.has(item.id)||seen.has(item.id)||!validRect(item.rect))continue;
    seen.add(item.id);windows.push({id:item.id,rect:normalized(item.rect),min:item.min===true,max:item.max===true,snap:validSnap(item.snap)?item.snap:null});
  }
  const active=windows.find(w=>w.id===raw.active&&!w.min)?.id??[...windows].reverse().find(w=>!w.min)?.id??null;
  const hidden=Array.isArray(raw.hidden)?[...new Set(raw.hidden)].filter(id=>windows.some(w=>w.id===id&&w.min)):[];
  // Windows are stored back-to-front for z-index. Task buttons have their
  // own stable launch order. Older snapshots use their last visible order.
  const taskOrder=[...new Set(Array.isArray(raw.taskOrder)?raw.taskOrder:[])].filter(id=>seen.has(id));
  for(const w of windows)if(!taskOrder.includes(w.id))taskOrder.push(w.id);
  // The active visible window is always the top of the stack, including
  // restored/legacy layouts. Derive task order before fixing the stack.
  if(active){const i=windows.findIndex(w=>w.id===active);windows.push(...windows.splice(i,1));}
  return {windows,taskOrder,active,hidden};
}
export function initialWorkspace(registry){
  return decodeWorkspace({windows:[
    {id:'workspace',rect:{x:.39,y:.035,w:.59,h:.48}},
    {id:'apps',rect:{x:.39,y:.53,w:.59,h:.43}}
  ],active:'workspace'},registry)??emptyWorkspace();
}
function top(s){s.active=[...s.windows].reverse().find(w=>!w.min)?.id??null;}
function focus(s,id){const i=s.windows.findIndex(w=>w.id===id);if(i<0)return;const [w]=s.windows.splice(i,1);w.min=false;s.windows.push(w);s.active=id;s.hidden=[];}
export function placementOf(w){return w?{rect:{...w.rect},max:w.max,snap:w.snap??null}:null;}
export function samePlacement(w,p){
  return !!w&&!!p&&w.max===p.max&&(w.snap??null)===(p.snap??null)&&validRect(p.rect)&&
    ['x','y','w','h'].every(k=>w.rect[k]===p.rect[k]);
}
export function transition(previous,action,registry,bounds){
  const s=decodeWorkspace(previous,registry)??emptyWorkspace();
  const id=action.id, w=s.windows.find(v=>v.id===id);
  switch(action.type){
    case 'open':
      if(!registry.has(id))break;
      if(!w&&s.windows.length<MAX_WINDOWS){s.windows.push({id,rect:defaultRect(s.windows.length),min:false,max:false,snap:null});s.taskOrder.push(id);}
      focus(s,id);break;
    case 'focus':if(w)focus(s,id);break;
    case 'next':case 'previous':{
      const visible=s.taskOrder.filter(key=>s.windows.some(v=>v.id===key&&!v.min));
      if(visible.length>1){const i=visible.indexOf(s.active),d=action.type==='next'?1:-1;focus(s,visible[(i+d+visible.length)%visible.length]);}
      break;
    }
    case 'task':if(w){if(!w.min&&s.active===id){w.min=true;s.hidden=[];top(s);}else focus(s,id);}break;
    case 'minimize':if(w){w.min=true;s.hidden=[];top(s);}break;
    case 'maximize':if(w){w.max=!w.max;focus(s,id);}break;
    case 'snap':if(w&&(validSnap(action.zone)||action.zone==='maximize')){
      if(action.zone==='maximize')w.max=true;
      else {w.max=false;w.snap=action.zone;}
      focus(s,id);
    }break;
    case 'unsnap':if(w){w.max=false;w.snap=null;focus(s,id);}break;
    case 'close':if(w){s.windows=s.windows.filter(v=>v.id!==id);s.taskOrder=s.taskOrder.filter(v=>v!==id);s.hidden=s.hidden.filter(v=>v!==id);top(s);}break;
    case 'nudge':if(w&&!w.max&&[action.dx,action.dy].every(n=>Number.isFinite(n)&&Math.abs(n)<=12)){
      const b=bounds,min=registry.get(id).min,r=windowPixels(w,b,min);
      const next=action.resize===true?{...r,w:Math.min(r.w+action.dx,b.w-r.x-2),h:Math.min(r.h+action.dy,b.h-r.y-2)}:
        {...r,x:r.x+action.dx,y:r.y+action.dy};
      w.rect=fromPixels(fitRect(next,b,min),b);w.snap=null;focus(s,id);
    }break;
    case 'rect':if(w&&!w.max&&validRect(action.rect)){w.rect=normalized(action.rect);w.snap=null;focus(s,id);}break;
    case 'show':
      if(s.hidden.length){s.windows.forEach(v=>{if(s.hidden.includes(v.id))v.min=false;});s.hidden=[];top(s);}
      else{s.hidden=s.windows.filter(v=>!v.min).map(v=>v.id);s.windows.forEach(v=>v.min=true);s.active=null;}
      break;
    case 'tile':case 'cascade':{
      const visible=s.taskOrder.map(id=>s.windows.find(v=>v.id===id)).filter(v=>v&&!v.min);
      const rects=action.type==='tile'?tiles(bounds,visible.map(v=>registry.get(v.id).min),bounds.w>=480?94:6):null;
      visible.forEach((v,i)=>{v.max=false;v.snap=null;v.rect=rects?.[i]??fromPixels(fitRect({x:Math.min(94,bounds.w*.15)+(i%6)*22,y:12+(i%6)*22,w:Math.min(bounds.w*.62,480),h:Math.min(bounds.h*.67,340)},bounds,registry.get(v.id).min),bounds);});
      break;
    }
    case 'reset':return initialWorkspace(registry);
  }
  return s;
}
