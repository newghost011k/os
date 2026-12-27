import msvcrt
import os
from pathlib import Path
import tkinter as tk
from tkinter import ttk, filedialog, messagebox
from model import atomic, commit, deadline, edited, empty, merge, read, validate
from migration import read_workbook

HOME=Path(os.environ["LOCALAPPDATA"])/"CollegeTaskBar"
STORE=HOME/"state.json"

from island import Island

class Bar(Island):
    def __init__(self,root):
        self.root=root
        HOME.mkdir(parents=True,exist_ok=True)
        self.lock=(HOME/"running.lock").open("a+b")
        try: msvcrt.locking(self.lock.fileno(),msvcrt.LK_NBLCK,1)
        except OSError: raise RuntimeError("The bar is already running. Check your taskbar.")
        self.state=read(STORE) if STORE.exists() else {**empty(),"migrated":False}
        self.last_completion = None
        validate(self.state)
        if type(self.state.get("migrated")) is not bool: raise ValueError("Invalid migration flag in saved data.")
        self.setup()
    def hide(self):
        self.root.overrideredirect(False);self.root.iconify()
        def restored(event):
            if event.widget==self.root and self.root.state()=="normal":
                self.root.unbind("<Map>",binding);self.root.after_idle(lambda:self.root.overrideredirect(True))
        binding=self.root.bind("<Map>",restored,add="+")
    def save(self,incoming,backup=False,migrate=False,completion=None):
        result=merge(self.state,incoming)
        self.state=commit(STORE,self.state,result,self.state["migrated"] or migrate,backup)
        if completion is not None:
            self.last_completion = completion
        elif self.last_completion not in self.state["tasks"]:
            self.last_completion = None
        self.refresh()
    def error(self,err):
        messagebox.showerror("Action failed",str(err)+"\nYour previous tasks are unchanged.",parent=self.root)
    def edit(self,existing=False):
        t=self.selected() if existing else {}
        if t is None:return
        box=tk.Toplevel(self.root);box.title("Edit task" if existing else "Add task");box.transient(self.root);box.attributes("-topmost",True)
        entries={}
        for k,label in [("title","Task"),("course","Course"),("due","Due YYYY-MM-DD (optional)")]:
            ttk.Label(box,text=label).pack(anchor="w",padx=12);ent=ttk.Entry(box,width=42);ent.pack(padx=12,pady=4);ent.insert(0,t.get(k,""));entries[k]=ent
        def apply():
            try:self.save({"version":1,"tasks":[edited(t,**{k:e.get().strip() for k,e in entries.items()})]})
            except Exception as err:self.error(err);return
            box.destroy()
        ttk.Button(box,text="Save",command=apply).pack(pady=8);box.grab_set();entries["title"].focus_set()
    def change(self,delete):
        t=self.selected()
        if not t:return
        if delete and not messagebox.askyesno("Delete task","Delete this task on the next sync too?",parent=self.root):return
        try:
            updated = edited(t, deleted=True) if delete else edited(t, done=True)
            self.save({"version": 1, "tasks": [updated]},
                      completion=None if delete else updated)
        except Exception as err:
            self.error(err)

    def undo_completion(self):
        completed = self.last_completion
        if not completed or completed not in self.state["tasks"]:
            return
        try:
            reopened = edited(completed, done=False)
            self.save({"version": 1, "tasks": [reopened]})
        except Exception as err:
            self.error(err)

    def export(self):
        dest=filedialog.asksaveasfilename(parent=self.root,initialfile="college-tasks.json",defaultextension=".json")
        if dest:
            try:
                if Path(dest).resolve().is_relative_to(HOME.resolve()):raise ValueError("Export outside the private app folder.")
                atomic(Path(dest),{"version":1,"tasks":self.state["tasks"]})
            except Exception as err:self.error(err)
    def load(self):
        src=filedialog.askopenfilename(parent=self.root,filetypes=[("Task export","*.json")])
        if src:
            try:self.save(read(Path(src)),backup=True)
            except Exception as err:self.error(err);return
            messagebox.showinfo("Import complete","Tasks merged. The previous state is in the backups folder.",parent=self.root)
    def migrate(self):
        if self.state["migrated"]:messagebox.showinfo("Workbook","Workbook import already completed.",parent=self.root);return
        src=filedialog.askopenfilename(parent=self.root,filetypes=[("Tracker workbook","*.xlsx")])
        if not src:return
        try:
            doc=read_workbook(src)
            if not doc["tasks"]:messagebox.showinfo("Workbook","No unfinished tasks found. You can try another copy.",parent=self.root);return
            if not messagebox.askyesno("One-time import",f'Import {len(doc["tasks"])} unfinished tasks? Choose your latest workbook.',parent=self.root):return
            self.save(doc,backup=True,migrate=True)
        except Exception as err:self.error(err)

if __name__=="__main__":
    root=tk.Tk();root.withdraw()
    try:
        app=Bar(root);root.deiconify();root.mainloop()
    except Exception as err:
        messagebox.showerror("Cannot open task bar",f"{err}\nStored files were left in place. See SETUP.txt.",parent=root)

