"""V2 Windows entry point. Local SQLite plus a loopback-only workspace UI."""
import json
import mimetypes
import os
import runpy
import sqlite3
import sys
import threading
import tkinter as tk
import uuid
import webbrowser
from datetime import date, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tkinter import messagebox
from tkinter import ttk

HERE = Path(__file__).resolve().parent
WINDOWS = HERE.parent / 'windows'
sys.path.insert(0, str(WINDOWS))
Bar = runpy.run_path(str(WINDOWS / 'bar.pyw'))['Bar']
ROOT = Path(os.environ['LOCALAPPDATA']) / 'StudySpaceV2'
ADDRESS = ('127.0.0.1', 48761)
ORIGIN = 'http://127.0.0.1:48761'


def submission_check(path, suffix='', max_mb=''):
    file = Path(path)
    if not file.is_file():
        raise ValueError('Drop one regular file.')
    size = file.stat().st_size
    checks = []
    if not size:
        checks.append('Empty file')
    if suffix.strip() and file.suffix.lower() != '.'+suffix.strip().lstrip('.').lower():
        checks.append('File extension differs from the requirement')
    if max_mb.strip():
        limit = float(max_mb)
        if not 0 < limit < float('inf'):
            raise ValueError('Enter a positive size limit.')
        if size > limit * 1000000:
            checks.append('File exceeds the size limit')
    return file.name, size, checks


def enable_drop(root, widget, file_type):
    def dropped(event):
        paths = root.tk.splitlist(event.data)
        if len(paths) != 1:
            messagebox.showinfo('Submission check','Drop one file at a time.',parent=root)
            return
        path = paths[0]
        try:
            name,size,_ = submission_check(path)
        except (OSError,ValueError) as err:
            messagebox.showerror('Submission check',str(err),parent=root)
            return
        box=tk.Toplevel(root)
        box.title('Local submission check')
        box.attributes('-topmost',True)
        ttk.Label(box,text=f'{name} · {size:,} bytes',wraplength=360).pack(padx=15,pady=8)
        entries=[]
        for label in ['Required extension (optional)','Maximum MB (optional)']:
            ttk.Label(box,text=label).pack()
            field=ttk.Entry(box,width=35)
            field.pack(padx=15,pady=4)
            entries.append(field)
        result=ttk.Label(box,text='Check the contents yourself before submission.',wraplength=350)
        def check():
            try:
                _,_,issues=submission_check(path,*(e.get() for e in entries))
                result.configure(text='\n'.join(issues) or 'Entered checks passed. Verify the contents and submission receipt.')
            except (OSError,ValueError) as err:
                result.configure(text=str(err))
        ttk.Button(box,text='Check file',command=check).pack(pady=6)
        result.pack(padx=12,pady=8)
        ttk.Label(box,text='Share with OneDrive or Smart Connect outside this app.').pack(padx=12,pady=8)
    widget.drop_target_register(file_type)
    widget.dnd_bind('<<Drop>>',dropped)
    return dropped


def database():
    ROOT.mkdir(exist_ok=True, parents=True)
    db = sqlite3.connect(ROOT / 'workspace.sqlite3')
    db.execute('CREATE TABLE IF NOT EXISTS workspaces (account TEXT PRIMARY KEY, version INTEGER, body TEXT, backup TEXT)')
    return db


def read(db, account):
    row = db.execute('SELECT version,body FROM workspaces WHERE account=?', (account,)).fetchone()
    if row:
        return row[0], json.loads(row[1])
    return 0, dict(version=2, account=account, rows={}, lastSync=None)


def save(db, version, state, backup=False):
    account = state['account']
    with db:
        db.execute('BEGIN IMMEDIATE')
        current, previous = read(db, account)
        if version != current:
            raise ValueError('Workspace changed. Reopen and retry.')
        if not current:
            db.execute('INSERT INTO workspaces VALUES (?,0,?,NULL)', (account,json.dumps(previous)))
        db.execute('UPDATE workspaces SET backup=CASE WHEN ? THEN body ELSE backup END, body=?,version=version+1 WHERE account=?',
                   (backup,json.dumps(state),account))


class Workspace(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, body, mime='application/json'):
        self.send_response(200)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('X-Content-Type-Options','nosniff')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.headers.get('Host') != ORIGIN[7:]:
            return self.send_error(403)
        name = self.path.split('?')[0][1:] or 'index.html'
        if name not in {p.name for p in (HERE/'web').iterdir() if p.is_file()}:
            return self.send_error(404)
        mime = 'text/javascript' if name.endswith('.js') else mimetypes.guess_type(name)[0]
        self.reply((HERE/'web'/name).read_bytes(),mime or 'application/octet-stream')

    def do_POST(self):
        if (self.path != '/desktop' or self.headers.get('Host') != ORIGIN[7:] or
                self.headers.get('Origin') != ORIGIN or self.headers.get('Content-Type') != 'application/json'):
            return self.send_error(403)
        db = database()
        try:
            size = int(self.headers['Content-Length'])
            if not 0 < size < 16000000:
                return self.send_error(413)
            request = json.loads(self.rfile.read(size))
            account = request['account']
            action = request['action']
            result = None
            if action == 'activate':
                self.server.account = account
            elif account != self.server.account:
                return self.send_error(403)
            elif action == 'read':
                version,state = read(db,account)
                result = dict(version=version,state=state)
            elif action == 'save':
                if request['state']['account'] != account:
                    return self.send_error(403)
                save(db,request['version'],request['state'],request['backup'])
            elif action == 'backup':
                row = db.execute('SELECT backup FROM workspaces WHERE account=?',(account,)).fetchone()
                result = json.loads(row[0]) if row and row[0] else None
            else:
                return self.send_error(400)
            self.reply(json.dumps(result).encode())
        except (ValueError, KeyError, TypeError, sqlite3.Error):
            self.send_error(409)
        finally:
            db.close()


