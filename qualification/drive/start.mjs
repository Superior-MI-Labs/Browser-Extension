// Run locally only. The dedicated OAuth client file is operator-selected,
// kept outside this repository and never sent to the browser.
import {readFileSync,lstatSync,realpathSync,mkdirSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {origin,config,googleAuth,digest} from './drive.mjs';
import {createDriveService} from './service.mjs';
import {receipts} from './receipts.mjs';

const base=fileURLToPath(new URL('../../',import.meta.url));
const path=resolve(process.env.SMI_DRIVE_CLIENT_FILE||join(homedir(),'Downloads','Superior-MI-Drive-Dev.json'));
const state=resolve(process.env.SMI_DRIVE_STATE||join(process.env.LOCALAPPDATA||homedir(),'SuperiorMI','DriveDevelopment'));
function external(path){
  const rel=relative(realpathSync(base),realpathSync(path));
  return isAbsolute(rel)||rel==='..'||rel.startsWith('../')||rel.startsWith('..\\');
}
let loaded;
function configuration(){
  try{
    if(loaded)return loaded;
    const stat=lstatSync(path);
    if(!stat.isFile()||stat.size>8192||!external(path))return null;
    const c=config(JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,'')));
    loaded={project:c.project,id:digest(c.clientId),auth:googleAuth(c)};
    return loaded;
  }catch{return null}
}
mkdirSync(state,{recursive:true,mode:0o700});
if(!external(state))throw Error('Keep transfer evidence outside the source tree.');
const store=receipts(join(state,'drive-receipts.sqlite'));
const server=createDriveService({configuration,store});
server.on('error',()=>{console.error('Local Drive service did not start. Check the reserved loopback port.');process.exit(1)});
server.listen(Number(new URL(origin).port),'127.0.0.1',()=>{
  console.log('Superior MI Drive development · '+origin);
  console.log(configuration()?'Web client ready.':'Waiting for a dedicated Web application client file.');
});
let closing=false;
function stop(){
  if(closing)return;
  closing=true;server.close(()=>{store.close();process.exit(0)});server.closeAllConnections();
}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
