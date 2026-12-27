import {el,button} from './dom.js';
import {toPixels,fromPixels,fitRect,windowPixels,snapPixels,snapAtPoint,clamp} from './geometry.js';
import {placementOf,samePlacement} from './windows.js';

const placements=[
  ['left','Left half'],['right','Right half'],['top-left','Top left'],['top-right','Top right'],
  ['bottom-left','Bottom left'],['bottom-right','Bottom right']
];
export function createWindowView({app,layer,dispatch,bounds,context,stateFor,onMountFailure=()=>{}}){
  const id=app.id, actions=el('div',{class:'window-actions'});
  let current=null, drag=null;
  const minimize=button('Minimize '+app.title,()=>dispatch({type:'minimize',id}),{className:'winbtn',text:'−'});
  const max=button('Maximize '+app.title,()=>dispatch({type:'maximize',id}),{className:'winbtn',text:'□'});
  const close=button('Close '+app.title,()=>dispatch({type:'close',id}),{className:'winbtn',text:'×'});
  const arrangement=el('div',{class:'snap-menu',hidden:true,role:'group','aria-label':'Window placement for '+app.title,id:'placement-'+id});
  const arrange=button('Arrange '+app.title,()=>togglePlacement(arrangement.hidden),{className:'winbtn',text:'▦',title:'Snap or restore window placement'});
  arrange.setAttribute('aria-expanded','false');arrange.setAttribute('aria-controls','placement-'+id);
  function togglePlacement(open,restore=false){
    arrangement.hidden=!open;arrange.setAttribute('aria-expanded',String(open));
    if(open)arrangement.querySelector('button')?.focus({preventScroll:true});
    else if(restore)arrange.focus({preventScroll:true});
  }
  function choose(zone){
    togglePlacement(false,true);
    dispatch(zone==='float'?{type:'unsnap',id}:{type:'snap',id,zone});
  }
  arrangement.append(...placements.map(([zone,text])=>button(text,()=>choose(zone),{className:'snap-option',text})),
    button('Restore floating placement',()=>choose('float'),{className:'snap-option snap-restore',text:'Restore floating'}));
  arrangement.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();togglePlacement(false,true);}});
  actions.append(arrange,minimize,max,close);
  const move=button('Move '+app.title,null,{className:'title-text',glyph:app.icon,text:app.title,title:'Drag to an edge to snap; arrow keys to move; double-click to maximize'});
  const title=el('header',{class:'titlebar'},move,actions);
  const body=el('div',{class:'winbody'});
  const grip=button('Resize '+app.title,null,{className:'resize-handle',text:'',title:'Drag or use arrow keys to resize'});
  const node=el('section',{class:'win','aria-label':app.title,'data-window':id},title,body,grip,arrangement);
  const preview=el('div',{class:'snap-preview',hidden:true,'aria-hidden':'true'});
  layer.append(node,preview);
  let cleanup;try{cleanup=app.mount(body,context);}catch{onMountFailure();body.replaceChildren(el('p',{text:'This application could not be opened.'}));}
  const paint=(r,target=node)=>Object.assign(target.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px'});
  function stopDrag(){
    if(!drag)return;
    const {target,id:pointer}=drag;drag=null;preview.hidden=true;
    if(target.hasPointerCapture(pointer))target.releasePointerCapture(pointer);
  }
  function render(w,active,z){
    const b=bounds();
    if(drag&&(w.min||!samePlacement(w,drag.from)||drag.bounds.w!==b.w||drag.bounds.h!==b.h))stopDrag();
    current=w;node.hidden=w.min;
    if(w.min)togglePlacement(false);
    node.classList.toggle('active',active);node.classList.toggle('maximized',w.max);
    node.style.zIndex=String(z);node.dataset.maximized=String(w.max);node.dataset.snap=w.snap??'floating';
    if(!drag)paint(windowPixels(w,b,app.min));
    max.setAttribute('aria-label',(w.max?'Restore size of ':'Maximize ')+app.title);
    max.title=w.max?'Restore size':'Maximize';max.firstElementChild.textContent=w.max?'❐':'□';
    grip.hidden=w.max;move.setAttribute('aria-disabled',String(w.max));
  }
  node.addEventListener('pointerdown',e=>{
    if(!arrangement.hidden&&!arrangement.contains(e.target)&&!arrange.contains(e.target))togglePlacement(false);
    if(!e.target.closest('.window-actions')&&stateFor().active!==id)dispatch({type:'focus',id});
  });
  node.addEventListener('focusin',e=>{if(!e.target.closest('.window-actions')&&stateFor().active!==id)dispatch({type:'focus',id});});
  node.addEventListener('focusout',e=>{if(!arrangement.hidden&&e.relatedTarget&&!arrangement.contains(e.relatedTarget)&&!arrange.contains(e.relatedTarget))togglePlacement(false);});
  title.addEventListener('dblclick',e=>{if(!e.target.closest('.window-actions'))dispatch({type:'maximize',id});});
  function install(target,resize){
    target.addEventListener('pointerdown',e=>{
      if(e.button!==0||!current||current.max||(!resize&&e.target.closest('.window-actions')))return;
      e.preventDefault();dispatch({type:'focus',id});togglePlacement(false);
      const b=bounds(),actual=windowPixels(current,b,app.min);
      let baseline=actual;
      if(current.snap&&!resize){
        // Preserve the pre-snap size. Anchor it below the pointer when
        // dragging a snapped window out, instead of retaining the half size.
        const layerRect=layer.getBoundingClientRect(),floating=toPixels(current.rect,b,app.min);
        const px=e.clientX-layerRect.left,py=e.clientY-layerRect.top;
        const ratio=clamp((px-actual.x)/actual.w,.04,.96);
        baseline=fitRect({...floating,x:px-floating.w*ratio,y:py-clamp(py-actual.y,4,25)},b,app.min);
      }
      drag={target,id:e.pointerId,originX:e.clientX,originY:e.clientY,baseline,rect:baseline,bounds:b,from:placementOf(current),moved:false,zone:null};
      target.setPointerCapture(e.pointerId);
    });
    target.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const {baseline:r,originX,originY}=drag,dx=e.clientX-originX,dy=e.clientY-originY;
      if(!drag.moved&&Math.hypot(dx,dy)<4)return;
      drag.moved=true;
      const b=bounds();
      if(drag.bounds.w!==b.w||drag.bounds.h!==b.h){stopDrag();paint(windowPixels(current,b,app.min));return;}
      const candidate=resize?{...r,w:Math.min(r.w+dx,b.w-r.x-2),h:Math.min(r.h+dy,b.h-r.y-2)}:{...r,x:r.x+dx,y:r.y+dy};
      drag.rect=fitRect(candidate,b,app.min);paint(drag.rect);
      const box=layer.getBoundingClientRect();
      drag.zone=resize?null:snapAtPoint(e.clientX-box.left,e.clientY-box.top,b);
      preview.hidden=!drag.zone;
      if(drag.zone)paint(snapPixels(drag.zone,b,app.min),preview);
    });
    const finish=(e,commit)=>{
      if(!drag||drag.id!==e.pointerId)return;
      const {rect,from,zone,moved,bounds:started}=drag;stopDrag();
      const b=bounds();
      // Restore authoritative placement until the worker commits. A remote
      // layout change is fenced by the exact starting placement.
      if(current)paint(windowPixels(current,bounds(),app.min));
      if(commit&&moved&&b.w===started.w&&b.h===started.h)dispatch(zone?{type:'snap',id,zone,from}:{type:'rect',id,rect:fromPixels(rect,b),from});
    };
    target.addEventListener('pointerup',e=>finish(e,true));target.addEventListener('pointercancel',e=>finish(e,false));target.addEventListener('lostpointercapture',e=>finish(e,false));
    target.addEventListener('keydown',e=>{
      const deltas={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
      if(!deltas[e.key]||current?.max||e.target.closest('.window-actions'))return;
      e.preventDefault();const [x,y]=deltas[e.key],step=e.shiftKey?1:12;
      dispatch({type:'nudge',id,dx:x*step,dy:y*step,resize});
    });
  }
  install(title,false);install(grip,true);
  return {render,node,focusTitle:()=>move.focus({preventScroll:true}),dispose(){stopDrag();try{if(typeof cleanup==='function')cleanup();}catch{console.warn('Application cleanup failed:',id);}finally{node.remove();preview.remove();}}};
}
