// Never imported by the launcher. Local synthetic HTTP/browser tests only.
import {randomInt} from 'node:crypto';
import {createDriveService} from '../service.mjs';
import {receipts} from '../receipts.mjs';
import {digest,themeRecord} from '../drive.mjs';

export async function fixture({path=':memory:',browser=false,port=randomInt(50500,63500)}={}){
  const store=receipts(path),files=new Map();
  let n=0;
  const local='http://127.0.0.1:'+port;
  const f={local,files,store,sent:0,redemptions:0,ready:true,account:'A'};
  const configuration=()=>!f.ready?null:{project:'local-test-project',id:'fixture',auth:{
    async start(state){return {url:'https://accounts.google.com/test?state='+state,verifier:'trial-only'}},
    async redeem(code,verifier){
      if(code!=='test-code'||verifier!=='trial-only')throw Error('invalid');
      f.redemptions++;
      return {token:'internal-only',expires:Date.now()+300000};
    }
  }};
  const client=()=>({
    identity:async()=>({key:'person-'+f.account,label:'test-'+f.account+'@example.test'}),
    root:async()=>'folder-12345',
    reserve:async()=>'item-'+String(++n).padStart(6,'0'),
    async create(id,parent,file){
      f.sent++;files.set(id,{file,parent});
      if(f.onCreate)await f.onCreate();
    },
    async inspect(id,parent){
      const entry=files.get(id);
      if(!entry||entry.parent!==parent)throw Error('missing');
      return {id,size:entry.file.length,hash:digest(entry.file),revision:'one'};
    },
    async read(meta){
      if(f.onRead)await f.onRead();
      return themeRecord(files.get(meta.id).file);
    }
  });
  const server=createDriveService({store,configuration,client,testPort:port});
  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,'127.0.0.1',resolve);
  });
  f.close=async()=>{
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()});
    store.close();
  };
  return f;
}
