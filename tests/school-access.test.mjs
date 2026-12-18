import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
import {prepareSchoolAccess, schoolOrigins} from '../src/domain-school-access.mjs';

process.env.NARAE_GYOMU_DATA=fs.mkdtempSync(path.join(os.tmpdir(),'access-test-'));
const {Tools}=await import('../src/tools.mjs');
const regional=createRequire(import.meta.url)('../packages/narae_gyomoo_portal/skills/narae-gyomu-work-portal/scripts/regions.cjs');
const cfg=regional.resolve('충북');
const options={systems:['edufine'],allow_local_access:true};
const origins=['https://cbe.eduptl.kr','https://klef.cbe.go.kr'];

test('local access is opt-in and limited to registered HTTPS origins',async()=>{
  assert.deepEqual(schoolOrigins(regional,cfg,{}),[]);
  assert.deepEqual(schoolOrigins(regional,{...cfg,autoAllowLocalAccess:true},{allow_local_access:false}),[]);
  assert.deepEqual(schoolOrigins(regional,cfg,options),origins);
  for(const value of ['http://klef.cbe.go.kr','https://klef.cbe.go.kr.bad.invalid','https://u@klef.cbe.go.kr','https://klef.cbe.go.kr:3000'])
    assert.throws(()=>schoolOrigins(regional,{...cfg,edufineUrl:value},options));
  for(const systems of [null,'edufine',['other'],['edufine','edufine']])
    assert.throws(()=>schoolOrigins(regional,cfg,{...options,systems}));
  for(const browser of [{attached:true},{policy:{}},{}])
    await assert.rejects(prepareSchoolAccess(browser,origins));
});

test('permission-only action uses no credentials, page navigation or unrelated origins',async()=>{
  const calls=[];
  const t=new Tools({}, {subprocess:()=>assert.fail('process')});
  t.browser={context:{grantPermissions:async(p,{origin})=>calls.push([p,origin])},
    execute:()=>assert.fail('no browser actions')};
  await assert.rejects(t.call('portal.access',{...options,url:'https://example.org'}));
  await assert.rejects(t.call('portal.access',{...options,operation:'login'}));
  assert.equal((await t.call('portal.access',{})).prepared,false);
  assert.deepEqual(calls,[]);
  assert.deepEqual(await t.call('portal.access',options),{prepared:true,origins,credentialAttempted:false});
  assert.deepEqual(calls,origins.map(o=>[['local-network-access'],o]));
});

test('manual entry prepares the sites before navigation even when reusing a portal tab',async()=>{
  for(const reuse of [true,false]){
    const calls=[],t=new Tools({});
    t.browser={context:{grantPermissions:async(p,{origin})=>calls.push(origin)},
      execute:async c=>{calls.push(c.action);return {tabs:reuse?[{index:0,url:cfg.portalUrl}]:[]};}};
    await t.call('portal.open',options);
    assert.deepEqual(calls,[...origins,'tabs',reuse?'tab':'open']);
  }
});
