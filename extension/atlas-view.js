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

// Presentation only: absence of a registry is not zero connections.
export function connectionOverview(lab,installed=true){
 if(!installed)return {summary:"Local preview · installed registry unavailable",guidance:"Install the extension to inspect local endpoints."};
 if(!lab||typeof lab.enabled!=="boolean"||!Array.isArray(lab.endpoints)||!Number.isSafeInteger(lab.pending)||lab.pending<0||lab.endpoints.some(e=>!["connected","pending","offline"].includes(e?.status)))return {summary:"Connection status unavailable",guidance:"Refresh status to read the local registry. No active connection is confirmed."};
 if(!lab.enabled)return {summary:"Local relay disabled",guidance:"Enable the local relay to use the local test."};
 const count=status=>lab.endpoints.filter(e=>e.status===status).length;
 return {summary:count("connected")+" connected · "+count("pending")+" awaiting approval · "+count("offline")+" offline",guidance:lab.pending+" in flight. Demo connections may disconnect when idle; reconnection requires approval. Account sign-in is independent."};
}
