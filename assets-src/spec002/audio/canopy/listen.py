# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Build a standalone, offline audition page beside the source-controlled reference mix."""
from html import escape
import json
from mix import OUT

MIX = [
    ('0:00','The Quiet Bell, wind over the spans and a passing tram.'),
    ('0:02','The apprentice crosses the catwalk.'),
    ('0:03','The Tree at Cedar C2'),
    ('0:12','The music loops. The Switchmaster explains BPDUs.'),
    ('0:23','The ambience loops.'),
    ('0:25','Prediction pinned.'),
    ('0:27','The wire goes slack.'),
    ('0:28','The relays settle.'),
    ('0:30','A test letter leaves.'),
    ('0:32','Cedar’s tray answers with two bells.'),
]
data = json.loads((OUT/'manifest.json').read_text())
record = json.loads((OUT/'audition.json').read_text())
tracks = data['tracks']
mix = dict(label='36 seconds · Both voices and all six actions', file='audition',
           text='The Tree and the Switchmaster speak over the score and viaduct. Then the apprentice pins a prediction and steps through the loss and return.',
           sha256=record['sha256'])
for row in tracks:
    if row['group']=='voice':
        row['label']=('Tree' if row['speaker']=='tree' else 'Switchmaster')+' · '+row['label']

page = """<!doctype html>
<!-- Copyright 2026 John Capobianco. CC BY 4.0 for writing and project-controlled media. Code Apache-2.0. -->
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Quiet Bell · Canopy listening room</title>
<style>
*{box-sizing:border-box}html{color-scheme:dark;background:#06161b;color:#fff0cb;font:1.1rem/1.5 Georgia,serif}
body{margin:0 auto;max-width:42rem;padding:clamp(.6em,3vw,2em);overflow-wrap:anywhere}
header{color:#efb66e;font:700 .86em/1.4 system-ui,sans-serif;letter-spacing:.1em}
h1,h2{margin:.3em 0 .1em;line-height:1.13}h1{font-size:clamp(1.9rem,7vw,3em)}
h2{font-size:1.22em;color:#ffda96}p{margin:.5em 0}
section{background:linear-gradient(120deg,#123236,#0a2025);border:4px ridge #bb8a51;box-shadow:0 .5rem 2rem #030909;border-radius:.4em;padding:clamp(.6em,3vw,1.2em);margin:1.1em 0}
section::before{content:"◆  ━━━━━━━━━  ◆";display:block;text-align:center;color:#efb66e;letter-spacing:.04em}
select,audio{width:100%;min-height:48px;display:block;margin:.55em 0}label,summary{font-weight:bold}
select,button{max-width:100%;min-height:46px;border:1px solid #efb66e;color:inherit;background:#102426;border-radius:.22em;padding:.5em;font:inherit}
button{cursor:pointer;color:#13242c;background:linear-gradient(#ffedbc,#e8aa55);font-weight:bold}pre{white-space:pre-wrap}
button:focus-visible,select:focus-visible,audio:focus-visible,summary:focus-visible,a:focus-visible{outline:3px solid #fff4ae;outline-offset:3px}
aside{padding:.5em 1em;border-left:3px solid #efb66e;margin:.75em 0 1em}
#words{font-size:1.1em}small,footer{color:#a8d1cc;font-size:.88em}
summary{cursor:pointer;padding:.65em 0;color:#ffda96;min-height:46px}
a{color:#ffdf9a}li{margin-bottom:.42em}
</style>
<header>NETWORK QUEST · IRON CITY / C09</header>
<h1>The Quiet Bell</h1>
<p>Listen to a short rehearsal at the Canopy. Then choose any individual track to hear it alone. Nothing plays until you press Play.</p>
<section aria-label="Listening controls">
<label for="tracks">Track</label>
<select id="tracks">"""
for i, row in enumerate([mix, *tracks]):
    tag = 'Mix' if i==0 else row['group'].capitalize()
    page += f'<option value="{i}">{i:02} · {tag} · {escape(row["label"])}</option>\n'
page += """</select>
<audio id="player" controls preload="none" src="audition.mp3">Choose the direct file below.</audio>
<button id="repeat" type="button">Replay</button> <a id="file" href="audition.mp3">Open audio</a>
<aside aria-live="polite"><h2 id="title">The full rehearsal</h2><p id="words"></p><small id="where"></small></aside>
<details><summary>Track identity</summary><small id="hash"></small></details>
</section>
<h2>What to listen for</h2>
<ul>
<li>Can you distinguish the Tree from the Switchmaster and hear “C two,” “B P D U’s” and “Vee Lan” over the music?</li>
<li>Can you hear the two music and wind loops turn over without a distracting break?</li>
<li>Do loss, a settled path, the test letter and the confirmed return sound distinct? Only the return should suggest proof.</li>
<li>Try the six remaining voice lines on their own. Note any clipped endings, misread terms or lines that would distract during play.</li>
</ul>
<details open><summary>Rehearsal transcript</summary>"""
for stamp,label in MIX:
    page += f'<p><strong>{stamp}</strong> · {escape(label)}</p>'
    if stamp in ('0:03','0:12'):
        voice = tracks[8 if stamp=='0:03' else 9]
        page += '<aside>“'+escape(voice['text'])+'”</aside>'
page += """</details>
<footer>December 12, 2026 · 109 / T065 · Local candidate. The rehearsal is assembled from the game exports. In play, you control the timing. The next step, experiment and dialogue line never require sound.<p>John Capobianco · <a href="NOTICE.md">Credits</a> · <a href="manifest.json">Source record</a></p></footer>
<script>
const data = """ + json.dumps([{k:r[k] for k in ('label','text','sha256','placement','loop','export') if k in r}
                               for r in [mix,*tracks]],ensure_ascii=False).replace('<','\\u003c') + """;
const el=id=>document.getElementById(id);
const player=el('player');
function loadTrack(){
  const row=data[Number(el('tracks').value)];
  player.pause();
  player.loop=!!row.loop;
  player.src=row.export?'../../../../'+row.export:'audition.mp3';
  el('file').href=player.src;
  el('title').textContent=row.label;
  el('words').textContent=row.text;
  el('where').textContent=(row.placement||'The clip ends after 36 seconds.')+(row.loop?' Loops until paused.':'');
  el('hash').textContent='SHA-256 '+row.sha256;
}
el('tracks').addEventListener('change',loadTrack);
el('repeat').addEventListener('click',()=>{player.currentTime=0;player.play().catch(()=>{el('where').textContent='Playback unavailable. Try Open audio.'})});
document.addEventListener('visibilitychange',()=>{if(document.hidden)player.pause()});
loadTrack();
</script>
</html>
"""
(OUT/'listen.html').write_text(page)
