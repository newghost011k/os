import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,checkState,change,receive,resolve,importV1,syncRecords,validate} from './web/core.js';

const task = {title:'Example',course:'AA',due:'',done:false};
test('offline changes, stale update and conflict review',()=>{
  const s=fresh('demo');
  const a=change(s,'task',task);
  const server={id:a.id,kind:'task',data:{...task,title:'Other'},deleted:false,rev:1};
  receive(s,server);
  assert.equal(s.rows[a.id].conflict.data.title,'Other');
  resolve(s,a.id,true);
  assert.equal(s.rows[a.id].data.title,'Example');
  assert.equal(s.rows[a.id].rev,1);
  const sent=s.rows[a.id];
  change(s,'task',{...task,title:'During sync'},a.id);
  receive(s,{...server,data:task,rev:2},sent);
  assert.equal(s.rows[a.id].rev,2);
  assert.equal(s.rows[a.id].data.title,'During sync');
  assert.throws(()=>checkState(s,'other'));
});
test('v1 import keeps IDs, done and deleted rows and prevents duplicates',()=>{
  const s=fresh('demo');
  const doc={version:1,tasks:[1,2,3].map(n=>({...task,done:n===2,deleted:n===3,
    updated:1,id:String(n).repeat(32),rev:'e'.repeat(32)}))};
  assert.equal(importV1(s,doc),3);
  assert.equal(importV1(s,doc),0);
  assert.equal(Object.values(s.rows).filter(r=>r.deleted).length,1);
  assert.equal(Object.values(s.rows).filter(r=>r.data.done).length,1);
  doc.tasks[0].rev='a'.repeat(32);
  assert.throws(()=>importV1(s,doc));
});
test('bad counts and zero marks',()=>{
  assert.throws(()=>validate('attendance',{...task,held:1,attended:2,due:'2030-01-01'}));
  validate('mark',{...task,possible:10,earned:0});
  validate('mark',{...task,possible:10,earned:null});
});
test('dropped acknowledgement converges from the next snapshot',async()=>{
  const s=fresh('demo');
  const a=change(s,'task',task);
  const remote=[];
  let pushes=0;
  const mock={
    from(){return this;},select(){return this;},order(){return this;},
    limit(){return {data:remote};},
    rpc(){pushes++;remote.push({id:a.id,kind:'task',data:task,rev:1,deleted:false});throw Error('offline');}
  };
  await assert.rejects(syncRecords(mock,s,fn=>fn(s)));
  assert.ok(s.rows[a.id].op);
  await syncRecords(mock,s,fn=>fn(s));
  assert.equal(pushes,1);
  assert.equal(s.rows[a.id].op,undefined);
});

import {forecast,dueNow,completeTask} from './web/core.js';
test('confirmed attendance boundaries and missing rules',()=>{
  const target={confirmed:true,percent:8000};
  assert.match(forecast(10,8,null),/CHECK THIS/);
  assert.match(forecast(0,0,target),/No classes/);
  assert.match(forecast(10,9,target),/miss 1 /);
  assert.match(forecast(10,8,target),/miss 0 /);
  assert.match(forecast(10,7,target),/attend 5 /);
  assert.match(forecast(10,9,{confirmed:true,percent:10000}),/Cannot/);
});
test('reminder and recurring occurrence reset',()=>{
  const s=fresh('trial');
  const row=change(s,'task',{...task,due:'2032-02-28',repeat:1,reminder:'2032-02-27',checks:[0]});
  assert.ok(dueNow(row.data,'2032-02-27'));
  completeTask(s,row);
  const next=Object.values(s.rows).find(r=>!r.data.done);
  assert.equal(next.data.due,'2032-02-29');
  assert.deepEqual(next.data.checks,[]);
  assert.throws(()=>validate('task',{...task,code:'javascript:alert(1)'}));
});
import {recordAttempt,progress} from './web/core.js';
test('only a delayed independent retry with evidence counts',()=>{
  const work={work:'trace',result:'matched',passed:true,proof:'test run'};
  const first=recordAttempt({},work,'2030-01-01');
  assert.equal(first.retry,'2030-01-03');
  assert.equal(progress(first),0);
  assert.equal(progress(recordAttempt(first,work,'2030-01-02')),0);
  assert.equal(progress(recordAttempt({...first,hint:1},work,'2030-01-03')),0);
  assert.equal(progress(recordAttempt(first,{...work,proof:''},'2030-01-03')),0);
  assert.equal(progress(recordAttempt(first,work,'2030-01-03')),1);
});
import {promptFor,promptModes,suggestions} from './web/core.js';
test('prompts use only supplied excerpts and discard unsolicited draft fields',()=>{
  for (const key in promptModes) assert.ok(promptFor(key,'example').endsWith('example'));
  const draft=suggestions(JSON.stringify([{title:'Read',due:'',course:'QA',excerpt:'Read chapter',done:true,file:'https://example.org'}]))[0];
  assert.deepEqual(draft,{title:'Read',due:'',course:'QA',notes:'Read chapter'});
  assert.throws(()=>suggestions('[{}]'));
});
test('exam packs keep only links, text and checklist entries',()=>{
  const s=fresh('trial');
  const data={title:'Sample',steps:'Check file',file:'https://example.org',checks:[0]};
  change(s,'pack',data);
  assert.deepEqual(Object.values(checkState(s,'trial').rows)[0].data,data);
  assert.throws(()=>change(s,'pack',{...data,file:'file:///local'}));
});
import {weeklySummary} from './web/core.js';
test('partner summary is exactly four fixed lines with counts only',()=>{
  const s=fresh('private-account');
  const privateFields={...task,title:'Sensitive',course:'Private',notes:'Never share',file:'https://example.org'};
  for (const completed of ['2030-01-01','2030-01-07','2030-01-08','2029-12-31'])
    change(s,'task',{...privateFields,done:true,completed});
  change(s,'mark',{...privateFields,earned:2,possible:10});
  change(s,'goal',{...privateFields,history:[{date:'2030-01-02',verified:true,proof:'private proof'}]});
  assert.equal(weeklySummary(s,'2030-01-07'),
    'Last 7 days\nTasks completed: 2\nPractice attempts: 1\nIndependent retries with evidence: 1');
});
