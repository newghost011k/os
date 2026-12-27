import {fresh, change, checkState, today, resolve, importV1, syncRecords, same,
        forecast, completeTask, dueNow, recordAttempt, progress} from './core.js';
import {transaction, recovery, desktop, bridge} from './storage.js';
import {promptModes,promptFor,suggestions,weeklySummary} from './core.js';

const $ = id => document.getElementById(id);
const page = $('page');
const dialog = $('dialog');
const form = $('fields');
const message = text => $('message').textContent = text;
let account = 'local';
let state = fresh(account);
let view = 'Tasks';
let client;
let syncing = false;
let retryAt = 0;
let failures = 0;

function element(tag, text, parent = page, className = '') {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  node.className = className;
  parent.append(node);
  return node;
}

function button(parent, label, fn, style = '') {
  const b = element('button',label,parent,style);
  b.type = 'button';
  b.onclick = async () => {
    b.disabled = true;
    try { await fn(); }
    catch (error) { message(error.message); }
    finally { b.disabled = false; }
  };
  return b;
}

const actions = parent => element('div',null,parent,'actions');
const rows = kind => Object.values(state.rows).filter(r => r.kind===kind && !r.deleted);
const links = [['file','OneDrive link','url',true],['code','Code link','url',true]];
const taskFields = [['course','Course'],['title','Task'],['due','Due','date',true],
  ['notes','Notes','textarea',true],...links,
  ['reminder','Show in Today from','date',true],['repeat','Repeat every N days','number',true],
  ['steps','Subtasks, one per line','textarea',true]];
const types = {
  pack:['Exam pack',[['title','Exam or submission'],['course','Course'],['due','Date','date',true],
    ['file','OneDrive folder or brief','url',true],['code','Code link','url',true],
    ['notes','Topics, materials and practice questions','textarea'],
    ['steps','Checks, one per line','textarea']]],
  goal:['Goal',[['title','Specific skill or outcome'],['metric','Number of independent retries to pass','number'],
    ['capacity','What makes this feasible?'],['why','Why this matters'],['due','Target date','date'],
    ['milestones','Milestones, one per line','textarea'],['challenge','Skill check and expected result','textarea'],
    ['small','Smallest useful action on a hard week']]],
  portfolio:['Project',[['title','Project'],['screenshot','Screenshot link','url'],['code','Code link','url'],['learned','What I learned','textarea']]],
  task:['Task',taskFields],
  attendance:['Attendance',[['course','Course'],['due','Class date','date'],['held','Held','number'],['attended','Attended','number']]],
  mark:['Mark',[['course','Course'],['title','Assessment'],['earned','Earned (blank if unknown)','number',true],['possible','Possible','number'],['weight','Confirmed weight (%)','number',true]]]
};

function fields(title, schema, initial, submit, saveLabel = 'Save') {
  form.replaceChildren();
  element('h2',title,form);
  const inputs = [];
  for (const [key,label,type='text',optional=false] of schema) {
    const group = element('label',label,form);
    const node = element(type==='textarea' ? 'textarea' : 'input',null,group);
    if (type !== 'textarea') node.type = type;
    if (type==='number') {node.step='any'; node.min='0';}
    if (type==='checkbox') node.checked = Boolean(initial[key]);
    else node.value = initial[key] ?? '';
    node.required = !optional;
    inputs.push([key,node]);
  }
  const error = element('p','',form);
  error.setAttribute('role','alert');
  const bar = actions(form);
  button(bar,'Cancel',()=>dialog.close());
  const save = element('button',saveLabel,bar,'primary');
  form.onsubmit = async event => {
    event.preventDefault();
    if (save.disabled) return;
    save.disabled = true;
    try {
      const data = {};
      for (const [key,node] of inputs) {
        if (node.type==='checkbox') data[key]=node.checked;
        else if (node.type==='number') data[key]=node.value==='' ? null : node.valueAsNumber;
        else data[key]=node.type==='password' ? node.value : node.value.trim();
      }
      await submit(data);
      dialog.close();
    } catch (err) { error.textContent = err.message; }
    finally { save.disabled = false; }
  };
  dialog.showModal();
  inputs[0]?.[1].focus();
}
dialog.addEventListener('close',()=>form.replaceChildren());

