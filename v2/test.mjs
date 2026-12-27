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

