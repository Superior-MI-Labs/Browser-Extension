import {clamp} from "./geometry.js";
export const presets = Object.freeze({
    harbor: {name:'Superior Harbor', back:'#071a2b',surface:'#102a40',title:'#0a3850',accent:'#73d9ed',ink:'#edfaff',edge:'#4688a7',gold:'#f2bd64',filter:'none',wall:'harbor',frame:'bevel'},
    arcade: {name:'Neon Boardwalk',back:'#130e2f',surface:'#20183e',title:'#562477',accent:'#ff77d8',ink:'#fff4fd',edge:'#8165ed',gold:'#48e3f2',filter:'hue-rotate(45deg) saturate(1.45)',wall:'harbor',frame:'bevel'},
    forest: {name:'Forest Quest',back:'#15271e',surface:'#293d26',title:'#385b32',accent:'#b0dd83',ink:'#f7ead0',edge:'#7d9a68',gold:'#e7c675',filter:'hue-rotate(305deg) saturate(.8)',wall:'harbor',frame:'bevel'},
    frost: {name:'Frostbit Station',back:'#deeff7',surface:'#f0f7fc',title:'#94cbe5',accent:'#136b9c',ink:'#12344b',edge:'#79aabd',gold:'#a45b12',filter:'grayscale(.4) brightness(1.6) saturate(.5)',wall:'harbor',frame:'bevel'},
    foundry: {name:'Copper Foundry',back:'#221b19',surface:'#333438',title:'#50382e',accent:'#eda66e',ink:'#f9f2e6',edge:'#9d775b',gold:'#4de9d6',filter:'sepia(.7) saturate(1.55)',wall:'harbor',frame:'bevel'},
    crimson: {name:'Crimson Keep',back:'#1d1325',surface:'#31212b',title:'#68243b',accent:'#e7bd73',ink:'#fff1df',edge:'#a34b64',gold:'#f58c9c',filter:'hue-rotate(100deg) saturate(1.2)',wall:'harbor',frame:'bevel'},
    terminal: {name:'Phosphor',back:'#07160c',surface:'#081d11',title:'#102f19',accent:'#93ff89',ink:'#b7ffb2',edge:'#428b45',gold:'#f3ce76',filter:'grayscale(1) sepia(1) hue-rotate(65deg) saturate(2)',wall:'harbor',frame:'flat'},
    starport: {name:'Starport 88',back:'#10182e',surface:'#1f2d48',title:'#29486a',accent:'#ffcf66',ink:'#f0f6ff',edge:'#7297bb',gold:'#8ce6f1',filter:'hue-rotate(15deg) saturate(.85)',wall:'grid',frame:'bevel'},
    pastel: {name:'Pocket Grove',back:'#e7e4da',surface:'#f9f2dc',title:'#c5b3d8',accent:'#85528e',ink:'#343044',edge:'#a59bb7',gold:'#3f755f',filter:'brightness(1.45) saturate(.65)',wall:'harbor',frame:'glass'},
    azure: {name:'Azure HUD',back:'#06151d',surface:'#0a2933',title:'#123c48',accent:'#3deee5',ink:'#e7ffff',edge:'#28a3ad',gold:'#fdba73',filter:'hue-rotate(335deg) saturate(1.25)',wall:'grid',frame:'flat'}
  });
const colors=['back','surface','title','accent','ink','edge','gold'];
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const enumValue=(v,allowed,fallback)=>allowed.includes(v)?v:fallback;
export function decodeTheme(raw){
  const preset=Object.hasOwn(presets,raw?.preset)?raw.preset:'harbor';
  const t={...presets[preset],preset,opacity:95,text:100};
  for(const k of colors)if(color(raw?.[k]))t[k]=raw[k];
  t.wall=enumValue(raw?.wall,['harbor','grid','contours','stars','scanlines','solid'],t.wall);
  t.frame=enumValue(raw?.frame,['bevel','flat','glass'],t.frame);
  if(Number.isFinite(raw?.opacity))t.opacity=clamp(raw.opacity,75,100);
  if(Number.isFinite(raw?.text))t.text=clamp(raw.text,90,125);
  return t;
}
export function patchTheme(theme,patch){
  if(patch?.reset===true)return decodeTheme(null);
  if(Object.hasOwn(presets,patch?.preset))return decodeTheme({preset:patch.preset});
  return decodeTheme({...theme,...patch,preset:theme.preset});
}
export function luminance(hex){
  const [r,g,b]=hex.match(/[0-9a-f]{2}/gi).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return .2126*r+.7152*g+.0722*b;
}
export function contrastRatio(a,b){
  const l1=luminance(a),l2=luminance(b);
  return (Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);
}
export function bestInk(background){return contrastRatio('#000000',background)>=contrastRatio('#ffffff',background)?'#000000':'#ffffff';}
export function contrastReport(theme){
  const t=decodeTheme(theme);
  return ['back','surface','title'].map(key=>({key,ratio:contrastRatio(t.ink,t[key])}));
}
export function improveInk(theme){
  const t=decodeTheme(theme),score=ink=>Math.min(...contrastReport({...t,ink}).map(x=>x.ratio));
  const candidate=score('#000000')>=score('#ffffff')?'#000000':'#ffffff';
  return score(candidate)>score(t.ink)?candidate:t.ink;
}
export function applyTheme(root,area,t){
  for(const k of colors)root.style.setProperty('--'+k,t[k]);
  root.style.setProperty('--accent-ink',bestInk(t.accent));
  // Title bars and tray can have light independent palettes.
  root.style.setProperty('--muted','color-mix(in srgb,var(--ink) 76%,var(--surface))');
  root.style.setProperty('--wall-filter',t.filter);
  root.style.setProperty('--transparency',t.opacity+'%');
  root.style.setProperty('--text-zoom',String(t.text/100));
  root.dataset.frame=t.frame;root.dataset.wall=t.wall;area.dataset.wall=t.wall;
}
export {colors};
