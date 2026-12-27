export const empty=()=>({version:1,tasks:[]});
const keys="course,deleted,done,due,id,rev,title,updated";
function validate(doc){
  if(doc?.version!==1 || !Array.isArray(doc.tasks)) throw Error("Choose a version 1 task export.");
  for(const t of doc.tasks){
    if(!t || Object.keys(t).sort().join(",")!==keys ||
       ![t.id,t.rev].every(x=>typeof x==="string" && /^[0-9a-f]{32}$/.test(x)) ||
       !Number.isSafeInteger(t.updated)||t.updated<0||t.updated>=Number.MAX_SAFE_INTEGER ||
       ![t.done,t.deleted].every(x=>typeof x==="boolean") ||
       ![t.title,t.course,t.due].every(x=>typeof x==="string")) throw Error("Invalid task record.");
    if(!t.deleted && (!t.title.trim()||!t.course.trim()))throw Error("Enter a title and course.");
    if(t.due){
      const dt=new Date(t.due+"T00:00:00Z");
      if(!/^\d{4}-\d{2}-\d{2}$/.test(t.due)||t.due.startsWith("0000")||isNaN(dt)||dt.toISOString().slice(0,10)!==t.due)throw Error("Invalid due date.");
    }
  }
  return doc;
}
export function merge(a,b){
  const byId=new Map();
  for(const doc of [a,b])for(const t of validate(doc).tasks){
    const old=byId.get(t.id);
    if(!old){byId.set(t.id,t);continue;}
    const order=t.updated-old.updated || Number(t.deleted)-Number(old.deleted) || (t.rev<old.rev?-1:t.rev>old.rev?1:0);
    if(order>0)byId.set(t.id,t);
    else if(!order && Object.keys(t).some(k=>t[k]!==old[k]))throw Error("Conflicting copies of one revision.");
  }
  return {version:1,tasks:[...byId.keys()].sort().map(id=>byId.get(id))};
}
const uid=()=>crypto.randomUUID().replaceAll("-","");
export function edit(old,fields){
  const t={id:uid(),due:"",done:false,deleted:false,...old,...fields,updated:Math.max(Date.now(),(old?.updated||0)+1),rev:uid()};
  if(t.deleted)Object.assign(t,{title:"",course:"",due:"",done:false});
  validate({version:1,tasks:[t]});return t;
}
export function daysLeft(due,now=new Date()){
  if(!due)return null;
  const today=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  return Math.round((Date.parse(due+"T00:00:00Z")-Date.parse(today+"T00:00:00Z"))/86400000);
}

export function backupKeys(storage, prefix) {
  return Object.keys(storage).filter(key => key.startsWith(prefix)).sort().reverse();
}

// Called inside the existing per-site write lock. Never free space by
// deleting a previous recovery point before a successful state write.
export function saveState(storage, key, prefix, before, after, backup) {
  const previous = backupKeys(storage, prefix);
  let pending;
  try {
    if (backup) {
      // Keep chronological order even for two imports in the same millisecond.
      const latest = previous[0]?.slice(prefix.length, prefix.length + 24);
      const time = Math.max(Date.now(), (Date.parse(latest) || 0) + 1);
      pending = prefix + new Date(time).toISOString() + ":" + crypto.randomUUID();
      storage.setItem(pending, JSON.stringify(before));
    }
    storage.setItem(key, JSON.stringify(after));
  } catch (error) {
    if (pending) storage.removeItem(pending);
    if (error.name === "QuotaExceededError") {
      throw new Error("Phone storage is full. Your tasks and earlier backups are safe. Export a copy, free space and retry.");
    }
    throw error;
  }
  for (const old of previous.slice(backup ? 9 : 10)) storage.removeItem(old);
}
