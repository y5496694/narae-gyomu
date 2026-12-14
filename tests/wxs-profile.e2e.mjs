import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.NARAE_GYOMU_DATA=fs.mkdtempSync(path.join(os.tmpdir(),'gyomu-wxs-test-'));
const {TMP}=await import('../src/paths.mjs');
const {SchoolBrowser}=await import('../src/school-browser.mjs');
const {startWxsBrowser}=await import('../src/wxs-profile.mjs');

test('dedicated Chromium uses a new WXS profile and retains normal dialog handling',async()=>{
  const engine = new SchoolBrowser();
  try {
    await startWxsBrowser(engine);
    engine.installFinalDialogs();
    const prefs = path.join(TMP,fs.readdirSync(TMP).find(n=>n.startsWith('wxs-browser-')),'Default','Preferences');
    const loaded = JSON.parse(fs.readFileSync(prefs,'utf8'));
    assert.deepEqual(loaded.protocol_handler.allowed_origin_protocol_pairs,{'https://klef.cbe.go.kr':{wxsclient:true}});
    await engine.context.route('https://example.test/**',r=>r.fulfill({contentType:'text/html',
      body:'<button onclick="confirm(123)">Check</button>'}));
    await engine.execute({action:'open',url:'https://example.test/'});
    const snapshot = await engine.execute({action:'snapshot'});
    assert.equal(snapshot.elements[0].label,'Check');
    const event = engine.page.waitForEvent('dialog');
    const click = engine.page.getByText('Check').click();
    const dialog = await event;
    assert.equal(engine.pendingDialog.dialog,dialog);
    await dialog.dismiss();
    await click;
  } finally {await engine.browser?.close(); await engine.wxsCleanup;}
  assert.deepEqual(fs.readdirSync(TMP).filter(n=>n.startsWith('wxs-browser-')),[]);
});
