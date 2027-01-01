// Only invoked by paired-connections.mjs inside a freshly prepared fixture.
// Cut the worker inside the provider operation. No close, result or cleanup.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {fileTrial} from './file-connection.mjs';

const {phase,path,checkpointPath,current,secret}=JSON.parse(readFileSync(0,'utf8'));
const load=name=>import(pathToFileURL(join(process.cwd(),name+'.mjs')).href);
const policy=await load('model'),{openRetainedLedger}=await load('ledger');
const now=()=>101;
const ledger=openRetainedLedger({path,checkpointPath,secret:Buffer.from(secret,'hex'),now},'independent-checkpoint');
const trial=fileTrial({ledger,policy,now,current:()=>current,adapter:{
  revocationMode:'exact-idempotent',
  create(){process.exit(71)},
  revoke(){process.exit(72)}
}});
if(phase==='create')await trial.send(current.decision,current.file);
if(phase==='disconnect'){await trial.disconnect(true);await trial.reconcile()}
throw Error('Expected an interruption');
