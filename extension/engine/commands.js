/** Declarative command registry. Search terms are data, never executable text. */
const builtins=[
  {id:'window.next',title:'Next window',keywords:'switch focus cycle',action:'next'},
  {id:'window.previous',title:'Previous window',keywords:'switch focus cycle',action:'previous'},
  {id:'window.tile',title:'Tile windows',keywords:'arrange grid',action:'tile'},
  {id:'window.cascade',title:'Cascade windows',keywords:'arrange overlap',action:'cascade'},
  {id:'window.show',title:'Show desktop',keywords:'hide restore windows',action:'show'},
  {id:'window.reset',title:'Reset window layout',keywords:'arrange default',action:'reset'},
  {id:'session.pause',title:'Pause workspace',keywords:'privacy curtain',action:'pause'},
  {id:'session.exit',title:'Return to welcome screen',keywords:'local session account exit',action:'exit'}
];
export function commands(registry,installed,query='',{includeActions=true,workspaceMode='local'}={}){
  const q=query.trim().toLowerCase(),ids=new Set(installed);
  const result=registry.list().filter(a=>ids.has(a.id)).map(a=>({id:'app.'+a.id,title:'Open '+a.title,keywords:a.description,icon:a.icon,app:a.id}));
  if(includeActions)result.push(...builtins.filter(c=>workspaceMode==='local'||!c.id.startsWith('session.')));
  return result.filter(c=>(c.title+' '+c.keywords).toLowerCase().includes(q));
}
