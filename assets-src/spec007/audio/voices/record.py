# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Record one T192 part offline. Never plays sound. See NOTICE.md.

  NQ_AUDIO_WORK=<new folder> python -IB record.py check          plan and pronunciation only
  NQ_AUDIO_WORK=<new folder> python -IB record.py part <n>       audition, master and MP3 per line
  NQ_AUDIO_WORK=<new folder> python -IB record.py compare        one sentence in every planned voice
  NQ_AUDIO_WORK=<that folder> python -IB record.py install <n>   add missing files, never replace different bytes
"""
import itertools, json, os, re, sys
from hashlib import sha256
from pathlib import Path

BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[3]
CITY = ROOT/'assets-src/spec002/audio'
PLAN = json.loads((BASE/'plan.json').read_text())
TABLE = json.loads((BASE/'pronunciation.json').read_text())
WORDS = TABLE['words']
INVENTORY = json.loads((ROOT/'assets-src/spec007/inventory.json').read_text())
ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split()


def number(text):
    n = int(text)
    if n >= 100 or (len(text) > 1 and text[0] == '0'):
        return digits(text)
    return ONES[n] if n < 20 else (TENS[n//10-2]+(' '+ONES[n % 10] if n % 10 else ''))


def count(text):
    """A quantity, such as 100 homes. Addresses use number()."""
    n = int(text)
    if n < 100 or n > 999:
        return number(text)
    return ONES[n//100]+' hundred'+(' and '+number(str(n % 100)) if n % 100 else '')


def digits(text):
    return ' '.join(ONES[int(c)] if c.isdigit() else c.upper() for c in text)


def ipv6(text):
    parts = re.split('(::|:)', text)
    return ', '.join({'::': 'double colon', ':': 'colon'}.get(p) or digits(p) for p in parts if p)


RULES = [  # first match wins, longest forms first
    (r'(?:[0-9a-fA-F]{2}[: -]){5}[0-9a-fA-F]{2}', lambda m: ', '.join(digits(g) for g in re.split('[: -]', m[0]))),
    (r'[0-9a-fA-F]{4}(?:\.[0-9a-fA-F]{4}){2}', lambda m: ', dot, '.join(digits(g) for g in m[0].split('.'))),
    (r'(?<![\w:])(?=[0-9a-fA-F:]*:[0-9a-fA-F:]*:|::)[0-9a-fA-F:]+(?<=[0-9a-fA-F:])', lambda m: ipv6(m[0])),
    (r'\b\d{1,3}(?:\.\d{1,3}){3}\b', lambda m: ' dot '.join(number(o) for o in m[0].split('.'))),
    (r'\b(?:Gi|GigabitEthernet)(\d+)/(\d+)\b', lambda m: f'gig {number(m[1])} slash {number(m[2])}'),
    (r'/(\d{1,3})\b', lambda m: ('' if m.start() == 0 or m.string[m.start()-1] == ' ' else ' ')+'slash '+number(m[1])),
    (r'\bW(\d\d)\b', lambda m: 'W '+digits(m[1])),
    (r'\b('+'|'.join(sorted(map(re.escape, WORDS), key=len, reverse=True))+r')\b', lambda m: WORDS[m[0]]['spoken']),
    (r'(?<![\w.])\d+(?![\w.]*\w)', lambda m: count(m[0])),
]


def spoken(caption):
    """Return the spoken form and every change. Refuse anything unexplained."""
    changes, out, at = [], [], 0
    while at < len(caption):
        found = [(m.start(), i, m) for i, (p, _) in enumerate(RULES) if (m := re.compile(p).search(caption, at))]
        if not found:
            break
        start, i, m = min(found, key=lambda f: f[:2])
        said = RULES[i][1](m)
        changes.append(dict(printed=m[0], spoken=said.strip()))
        out += [caption[at:start], said]
        at = m.end()
    out.append(caption[at:])
    kept = ''.join(out[::2])
    odd = re.findall(r'\b[A-Z]{2,}\w*|\w*\d\w*', kept)
    if odd:
        raise ValueError(f'no pronunciation rule for {odd} in: {caption}')
    return ''.join(out), changes


def rooms_apart():
    """Settings only. This cannot tell whether two voices sound different."""
    together = {}
    for a in INVENTORY['assets']:
        if a['class'] == 'voice':
            together.setdefault(a['roomId'][-3:], set()).add(a['speaker'])
    rows = []
    for room, people in sorted(together.items()):
        for a, b in itertools.combinations(sorted(people), 2):
            x, y = PLAN['cast'][a], PLAN['cast'][b]
            pair = (x['weights'][0]+x['weights'][1] > 0) != (y['weights'][0]+y['weights'][1] > 0)
            blend = max(abs(p-q) for p, q in zip(x['weights'], y['weights']))/100
            gap = blend+abs(x['pitch']/y['pitch']-1)*5+abs(x['speed']/y['speed']-1)*4
            rows.append((room, a, b, 'other pair' if pair else round(gap, 2), pair or gap >= .6))
    return rows


def lines(part):
    rows = [a for a in INVENTORY['assets'] if a['task'] == 'T192' and a['part'] == part]
    for a in rows:
        script = ROOT/a['script']
        if not script.exists():
            raise SystemExit(f"Stopped. {a['script']} does not exist, so {a['lineId']} has no approved words.")
        found = []
        def walk(o):
            if isinstance(o, dict):
                if o.get('id') == a['lineId']: found.append(o)
                for v in o.values(): walk(v)
            elif isinstance(o, list):
                for v in o: walk(v)
        walk(json.loads(script.read_text()))
        if len(found) != 1 or found[0]['speaker'] != a['speaker']:
            raise SystemExit(f"Stopped. {a['lineId']} needs one line by {a['speaker']}.")
        yield dict(id=a['lineId'], room=a['roomId'][-3:], stem=Path(a['source']).stem[4:], speaker=a['speaker'],
                   caption=found[0]['caption'], after=found[0].get('after'), scriptSha256=sha256(script.read_bytes()).hexdigest())


class Booth:
    def __init__(self, out):
        self.out = out
        os.environ.update(HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1', NQ_CAST_OUTPUT=str(out))
        sys.path[:0] = [str(CITY/'voices')]
        import session, torch
        from kokoro import KModel, KPipeline
        session.verify()  # model, voices and archived terms
        self.session, self.torch = session, torch
        torch.set_num_threads(2)
        model = KModel(repo_id=session.ID, config=str(session.MODEL/'config.json'),
                       model=str(session.MODEL/'kokoro-v1_0.pth')).to('cpu').eval()
        self.pipeline = KPipeline(lang_code='a', repo_id=session.ID, model=model, device='cpu')
        self.actors = [self.pipeline.load_voice(str(session.MODEL/f'voices/{v}.pt')) for v in PLAN['palette']]

    def say(self, text, role, seed):
        import numpy as np
        blend = sum((w/100)*v for w, v in zip(role['weights'], self.actors, strict=True) if w)
        self.torch.manual_seed(seed)
        with self.torch.inference_mode():
            got = list(self.pipeline(text, voice=blend, speed=role['speed']))
        audio = np.concatenate([g.audio.cpu().numpy() for g in got])
        assert np.isfinite(audio).all() and .01 < np.max(np.abs(audio)) <= 1
        return audio, [g.phonemes for g in got]

    def take(self, line, seed):
        import numpy as np, soundfile as sf
        from reel import edit, mix
        role = PLAN['cast'][line['speaker']]
        delivery, changes = spoken(line['caption'])
        if own := TABLE['lines'].get(line['id']):  # one line's own reading, punctuation only
            assert delivery.count(own['find']) == 1
            delivery = delivery.replace(own['find'], own['say'])
            assert re.findall(r'\w+', own['find']) == re.findall(r'\w+', own['say'])
            changes.append(dict(printed=own['find'], spoken=own['say'], why=own['why']))
        audio, phonemes = self.say(delivery, role, seed)
        name = f"{line['room']}-{line['stem']}"
        raw = self.out/f'auditions/{name}.wav'
        flac = self.out/f"masters/{line['room']}/{line['stem']}.flac"
        web = self.out/f"web/{line['room']}/{line['stem']}.mp3"
        for f in (raw, flac, web): f.parent.mkdir(parents=True, exist_ok=True)
        sf.write(raw, audio, 24000, subtype='FLOAT')
        # The float WAV header carries the time of writing. Clear it so a repeat gives the same file.
        data = bytearray(raw.read_bytes())
        at = data.index(b'PEAK', 0, 200)
        data[at+12:at+16] = bytes(4)
        raw.write_bytes(data)
        assert np.array_equal(sf.read(raw, dtype='float32')[0], audio)
        pcm, edits = edit(raw, role['pitch'])
        pad = (-len(pcm)) % 1152
        pcm = np.pad(pcm, ((0, pad), (0, 0)))
        # The same gain, soft peak and encoder as the G3 render.
        target, limit, kbps = mix.PROFILE['voice']
        levels = mix.meter(pcm)
        gain = min(target-levels['lufs'], limit-levels['truePeakDb']+5)
        top = 10**(limit/20)
        trimmed = 0
        while True:
            x = pcm*10**(gain/20)/top
            out = np.sign(x)*(np.minimum(np.abs(x), .7)+.3*np.tanh(np.maximum(0, np.abs(x)-.7)/.3))*top
            sf.write(flac, out, mix.RATE, subtype='PCM_24')
            mix.ff(['-i', str(flac), '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k',
                    '-write_xing', '1', '-id3v2_version', '0', str(web)])
            back = mix.read(web, 1)
            assert back.shape == out.shape
            got = mix.meter(back)
            if got['truePeakDb'] < limit+1:
                break
            # Encoding can lift a peak past the limit. Turn this line down and say so.
            trimmed += 1
            assert trimmed < 5
            gain -= .5
        return dict(line, seed=seed, delivery=delivery, changes=changes, phonemes=phonemes, weights=role['weights'],
                    speed=role['speed'], pitch=role['pitch'], decodedSha256=sha256(audio.astype('<f4').tobytes()).hexdigest(), rawSha256=mix.sha(raw), masterSha256=mix.sha(flac),
                    sha256=mix.sha(web), bytes=web.stat().st_size, frames=len(back), channels=1, hz=mix.RATE,
                    kbps=kbps, edit=dict(edits, tailPadFrames48k=pad), gainDb=round(gain, 4), peakTrims=trimmed, levels=got)


def install(out, part):
    log = json.loads((out/'takes.json').read_text())
    rows = {a['lineId']: a for a in INVENTORY['assets'] if a['task'] == 'T192' and a['part'] == part}
    assert [t['id'] for t in log['takes']] == list(rows)
    web, wanted = [], {}
    for t, line in zip(log['takes'], lines(part), strict=True):
        a, name = rows[t['id']], f"{t['room']}/{t['stem']}"
        assert all(t[k] == line[k] for k in line)
        for source, target, digest in ((f"auditions/{t['room']}-{t['stem']}.wav", a['source'], t['rawSha256']),
                (f'masters/{name}.flac', a['master'], t['masterSha256']), (f'web/{name}.mp3', a['target'], t['sha256'])):
            data = (out/source).read_bytes()
            assert sha256(data).hexdigest() == digest
            wanted[ROOT/target] = data
        cue = {k: v for k, v in dict(id=a['id'], roomId=a['roomId'], speaker=a['title'], caption=t['caption'],
            path=a['runtime'], sha256=t['sha256'], bytes=t['bytes'], frames=t['frames'], after=line['after']).items() if v is not None}
        web.append(cue)
    text = lambda value: (json.dumps(value, ensure_ascii=False, indent=2)+'\n').encode()
    wanted[BASE/f'takes-{part}.json'] = text(log)
    wanted[ROOT/f'src/presentation/wilderness/sound/voices-{part}.json'] = text(web)
    clash = [str(p) for p, data in wanted.items() if p.exists() and p.read_bytes() != data]
    if clash:
        raise SystemExit('Stopped. These files exist with different bytes: '+', '.join(clash))
    for p, data in wanted.items():
        if not p.exists():
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(data)
            print('added', p.relative_to(ROOT))
    print(len(wanted), 'files match')


def main(args):
    rows = rooms_apart()
    close = [r for r in rows if not r[4]]
    if args == ['check']:
        for r in rows: print(*r[:4], '' if r[4] else 'TOO CLOSE')
        raise SystemExit(f'{len(close)} pairs too close' if close else None)
    assert not close, close
    out = Path(os.environ['NQ_AUDIO_WORK']).resolve()
    if args[0] == 'install':
        install(out, int(args[1]))
        return
    if args[0] == 'part':
        todo = list(lines(int(args[1])))  # refuse before loading the model
        for l in todo: spoken(l['caption'])
    else:
        assert args == ['compare']
        todo = [dict(id='compare', room='ALL', stem=s, speaker=s, after=None,
                     caption='Read the label, check the next road, then tell me what you found.') for s in PLAN['cast']]
    booth = Booth(out)
    first = 719200+100*(int(args[1]) if args[0] == 'part' else 0)
    takes = [booth.take(l, first+i) for i, l in enumerate(todo)]
    booth.session.save(out/'takes.json', dict(model=booth.session.ID, revision=booth.session.REVISION,
        files=booth.session.PINS, planSha256=sha256((BASE/'plan.json').read_bytes()).hexdigest(),
        pronunciationSha256=sha256((BASE/'pronunciation.json').read_bytes()).hexdigest(), takes=takes))
    print(len(takes), 'takes')


if __name__ == '__main__':
    main(sys.argv[1:])
