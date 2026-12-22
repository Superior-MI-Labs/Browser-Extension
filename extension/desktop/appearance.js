// Appearance lives only in the installed extension origin. Named palettes are
// original prototype concepts; values are normalized before CSS projection.
const preset=(name,back,surface,title,accent,ink,edge,frame="bevel",wall="harbor")=>Object.freeze({name,back,surface,title,accent,ink,edge,frame,wall});
export const THEMES=Object.freeze({
 harbor:preset("Superior Harbor","#071a2b","#102a40","#0a3850","#73d9ed","#edfaff","#4688a7"),
 arcade:preset("Neon Boardwalk","#130e2f","#20183e","#562477","#ff77d8","#fff4fd","#8165ed"),
 forest:preset("Forest Quest","#15271e","#293d26","#385b32","#b0dd83","#f7ead0","#7d9a68"),
 frost:preset("Frostbit Station","#deeff7","#f0f7fc","#94cbe5","#136b9c","#12344b","#668da3","glass"),
 foundry:preset("Copper Foundry","#221b19","#333438","#50382e","#eda66e","#f9f2e6","#9d775b"),
 crimson:preset("Crimson Keep","#1d1325","#31212b","#68243b","#e7bd73","#fff1df","#9d526b"),
 terminal:preset("Phosphor","#07160c","#081d11","#102f19","#93ff89","#b7ffb2","#428b45","flat","grid"),
 starport:preset("Starport 88","#10182e","#1f2d48","#29486a","#ffcf66","#f0f6ff","#7297bb","bevel","grid"),
 pastel:preset("Pocket Grove","#e7e4da","#f9f2dc","#c5b3d8","#85528e","#343044","#9f87af"),
 azure:preset("Azure HUD","#06151d","#0a2933","#123c48","#3deee5","#e7ffff","#28a3ad","glass","grid")
});
export const COLOR_KEYS=Object.freeze(["back","surface","title","accent","ink","edge"]);
export function normalizeTheme(raw){
 const id=typeof raw?.preset==="string"&&Object.hasOwn(THEMES,raw.preset)?raw.preset:"harbor",base=THEMES[id];
 const theme={preset:id,...Object.fromEntries(COLOR_KEYS.map(k=>[k,typeof raw?.[k]==="string"&&/^#[\da-f]{6}$/i.test(raw[k])?raw[k].toLowerCase():base[k]]))};
 return {...theme,frame:["bevel","flat","glass"].includes(raw?.frame)?raw.frame:base.frame,wall:["harbor","grid","solid"].includes(raw?.wall)?raw.wall:base.wall,text:Number.isFinite(raw?.text)?Math.max(90,Math.min(125,Math.round(raw.text))):100};
}
function luminance(hex){
 const values=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return values[0]*.2126+values[1]*.7152+values[2]*.0722;
}
export function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
export function readable(ink,bg){return contrast(ink,bg)>=4.5?ink:contrast("#ffffff",bg)>contrast("#000000",bg)?"#ffffff":"#000000";}
export function applyTheme(root,raw){
 const t=normalizeTheme(raw);
 for(const k of COLOR_KEYS)root.style.setProperty("--"+k,t[k]);
 for(const [role,bg] of [["surface-ink",t.surface],["title-ink",t.title],["accent-ink",t.accent],["back-ink",t.back]])root.style.setProperty("--"+role,readable(t.ink,bg));
 root.style.setProperty("--text-scale",String(t.text/100));root.dataset.frame=t.frame;root.dataset.wall=t.wall;root.dataset.preset=t.preset;
 return t;
}
