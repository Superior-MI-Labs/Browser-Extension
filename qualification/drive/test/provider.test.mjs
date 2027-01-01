import test from 'node:test';
import assert from 'node:assert/strict';
import {googleAuth,driveClient,config,redirect,scope,filename,parseId,privateTheme,themeRecord,tokenFrom,digest} from '../drive.mjs';
import {exportTheme} from '../../../extension/engine/theme-file.js';

const file=exportTheme({preset:'azure',wall:'stars'});
const id='item_12345',parent='root_98765';
const meta={id,parents:[parent],name:filename,ownedByMe:true,shared:false,trashed:false,mimeType:'application/json',
  headRevisionId:'v1',sha256Checksum:digest(file),size:String(Buffer.byteLength(file))};
const expected=privateTheme(meta,id,parent);
function stub(replies){
  const sent=[];
  const api=driveClient({token:'synthetic',expires:Date.now()+180000},{
    request:async(url,options)=>{
      sent.push({url,options});
      const r=replies.shift();
      if(r instanceof Error)throw r;
      if(r instanceof Response)return r;
      return new Response(typeof r==='string'?r:JSON.stringify(r));
    }
  });
  return {api,sent};
}
test('web client, PKCE and online authorization use only the approved redirect and file scope',async()=>{
  const web={project_id:'trial-project',client_id:'123-abc.apps.googleusercontent.com',client_secret:'example_local_only',redirect_uris:[redirect]};
  const {url,verifier}=await googleAuth(config({web})).start('trial-state');
  const u=new URL(url);
  assert.equal(u.origin,'https://accounts.google.com');
  for(const [k,v] of Object.entries({response_type:'code',state:'trial-state',access_type:'online',
    code_challenge_method:'S256',scope,redirect_uri:redirect,prompt:'select_account',include_granted_scopes:'false'})){
    assert.equal(u.searchParams.get(k),v,k);
  }
  assert.ok(verifier&&u.searchParams.get('code_challenge')&&!url.includes(verifier)&&!url.includes(web.client_secret));
  for(const change of [{redirect_uris:[]},{redirect_uris:[redirect,'other']},{client_secret:''},{javascript_origins:['https://example.test']}]){
    assert.throws(()=>config({web:{...web,...change}}));
  }
  assert.throws(()=>config({installed:web}));
});
test('a broader token or wrong token class cannot start a session and refresh material is discarded',()=>{
  const details={access_token:'dummy',token_type:'Bearer',scope,expiry_date:Date.now()+100000,refresh_token:'unused'};
  assert.deepEqual(Object.keys(tokenFrom(details)).sort(),['expires','token']);
  for(const patch of [{scope:scope+' profile'},{scope:undefined},{token_type:'other'},{expiry_date:0},{access_token:''}]){
    assert.throws(()=>tokenFrom({...details,...patch}));
  }
});
test('input never chooses an arbitrary URL or file outside the pilot',()=>{
  assert.equal(parseId('https://drive.google.com/file/d/'+id+'/view?usp=sharing'),id);
  assert.equal(parseId(id),id);
  for(const bad of ['../files','https://example.test/'+id,'https://drive.google.com.evil/file/d/'+id+'/view','bad?url','a/b','',null]){
    assert.throws(()=>parseId(bad));
  }
  for(const bad of ['{}',file+' '.repeat(4096),file.replace('"stars"','"url(x)"')])assert.throws(()=>themeRecord(bad));
  for(const patch of [{shared:true},{ownedByMe:false},{parents:['elsewhere']},{name:'other.json'},{driveId:'other'},
    {shortcutDetails:{}},{mimeType:'text/plain'},{size:'5000'},{trashed:true},{id:'wrong'},{sha256Checksum:null}]){
    assert.throws(()=>privateTheme({...meta,...patch},id,parent));
  }
});
test('Drive API asks for an account and root, reserves one ID and creates one exact private JSON copy',async()=>{
  const {api,sent}=stub([{user:{permissionId:'user_12345',emailAddress:'person@example.test'}},
    {id:parent,mimeType:'application/vnd.google-apps.folder',ownedByMe:true,trashed:false},{ids:[id]},meta]);
  assert.equal((await api.identity()).key,'user_12345');
  assert.equal(await api.root(),parent);
  assert.equal(await api.reserve(),id);
  assert.deepEqual(await api.create(id,parent,file),expected);
  assert.deepEqual(sent.map(x=>x.url.pathname),['/drive/v3/about','/drive/v3/files/root','/drive/v3/files/generateIds','/upload/drive/v3/files']);
  for(const {url,options} of sent){
    assert.equal(url.origin,'https://www.googleapis.com');
    assert.equal(options.headers.Authorization,'Bearer synthetic');
    assert.equal(options.redirect,'error');
    assert.ok(!url.href.includes('synthetic'));
  }
  const {url,options}=sent[3];
  assert.equal(options.method,'POST');assert.equal(url.searchParams.get('uploadType'),'multipart');
  const boundary=options.headers['Content-Type'].split('boundary=')[1];
  const parts=options.body.split('--'+boundary);
  assert.equal(parts.length,4);
  assert.deepEqual(JSON.parse(parts[1].split('\r\n\r\n')[1]),{id,parents:[parent],name:filename,mimeType:'application/json'});
  assert.equal(parts[2].split('\r\n\r\n')[1],file+'\r\n');
});
test('missing, conflicting and misleading receipts cause no retry',async()=>{
  for(const outcome of [new Error('gone'),new Response('private',{status:409}),new Response('other',{status:403}),{...meta,shared:true},{...meta,sha256Checksum:'0'.repeat(64)}]){
    const {api,sent}=stub([outcome]);
    await assert.rejects(api.create(id,parent,file));assert.equal(sent.length,1);
  }
});
test('an exact bounded download is bracketed by checks and never imports a changed revision',async()=>{
  const ok=stub([meta,file,meta]);
  assert.equal((await ok.api.read(expected,parent)).bytes,file);
  assert.equal(ok.sent[1].url.searchParams.get('alt'),'media');
  for(const replies of [[meta,file,{...meta,headRevisionId:'changed'}],[meta,'x'.repeat(4097),meta],
    [meta,file.replace('stars','solid'),meta],[{...meta,shared:true},file,meta],[meta,file,{...meta,trashed:true}]]){
    await assert.rejects(stub(replies).api.read(expected,parent));
  }
});
