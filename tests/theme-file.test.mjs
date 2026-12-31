import test from 'node:test';
import assert from 'node:assert/strict';
import {presets,decodeTheme} from '../extension/engine/theme.js';
import {exportTheme,readTheme,addThemeCopy,reviewTheme} from '../extension/engine/theme-file.js';
import {decodeSettings,MAX_SAVED_THEMES} from '../extension/engine/settings.js';

const file=exportTheme({preset:'forest',accent:'#F1C452',wall:'stars',frame:'glass',text:111,opacity:92});
const raw=JSON.parse(file);
const state={theme:decodeTheme({}),revision:9,settings:decodeSettings(),appData:{notes:'local'},session:{locked:false}};
const copy={file,confirm:true,name:'Field guide',expectedRevision:9};

test('the portable format carries exactly twelve appearance values and round trips every palette',()=>{
  for(const preset of Object.keys(presets)){
    const theme=decodeTheme({preset});
    const text=exportTheme({...theme,name:'Private',filter:'private',id:'private',appData:'private',session:'private'});
    const data=JSON.parse(text);
    assert.deepEqual(Object.keys(data),['format','version','theme']);
    assert.deepEqual(Object.keys(data.theme),['preset','back','surface','title','accent','ink','edge','gold','wall','frame','opacity','text']);
    assert.equal(text.includes('private'),false);
    assert.deepEqual(readTheme(text),{ok:true,theme});
    assert.equal(exportTheme(readTheme(text).theme),text);
  }
  assert.deepEqual(readTheme(file).theme,decodeTheme(raw.theme));
  assert.equal(readTheme(exportTheme({preset:['forest']})).theme.preset,'harbor');
});
test('invalid, unknown and ambiguous input is rejected without echoing file contents',()=>{
  const invalid=[undefined,{},null,'','[]','null','{',file+' '.repeat(4096),file+file,
    file.replace('"version": 1','"version": 1,"version": 1'),file.replace('"text": 111','"text": 110,"text": 111'),
    file.replace('forest','for\\u0065st'),file.replace('forest','for\u0000est'),
    file.replace('"theme":','"__proto__":{},"theme":'),file.replace('111','111.000000000000001'),
    ...[{...raw,version:2},{...raw,version:true},{...raw,format:'other'},{...raw,notes:'private'},
      {...raw,theme:null},{...raw,theme:[]},{...raw,theme:{}}].map(data=>JSON.stringify(data))];
  for(const fields of [{back:undefined},{accent:'url(private)'},{filter:'private'},{wall:'external'},
    {preset:['forest']},{preset:'unknown'},{preset:'constructor'},{frame:0},{ink:['#ffffff']},
    {text:'100'},{text:126},{opacity:50},{opacity:null},{name:'private'},{storage:{}}]){
    invalid.push(JSON.stringify({...raw,theme:{...raw.theme,...fields}}));
  }
  for(const text of invalid){
    const r=readTheme(text);assert.equal(r.ok,false);assert.equal(r.message.includes('private'),false);
    assert.equal(addThemeCopy(state,{...copy,file:text}).ok,false);
  }
});
test('preview is read-only and the confirmed copy preserves the active theme and unrelated state',()=>{
  const before=structuredClone(state);
  const r=reviewTheme(state,file);
  assert.deepEqual(r.preview,{revision:9,current:state.theme,incoming:decodeTheme(raw.theme)});
  for(const fields of [{confirm:1},{confirm:false},{expectedRevision:8},{expectedRevision:undefined},{name:'  '}]){
    assert.equal(addThemeCopy(state,{...copy,...fields}).ok,false);
  }
  const saved=addThemeCopy(state,copy);
  assert.deepEqual(saved.state,{...before,settings:{...before.settings,savedThemes:[{name:copy.name,theme:r.preview.incoming}]}});
  assert.deepEqual(state,before);
});
test('import never replaces or evicts an existing theme',()=>{
  let s=state;
  for(let i=0;i<MAX_SAVED_THEMES;i++)s=addThemeCopy(s,{...copy,name:'Copy '+i}).state;
  const before=structuredClone(s);
  const conflict=addThemeCopy(s,{...copy,name:'copy 0',replace:true,file:exportTheme({preset:'arcade'})});
  assert.equal(conflict.ok,false);assert.match(conflict.message,/another name/);
  assert.equal(addThemeCopy(s,copy).ok,false);
  assert.deepEqual(s,before);
});
