import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const applied=[];let listener;
const settings={enabled:true,bands:Array(10).fill(3),spatialEnabled:false};
const sandbox={location:{origin:'https://music.test'},__pulp:{apply:next=>applied.push(next)},chrome:{storage:{local:{get:async key=>({[key]:settings})},onChanged:{addListener:callback=>listener=callback}}}};
vm.createContext(sandbox);vm.runInContext(readFileSync('dist/content.js','utf8'),sandbox);await Promise.resolve();
assert.equal(applied[0],settings,'restore exact-origin settings without opening popup');
listener({'site:https://other.test':{newValue:settings}},'local');assert.equal(applied.length,1,'ignore other sites');
listener({'site:https://music.test':{newValue:{...settings,volume:30}}},'local');assert.equal(applied.at(-1).volume,30,'sync live site changes');
listener({'site:https://music.test':{}},'local');assert.equal(applied.at(-1).enabled,false,'site removal bypasses automatic processing');
console.log('PASS: automatic site restoration, origin isolation, sync and removal');

const changedDuringRestore=async change=>{
 const observed=[];let changedListener,resolveRestore;
 const delayed=new Promise(resolve=>{resolveRestore=resolve;});
 const delayedSandbox={location:{origin:'https://music.test'},__pulp:{apply:next=>observed.push(next)},chrome:{storage:{local:{get:()=>delayed},onChanged:{addListener:callback=>changedListener=callback}}}};
 vm.createContext(delayedSandbox);vm.runInContext(readFileSync('dist/content.js','utf8'),delayedSandbox);
 changedListener({'site:https://music.test':change},'local');
 resolveRestore({'site:https://music.test':settings});await delayed;await Promise.resolve();
 return observed;
};
const updated=await changedDuringRestore({newValue:{...settings,volume:15}});
assert.equal(updated.length,1,'an old initial read must not overwrite a newer settings change');
assert.equal(updated[0].volume,15);
const removed=await changedDuringRestore({});
assert.equal(removed.length,1,'an old initial read must not restore removed settings');
assert.equal(removed[0].enabled,false);
console.log('PASS: initial async restoration cannot overwrite newer settings or a removal');
