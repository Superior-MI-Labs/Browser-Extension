/** Small, schema-validated, non-sensitive app preferences. No secrets or arbitrary files. */
const MAX_CHARS=8192;
export function encodeAppData(descriptor,value){
  if(!descriptor?.data)return null;
  try{
    const normalized=descriptor.data.decode(value);
    if(normalized==null)return null;
    const json=JSON.stringify(normalized);
    if(!json||json.length>MAX_CHARS)return null;
    return {version:descriptor.data.version,value:JSON.parse(json)};
  }catch{return null;}
}
export function decodeAppData(raw,registry){
  const data=Object.create(null);
  for(const d of registry.list()){
    if(!d.data||!raw||!Object.hasOwn(raw,d.id))continue;
    const saved=raw[d.id];
    if(saved?.version!==d.data.version)continue;
    const safe=encodeAppData(d,saved.value);
    if(safe)data[d.id]=safe;
  }
  return data;
}
