"""Local task file format and transactional saves. Python 3.10+."""
import json
import os
import re
import tempfile
import time
import uuid
from datetime import date
from pathlib import Path

def empty():
    return {"version": 1, "tasks": []}

def validate(doc):
    if not isinstance(doc, dict) or type(doc.get("version")) is not int or doc["version"] != 1 or not isinstance(doc.get("tasks"), list):
        raise ValueError("Expected a version 1 task export.")
    for t in doc["tasks"]:
        if not isinstance(t, dict) or set(t) != {"id","rev","updated","course","title","due","done","deleted"}:
            raise ValueError("A task has missing or unexpected fields.")
        for key in ("id", "rev"):
            if not isinstance(t[key], str) or not re.fullmatch("[0-9a-f]{32}", t[key]):
                raise ValueError("Invalid task identifier.")
        if type(t["updated"]) is not int or not 0 <= t["updated"] < 2**53-1:
            raise ValueError("Invalid edit time.")
        if any(type(t[k]) is not bool for k in ("done","deleted")):
            raise ValueError("Invalid task status.")
        for k in ("title","course","due"):
            if not isinstance(t[k], str):
                raise ValueError("Invalid task text.")
        if not t["deleted"] and (not t["title"].strip() or not t["course"].strip()):
            raise ValueError("Enter a title and course.")
        if t["due"] and (not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", t["due"]) or date.fromisoformat(t["due"]).isoformat()!=t["due"]):
            raise ValueError("Use a real date in YYYY-MM-DD format.")
    return doc

def merge(left,right):
    rows={}
    for doc in (left,right):
        for t in validate(doc)["tasks"]:
            old=rows.get(t["id"])
            stamp=(t["updated"],t["deleted"],t["rev"])
            if old is None or stamp>(old["updated"],old["deleted"],old["rev"]):
                rows[t["id"]]=t
            elif stamp==(old["updated"],old["deleted"],old["rev"]) and old!=t:
                raise ValueError("Conflicting copies of the same revision. Check the export.")
    return {"version":1,"tasks":[rows[k] for k in sorted(rows)]}

def edited(old=None, **fields):
    old=old or {}
    t={"id":uuid.uuid4().hex,"due":"","done":False,"deleted":False,**old,**fields,
       "updated":max(time.time_ns()//1000000,old.get("updated",0)+1),"rev":uuid.uuid4().hex}
    if t["deleted"]:
        t.update(title="",course="",due="",done=False)
    validate({"version":1,"tasks":[t]})
    return t

def atomic(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    fd,name=tempfile.mkstemp(dir=path.parent,prefix=".writing-")
    try:
        with os.fdopen(fd,"w",encoding="utf-8") as f:
            json.dump(data,f,ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())
        os.replace(name,path)
    finally:
        Path(name).unlink(missing_ok=True)

def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))

def commit(path,current,next_doc,migrated,backup=False):
    validate(next_doc)
    if backup:
        atomic(path.parent/"backups"/(str(time.time_ns())+".json"),current)
    saved={**next_doc,"migrated":migrated}
    atomic(path,saved)
    return saved

def deadline(value,today=None):
    if not value: return "Date unknown"
    days=(date.fromisoformat(value)-(today or date.today())).days
    if days==0: return "Due today"
    unit="day" if abs(days)==1 else "days"
    return f"{abs(days)} {unit} overdue" if days<0 else f"In {days} {unit}"

