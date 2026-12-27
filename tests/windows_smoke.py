import os,sys,tempfile,runpy,time
from pathlib import Path
from types import SimpleNamespace
import tkinter as tk
from tkinter import ttk
sys.path.insert(0,str(Path('windows').resolve()))
Bar=runpy.run_path('windows/bar.pyw')['Bar']
with tempfile.TemporaryDirectory() as tmp:
    base=Path(tmp)
    Bar.__init__.__globals__.update(HOME=base,STORE=base/'state.json')
    root=tk.Tk()
    root.withdraw()
    errors=[]
    root.report_callback_exception=lambda *args: errors.append(str(args[1]))
    app=Bar(root)
    app.error=lambda e:errors.append(str(e))
    root.deiconify()
    def pump(seconds=.08):
        until=time.monotonic()+seconds
        while time.monotonic()<until:
            root.update()
            time.sleep(.008)
    def click(x,y):
        for action in ('<ButtonPress-1>','<ButtonRelease-1>'):
            app.canvas.event_generate(action,x=x,y=y)
        pump()
    def form(label):
        box=next(w for w in root.winfo_children() if isinstance(w,tk.Toplevel))
        pump()
        assert box.winfo_viewable()
        fields=[w for w in box.winfo_children() if isinstance(w,ttk.Entry)]
        assert len(fields)==3
        for entry,value in zip(fields,[label,'FAKE','2030-01-01']):
            entry.delete(0,'end')
            entry.insert(0,value)
        next(w for w in box.winfo_children() if isinstance(w,ttk.Button) and w.cget('text')=='Save').invoke()
        pump()
        assert not box.winfo_exists()
    try:
        pump()
        assert root.winfo_viewable() and root.attributes('-topmost')
        click(110,25)
        pump(.22)
        click(54,330)
        form('Fake task')
        assert app.rows[0]['title']=='Fake task'
        click(80,84)
        click(150,335)
        form('Edited')
        assert app.rows[0]['title']=='Edited'
        click(32,84)
        assert not app.rows
        click(450,369)
        assert app.rows[0]['title']=='Edited'
        app.slide(273)
        assert abs(root.attributes('-alpha')-.85)<.01
        app.slide(438)
        assert root.attributes('-alpha')==1
        app.hide()
        pump(.25)
        root.deiconify()
        pump(.25)
        assert root.winfo_viewable() and root.overrideredirect()
        assert not errors,errors
        print('PASS mapped Windows Tk bar, expansion, add, edit, completion, undo, opacity and minimize/restore')
    finally:
        root.destroy()
        app.lock.close()
