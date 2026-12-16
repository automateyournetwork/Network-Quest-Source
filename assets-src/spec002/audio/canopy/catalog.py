# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Register only finished encodes used in C09 and bind each to its editable source."""
import json
from pathlib import Path
from mix import BASE, ROOT, OUT, WEB, sha

# name, written cue and condition for hearing the event
BOOK = {
  'quiet-bell': ('The Quiet Bell', 'Reed, glass bells and clockwork in six-eight.', 'Enter the Canopy.'),
  'viaduct': ('Wind over the viaduct', 'Wind in the spans. A tram rolls past.', 'Enter the Canopy.'),
  'catwalk': ('Catwalk', 'Boots on iron', 'Walk to any endpoint.'),
  'pin': ('Prediction', 'Token clicks', 'Pin an endpoint in the room or the table.'),
  'loss': ('Carrier loss', 'Wire slackens', 'Step forward to Loss after A2–C1 or Alder goes down.'),
  'settled': ('Settled', 'Relays catch', 'Step forward after Loss. No reply has arrived.'),
  'probe': ('Probe', 'Paper rushes', 'Step to the outbound letter. The tray stays empty.'),
  'reply': ('Return', 'Two tray bells', 'Step to the matching return at C3.'),
}
DIALOGUE = {
  'listening': ('The quiet end', 'Talk at intact C2, line 1.'),
  'reports': ('Bridge reports', 'Talk to any port, line 2.'),
  'witness': ('Town crier', 'Talk to any port, line 3.'),
  'predict': ('The prediction', 'Talk in the intact loss exercise, line 5.'),
  'step': ('Hold the letter', 'Talk during Loss, line 5.'),
  'test': ('A path needs proof', 'Talk at Settled, line 5.'),
  'crossed': ('Two strands', 'Talk before comparing crossed cables, line 5.'),
  'instance': ('Separate elections', 'Talk in Two VLANs, line 5.'),
}


def save(p, data):
    p.parent.mkdir(exist_ok=True, parents=True)
    p.write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n')


def main():
    spoken = json.loads((ROOT/'content/spec002/dialogue/canopy.json').read_text())
    audio = json.loads((OUT/'masters/render.json').read_text())
    assert [r['file'] for r in audio['tracks']] == [*BOOK, *('voice-'+s for s in DIALOGUE)]
    inventory = []
    for r in audio['tracks']:
        key = r['file']
        group = r['group']
        file = WEB/f'{key}.mp3'
        assert sha(file)==r['exportSha256'] and sha(OUT/r['master'])==r['masterSha256']
        ident = f'spec002:ASSET-{group.upper()}-C09-{key}'
        item = dict(assetId=ident, file=key, channel='effects' if group in ('effect','ambience') else group,
                    loop=group in ('music','ambience'))
        if group == 'voice':
            k = key.removeprefix('voice-')
            name, where = DIALOGUE[k]
            original = spoken['lines'][k]
            assert r['caption']==original['words'] and '{' not in r['caption']
            assert r['captionId']==spoken['id']+'-'+k
            item.update(label=name, speaker=original['speaker'], captionId=r['captionId'], text=r['caption'])
            sources = ['cast.json','speak.py',f'takes/{k}.wav','takes/generation.json']
        else:
            name, text, where = BOOK[key]
            item.update(label=name, captionId=f'spec002:C09-sound-{key}', text=text)
            sources = ['compose.py','score/quiet-bell.mid','score/events.json','score/clockwork.flac',
                       'score/bowls.flac'] if group=='music' else ['foley.py']
            if group=='ambience':
                sources.extend(['ambience/spans.flac','ambience/tram.flac'])
        sources.append('mix.py')
        inventory.append({**item, 'room':'spec002:C09','placement':where,'group':group,'source':sources,
            'master':r['master'],'masterSha256':r['masterSha256'],'export':r['export'],'sha256':r['exportSha256'],
            'bytes':r['bytes'],'frames':r['frames'],'sampleRate':r['hz'],'channels':r['channels']})
    paths = sorted(set(p for row in inventory for p in row['source']))
    data = dict(assignment='109/T065', date='2026-12-12', room='spec002:C09',
        credit='John Capobianco / Network Quest, 2026. Codex-assisted composition, production and scripting.',
        terms='CC BY 4.0 to the extent project-controlled. Code Apache-2.0. See NOTICE.md.',
        status='Local review candidate. Human listening and owner disposition are recorded separately.',
        placementModule='src/presentation/canopy-audio.ts',
        sourceHashes={p:sha((OUT if (OUT/p).exists() else BASE)/p) for p in paths},
        exportRecord='masters/render.json', speechRecord='takes/generation.json',
        machineTranscription='masters/diction.json', audition='audition.json', tracks=inventory)
    save(OUT/'manifest.json',data)
    if OUT == BASE:
        save(ROOT/'src/presentation/canopy-cues.json',[
             {k:v for k,v in r.items() if k in ('assetId','file','channel','loop','speaker','captionId','label','text')}
             for r in inventory])


if __name__=='__main__':
    main()
