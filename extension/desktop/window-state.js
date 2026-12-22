// Pure, bounded window intent and geometry. Only reviewed application IDs and
// simple presentation state are persisted, never app data or permissions.
import {windowApps,getApp} from "./catalog.js";
const clamp=(n,min,max)=>Math.min(Math.max(n,min),Math.max(min,max));
const finite=(value,fallback)=>Number.isFinite(value)?Math.round(value):fallback;
export function constrain(rect,bounds,min=[240,160]){
 const width=Math.max(0,finite(bounds?.width,0)),height=Math.max(0,finite(bounds?.height,0));
 const w=clamp(finite(rect?.w,min[0]),Math.min(min[0],width),width);
 const h=clamp(finite(rect?.h,min[1]),Math.min(min[1],height),height);
 return {x:clamp(finite(rect?.x,0),0,width-w),y:clamp(finite(rect?.y,0),0,height-h),w,h};
}
export const defaultRect=(app,index=0)=>({x:100+index*24,y:22+index*22,w:app.size[0],h:app.size[1]});
export function restoreState(raw){
 const order=[],rects={},minimized=[],maximized=[];
 for(const app of windowApps){
  const r=raw?.rects?.[app.id];
  if(r&&["x","y","w","h"].every(key=>Number.isFinite(r[key])&&Math.abs(r[key])<=4096)&&r.w>0&&r.h>0)
   rects[app.id]={x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.w),h:Math.round(r.h)};
 }
 if(Array.isArray(raw?.order))for(const id of raw.order.slice(0,windowApps.length*2)){
  if(getApp(id)?.kind==="window"&&!order.includes(id))order.push(id);
 }
 for(const id of order){
  if(Array.isArray(raw?.minimized)&&raw.minimized.includes(id))minimized.push(id);
  if(Array.isArray(raw?.maximized)&&raw.maximized.includes(id))maximized.push(id);
 }
 return {order,rects,minimized,maximized};
}
export const activeId=state=>state.order.findLast(id=>!state.minimized.includes(id))??null;
export function displayRect(state,id,bounds){
 const app=getApp(id);
 return state.maximized.includes(id)?constrain({x:0,y:0,w:bounds.width,h:bounds.height},bounds,[0,0]):constrain(state.rects[id]??defaultRect(app,state.order.indexOf(id)),bounds,app.min);
}
export function transition(state,action,bounds){
 const {type,id,rect}=action??{},app=getApp(id);
 if(type==="reset")return restoreState(null);
 if(type==="showDesktop")return {...state,minimized:[...state.order]};
 if(type==="tile"){
  const ids=state.order.filter(i=>!state.minimized.includes(i));
  if(!ids.length)return state;
  const cols=ids.length>1?2:1,rows=Math.ceil(ids.length/cols),w=Math.floor(bounds.width/cols),h=Math.floor(bounds.height/rows);
  if(ids.some(i=>w<getApp(i).min[0]||h<getApp(i).min[1]))return state;
  const rects={...state.rects};ids.forEach((i,k)=>{rects[i]={x:k%cols*w,y:Math.floor(k/cols)*h,w,h};});
  return {...state,rects,maximized:state.maximized.filter(i=>!ids.includes(i))};
 }
 if(app?.kind!=="window")return state;
 const opened=state.order.includes(id),visible=opened&&!state.minimized.includes(id);
 if(type==="open"||type==="focus"||(type==="task"&&activeId(state)!==id)){
  if(type==="focus"&&!visible||type==="task"&&!opened)return state;
  return {...state,order:[...state.order.filter(i=>i!==id),id],minimized:state.minimized.filter(i=>i!==id)};
 }
 if(!opened)return state;
 if(type==="close")return {...state,order:state.order.filter(i=>i!==id),minimized:state.minimized.filter(i=>i!==id),maximized:state.maximized.filter(i=>i!==id)};
 if(type==="minimize"||type==="task")return visible?{...state,minimized:[...state.minimized,id]}:state;
 if(type==="maximize"&&visible)return {...state,maximized:state.maximized.includes(id)?state.maximized.filter(i=>i!==id):[...state.maximized,id]};
 if(type==="geometry"&&visible&&!state.maximized.includes(id))return {...state,rects:{...state.rects,[id]:constrain(rect,bounds,app.min)}};
 return state;
}
