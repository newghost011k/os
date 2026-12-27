"""Design A: the Windows presentation layer for College tasks v1."""
import ctypes
import time
from datetime import date
import tkinter as tk
from tkinter import font, messagebox
from model import deadline

MINT = "#78e4ca"
WHITE = "#f6f8fa"
SUBTLE = "#c1cad3"
EDGE = "#424b55"
CLEAR = "#010203"
WIDTH = 508
PILL = 48
CARD = 442
PAGE = 5


def media(key):
    # Windows virtual media keys, one down/up pair per click.
    send = ctypes.windll.user32.keybd_event
    send(key, 0, 0, 0)
    send(key, 0, 2, 0)


class Island:
    def setup(self):
        root = self.root
        self.opacity = 94
        self.height = PILL
        self.expanded = False
        self.animation = None
        self.index = 0
        self.choice = None
        self.hits = []
        self.fonts = {}
        self.left = max(0, (root.winfo_screenwidth() - WIDTH) // 2)
        self.top = 6
        root.title("College tasks")
        root.configure(bg=CLEAR)
        root.overrideredirect(True)
        root.attributes("-topmost", True, "-transparentcolor", CLEAR, "-alpha", .94)
        self.canvas = tk.Canvas(root, bg=CLEAR, highlightthickness=0, bd=0)
        self.canvas.pack(fill="both", expand=True)
        self.canvas.bind("<ButtonPress-1>", self.press)
        self.canvas.bind("<B1-Motion>", self.move)
        self.canvas.bind("<ButtonRelease-1>", self.release)
        self.canvas.bind("<MouseWheel>", self.wheel)
        self.canvas.bind("<Motion>", self.hover)
        root.bind("<Escape>", lambda e: self.toggle(False))
        self.position()
        self.tick()

    def position(self):
        self.top = max(0, min(self.top, self.root.winfo_screenheight() - self.height))
        self.root.geometry(f"{WIDTH}x{self.height}+{self.left}+{self.top}")

    def tick(self):
        self.refresh()
        self.root.after(60000, self.tick)

    def refresh(self):
        self.rows = sorted(
            (t for t in self.state["tasks"] if not t["done"] and not t["deleted"]),
            key=lambda t: (t["due"] or "9999-99-99", t["title"])
        )
        if not any(t["id"] == self.choice for t in self.rows):
            self.choice = None
        self.index = min(self.index, max(0, len(self.rows) - PAGE))
        self.draw()

    def typeface(self, size, bold):
        if (size, bold) not in self.fonts:
            self.fonts[size, bold] = font.Font(
                family="Segoe UI", size=-size, weight="bold" if bold else "normal")
        return self.fonts[size, bold]

    def text(self, x, y, value, size=14, color=WHITE, bold=False, limit=None, anchor="w"):
        face = self.typeface(size, bold)
        value = " ".join(value.split())
        if limit and face.measure(value) > limit:
            lo, hi = 0, len(value)
            while lo < hi:
                mid = (lo + hi + 1) // 2
                if face.measure(value[:mid] + "…") <= limit:
                    lo = mid
                else:
                    hi = mid - 1
            value = value[:lo] + "…"
        return self.canvas.create_text(x, y, text=value, font=face, fill=color, anchor=anchor)

    def rounded(self, x, y, w, h, radius, color):
        right, bottom = x + w, y + h
        self.canvas.create_polygon(
            x+radius,y, right-radius,y, right,y, right,y+radius,
            right,bottom-radius, right,bottom, right-radius,bottom,
            x+radius,bottom, x,bottom, x,bottom-radius, x,y+radius, x,y,
            smooth=True, splinesteps=16, fill=color)

    def target(self, x, y, w, h, action):
        self.hits.append((x, y, x+w, y+h, action))

    def music(self, x, y):
        c = self.canvas
        for side, key in ((-1, 0xB1), (1, 0xB0)):
            u = x + side * 39
            c.create_polygon(u+4*side,y,u-4*side,y-6,u-4*side,y+6,fill=WHITE)
            c.create_line(u+6*side,y-6,u+6*side,y+6,fill=WHITE,width=2)
            self.target(u-17,y-17,34,34,lambda code=key: media(code))
        c.create_oval(x-15,y-15,x+15,y+15,fill=MINT,outline="")
        c.create_polygon(x-6,y-5,x-6,y+5,x+1,y,fill="#142126")
        for offset in (2,5):
            c.create_line(x+offset,y-5,x+offset,y+5,fill="#142126",width=2)
        self.target(x-18,y-18,36,36,lambda: media(0xB3))

    def draw(self):
        c = self.canvas
        c.delete("all")
        self.hits.clear()
        self.rounded(0,0,WIDTH,self.height,24,"#63707a")
        self.rounded(1,1,WIDTH-2,self.height-2,23,"#141a22")
        if not self.expanded:
            c.create_oval(17,20,25,28,fill=MINT,outline="")
            if self.rows:
                t = self.rows[0]
                self.text(33,24,t["course"],13,MINT,True,59)
                self.text(100,24,t["title"],14,WHITE,True,120)
                self.text(358,24,deadline(t["due"]),13,MINT,limit=128,anchor="e")
            else:
                self.text(34,24,"No open tasks",14,WHITE,True)
            c.create_line(368,12,368,36,fill=EDGE)
            self.music(430,24)
            c.create_line(482,22,487,27,492,22,fill=WHITE,width=2)
            return
        self.text(22,28,"Tasks",21,WHITE,True)
        self.text(95,29,f"{len(self.rows)} open",13,SUBTLE)
        self.text(366,28,"Hide",13,SUBTLE)
        self.target(355,10,55,36,self.hide)
        c.create_line(422,31,428,25,434,31,fill=WHITE,width=2)
        self.target(411,10,36,36,lambda: self.toggle(False))
        self.text(473,27,"×",23,anchor="center")
        self.target(453,8,40,40,self.root.destroy)
        if not self.rows:
            self.text(254,151,"No open tasks",17,SUBTLE,anchor="center")
        today = date.today().isoformat()
        visible = self.rows[self.index:self.index+PAGE]
        if visible:
            late = sum(bool(t["due"] and t["due"] < today) for t in self.rows)
            summary = f"{late} overdue   /   {len(self.rows)-late} upcoming or undated"
            self.text(23,51,summary,12,MINT if late else SUBTLE)
        for i,t in enumerate(visible):
            y = 84 + 44*i
            active = self.choice == t["id"]
            overdue = bool(t["due"] and t["due"] < today)
            if active:
                self.rounded(13,y-20,482,40,11,"#253e40")
            c.create_rectangle(25,y-7,39,y+7,outline=MINT if active else SUBTLE)
            self.text(53,y,t["course"],13,MINT,True,66)
            self.text(126,y,t["title"],14,WHITE,True,195)
            self.text(482,y,deadline(t["due"]),13,MINT if overdue else SUBTLE,anchor="e")
            self.target(14,y-19,34,38,lambda row=t:self.complete(row))
            self.target(49,y-20,445,40,lambda row=t:self.select(row))
        if len(self.rows)>PAGE:
            self.text(22,295,f"{self.index+1}–{self.index+PAGE} of {len(self.rows)}",12,SUBTLE)
            self.text(374,295,"Earlier",12,SUBTLE)
            self.text(449,295,"Later",12,SUBTLE)
            self.target(361,282,68,26,lambda:self.scroll(-PAGE))
            self.target(435,282,60,26,lambda:self.scroll(PAGE))
        actions = [(21,99,"+ Add task",self.edit),(129,62,"Edit",lambda:self.edit(True)),
                   (196,77,"Delete",lambda:self.change(True)),(314,80,"Import",self.load),
                   (402,83,"Export",self.export)]
        for x,w,label,fn in actions:
            if fn == self.edit:
                self.rounded(x,318,w,34,10,MINT)
            self.text(x+w//2,335,label,14,"#132124" if fn == self.edit else WHITE,True,anchor="center")
            self.target(x,316,w,38,fn)
        self.text(23,370,"Import workbook",12,MINT)
        self.target(16,356,124,28,self.migrate)
        if self.last_completion:
            self.text(164,370,"Done: " + self.last_completion["title"],12,SUBTLE,limit=241)
            self.rounded(420,357,66,26,9,"#253e40")
            self.text(453,370,"Undo",13,MINT,True,anchor="center")
            self.target(420,357,66,26,self.undo_completion)
        else:
            self.text(485,370,"Select to edit  ·  Tick to complete",12,SUBTLE,anchor="e")
        c.create_line(22,386,486,386,fill=EDGE)
        self.music(87,412)
        self.text(203,412,"Opacity",13,SUBTLE)
        thumb = 273 + (self.opacity-85)*11
        c.create_line(273,412,438,412,fill=EDGE,width=4)
        c.create_line(273,412,thumb,412,fill=MINT,width=4)
        c.create_oval(thumb-6,406,thumb+6,418,fill=MINT,outline="")
        self.text(489,412,f"{self.opacity}%",13,WHITE,True,anchor="e")
        self.target(264,395,182,34,"slider")

    def select(self, row):
        self.choice = row["id"]
        self.draw()

    def complete(self, row):
        self.select(row)
        self.change(False)

    def selected(self):
        for task in self.rows:
            if task["id"] == self.choice:
                return task
        messagebox.showinfo("Select a task","Click a task row first.",parent=self.root)
        return None

    def scroll(self, delta):
        self.index = max(0,min(self.index+delta,len(self.rows)-PAGE))
        self.choice = None
        self.draw()

    def wheel(self, event):
        if self.expanded:
            self.scroll(-1 if event.delta > 0 else 1)

    def hit(self, event):
        for x,y,right,bottom,fn in self.hits:
            if x <= event.x < right and y <= event.y < bottom:
                return fn
        return None

    def hover(self, event):
        self.canvas.configure(cursor="hand2" if self.hit(event) else "")

    def slide(self, x):
        self.opacity = min(100,max(85,85+round((x-273)/11)))
        self.root.attributes("-alpha",self.opacity/100)
        self.draw()

    def press(self, event):
        self.start = event.x_root,event.y_root,self.left,self.top
        self.drag = False
        self.action = self.hit(event)
        if self.action == "slider":
            self.slide(event.x)

    def move(self, event):
        if self.action == "slider":
            self.slide(event.x)
        elif not self.action:
            x,y,left,top = self.start
            dx,dy = event.x_root-x,event.y_root-y
            if abs(dx)+abs(dy)>4:
                self.drag = True
                self.left = max(0,min(left+dx,self.root.winfo_screenwidth()-WIDTH))
                self.top = top+dy
                self.position()

    def release(self, event):
        if self.drag or self.animation is not None:
            return
        if callable(self.action) and self.action == self.hit(event):
            self.action()
        elif not self.action and (not self.expanded or event.y<50):
            self.toggle(not self.expanded)

    def toggle(self, expand):
        if self.animation is not None or self.expanded == expand:
            return
        begin = time.monotonic()
        initial = self.height
        end = CARD if expand else PILL
        self.expanded = expand
        def frame():
            progress = min(1,(time.monotonic()-begin)/.15)
            self.height = round(end+(initial-end)*(1-progress)**3)
            self.position()
            self.draw()
            self.animation = self.root.after(15,frame) if progress<1 else None
        frame()
