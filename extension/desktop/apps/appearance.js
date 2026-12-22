import {THEMES,COLOR_KEYS,normalizeTheme} from "../appearance.js";
import {node,button,text} from "../dom.js";
export function mountAppearance(host,{appearance,resetLayout,openPage}){
 const presets=node("div",{className:"preset-grid"}),colors=node("div",{className:"color-grid"});
 const inputs=new Map();
 const frame=node("select",{"aria-label":"Window style"},...["bevel","flat","glass"].map(v=>node("option",{value:v,text:v[0].toUpperCase()+v.slice(1)})));
 const wall=node("select",{"aria-label":"Desktop background"},...["harbor","grid","solid"].map((v,i)=>node("option",{value:v,text:["Lake Superior","Digital grid","Solid color"][i]})));
 const scale=node("input",{type:"range",min:90,max:125,step:1,"aria-label":"Desktop text size"}),scaleValue=node("output",{text:"100%"});
 for(const [id,t] of Object.entries(THEMES)){
  const b=button(t.name,()=>appearance.set({preset:id,text:Number(scale.value)}),{className:"preset","data-preset":id,"aria-pressed":"false"});
  const sample=node("span",{className:"preset-sample","aria-hidden":"true"});sample.style.background=t.back;sample.style.borderColor=t.edge;sample.style.color=t.ink;sample.append(node("span",{className:"sample-window",text:"Aa"}));sample.firstChild.style.background=t.surface;sample.firstChild.style.borderColor=t.accent;b.prepend(sample);presets.append(b);
 }
 const labels={back:"Desktop",surface:"Windows",title:"Title bars",accent:"Accent",ink:"Text",edge:"Borders"};
 for(const key of COLOR_KEYS){const input=node("input",{type:"color","aria-label":labels[key]+" color"});input.addEventListener("input",()=>appearance.patch({[key]:input.value}));inputs.set(key,input);colors.append(node("label",{className:"color-control"},node("span",{text:labels[key]}),input));}
 frame.addEventListener("change",()=>appearance.patch({frame:frame.value}));wall.addEventListener("change",()=>appearance.patch({wall:wall.value}));scale.addEventListener("input",()=>appearance.patch({text:Number(scale.value)}));
 const section=(label,control)=>node("label",{className:"setting-row"},node("span",{text:label}),control);
 const selected=text("","small");
 host.append(node("h3",{text:"Theme presets"}),presets,selected,node("h3",{text:"Customize"}),colors,section("Window style",frame),section("Wallpaper",wall),section("Text size",node("span",{className:"scale"},scale,scaleValue)),text("Text colors are adjusted if necessary for readability.","small"),node("div",{className:"button-row"},button("Reset theme",()=>appearance.set(normalizeTheme(null))),button("Reset layout",resetLayout)),button("Other extension settings ↗",()=>openPage("index.html#modules"),{className:"secondary"}));
 return appearance.subscribe(t=>{const base=normalizeTheme({preset:t.preset});const custom=[...COLOR_KEYS,"frame","wall"].some(key=>t[key]!==base[key]);selected.textContent=custom?"Custom appearance":THEMES[t.preset].name+" selected";for(const b of presets.children)b.setAttribute("aria-pressed",String(!custom&&b.dataset.preset===t.preset));for(const [k,v] of inputs)v.value=t[k];frame.value=t.frame;wall.value=t.wall;scale.value=String(t.text);scaleValue.textContent=t.text+"%";});
}
