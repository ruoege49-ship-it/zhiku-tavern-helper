"""Private feedback inbox. Public HTTP is write-only; read with the local admin CLI."""
import argparse
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import sqlite3
from contextlib import closing

ROOT = Path(__file__).resolve().parent
PREFIX = '/zhiku/forms/'
TITLES = {'feedback': '问题反馈', 'survey': '调查问卷'}
AREAS = ['单张生图','聊天插图','漫画','画师库','角色与衣柜','模型连接','设置与界面','其他']
FEATURES = ['单张生图','聊天插图','漫画','画师库','角色','其他']
DEVICES = ['手机','电脑','都用']
PRIORITIES = ['生成稳定性','生成速度','提示词与画面效果','角色一致性','操作与布局','教程与报错提示','其他']
ICONS = {'feedback':'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM7 9h10M7 13h6',
         'survey':'M9 4H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3M9 2h6v4H9zM8 12l3 3 5-5'}
def select(label, name, items):
    options=''.join(f'<option>{item}</option>' for item in items)
    return f'<label>{label}<select name="{name}" required><option value="">请选择</option>{options}</select></label>'

def choices(label, name, items, multi=False):
    kind='checkbox' if multi else 'radio'
    required='' if multi else 'required'
    items_html=''.join(f'<label><input type="{kind}" name="{name}" {required} value="{item}"><span>{item}</span></label>' for item in items)
    return f'<fieldset><legend>{label}</legend><div class="choices {name}">{items_html}</div></fieldset>'

def page(kind):
    survey=kind=='survey'
    if survey:
        intro='约半分钟，仅管理员可见。'
        fields=(choices('你主要在哪用智库？','device',DEVICES)
                +choices('你常用哪些功能？<small>可多选</small>','features',FEATURES,True)
                +select('最希望先改进什么？','priority',PRIORITIES)
                +'<label>还有建议吗？<small>选填</small><textarea maxlength="600" name="note" placeholder="请勿填写密钥或聊天原文"></textarea></label>')
    else:
        intro='仅管理员可见。请勿填写密钥、账号或聊天原文。'
        fields=(select('哪里出了问题？','area',AREAS)
                +'<label>发生了什么？<textarea rows="5" name="description" required maxlength="1600" placeholder="想做什么，实际看到了什么？"></textarea></label>'
                +'<label>复现步骤<small>选填</small><textarea name="steps" maxlength="1000" placeholder="可以补充操作顺序、智库版本和设备类型"></textarea></label>')
    return f'''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{TITLES[kind]} · 智库</title><link rel="stylesheet" href="style.css"><script defer src="form.js"></script>
<body><main><header><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="{ICONS[kind]}"/></svg>智库 · 酒馆版</header>
<section id="intro"><h1>{TITLES[kind]}</h1><p>{intro}</p></section>
<form method="post" action="submit/{kind}" data-kind="{kind}" autocomplete="off">
{fields}<p role="alert"></p><noscript>请开启 JavaScript 后提交。</noscript>
<button type="submit">提交{TITLES[kind][2:]}</button></form>
<section hidden tabindex="-1" id="done"><h1>已收到{TITLES[kind][2:]}</h1><p>谢谢你。可以关闭本页，返回智库了。</p></section></main></body></html>'''.encode()

def validate(kind, obj):
    if not isinstance(obj,dict) or set(obj)!={'id','answers'}:return False
    if not isinstance(obj['id'],str) or not re.fullmatch('[a-f0-9]{32}',obj['id']):return False
    a=obj['answers']
    if not isinstance(a,dict):return False
    def text(name,limit):
        return isinstance(a[name],str) and len(a[name])<=limit and '\0' not in a[name]
    if kind=='feedback':
        return (set(a)=={'area','description','steps'} and a['area'] in AREAS and text('description',1600)
                and bool(a['description'].strip()) and text('steps',1000))
    return (set(a)=={'device','features','priority','note'} and a['device'] in DEVICES and a['priority'] in PRIORITIES
            and text('note',600) and isinstance(a['features'],list) and 1<=len(a['features'])<=len(FEATURES)
            and all(v in FEATURES for v in a['features']) and len(set(a['features']))==len(a['features']))

def initialize(path):
    path.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY, kind TEXT, created TEXT, answers TEXT)')

class Inbox(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass
    def setup(self):
        super().setup()
        self.connection.settimeout(10)
    def reply(self,status,body=b'{}',mime='application/json'):
        self.send_response(status)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Robots-Tag','noindex, nofollow')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(body)
    def do_GET(self):
        for kind in TITLES:
            if self.path==PREFIX+kind:
                return self.reply(200,page(kind),'text/html')
        for filename,mime in [('style.css','text/css'),('form.js','text/javascript')]:
            if self.path==PREFIX+filename:
                return self.reply(200,(ROOT/filename).read_bytes(),mime)
        self.reply(404)
    def do_POST(self):
        kind=self.path.split('/')[-1]
        if kind not in TITLES or self.path!=PREFIX+'submit/'+kind:
            return self.reply(404)
        if self.headers.get('Origin')!=self.server.origin:
            return self.reply(403)
        if self.headers.get_content_type()!='application/json':
            return self.reply(415)
        try:
            size=int(self.headers.get('Content-Length','-1'))
            if not 0<size<=16384:return self.reply(413)
            obj=json.loads(self.rfile.read(size).decode('utf-8'))
            if not validate(kind,obj):return self.reply(400)
            payload=json.dumps(obj['answers'],ensure_ascii=False,sort_keys=True)
            payload.encode('utf-8')
        except (ValueError, RecursionError):
            return self.reply(400)
        now=datetime.now(timezone.utc).isoformat(timespec='seconds')
        try:
            with closing(sqlite3.connect(self.server.db)) as db, db:
                db.execute('BEGIN IMMEDIATE')
                if db.execute('SELECT COUNT(*) FROM inbox WHERE created>=?',(now[:10],)).fetchone()[0]>=2000:
                    return self.reply(429)
                db.execute('INSERT OR IGNORE INTO inbox VALUES(?,?,?,?)',(obj['id'],kind,now,payload))
        except sqlite3.Error:
            return self.reply(503)
        self.reply(200,b'{"saved":true}')

def serve(db,port=43148,origin=None):
    initialize(db)
    server=ThreadingHTTPServer(('127.0.0.1',port),Inbox)
    server.db=db
    server.origin=origin or 'http://127.0.0.1:'+str(server.server_port)
    return server

if __name__=='__main__':
    os.umask(0o077)
    parser=argparse.ArgumentParser()
    parser.add_argument('--db',type=Path,required=True)
    parser.add_argument('--port',type=int,default=43148)
    parser.add_argument('--origin')
    parser.add_argument('--export',choices=list(TITLES)+['all'])
    args=parser.parse_args()
    if args.export:
        with sqlite3.connect(args.db.resolve().as_uri()+'?mode=ro',uri=True) as db:
            for kind,created,answers in db.execute('SELECT kind,created,answers FROM inbox ORDER BY created'):
                if args.export in ('all',kind):
                    print(json.dumps({'kind':kind,'created':created,'answers':json.loads(answers)},ensure_ascii=False))
    else:
        serve(args.db,args.port,args.origin).serve_forever()
