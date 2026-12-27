import {empty,merge,edit,daysLeft,backupKeys,saveState} from "./model.js";
const el=id=>document.getElementById(id);
const scope="college-tasks:"+new URL(".",location.href).pathname;
const key=scope+":state",prefix=scope+":backup:";
const parse=s=>merge(empty(),JSON.parse(s));
function read(){const raw=localStorage.getItem(key);return raw===null?empty():parse(raw);}
function report(err){el("status").textContent="Action failed. "+err.message+" Previous tasks were kept.";}
async function write(change,backup=false){
  if(!navigator.locks)throw Error("Open the HTTPS app in a current browser.");
  await navigator.locks.request(key,()=>{
    const before=read(),after=change(before);
    saveState(localStorage,key,prefix,before,after,backup);
  });render();
}
function button(text,action){const b=document.createElement("button");b.textContent=text;b.onclick=async()=>{try{await action();}catch(e){report(e);}};return b;}
let editing=null;
function editor(t=null){editing=t;el("form-title").textContent=t?"Edit task":"Add task";for(const k of ["course","title","due"])el(k).value=t?.[k]||"";el("form-error").textContent="";el("editor").showModal();}
function modify(t,fields){
  return write(doc=>{
    const current=t && doc.tasks.find(x=>x.id===t.id);
    if(t && current?.rev!==t.rev)throw Error("This task changed. Reopen it and try again.");
    return merge(doc,{version:1,tasks:[edit(current,fields)]});
  });
}
function render(){
  const doc=read(),container=el("tasks");container.replaceChildren();
  const rows=doc.tasks.filter(t=>!t.deleted&&!t.done).sort((a,b)=>(a.due||"9999Z").localeCompare(b.due||"9999Z")||a.title.localeCompare(b.title));
  if(!rows.length)container.textContent="No open tasks";
  for(const [label,test] of [["Overdue",n=>n!==null&&n<0],["Upcoming",n=>n!==null&&n>=0],["Date unknown",n=>n===null]]){
    const subset=rows.filter(t=>test(daysLeft(t.due)));if(!subset.length)continue;
    const h=document.createElement("h2");h.textContent=label;container.append(h);
    for(const t of subset){
      const a=document.createElement("article"),title=document.createElement("strong"),meta=document.createElement("small"),actions=document.createElement("div");
      title.textContent=t.title;meta.textContent=t.course+(t.due?" · "+t.due:"");actions.className="actions";
      actions.append(button("Done",()=>modify(t,{done:true})),button("Edit",()=>editor(t)),button("Delete",()=>{if(confirm("Delete this task on the next sync too?"))return modify(t,{deleted:true});}));
      a.append(meta,title,actions);container.append(a);
    }
  }
  const list=el("backups");list.replaceChildren();
  const ids=backupKeys(localStorage,prefix);
  for(const id of ids)list.add(new Option(id.slice(prefix.length,prefix.length+24),id));
  el("restore").disabled=!ids.length;
}
el("add").onclick=()=>editor();el("cancel").onclick=()=>el("editor").close();
el("form").onsubmit=async e=>{e.preventDefault();try{await modify(editing,{title:el("title").value.trim(),course:el("course").value.trim(),due:el("due").value});el("editor").close();}catch(err){el("form-error").textContent=err.message+" Previous tasks were kept.";}};
el("export").onclick=()=>{try{const u=URL.createObjectURL(new Blob([JSON.stringify(read())],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="college-tasks.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);}catch(e){report(e);}};
el("import").onclick=()=>el("file").click();
el("file").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const incoming=parse((await f.text()).replace(/^\uFEFF/,""));await write(before=>merge(before,incoming),true);el("status").textContent="Import complete. Previous tasks backed up.";}catch(err){report(err);}finally{e.target.value="";}};
el("restore").onclick=async()=>{try{const id=el("backups").value;if(id&&confirm("Replace local tasks with this backup? The current state will also be backed up."))await write(()=>parse(localStorage.getItem(id)),true);}catch(err){report(err);}};
function refresh(){try{render();}catch(err){report(err);}}
window.addEventListener("storage",refresh);window.addEventListener("focus",refresh);refresh();setInterval(refresh,60000);
async function setupOffline() {
  const workers = navigator.serviceWorker;
  const status = el("offline");
  if (!workers) {
    status.textContent = "Offline setup requires HTTPS and a supported browser.";
    return;
  }
  // Switch on the next navigation. Never interrupt a draft or a file import.
  let controlled = Boolean(workers.controller);
  let updated = false;
  workers.addEventListener("controllerchange", () => {
    if (controlled) {
      updated = true;
      status.textContent = "Update ready. Finish editing, then reopen the app.";
    }
    controlled = true;
  });
  try {
    const registration = await workers.register("./sw.js", {updateViaCache: "none"});
    function checkForUpdate() {
      if (document.visibilityState === "visible" && navigator.onLine) {
        registration.update().catch(() => {}); // Keep the last complete offline release.
      }
    }
    window.addEventListener("online", checkForUpdate);
    document.addEventListener("visibilitychange", checkForUpdate);
    await workers.ready;
    if (!updated) status.textContent = "Ready for offline use";
  } catch {
    status.textContent = "Offline setup failed. Reopen online to retry.";
  }
}
setupOffline();
