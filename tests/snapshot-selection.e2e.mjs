import test from 'node:test';
import assert from 'node:assert/strict';
import {SchoolBrowser} from '../src/school-browser.mjs';

test('school iframe observations retain a portalled dropdown before the limit and preserve scoped pagination',async()=>{
 const browser=new SchoolBrowser();try{
  await browser.start({headed:false});await browser.page.setContent('<iframe></iframe>');const frame=browser.page.frames()[1];await frame.setContent('<title>합성 나이스</title><div role="dialog"><div role="combobox" aria-label="근무상황소분류" aria-controls="choices" aria-expanded="true">연가</div>'+Array.from({length:80},(_,i)=>'<button id="control-'+i+'">항목 '+i+'</button>').join('')+'</div><div id="choices" role="listbox"><div role="listbox"><div id="annual" role="option">연가</div><div id="early" role="option">조퇴</div></div></div>');browser.frame=frame;
  let screen=await browser.snapshot();assert.equal(screen.frameIndex,1);assert.equal(screen.limit,35);assert.equal(screen.selection.optionCount,2);assert.deepEqual(screen.elements.slice(0,2).map(e=>e.id),['annual','early']);assert.equal(screen.elements.find(e=>e.role==='combobox').display,'연가');const ids=screen.elements.map(e=>e.id);
  while(screen.hasMore){screen=await browser.snapshot({offset:screen.nextOffset});ids.push(...screen.elements.map(e=>e.id));}assert.equal(ids.length,new Set(ids).size);assert.equal(screen.nextOffset,null);assert.equal(ids.length,screen.totalElements);
  const option=await browser.snapshot({filter:'조퇴'});assert.deepEqual(option.elements.map(e=>e.id),['early']);const scoped=await browser.snapshot({selector:'#control-79'});assert.deepEqual(scoped.elements.map(e=>e.id),['control-79']);assert.equal(scoped.selection,null);assert.match(scoped.finalState,/^[a-f0-9]{64}$/);
 }finally{await browser.browser?.close();}
});