class StudyBar(Bar):
    def __init__(self, root, server):
        self.root = root
        self.server = server
        self.db = database()
        self.last_completion = None
        self.load_rows()
        self.setup()
        self.root.title('Study space v2')
        self.root.after(1500, self.poll)

    def load_rows(self):
        self.account = self.server.account
        self.version, self.document = read(self.db, self.account)
        self.state = {'version':1, 'tasks':[]}
        for row in self.document['rows'].values():
            if row['kind']=='task' and not row['deleted']:
                fields = {k:row['data'][k] for k in ('title','course','due','done')}
                self.state['tasks'].append(dict(fields,id=row['id'].replace('-',''),
                                                updated=0,rev='0'*32,deleted=False))

    def poll(self):
        if not self.root.grab_current():
            current = self.server.account
            if self.account != current or read(self.db,current)[0] != self.version:
                self.load_rows()
                self.last_completion = None
                self.refresh()
        self.root.after(1500,self.poll)

    def save(self, incoming, backup=False, migrate=False, completion=None):
        if self.account != self.server.account:
            raise ValueError('Account changed. Reopen the task.')
        task, = incoming['tasks']
        key = str(uuid.UUID(task['id']))
        row = self.document['rows'].get(key,{})
        if row.get('conflict'):
            raise ValueError('Resolve the conflict in Workspace.')
        data = {**row.get('data',{}), **{k:task[k] for k in ('title','course','done','due')}}
        if data.get('repeat') and not data['due'] and not task['deleted']:
            raise ValueError('A repeating task needs a due date.')
        if completion:
            data['completed'] = date.today().isoformat()
        elif not data['done']:
            data.pop('completed',None)
        updated = dict(id=key, kind='task', rev=row.get('rev',0), op=str(uuid.uuid4()),
                       base=row.get('base') if row.get('op') else row.get('data'),
                       data={} if task['deleted'] else data, deleted=task['deleted'])
        draft = {**self.document,'rows':{**self.document['rows'],key:updated}}
        next_id = None
        if completion and data.get('repeat'):
            period = timedelta(days=data['repeat'])
            following = dict(data,checks=[],done=False,completed='')
            for field in ('reminder','due'):
                if following.get(field):
                    following[field] = (date.fromisoformat(following[field])+period).isoformat()
            next_id = str(uuid.uuid4())
            draft['rows'][next_id] = dict(id=next_id,kind='task',data=following,deleted=False,
                                         rev=0,op=str(uuid.uuid4()),base=None)
            data['repeat'] = None
        elif self.last_completion and self.last_completion['id']==task['id'] and not data['done']:
            generated = getattr(self,'generated',None)
            if generated and generated in draft['rows']:
                data['repeat'] = draft['rows'].pop(generated)['data']['repeat']
        save(self.db,self.version,draft)
        self.generated = next_id
        self.load_rows()
        self.last_completion = next((t for t in self.state['tasks'] if completion and t['id']==completion['id']),None)
        self.refresh()

    def draw(self):
        super().draw()
        if self.expanded:
            self.rounded(194,12,137,32,10,'#253e40')
            self.text(262,28,'Workspace v2',14,'#78e4ca',True,anchor='center')
            self.target(194,12,137,32,self.workspace)
            self.rounded(15,357,138,26,6,'#141a22')
            self.text(23,370,'Workspace files',12,'#78e4ca')

    def workspace(self):
        webbrowser.open(ORIGIN+'/')

    # V2 imports and full exports always go through the account-aware workspace.
    load = export = migrate = workspace


if __name__ == '__main__':
    try:
        from tkinterdnd2 import TkinterDnD, DND_FILES
        root = TkinterDnD.Tk()
    except ImportError:
        DND_FILES = None
        root = tk.Tk()
    root.withdraw()
    try:
        server = ThreadingHTTPServer(ADDRESS,Workspace)
        server.account = 'local'
        threading.Thread(target=server.serve_forever,daemon=True).start()
        bar = StudyBar(root,server)
        if DND_FILES:
            enable_drop(root,bar.canvas,DND_FILES)
        root.deiconify()
        bar.workspace()
        root.mainloop()
        server.shutdown()
        server.server_close()
    except Exception as error:
        messagebox.showerror('Study space v2',str(error))