async function update(fn, backup=false) {
  state = await transaction(account,fn,backup);
  render();
  if (client) setTimeout(sync,50);
}

function expectRow(draft,row) {
  if (row && !same(draft.rows[row.id],row)) throw Error('Record changed. Reopen it and retry.');
}

function editor(kind, row, defaults = {}, approved) {
  const [label,schema] = types[kind];
  const initial = row?.data || defaults;
  fields((row?'Edit ':'Add ')+label.toLowerCase(),schema,initial,async values=>{
    const data = {...initial,...values};
    if (kind==='task') data.done ??= false;
    if (kind==='goal' && (!Number.isSafeInteger(data.metric)||data.metric<1))
      throw Error('Choose a positive whole number for your goal.');
    if (kind==='task' && data.repeat!==null && (!data.due || !Number.isSafeInteger(data.repeat) ||
        data.repeat<1 || data.repeat>3650)) throw Error('Enter a due date and a repeat interval of 1–3650 days.');
    if (data.steps!==initial.steps) data.checks=[];
    if (kind==='attendance') data.title = data.course+' '+data.due;
    if (kind==='mark' && data.weight>100) throw Error('Check the percentage.');
    await update(draft=>{
      expectRow(draft,row);
      if (kind==='attendance' && Object.values(draft.rows).some(r=>r.kind===kind &&
          !r.deleted && r.id!==row?.id && r.data.course===data.course && r.data.due===data.due))
        throw Error('Edit the existing daily total for this course.');
      change(draft,kind,data,row?.id);
    });
    if (approved) approved();
  },approved?'Approve and save':'Save');
}

