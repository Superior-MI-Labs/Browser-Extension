// Explicit interactive operations only. All provider destinations are fixed.
import {createHash,randomBytes} from 'node:crypto';
import {OAuth2Client} from 'google-auth-library';
import {THEME_FILE_LIMIT,readTheme,exportTheme} from '../../extension/engine/theme-file.js';

export const origin='http://127.0.0.1:48763';
export const redirect=origin+'/oauth/google/callback';
export const scope='https://www.googleapis.com/auth/drive.file';
export const filename='superior-mi-theme.json';
const api='https://www.googleapis.com/drive/v3/';
const upload='https://www.googleapis.com/upload/drive/v3/files';
const fields='id,name,parents,trashed,ownedByMe,shared,driveId,shortcutDetails,mimeType,size,sha256Checksum,headRevisionId';
export const nonce=()=>randomBytes(32).toString('base64url');
export const digest=b=>createHash('sha256').update(b).digest('hex');
export class Issue extends Error {}
export function insist(ok,message='That selection is no longer available. Review it again.'){
  if(!ok)throw new Issue(message);
}
export const idOK=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{6,180}$/.test(s);
export function parseId(input){
  const match=typeof input==='string'&&input.match(/^https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)\/view(?:\?usp=[a-zA-Z0-9_-]+)?$/);
  const id=match?match[1]:input;
  insist(idOK(id),'Use a Drive file ID or a drive.google.com/file/d/…/view link.');
  return id;
}
export function themeRecord(file){
  insist(typeof file==='string'&&Buffer.byteLength(file)<=THEME_FILE_LIMIT,'Select a JSON theme of 4 KB or less.');
  const result=readTheme(file);
  insist(result.ok,'This file is not a supported Superior MI theme.');
  const bytes=exportTheme(result.theme);
  const {name,preset,wall,frame,text,opacity,back,surface,title,ink,accent,edge,gold}=result.theme;
  return {bytes,theme:{name,preset,wall,frame,text,opacity,back,surface,title,ink,accent,edge,gold}};
}
export function config(document){
  const c=document?.web;
  insist(c&&typeof c.client_id==='string'&&/^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(c.client_id)&&
    typeof c.client_secret==='string'&&/^[a-zA-Z0-9_-]{10,160}$/.test(c.client_secret)&&
    typeof c.project_id==='string'&&/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(c.project_id)&&
    Array.isArray(c.redirect_uris)&&c.redirect_uris.length===1&&c.redirect_uris[0]===redirect&&
    (!c.javascript_origins||c.javascript_origins.length===0),
    'Use a dedicated Google Web application client with only the exact local redirect.');
  return {project:c.project_id,clientId:c.client_id,clientSecret:c.client_secret,redirectUri:redirect};
}
export function googleAuth(settings){
  const client=new OAuth2Client({clientId:settings.clientId,clientSecret:settings.clientSecret,redirectUri:redirect});
  return {
    async start(state){
      const {codeVerifier,codeChallenge}=await client.generateCodeVerifierAsync();
      const url=client.generateAuthUrl({scope:[scope],prompt:'select_account',access_type:'online',
        include_granted_scopes:false,state,code_challenge:codeChallenge,code_challenge_method:'S256'});
      return {url,verifier:codeVerifier};
    },
    async redeem(code,verifier){
      const {tokens}=await client.getToken({code,codeVerifier:verifier,redirect_uri:redirect});
      return tokenFrom(tokens);
    }
  };
}
export function tokenFrom(tokens){
  insist(tokens?.scope===scope&&tokens.token_type==='Bearer'&&typeof tokens.access_token==='string'&&
    tokens.access_token.length>0&&Number.isSafeInteger(tokens.expiry_date)&&tokens.expiry_date>Date.now()+30000,
    'Google did not return the single requested Drive permission.');
  return {token:tokens.access_token,expires:tokens.expiry_date-15000};
}
async function bounded(response,max){
  const reader=response.body?.getReader();
  insist(reader,'No data received from Drive.');
  const chunks=[];let size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      insist(size<=max,'The Drive response exceeds the transfer limit.');
      chunks.push(value);
    }
    return Buffer.concat(chunks);
  }finally{await reader.cancel().catch(()=>{})}
}
export function privateTheme(meta,id,parent){
  insist(meta?.id===id&&meta.name===filename&&meta.mimeType==='application/json'&&meta.trashed===false&&
    meta.shared===false&&meta.ownedByMe===true&&meta.driveId===undefined&&meta.shortcutDetails===undefined&&
    Array.isArray(meta.parents)&&meta.parents.length===1&&meta.parents[0]===parent&&
    typeof meta.size==='string'&&/^[1-9]\d{0,3}$/.test(meta.size)&&Number(meta.size)<=THEME_FILE_LIMIT&&
    typeof meta.sha256Checksum==='string'&&/^[0-9a-f]{64}$/.test(meta.sha256Checksum)&&
    typeof meta.headRevisionId==='string'&&meta.headRevisionId.length>0,
    'Choose a private, unshared Superior MI JSON theme in the root of your My Drive.');
  return {id,revision:meta.headRevisionId,hash:meta.sha256Checksum,size:Number(meta.size)};
}
export function driveClient(auth,{request=fetch,active=()=>true,signal}={}){
  async function call(path,params={},body,media=false){
    insist(active()&&Date.now()<auth.expires,'Your Drive session ended. Connect again.');
    const url=new URL(body?upload:api+path);
    url.search=new URLSearchParams(params);
    const headers={Authorization:'Bearer '+auth.token};
    if(body)headers['Content-Type']=body.type;
    const timeout=AbortSignal.timeout(15000);
    const response=await request(url,{method:body?'POST':'GET',headers,redirect:'error',
      signal:signal?AbortSignal.any([timeout,signal]):timeout,body:body?.data,cache:'no-store'});
    if(!response.ok){
      await response.body?.cancel().catch(()=>{});
      if(response.status===401)throw new Issue('Google authorization expired. End the session and reconnect.');
      if(response.status===403||response.status===404)throw new Issue('This app cannot access that Drive item. Check the selected account and file.');
      throw new Issue('Drive did not confirm the operation.');
    }
    const bytes=await bounded(response,media?THEME_FILE_LIMIT:32768);
    insist(active()&&Date.now()<auth.expires,'Your Drive session ended. Connect again.');
    return media?bytes:JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  }
  const item=id=>{insist(idOK(id));return 'files/'+id};
  return Object.freeze({
    async identity(){
      const {user}=await call('about',{fields:'user(permissionId,emailAddress,displayName)'});
      insist(idOK(user?.permissionId)&&typeof user.emailAddress==='string'&&user.emailAddress.length>0,
        'Google did not confirm the Drive account.');
      return {key:user.permissionId,label:user.emailAddress};
    },
    async root(){
      const info=await call('files/root',{fields:'id,mimeType,ownedByMe,trashed'});
      insist(idOK(info?.id)&&info.ownedByMe===true&&info.trashed===false&&info.mimeType==='application/vnd.google-apps.folder',
        'Could not verify the My Drive destination.');
      return info.id;
    },
    async reserve(){
      const data=await call('files/generateIds',{count:'1',space:'drive',type:'files'});
      insist(Array.isArray(data.ids)&&data.ids.length===1&&idOK(data.ids[0]),'Drive could not reserve a file ID.');
      return data.ids[0];
    },
    async create(id,parent,file){
      insist(idOK(id)&&idOK(parent)&&themeRecord(file).bytes===file);
      const boundary='smi_'+nonce();
      const meta={id,name:filename,mimeType:'application/json',parents:[parent]};
      const data=['--'+boundary,'Content-Type: application/json; charset=UTF-8','',JSON.stringify(meta),
        '--'+boundary,'Content-Type: application/json','',file,'--'+boundary+'--',''].join('\r\n');
      const reply=await call('',{uploadType:'multipart',fields},{type:'multipart/related; boundary='+boundary,data});
      const info=privateTheme(reply,id,parent);
      insist(info.size===Buffer.byteLength(file)&&info.hash===digest(file));
      return info;
    },
    async inspect(id,parent){return privateTheme(await call(item(id),{fields}),id,parent)},
    async read(expected,parent){
      const {id,hash,size,revision}=expected;
      const verify=async()=>{
        const m=privateTheme(await call(item(id),{fields}),id,parent);
        insist(m.hash===hash&&m.revision===revision&&m.size===size,'The file changed. Select it again.');
      };
      await verify();
      const bytes=await call(item(id),{alt:'media'},null,true);
      insist(bytes.length===size&&digest(bytes)===hash,'The file changed during download. Select it again.');
      await verify();
      return themeRecord(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    }
  });
}
