export const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), Math.max(lo, hi));
export const validRect = r => r && ['x','y','w','h'].every(k => Number.isFinite(r[k])) && r.w > 0 && r.h > 0;
export const normalized = r => ({
  x:clamp(r.x,0,.99), y:clamp(r.y,0,.99), w:clamp(r.w,.01,1), h:clamp(r.h,.01,1)
});
export function fitRect(rect, bounds, minimum=[200,130]) {
  const W=Math.max(1,bounds.w), H=Math.max(1,bounds.h), pad=2;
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