function card(row, parent=page) {
  const d = row.data;
  const item = element('article',null,parent);
  element('h2',d.title,item);
  let description = [d.course,d.due,d.done?'Completed':''].filter(Boolean).join(' · ');
  if (row.kind==='attendance') description = d.attended+' / '+d.held+' attended';
  if (row.kind==='mark') description += ' · '+(d.earned ?? 'Pending')+' / '+d.possible;
  element('small',description,item);
  if (d.notes || d.learned) element('p',d.notes || d.learned,item);
  if (row.kind==='pack') {
    const count=d.steps.split('\n').filter(s=>s.trim()).length;
    element('p',(d.checks?.length||0)+' / '+count+' checks marked',item);
  }
  for (const key of ['file','code','screenshot']) {
    if (!d[key] || !/^https:\/\//i.test(d[key])) continue;
    const a = element('a',key==='file'?'OneDrive':key,item);
    a.href=d[key]; a.target='_blank'; a.rel='noopener noreferrer';
  }
  if (d.reminder && !d.done) element('p','Reminder · '+d.reminder,item);
  if (row.conflict) {
    element('p','Resolve this record under Account.',item);
    return;
  }
  if (d.steps) {
    d.steps.split('\n').forEach((step,i)=>{
      if (!step.trim()) return;
      const label=element('label',null,item);
      const check=element('input',null,label);
      check.type='checkbox';
      check.checked=d.checks?.includes(i) || false;
      label.append(step);
      check.onchange=async()=>{
        const checks=new Set(d.checks || []);
        if (check.checked) checks.add(i); else checks.delete(i);
        try {
          await update(draft=>{
            expectRow(draft,row);
            change(draft,row.kind,{...d,checks:[...checks]},row.id);
          });
        } catch (error) {check.checked=!check.checked;message(error.message);}
      };
    });
  }
  const bar = actions(item);
  if (row.kind==='task') button(bar,d.done?'Reopen':'Done',()=>update(draft=>{
    expectRow(draft,row);
    completeTask(draft,row);
  }));
  if (row.kind==='task' && d.done) button(bar,'Capture project',()=>{
    const captured=rows('portfolio').find(p=>p.data.source===row.id);
    editor('portfolio',captured,{source:row.id,title:d.title,code:d.code||''});
  });
  button(bar,'Edit',()=>editor(row.kind,row));
  button(bar,'Delete',async()=>{
    if (confirm('Delete this record on all synced devices?')) {
      await update(draft=>{expectRow(draft,row);change(draft,row.kind,d,row.id,true);});
    }
  });
}

let search = '';
function taskList(onlyToday) {
  if (onlyToday) {
    for (const {data} of rows('goal')) {
      if (data.retry && data.retry<=today() && progress(data)<data.metric)
        button(page,'Retry · '+data.title,()=>{view='Mentor';render();});
    }
  }
  const input = element('input');
  input.type='search';
  input.placeholder='Search title, course or notes';
  input.value=search;
  input.oninput=()=>{search=input.value;show();};
  button(page,'Add task',()=>editor('task',null,onlyToday?{due:today()}:{}),'primary');
  const results=element('section');
  function show() {
    results.replaceChildren();
    const tasks=rows('task').filter(({data:d})=>
      (!onlyToday || dueNow(d)) && [d.title,d.course,d.notes,d.steps].join(' ').toLowerCase().includes(search.toLowerCase()));
    tasks.sort((a,b)=>Number(a.data.done)-Number(b.data.done) ||
      (a.data.due||'9999Z').localeCompare(b.data.due||'9999Z'));
    if (!tasks.length) element('p',onlyToday?'Nothing due or reminded today.':'No matches.',results);
    tasks.forEach(r=>card(r,results));
  }
  show();
}

function attendance() {
  const records=rows('attendance');
  for (const course of new Set(records.map(r=>r.data.course))) {
    const entries=records.filter(r=>r.data.course===course);
    const target=rows('target').filter(r=>r.data.course===course);
    const box=element('article');
    element('h2',course,box);
    if (target.length>1 || entries.some(r=>r.conflict) || target[0]?.conflict ||
        new Set(entries.map(r=>r.data.due)).size!==entries.length) {
      element('p','Resolve duplicate dates or conflicting records before forecasting.',box);
      continue;
    }
    const held=entries.reduce((s,r)=>s+r.data.held,0);
    const attended=entries.reduce((s,r)=>s+r.data.attended,0);
    const last=entries.map(r=>r.data.due).sort().at(-1);
    const t=target[0];
    const rate=held?(100*attended/held).toFixed(1)+'%':'—';
    element('p',rate+' · Recorded sessions only through '+last,box);
    element('p',forecast(held,attended,t?.data),box);
    button(box,t?'Target '+t.data.percent/100+'%':'Confirm target',()=>{
      fields('Attendance for '+course,[['percent','Required percentage','number'],['confirmed','I confirm this course target','checkbox']],
        {percent:t?t.data.percent/100:''},async v=>{
          if (!/^\d+(\.\d{1,2})?$/.test(String(v.percent))) throw Error('Use up to two decimals.');
          await update(draft=>{
            expectRow(draft,t);
            change(draft,'target',{...v,title:course,course,percent:Math.round(v.percent*100)},t?.id);
          });
        });
    });
  }
  list('attendance');
}

function list(kind) {
  button(page,'Add '+types[kind][0].toLowerCase(),()=>editor(kind), 'primary');
  const items = rows(kind);
  if (!items.length) element('p','No entries yet.');
  items.sort((a,b)=>Number(!!a.data.done)-Number(!!b.data.done) ||
    (a.data.due||'9999Z').localeCompare(b.data.due||'9999Z'));
  items.forEach(r=>card(r));
}

function exportBackup() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state)],{type:'application/json'}));
  a.download = 'workspace-'+today()+'.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

