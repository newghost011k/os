"""Read the supplied tracker's Work and Courses sheets without Excel."""
import posixpath
import re
from datetime import date,timedelta
from xml.etree import ElementTree as ET
from zipfile import ZipFile
from model import edited

def read_workbook(path):
    with ZipFile(path) as z:
        def xml(name): return ET.fromstring(z.read(name))
        wb=xml("xl/workbook.xml")
        rels={r.get("Id"):r.get("Target") for r in xml("xl/_rels/workbook.xml.rels")}
        strings=[]
        if "xl/sharedStrings.xml" in z.namelist():
            strings=["".join(t.text or "" for t in si.findall(".//{*}t")) for si in xml("xl/sharedStrings.xml")]
        def sheet(name):
            s=next((s for s in wb.findall(".//{*}sheet") if s.get("name")==name),None)
            if s is None: raise ValueError("Missing worksheet: "+name)
            target=rels[next(v for k,v in s.attrib.items() if k.endswith("}id"))]
            part=target.lstrip("/") if target.startswith("/") else posixpath.normpath(posixpath.join("xl",target))
            rows=[]
            for row in xml(part).findall(".//{*}row"):
                values={}
                for c in row.findall("{*}c"):
                    col=re.match("[A-Z]+",c.get("r")).group()
                    val=c.findtext("{*}v",default="") or ""
                    if c.get("t")=="s": val=strings[int(val)]
                    if c.get("t")=="inlineStr": val="".join(t.text or "" for t in c.findall(".//{*}t"))
                    values[col]=val.strip()
                rows.append((row.get("r"),values))
            return rows
        courses=sheet("Courses"); work=sheet("Work")
        def headers(rows,expected):
            if not rows or any(rows[0][1].get(c)!=v for c,v in expected.items()):
                raise ValueError("Unexpected tracker columns. Select the original 01 Tracker.xlsx layout.")
        headers(courses,{"A":"Course","C":"State"})
        headers(work,{"A":"Course","B":"Task / assessment","C":"Due date","D":"Done? (Yes)"})
        dropped={r.get("A","").casefold() for _,r in courses[1:] if r.get("C","").casefold()=="dropped"}
        result=[]
        prop=wb.find("{*}workbookPr")
        modern=prop is not None and prop.get("date1904") in ("1","true")
        for i,r in work[1:]:
            title=r.get("B",""); course=r.get("A",""); due=r.get("C","")
            if r.get("D","").casefold()=="yes" or course.casefold() in dropped: continue
            if not any(r.get(c) for c in "ABCDEFGHIJK"): continue
            if not title or not course: raise ValueError(f"Work row {i}: enter the missing title or course before importing.")
            if due:
                try:
                    if re.fullmatch(r"[0-9]+(?:\.[0-9]+)?",due):
                        serial=int(float(due))
                        base=date(1904,1,1) if modern else date(1899,12,30 if serial>=60 else 31)
                        due=(base+timedelta(days=serial)).isoformat()
                    else: due=date.fromisoformat(due[:10]).isoformat() if len(due)==10 or due[10:11]=="T" else date.fromisoformat(due).isoformat()
                except (ValueError,OverflowError): raise ValueError(f"Work row {i}: check the due date.")
            result.append(edited(title=title,course=course,due=due))
        return {"version":1,"tasks":result}

