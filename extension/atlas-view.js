// Presentation-only graph projection. All grant directions originate in the registry.
export function atlasGraph(endpoints,lab,online){
 const nodes=[{id:"bridge",x:170,y:105,name:"Bridge",status:online?"connected":"offline"},{id:"echo",x:170,y:28,name:"Local echo",status:online?"connected":"offline"},...endpoints.map((e,i)=>({...e,x:55+(i%3)*115,y:165+Math.floor(i/3)*78}))];
 const lookup=new Map(nodes.map(n=>[n.id,n]));
 const links=(lab?.linkOptions??[]).filter(pair=>pair.linked&&lookup.has(pair.from)&&lookup.has(pair.to)).flatMap(pair=>pair.directions.map(d=>({...d,active:(lab?.routes??[]).some(r=>r.source===d.from&&r.target===d.to)})));
 return {nodes,links,height:Math.max(230,Math.ceil(endpoints.length/3)*78+135)};
}
export function arrowSegment(from,to,offset=0){
 const dx=to.x-from.x,dy=to.y-from.y,len=Math.hypot(dx,dy);
 if(!len)return null;
 const x=dx/len,y=dy/len;
 return {x1:from.x+x*27-y*offset,y1:from.y+y*27+x*offset,x2:to.x-x*30-y*offset,y2:to.y-y*30+x*offset};
}
export function endpointRelationships(lab,id){
 const names=new Map((lab?.endpoints??[]).map(e=>[e.id,e.name]));
 return (lab?.linkOptions??[]).filter(p=>p.linked).flatMap(p=>p.directions).filter(d=>d.from===id||d.to===id).map(d=>({from:names.get(d.from)??d.from,to:names.get(d.to)??d.to,capabilities:d.capabilities}));
}