async function restore(input) {
  if (!input) throw Error('No recovery copy on this device.');
  const before = state;
  const preview = structuredClone(before);
  let count;
  if (input.version===1) count = importV1(preview,input);
  else {
    checkState(input,account);
    count = Object.keys(input.rows).length;
    for (const row of Object.values(input.rows)) {
      const old = preview.rows[row.id];
      if (old && (old.op || old.conflict) && !same(old,row))
        throw Error('Resolve pending changes before restoring a different version.');
      if (!old) preview.rows[row.id] = row;
      else if (!same(old,row)) change(preview,row.kind,row.data,row.id,row.deleted);
    }
  }
  const all = Object.values(preview.rows);
  const summary = [count+' records to merge', all.filter(r=>r.deleted).length+' deleted',
    all.filter(r=>!r.deleted && r.kind==='task' && r.data.done).length+' completed',
    all.filter(r=>!r.deleted && r.kind==='task' && !r.data.done).length+' open'];
  if (!count || !confirm(summary.join('\n')+'\nKeep a recovery copy and merge into this profile?')) return;
  await update(draft=>{
    if (!same(draft.rows,before.rows)) throw Error('Local data changed. Preview again.');
    draft.rows = preview.rows;
  },true);
  message('Merge saved. The pre-merge copy is available under Account.');
}

function connection(scope) {
  const {url,key} = scope;
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !key.startsWith('sb_publishable_'))
    throw Error('Use the project HTTPS URL and publishable key only.');
  return window.supabase.createClient(url,key,{auth:{
    storageKey:'study-v2-'+new URL(url).hostname, detectSessionInUrl:false,
    persistSession:true, autoRefreshToken:true
  }});
}

async function activate(profile, nextClient) {
  if (syncing) throw Error('Wait for the current sync to finish.');
  if (desktop) await bridge('activate',{account:profile});
  const loaded = await transaction(profile);
  account = profile;
  state = loaded;
  client = nextClient;
  retryAt = failures = 0;
  message('');
  render();
}

function signIn() {
  fields('Supabase sign in',[['url','Project URL','url'],['key','Publishable key'],['email','Email','email'],
    ['password','Password','password']],{},async ({url,key,email,password})=>{
      const next = connection({url,key});
      const {data,error} = await next.auth.signInWithPassword({email,password});
      if (error) throw error;
      const profile = url+'/'+data.user.id;
      await activate(profile,next);
      localStorage.setItem('study-v2-profile',JSON.stringify({url,key,profile}));
      sync();
    },'Sign in');
}

async function sync() {
  if (!client || syncing || !navigator.onLine) return;
  syncing = true;
  const active = account;
  try {
    await navigator.locks.request('workspace:'+active,async()=>{
      const {data,error} = await client.auth.getSession();
      if (error || !data.session || !active.endsWith('/'+data.session.user.id))
        throw Error('Sign in again to the original account.');
      state = await transaction(active);
      const work = structuredClone(state);
      await syncRecords(client,work,async fn=>{
        state = await transaction(active,fn);
        Object.assign(work,state);
      });
    });
    failures = 0;
    retryAt = Date.now()+60000;
    message('');
  } catch (error) {
    retryAt = Date.now()+Math.min(300000,5000*2**failures++);
    message('Sync paused. Local changes kept. '+error.message);
  } finally { syncing=false; render(); }
}

