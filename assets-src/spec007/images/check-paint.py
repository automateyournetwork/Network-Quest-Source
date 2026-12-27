# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Test the spending limit in paint.py against a stand-in service. Sends and spends nothing."""
import sys,json,tempfile,base64,runpy,urllib.error,io,threading
from pathlib import Path
m=runpy.run_path(str(Path(__file__).with_name('paint.py')),run_name='check')
paint,total,rows=m['paint'],m['total'],m['rows']; d=Path(tempfile.mkdtemp()); book=d/'spend.jsonl'
usage=dict(input_tokens=300,output_tokens=3122,input_tokens_details=dict(text_tokens=300,image_tokens=0))
calls=[]
def good(b): calls.append(b); return dict(data=[dict(b64_json=base64.b64encode(b'png').decode())],usage=usage),'req'
def req(n):
    p=d/f'{n}.request.json'; p.write_text(json.dumps(dict(prompt='x',transparent_background=False,size='1024x1024',quality='xhigh'))); return p
print(paint(req('a'),good,book,1)); print(paint(req('a'),good,book,1)); assert len(calls)==1
assert abs(total(rows(book.read_text()))-(300*5e-6+3122*30e-6))<1e-6
def boom(b): raise TimeoutError
print(paint(req('b'),boom,book,1)); assert total(rows(book.read_text()))>.34
def no(b): raise urllib.error.HTTPError('u',400,'x',{},io.BytesIO(b'{"error":{"code":"moderation_blocked","message":"sk-secret1 no"}}'))
print(paint(req('c'),no,book,1)); assert total(rows(book.read_text()))<.36
# many at once can never pass the limit
stop=[0]
def one(i):
    try: paint(req(f'm{i}'),good,book,1)
    except SystemExit: stop[0]+=1
ts=[threading.Thread(target=one,args=(i,)) for i in range(30)]; [t.start() for t in ts]; [t.join() for t in ts]
peak=0; s={}
for e in rows(book.read_text()): s[e['call']]=e['usd']; peak=max(peak,sum(s.values()))
print('stopped',stop[0],'peak',round(peak,3),'final',round(total(rows(book.read_text())),3)); assert peak<=1 and stop[0]
