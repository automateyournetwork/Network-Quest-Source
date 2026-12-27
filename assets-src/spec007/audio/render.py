# Copyright 2026 John Capobianco. Code Apache-2.0. Original audio CC-BY-4.0.
"""Write both local listening candidates, never a commercial public export."""
import json
import os
from pathlib import Path
import subprocess
import sys

import numpy as np
import soundfile as sf

BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[2]
CITY = ROOT/'assets-src/spec002/audio'
OUT = Path(os.environ['NQ_AUDIO_WORK']).resolve()
os.environ['NQ_CAST_OUTPUT'] = str(OUT)
sys.path[:0] = [str(BASE), str(CITY/'score'), str(CITY/'voices')]
from studio import midi, load, write
from reel import edit, mix
from mix import RATE, meter, sha
from book import hall, lagoon
from workshop import parts, effect, roomtone

# Every key is also checked against the room visit or the observed event.
SCENES = {
    'W05': ('A Question of Pie', 'A pocket horn and a reed trade a waltz over plucked strings.',
            'Behind the lectern', 'A draught lifts the paper. A wooden roller turns in the distance.', {
        'unroll': ('walk', 'Seven sheets stir and settle.'),
        'catch': ('look.fib', 'A brass latch slips under a spring.'),
        'spool': ('look.rack', 'A spool spins out a length of thread.'),
        'pans': ('look.rib', 'Two brass pans ring against the beam.'),
        'stride': ('dispatch', 'A spring releases. Three quick footfalls cross the hall.'),
    }),
    'W21': ('Dominion Suite · Small Lights in Deep Water', 'A glass melody passes to a low breath and back.',
            'The quiet side of the jetty', 'Water laps against the pilings. Bubbles rise on either side.', {
        'hinge': ('walk.dock', 'A canvas chair creaks and the wooden hinge settles.'),
        'call': ('arp.ask', 'A two-note call carries across the dock.'),
        'stamp': ('arp.answer', 'One firm stamp lands in the Seal’s book.'),
        'shoal': ('group.derived', 'Five small splashes cross the water.'),
        'fan': ('ns.lookup', 'Two fins sweep outward under a rising note.'),
        'pearl': ('na.answer', 'A shell knocks open. A high chime rings.'),
    })
}


def render(room, group, key, title, caption, cue, pcm, **metadata):
    assert pcm.ndim == 2 and np.isfinite(pcm).all() and len(pcm)%1152 == 0
    # Keep the established Canopy mix settings. Edit in gain only until the top of the crest.
    target, limit, kbps = mix.PROFILE[group]
    levels = meter(pcm)
    gain = min(target-levels['lufs'],limit-levels['truePeakDb']+5)
    ceiling = 10**(limit/20)
    x = pcm*10**(gain/20)/ceiling
    pcm = np.sign(x)*(np.minimum(np.abs(x),.7)+.3*np.tanh(np.maximum(0,np.abs(x)-.7)/.3))*ceiling
    source = OUT/f'masters/{room}/{key}.flac'
    web = OUT/f'web/{room}/{key}.mp3'
    source.parent.mkdir(exist_ok=True,parents=True)
    web.parent.mkdir(exist_ok=True,parents=True)
    sf.write(source, pcm, RATE, subtype='PCM_24')
    mix.ff(['-i',str(source),'-map_metadata','-1','-c:a','libmp3lame','-b:a',f'{kbps}k',
            '-write_xing','1','-id3v2_version','0',str(web)])
    decoded = mix.read(web,pcm.shape[1])
    assert decoded.shape == pcm.shape
    measured = meter(decoded)
    assert measured['truePeakDb'] < limit+1
    print(room, key, round(len(decoded)/RATE,3), measured, flush=True)
    return dict(id=f'spec007:{group.upper()}-{room}-{key}', group=group, event=cue, title=title, caption=caption,
                loop=group in ('music','ambience'), master=str(source.relative_to(OUT)), masterSha256=sha(source),
                file=str(web.relative_to(OUT)), path=f'assets/spec007/audio/{room}/{key}.mp3',
                sha256=sha(web), bytes=web.stat().st_size, frames=len(decoded), channels=decoded.shape[1],
                hz=RATE, kbps=kbps, sourceLevels=levels, gainDb=round(gain,4), levels=measured, **metadata)