function accountPage() {
  element('p',client?'Signed in · '+(state.lastSync||'Waiting for first sync'):
    'Local trial. Sign in before importing for cloud use. Profiles stay separate.');
  const bar = actions(page);
  button(bar,'Export backup',exportBackup);
  if (!client) button(bar,'Sign in',signIn);
  else {
    button(bar,'Retry sync',sync);
    button(bar,'Sign out',async()=>{
      if (syncing) throw Error('Wait for sync to finish.');
      if (!confirm('Export pending edits first. Lock this profile and return to local trial?')) return;
      const {error}=await client.auth.signOut({scope:'local'});
      if (error) throw error;
      localStorage.removeItem('study-v2-profile');
      await activate('local',null);
    });
  }
  const label = element('label','Preview a v1 task export or v2 backup');
  const file = element('input',null,label);
  file.type='file'; file.accept='.json';
  file.onchange=async()=>{
    try { if (file.files[0]) await restore(JSON.parse(await file.files[0].text())); }
    catch (error) { message(error.message); }
    finally {file.value='';}
  };
  button(page,'Review pre-merge copy',async()=>restore(await recovery(account)));
  for (const row of Object.values(state.rows).filter(r=>r.conflict)) {
    const block = element('article');
    element('h2','Conflict · '+row.kind,block);
    element('pre',JSON.stringify({original:row.base,device:row.deleted?'Deleted':row.data,
      cloud:row.conflict.deleted?'Deleted':row.conflict.data},null,2),block);
    for (const mine of [true,false]) button(block,mine?'Keep device':'Keep cloud',()=>update(draft=>{
      expectRow(draft,row);
      resolve(draft,row.id,mine);
    }));
  }
}

let badWeek=false;
function mentor() {
  const menu=actions(page);
  button(menu,'Add goal',()=>editor('goal'),'primary');
  button(menu,badWeek?'Full week':'Bad week',()=>{badWeek=!badWeek;render();});
  const hints=['Write one concrete input and what should happen.',
    'Trace the example manually. What changes at each step?',
    'Write only the first step in pseudocode. Test it with an empty or boundary case.'];
  for (const row of rows('goal')) {
    const d=row.data;
    const item=element('article');
    element('h2',d.title,item);
    element('p',progress(d)+' / '+d.metric+' independent retries with evidence · by '+d.due,item);
    if (row.conflict) {element('p','Resolve under Account.',item);continue;}
    const steps=d.milestones.split('\n').filter(s=>s.trim());
    const bar=actions(item);
    const assign=(title)=>editor('task',null,{course:'Practice',title,goal:row.id,due:today()});
    if (badWeek) {
      element('p',d.small,item);
      button(bar,'Schedule small action',()=>assign(d.small));
      continue;
    }
    element('p',d.why+'\n'+d.capacity,item);
    for (const step of steps) {
      const tasks=rows('task').filter(r=>r.data.goal===row.id && r.data.milestone===step);
      const section=element('section',null,item);
      element('h2',step,section);
      for (const t of tasks) element('p',(t.data.done?'Done · ':'Open · ')+t.data.title,section);
      button(section,'Plan weekly action',()=>editor('task',null,
        {course:'Practice',goal:row.id,milestone:step,title:step,due:today()}));
    }
    element('p',d.challenge,item);
    element('small',d.retry?'Next independent retry · '+d.retry:'Try once from a blank page. Retry a changed case after two days.',item);
    for (const hint of hints.slice(0,d.hint||0)) element('p',hint,item);
    const saveGoal=next=>update(draft=>{expectRow(draft,row);change(draft,'goal',next,row.id);});
    const controls=actions(item);
    if ((d.hint||0)<hints.length) button(controls,'One hint',()=>saveGoal({...d,hint:(d.hint||0)+1}));
    button(controls,'Log attempt',()=>fields('Skill check',[
      ['work','What did you try?','textarea'],['result','Expected vs actual','textarea'],
      ['proof','Evidence, test output or link','textarea',true],
      ['passed','I passed a changed case independently','checkbox',true]],{},
      input=>saveGoal(recordAttempt(d,input))));
    button(controls,'Edit goal',()=>editor('goal',row));
    for (const entry of [...(d.history||[])].reverse()) {
      element('p',entry.date+' · '+(entry.verified?'Evidence recorded':'Practice')+
        '\n'+entry.work+'\n'+entry.result+'\n'+entry.proof,item);
    }
  }
}

