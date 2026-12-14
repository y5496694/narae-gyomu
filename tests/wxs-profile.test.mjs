import test from 'node:test';
import assert from 'node:assert/strict';
import {allowWxs, wxsPreferences, portalOptions} from '../src/wxs-profile.mjs';

test('external application permission is opt-in, Windows, Chungbuk and signed only',async()=>{
  const args = {platform:'win32',region:'충북',settings:{enabled:true},verify:async()=>true};
  assert.equal(await allowWxs(args),true);
  for (const other of [{region:'서울'},{platform:'linux'},{settings:{}},{settings:{enabled:'true'}},
    {verify:async()=>false},{verify:async()=>{throw Error('not registered');}}])
    assert.equal(await allowWxs({...args,...other}),false);
  assert.deepEqual(wxsPreferences().protocol_handler.allowed_origin_protocol_pairs,
    {'https://klef.cbe.go.kr':{wxsclient:true}});
});

test('one native handoff, no new privileges for other services or attached sessions',async()=>{
  const calls = [];
  const browser = {wxsAutoOpen:true,context:{grantPermissions:async(p,s)=>calls.push([p,s.origin])}};
  const cfg = {region:'충북',autoAllowLocalAccess:true,portalUrl:'https://cbe.eduptl.kr/',
    edufineUrl:'https://klef.cbe.go.kr/',neisUrl:'https://cbe.neis.go.kr/'};
  const args = {systems:['edufine'],operation:'login'};
  await assert.rejects(portalOptions(browser,{...cfg,edufineUrl:'https://klef.cbe.go.kr.example.com'},args));
  assert.equal(await portalOptions({...browser,attached:true},cfg,args),args);
  assert.equal(await portalOptions({...browser,wxsAutoOpen:false},cfg,args),args);
  await portalOptions(browser,cfg,{...args,allow_local_access:false});
  assert.deepEqual(calls,[]);
  assert.deepEqual(await portalOptions(browser,cfg,args),{...args,allow_local_access:false});
  assert.deepEqual(calls,[[['local-network-access'],'https://cbe.eduptl.kr'],
    [['local-network-access'],'https://klef.cbe.go.kr']]);
});