def score(room, regenerate):
    folder = OUT/f'scores/{room}'
    folder.mkdir(parents=True,exist_ok=True)
    events = folder/'events.json'
    if regenerate:
        write(events,(hall if room=='W05' else lagoon)(),compact=True)
    seq = load(events)
    source = folder/'score.mid'
    source.write_bytes(midi(seq))
    tracks = []
    for stem, data in parts(seq,room):
        assert np.max(np.abs(data)) < 1
        file = folder/(stem+'.flac')
        sf.write(file,data,RATE,subtype='PCM_24')
        tracks.append(dict(file=str(file.relative_to(OUT)),sha256=sha(file)))
    pcm = sum(sf.read(OUT/t['file'])[0] for t in tracks)
    return render(room,'music','pie' if room=='W05' else 'small-lights',*SCENES[room][:2],'room',pcm,
                  midi=str(source.relative_to(OUT)), midiSha256=sha(source), events=str(events.relative_to(OUT)),
                  eventsSha256=sha(events), stems=tracks)


def voices(room):
    roles = load(BASE/'voices.json')['cast']
    log = load(BASE/'auditions/generation.json')
    assert log['castSha256']==sha(BASE/'voices.json')
    for take in log['takes']:
        if take['room'] != room:
            continue
        folder = 'auditions'
        if take['id'] == 'spec007:LINE-W21-joined-welcome':
            folder = 'pickups'
            revised = load(BASE/folder/'generation.json')
            assert revised['castSha256']==log['castSha256']
            take = next(row for row in revised['takes'] if row['id']==take['id'])
        raw = BASE/folder/take['file']
        assert sha(raw) == take['rawSha256']
        assert sha(ROOT/f'content/spec007/dialogue/{room}.json') == take['scriptSha256']
        pcm, edits = edit(raw,take['pitch'])
        edits['tailPadFrames48k'] = (-len(pcm))%1152
        pcm = np.pad(pcm,((0,edits['tailPadFrames48k']),(0,0)))
        yield render(room,'voice',raw.stem[4:],roles[take['speaker']]['name'],take['caption'],take['id'],pcm,
                     raw=str(raw.relative_to(BASE)),rawSha256=sha(raw),speaker=take['speaker'],edit=edits)


def scenes(regenerate):
    rooms = {}
    for room, (_, _, title, caption, sounds) in SCENES.items():
        clips = [score(room,regenerate),
                 render(room,'ambience','air',title,caption,'room',roomtone(room))]
        for key, (event, words) in sounds.items():
            clips.append(render(room,'effect',key,key.title(),words,event,effect(room,key)))
        clips.extend(voices(room))
        rooms[room] = dict(id='spec007:'+room,clips=clips)
    for key in ('id','file','master','path','sha256','masterSha256'):
        values = [clip[key] for scene in rooms.values() for clip in scene['clips']]
        assert len(values)==len(set(values)), key
    write(OUT/'reference.json',dict(
        status='Local audition only. Listening and owner decision pending. Zero released or accepted assets.',
        credit='John Capobianco / Network Quest and contributors. Codex-assisted composition, synthesis and editing. Local Kokoro audition voices.',
        rights='CC BY 4.0 to the extent controlled. See NOTICE.md for credits, limits and tool terms.',
        mix=mix.PROFILE, tools=dict(python=sys.version.split()[0],numpy=np.__version__,soundfile=sf.__version__,
        libsndfile=sf.__libsndfile_version__,ffmpeg=subprocess.check_output(['ffmpeg','-version'],text=True).splitlines()[0]),
        rooms=rooms))


if __name__=='__main__':
    assert sys.argv[1:] in ([],['--from-events'])
    scenes('--from-events' not in sys.argv)