async function copyText(value) {
  await navigator.clipboard.writeText(value);
  message('Copied. Review before sharing.');
}

function helpPage() {
  element('p','Use a redacted excerpt. This page keeps it in memory until you leave. Only text you explicitly copy and paste reaches another tool.');
  const mode=element('select');
  for (const key of Object.keys(promptModes)) mode.add(new Option(key,key));
  const source=element('textarea',null,element('label','Question, project details or document excerpt'));
  const preview=element('textarea',null,element('label','Review the prompt'));
  preview.readOnly=true;
  const prepare=()=>{preview.value=source.value.trim()?promptFor(mode.value,source.value):'';};
  source.oninput=mode.onchange=prepare;
  button(page,'Copy prompt',()=>copyText(promptFor(mode.value,source.value)),'primary');
  const reply=element('textarea',null,element('label','Optional · paste the notice or syllabus JSON response'));
  const drafts=element('section');
  button(page,'Preview drafts',()=>{
    drafts.replaceChildren();
    const items=suggestions(reply.value);
    if (!items.length) element('p','No drafts.',drafts);
    for (const draft of items) {
      const item=element('article',null,drafts);
      element('h2',draft.title,item);
      element('p',[draft.course,draft.due||'CHECK THIS',draft.notes].join('\n'),item);
      const bar=actions(item);
      button(bar,'Review task',()=>editor('task',null,draft,()=>{
        item.remove();
        message('Approved task saved.');
      }));
      button(bar,'Discard',()=>item.remove());
    }
  });
}

function packs() {
  element('p','Keep files in a OneDrive folder and paste its link. Check who can open it before sharing. To move a file to your other device use Smart Connect directly.');
  button(page,'Add exam pack',()=>editor('pack',null,{
    steps:'Check the current brief and deadline\nOpen the final file and check its contents\nCheck file name, type and size\nConfirm link permissions\nVerify submission receipt'
  }),'primary');
  rows('pack').forEach(row=>card(row));
}

function partner() {
  element('p','Review these totals before copying. Paste them into your own conversation if you choose to share.');
  const preview=weeklySummary(state);
  element('pre',preview,element('article'));
  button(page,'Copy weekly summary',()=>copyText(preview),'primary');
}

const screens = {Tasks:()=>taskList(false),Today:()=>taskList(true),Mentor:mentor,'AI help':helpPage,Packs:packs,Partner:partner,Attendance:attendance,
  Marks:()=>list('mark'),Portfolio:()=>list('portfolio'),Account:accountPage};
function render() {
  const all = Object.values(state.rows);
  const conflicts = all.filter(r=>r.conflict).length;
  const status = client ? all.filter(r=>r.op).length+' pending' : 'Local trial';
  $('connection').textContent = status+(conflicts?' · '+conflicts+' conflicts':'')+(navigator.onLine?'':' · offline');
  if (view==='AI help' && page.querySelector('textarea')) return;
  $('nav').replaceChildren();
  for (const name of Object.keys(screens)) button($('nav'),name,()=>{
    view=name; message('');render();
  },view===name?'active':'');
  page.replaceChildren();
  element('h1',view);
  screens[view]();
}

async function start() {
  const saved = JSON.parse(localStorage.getItem('study-v2-profile') || 'null');
  await activate(saved?.profile || 'local',saved ? connection(saved) : null);
  if (!desktop && navigator.serviceWorker) navigator.serviceWorker.register('./sw.js').catch(()=>message('Offline setup failed.'));
  sync();
  window.addEventListener('online',sync);
  window.addEventListener('focus',sync);
  setInterval(async()=>{
    if (document.hidden || dialog.open || syncing) return;
    try {
      const next = await transaction(account);
      if (!same(next,state)) {state=next;render();}
      if (client && Date.now()>=retryAt) sync();
    } catch (error) {message(error.message);}
  },5000);
}
start().catch(error=>message(error.message));

