# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""From the root, run python3 -IB docs/evidence/spec007/T202/check.py with Poppler.

Read the *export*, independently of the generator. Compare the printed
word centres with the actual endpoints drawn on the page. Derive expected
roads, proof-gated passages and labels from the game, never a screen grab.
"""
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

atlas = json.loads(Path('content/spec007/map.json').read_text())
source = json.loads(Path('assets-src/spec007/guides/route-ticket.json').read_text())
pdf = 'public/guides/wilderness/route-ticket.pdf'
raw = subprocess.check_output(['pdftotext', '-raw', pdf, '-'], text=True).split('\f')
front, back = (' '.join(side.split()) for side in raw if side.strip())
for text in (front, back):
    assert 'Campaign data 3.0.0' in text and 'CC BY 4.0' in text and 'Volume III' in text
for prompt in source['prompts']:
    assert back.count(prompt) == 1 and prompt not in front
for label in ('Two-way road', 'Proof gate', 'Iron City door', 'IC-E3', 'all 23 proofs'):
    assert label in front, label
for gate in atlas['gates']:
    assert all(obj[-3:] in front for obj in gate['requires'])
for room in atlas['rooms']:
    assert room['id'][-3:] + ' ' + room['name'] in front, room['name']
for name in source['regions'].values():
    assert ' '.join(name) in front, name
assert source['W14']['prefix'] in front and source['W18']['prefix'] in front
for offer, path in source['W14']['offers'].items():
    assert 'Offer ' + offer + ' ' + ' '.join(map(str, path)) in front
for vrf, row in source['W18']['tables'].items():
    assert f"{vrf} Service label {row['service']} {row['port']}" in front

pages = ET.fromstring(subprocess.check_output(['pdftotext', '-bbox', pdf, '-'])).findall('.//{*}page')
assert len(pages) == 2
positions = {}
for n, page in enumerate(pages):
    assert (float(page.get('width')), float(page.get('height'))) == (792,612)
    for word in page.findall('{*}word'):
        left, right, top, bottom = (float(word.get(k)) for k in ['xMin','xMax','yMin','yMax'])
        assert 24 < left < right < 768 and 24 < top < bottom < 588, word.text
        assert right < 386 or left > 406, word.text
        if not n and 32 <= left < 380 and 109 <= top < 328 and re.fullmatch('[WC][0-9]{2}', word.text):
            assert word.text not in positions
            positions[word.text] = ((left+right)/2, (top+bottom)/2)
assert set(positions) == {r['id'][-3:] for r in atlas['rooms']} | {'C12'}
for room in atlas['rooms']:
    x,y = positions[room['id'][-3:]]
    assert abs(x - (32 + room['x']*348/810)) < .1 and abs(y - (110 + room['y']*.465)) < 1.2

def endpoint(x, y, door):
    matches = [code for code,(u,v) in positions.items()
               if abs(x - u) < (1.35 if door else .1) and abs(y - v) < 1.2]
    assert len(matches) == 1, (x, y, matches)
    return matches[0]

# Cairo paths for these straight lines are expressed in bottom-up page points.
# The only two doubled lines are the Postern and the matching key below the map.
svg = ET.fromstring(subprocess.check_output(['pdftocairo', '-svg', '-f','1','-l','1',pdf,'-']))
strokes = []
for shape in svg.findall('.//{*}path'):
    width = float(shape.get('stroke-width',0))
    if width not in (1.65, 1.9, .94):
        continue
    move,x,y,segment,u,v = shape.get('d').split()
    assert (move, segment) == ('M','L')
    x,y,u,v = float(x),612-float(y),float(u),612-float(v)
    if not (32 <= x <= 380 and 109 <= y <= 327):
        continue
    kind = 'door' if width == .94 else 'proof' if shape.get('stroke-dasharray') else 'open'
    strokes.append((endpoint(x,y,kind == 'door'),endpoint(u,v,kind == 'door'),kind))
locked = {(a,gate['to']) for gate in atlas['gates'] for a in gate['from']}
expected = [(e['from'][-3:], e['to'][-3:], 'proof' if (e['from'],e['to']) in locked else 'open')
            for e in atlas['edges']]
expected.extend([(atlas['door']['to'][-3:],atlas['door']['from'][-3:],'door')]*2)
assert sorted(strokes) == sorted(expected), (set(strokes) ^ set(expected))
print(f'{len(pages)} landscape Letter pages. All words in margins, centre fold clear.')
print('24 codes and full names, seven regions, 29 walk edges including five dashed gates, double C12 line.')
print('Both AS offers, both VRF examples, five prompts and edition credits verified.')
