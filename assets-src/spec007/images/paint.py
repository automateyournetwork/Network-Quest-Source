# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Make original Wilderness images with the OpenAI Images API, inside one spending limit.

  python3 -IB assets-src/spec007/images/paint.py REQUEST.request.json...   make each missing PNG
  python3 -IB assets-src/spec007/images/paint.py --spent                   print the running total

John Capobianco approved up to $45 on December 22, 2026. Every call goes through
this file. It books the highest likely cost under a lock before it asks for an
image, then replaces that with the cost of the tokens the service reports. A call
with an unknown result keeps its full booking. An existing PNG is never replaced:
move a rejected one to rejected/ with its records, then use a new request name.

A request holds prompt, transparent_background, size and quality. Only those words
and settings are sent. The key is read from .env, and is never printed or stored."""
from base64 import b64decode
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import fcntl
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sys
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[3]
BOOK = ROOT/'assets-src/spec007/images/spend.jsonl'
LIMIT = 45.00
MODEL = 'gpt-image-2.6-sunburst'
URL = 'https://api.openai.com/v1/images/generations'
BOOKING = {'low': .06, 'medium': .10, 'high': .15, 'xhigh': .25}
RATE = {'text': 5e-6, 'image': 8e-6, 'output': 30e-6}
now = lambda: datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')


def rows(text):
    return [json.loads(line) for line in text.splitlines() if line.strip()]


def total(entries):
    """The latest entry for each call counts, so a booking stays until it is settled."""
    return sum({e['call']: e['usd'] for e in entries}.values())


def write(entry, book=None, limit=None):
    """Add one line under a lock. With a limit, refuse a booking that could pass it."""
    book = book or BOOK
    with open(book, 'a+') as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        f.seek(0)
        spent = total(rows(f.read()))
        if limit is not None and spent + entry['usd'] > limit:
            raise SystemExit(f'Stopped. ${spent:.2f} is booked or spent, and the limit is ${limit:.2f}.')
        f.write(json.dumps(entry)+'\n')
        f.flush()
        os.fsync(f.fileno())


def cost(usage):
    detail = usage.get('input_tokens_details') or {}
    image = detail.get('image_tokens', 0)
    return round((usage['input_tokens']-image)*RATE['text']+image*RATE['image']+usage['output_tokens']*RATE['output'], 6)


def key():
    found = re.search(r'^\s*(?:export\s+)?openai_api_key\s*=\s*["\']?([^"\'\s#]+)', (ROOT/'.env').read_text(), re.M | re.I)
    if not found:
        raise SystemExit('No openai_api_key in .env')
    return found.group(1)


def ask(body):
    request = urllib.request.Request(URL, json.dumps(body).encode(), {
        'Authorization': 'Bearer '+key(), 'Content-Type': 'application/json'})
    with urllib.request.urlopen(request, timeout=400) as answer:
        return json.load(answer), answer.headers.get('x-request-id')


def paint(path, ask=ask, book=None, limit=LIMIT):
    path = Path(path).resolve()
    assert path.name.endswith('.request.json'), path
    png = path.with_name(path.name.replace('.request.json', '.png'))
    record = path.with_name(path.name.replace('.request.json', '.return.json'))
    if png.exists() or record.exists():
        return f'{png.name} exists, skipped'
    raw = path.read_bytes()
    want = json.loads(raw)
    assert set(want) == {'prompt', 'transparent_background', 'size', 'quality'} and want['prompt'].strip()
    width, height = map(int, want['size'].split('x'))
    assert width % 16 == height % 16 == 0 and 655360 <= width*height <= 1.7e6 and max(width/height, height/width) <= 3
    body = dict(model=MODEL, prompt=want['prompt'], n=1, size=want['size'], quality=want['quality'], output_format='png',
                background='transparent' if want['transparent_background'] else 'opaque')
    call = f'{png.stem}-{sha256(raw+now().encode()).hexdigest()[:10]}'
    entry = dict(call=call, image=png.name, quality=want['quality'], size=want['size'])
    write(dict(entry, state='booked', at=now(), usd=BOOKING[want['quality']]), book, limit)
    started = now()
    try:
        answer, request_id = ask(body)
    except urllib.error.HTTPError as error:
        fault = (json.loads(error.read() or b'{}').get('error') or {})
        # The service refused the request before making an image.
        refused = 400 <= error.code < 500
        write(dict(entry, state='refused' if refused else 'unknown', at=now(), http=error.code, code=fault.get('code'),
                   usd=0 if refused else BOOKING[want['quality']]), book)
        return f'{png.name} FAILED http {error.code} {fault.get("code")} {re.sub(r"sk-[^ ]+", "<key>", str(fault.get("message")))[:160]}'
    except Exception as error:
        write(dict(entry, state='unknown', at=now(), code=type(error).__name__, usd=BOOKING[want['quality']]), book)
        return f'{png.name} FAILED {type(error).__name__}, booking kept'
    usd = cost(answer['usage'])
    write(dict(entry, state='made', at=now(), usd=usd, usage=answer['usage']), book)
    data = b64decode(answer['data'][0]['b64_json'])
    png.write_bytes(data)
    record.write_text(json.dumps(dict(
        eventId=call, tool='OpenAI Images API', endpoint='/v1/images/generations', model=MODEL, requestId=request_id,
        startedUtc=started, completedUtc=now(), size=want['size'], quality=want['quality'], background=body['background'],
        requestSha256=sha256(raw).hexdigest(), sha256=sha256(data).hexdigest(), bytes=len(data), usage=answer['usage'], usd=usd,
        returnedKeys=sorted(k for k in answer if k != 'data'), revisedPrompt=answer['data'][0].get('revised_prompt', 'not-exposed'),
        seed='not-exposed'), indent=2)+'\n')
    return f'{png.name} made, ${usd:.4f}'


if __name__ == '__main__':
    if sys.argv[1:] != ['--spent']:
        with ThreadPoolExecutor(3) as pool:
            for line in pool.map(paint, sys.argv[1:]):
                print(line, flush=True)
    entries = rows(BOOK.read_text()) if BOOK.exists() else []
    print(f'${total(entries):.2f} of ${LIMIT:.2f} booked or spent in {len({e["call"] for e in entries})} calls')
