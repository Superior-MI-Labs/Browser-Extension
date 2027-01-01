import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {checkDriveCopy} from './fixtures/drive-evidence.mjs';
import {exportTheme} from '../extension/engine/theme-file.js';

const original=exportTheme({preset:'azure',wall:'stars'});
const expected={project:'isolated',account:'drive-A',connection:'choice-A',resource:'reserved-id',
  parent:'my-root',size:Buffer.byteLength(original),sha256:createHash('sha256').update(original).digest('hex')};
const metadata={id:'reserved-id',parents:['my-root'],shared:false,ownedByMe:true,trashed:false,
  mimeType:'application/json',name:'superior-mi-theme.json',headRevisionId:'version-1',
  sha256Checksum:expected.sha256,size:String(expected.size)};
const observed={project:'isolated',account:'drive-A',connection:'choice-A',resource:'reserved-id',
  approvedCheck:true,currentAuthority:true,httpStatus:200,metadata};
const inspect=patch=>checkDriveCopy(expected,{...observed,metadata:{...metadata,...patch}});

test('Drive rehearsal distinguishes a matching copy from a different file on a separate check',()=>{
  assert.equal(inspect({}),'matching-copy');
  assert.equal(inspect({sha256Checksum:'0'.repeat(64)}),'different-copy');
  assert.equal(inspect({size:'400'}),'different-copy');
});
test('Drive rehearsal never infers upload success from a conflict or a missing response',()=>{
  for(const httpStatus of [undefined,201,401,403,404,409,429,500]){
    assert.equal(checkDriveCopy(expected,{...observed,httpStatus}),'unconfirmed');
  }
  for(const field of ['project','account','connection','resource','approvedCheck','currentAuthority']){
    assert.equal(checkDriveCopy(expected,{...observed,[field]:'other'}),'unconfirmed');
  }
});
test('Drive rehearsal refuses stale, shared, moved and incomplete metadata',()=>{
  for(const patch of [{id:'other'},{shared:true},{ownedByMe:false},{trashed:true},{driveId:'shared-drive'},
    {shortcutDetails:{}},{name:'other.json'},{mimeType:'text/html'},{parents:['other']},{parents:[]},
    {headRevisionId:undefined},{size:null},{sha256Checksum:undefined},{sha256Checksum:'bad'}]){
    assert.equal(inspect(patch),'unconfirmed');
  }
  for(const key of Object.keys(metadata))assert.equal(inspect({[key]:undefined}),'unconfirmed',key);
});
