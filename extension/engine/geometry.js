export const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), Math.max(lo, hi));
export const validRect = r => r && ['x','y','w','h'].every(k => Number.isFinite(r[k])) && r.w > 0 && r.h > 0;
export const normalized = r => ({
  x:clamp(r.x,0,.99), y:clamp(r.y,0,.99), w:clamp(r.w,.01,1), h:clamp(r.h,.01,1)
});
export function fitRect(rect, bounds, minimum=[200,130]) {
  const W=Math.max(1,bounds.w), H=Math.max(1,bounds.h), pad=Math.min(2,(W-1)/2,(H-1)/2);
  const w=clamp(rect.w,Math.min(minimum[0],Math.max(1,W-2*pad)),Math.max(1,W-2*pad));
  const h=clamp(rect.h,Math.min(minimum[1],Math.max(1,H-2*pad)),Math.max(1,H-2*pad));
  return {x:clamp(rect.x,pad,W-w-pad),y:clamp(rect.y,pad,H-h-pad),w,h};
}
export function toPixels(rect,bounds,minimum) {
  return fitRect({x:rect.x*bounds.w,y:rect.y*bounds.h,w:rect.w*bounds.w,h:rect.h*bounds.h},bounds,minimum);
}
export function fromPixels(rect,bounds) {
  return normalized({x:rect.x/Math.max(1,bounds.w),y:rect.y/Math.max(1,bounds.h),w:rect.w/Math.max(1,bounds.w),h:rect.h/Math.max(1,bounds.h)});
}
export function tiles(bounds, minimums, rail) {
  const n=minimums.length;if(!n)return [];
  const gap=7; const start=Math.min(rail,Math.max(3,bounds.w-230));
  for(let cols=Math.min(n,Math.max(1,Math.ceil(Math.sqrt(n))));cols>=1;cols--){
    const rows=Math.ceil(n/cols);
    const w=(bounds.w-start-gap*cols)/cols, h=(bounds.h-gap*(rows+1))/rows;
    if(!minimums.every(([mw,mh])=>w>=mw&&h>=mh))continue;
    return minimums.map((_,i)=>fromPixels({x:start+(i%cols)*(w+gap),y:gap+Math.floor(i/cols)*(h+gap),w,h},bounds));
  }
  return null;
}

export const SNAP_ZONES=Object.freeze(['left','right','top-left','top-right','bottom-left','bottom-right']);
export const validSnap=zone=>SNAP_ZONES.includes(zone);
/** Snap intent is independent of viewport. A compact surface that cannot
 * accommodate the requested split shows it fully rather than clipping it;
 * the intended slot returns automatically on expansion. */
export function snapPixels(zone,bounds,minimum){
  const full=fitRect({x:0,y:0,w:bounds.w,h:bounds.h},bounds,minimum);
  if(!validSnap(zone))return full;
  const gap=4,w=(full.w-gap)/2,halfHeight=zone.includes('-'),h=halfHeight?(full.h-gap)/2:full.h;
  if(w<Math.min(minimum[0],full.w)||h<Math.min(minimum[1],full.h))return full;
  const right=zone.endsWith('right'),bottom=zone.startsWith('bottom');
  return {x:full.x+(right?w+gap:0),y:full.y+(bottom?h+gap:0),w,h};
}
export function windowPixels(window,bounds,minimum){
  return window.max?snapPixels(null,bounds,minimum):validSnap(window.snap)?snapPixels(window.snap,bounds,minimum):toPixels(window.rect,bounds,minimum);
}
export function snapAtPoint(x,y,bounds){
  if(![x,y].every(Number.isFinite)||x<0||y<0||x>bounds.w||y>bounds.h)return null;
  const edge=Math.max(6,Math.min(26,bounds.w*.05,bounds.h*.06));
  if(x<=edge)return y<=edge?'top-left':y>=bounds.h-edge?'bottom-left':'left';
  if(x>=bounds.w-edge)return y<=edge?'top-right':y>=bounds.h-edge?'bottom-right':'right';
  return y<=edge?'maximize':null;
}
