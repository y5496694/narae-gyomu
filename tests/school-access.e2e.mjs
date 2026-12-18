import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.NARAE_GYOMU_DATA=fs.mkdtempSync(path.join(os.tmpdir(),'school-access-e2e-'));
const {Tools}=await import('../src/tools.mjs');

test('Chromium grants the configured portal and service before the first document and after context renewal',async()=>{
  const tools=new Tools({}, {headed:false});
  try {
    const result=await tools.call('portal.access',{systems:['edufine'],allow_local_access:true});
    assert.equal(result.credentialAttempted,false);
    const b=tools.browser;
    for(let round=0;round<2;round++){
      if(round){await b.browser.close();await b.start({headed:false});}
      // Fulfill every navigation locally, without contacting a school or a LAN endpoint.
      await b.context.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>fixture</title>'}));
      for(const origin of [...result.origins,'https://example.invalid']){
        await b.page.goto(origin);
        const state=await b.page.evaluate(async()=>Promise.all(['local-network','loopback-network'].map(async name=>
          (await navigator.permissions.query({name})).state)));
        if(result.origins.includes(origin))assert.deepEqual(state,['granted','granted']);
        else assert.ok(!state.includes('granted'));
      }
    }
  } finally {await tools.close();}
});
