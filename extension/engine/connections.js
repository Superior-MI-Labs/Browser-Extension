/** A profile-local identifier is inventory metadata, never proof of identity.
 * Kept apart from the portable workspace snapshot and legacy migration. */
export const INSTALLATION_KEY='smi.connections.installation.v1';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function valid(record){
  return record!==null&&typeof record==='object'&&!Array.isArray(record)&&
    Object.keys(record).length===2&&record.schema===1&&typeof record.id==='string'&&uuid.test(record.id);
}
const report=installation=>({
  installation,account:'not-connected',enrollment:'not-enrolled',
  nativeCompanion:'not-integrated',delegation:'unavailable'
});
/** Called inside the authority's serial queue. No caller can supply the ID.
 * Missing is different from malformed; don't overwrite damaged identities. */
export function createConnectionInventory({repository,generateId=()=>crypto.randomUUID()}){
  return Object.freeze({
    async inspect(){
      try{
        let record=await repository.load();
        if(record===undefined){
          record={schema:1,id:generateId()};
          if(!valid(record))throw new Error('Invalid generated installation ID');
          await repository.save(record);
        }
        if(!valid(record))return report({status:'unavailable'});
        return report({status:'local',id:record.id});
      }catch{return report({status:'unavailable'});}
    }
  });
}
