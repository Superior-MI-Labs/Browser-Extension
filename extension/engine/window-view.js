import {el,button} from './dom.js';
import {icon} from './icons.js';
import {toPixels,fromPixels,fitRect} from './geometry.js';

export function createWindowView({app,layer,dispatch,bounds,context,stateFor}){
  const id=app.id, actions=el('div',{class:'window-actions'});
  let current=null, drag=null;
  const minimize=button('Minimize '+app.title,()=>dispatch({type:'minimize',id}),{className:'winbtn',text:'−'});
  const max=button('Maximize '+app.title,()=>dispatch({type:'maximize',id}),{className:'winbtn',text:'□'});
  const close=button('Close '+app.title,()=>dispatch({type:'close',id}),{className:'winbtn',text:'×'});
  actions.append(minimize,max,close);
  const move=button('Move '+app.title,null,{className:'title-text',glyph:app.icon,text:app.title,title:'Drag or use arrow keys to move; double-click to maximize'});
  const title=el('header',{class:'titlebar'},move,actions);
  const body=el('div',{class:'winbody'});
  const grip=button('Resize '+app.title,null,{className:'resize-handle',text:'',title:'Drag or use arrow keys to resize'});
  const node=el('section',{class:'win','aria-label':app.title,'data-window':id},title,body,grip);
  layer.append(node);
  let cleanup;try{cleanup=app.mount(body,context);}catch{body.replaceChildren(el('p',{text:'This application could not be opened.'}));}
  const paint=r=>Object.assign(node.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px'});
  function render(w,active,z){
    current=w;node.hidden=w.min;
    node.classList.toggle('active',active);node.classList.toggle('maximized',w.max);
    node.style.zIndex=String(z);node.dataset.maximized=String(w.max);
    const b=bounds();
    if(!drag)paint(w.max?{x:2,y:2,w:Math.max(1,b.w-4),h:Math.max(1,b.h-4)}:toPixels(w.rect,b,app.min));
    max.setAttribute('aria-label',(w.max?'Restore size of ':'Maximize ')+app.title);
    max.title=w.max?'Restore size':'Maximize';max.firstElementChild.textContent=w.max?'❐':'□';
    grip.hidden=w.max;move.setAttribute('aria-disabled',String(w.max));
  }
  node.addEventListener('pointerdown',e=>{if(!e.target.closest('.window-actions')&&stateFor().active!==id)dispatch({type:'focus',id});});
  node.addEventListener('focusin',e=>{if(!e.target.closest('.window-actions')&&stateFor().active!==id)dispatch({type:'focus',id});});
  title.addEventListener('dblclick',e=>{if(!e.target.closest('.window-actions'))dispatch({type:'maximize',id});});
  function install(target,resize){
    target.addEventListener('pointerdown',e=>{
      if(e.button!==0||current?.max||(!resize&&e.target.closest('.window-actions')))return;
      e.preventDefault();dispatch({type:'focus',id});
      const baseline=toPixels(current.rect,bounds(),app.min);
      drag={id:e.pointerId,originX:e.clientX,originY:e.clientY,baseline,rect:baseline};
      target.setPointerCapture(e.pointerId);
    });
    target.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const {baseline:r,originX,originY}=drag,dx=e.clientX-originX,dy=e.clientY-originY;
      const b=bounds(),candidate=resize?{...r,w:Math.min(r.w+dx,b.w-r.x-2),h:Math.min(r.h+dy,b.h-r.y-2)}:{...r,x:r.x+dx,y:r.y+dy};
      drag.rect=fitRect(candidate,b,app.min);paint(drag.rect);
    });
    const finish=(e,commit)=>{
      if(!drag||drag.id!==e.pointerId)return;
      const r=drag.rect;drag=null;
      if(target.hasPointerCapture(e.pointerId))target.releasePointerCapture(e.pointerId);
      if(commit)dispatch({type:'rect',id,rect:fromPixels(r,bounds())});
      else if(current)paint(toPixels(current.rect,bounds(),app.min));
    };
    target.addEventListener('pointerup',e=>finish(e,true));target.addEventListener('pointercancel',e=>finish(e,false));target.addEventListener('lostpointercapture',e=>finish(e,false));
    target.addEventListener('keydown',e=>{
      const deltas={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
      if(!deltas[e.key]||current?.max)return;
      e.preventDefault();const [x,y]=deltas[e.key],step=e.shiftKey?1:12,b=bounds(),r=toPixels(current.rect,b,app.min);
      const next=resize?{...r,w:Math.min(r.w+x*step,b.w-r.x-2),h:Math.min(r.h+y*step,b.h-r.y-2)}:{...r,x:r.x+x*step,y:r.y+y*step};
      dispatch({type:'rect',id,rect:fromPixels(fitRect(next,b,app.min),b)});
    });
  }
  install(title,false); // pointer dragging the bar
  // Keyboard focusable title control gets arrow presses; the bar receives bubbling.
  install(grip,true);
  return {render, node,dispose(){if(typeof cleanup==='function')cleanup();node.remove();}};
}
