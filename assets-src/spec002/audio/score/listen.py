# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Prepare a self-contained file:// player. Music stays beside its production sources."""
import json
from html import escape
from studio import BASE, INDEX, OUT, load


def clock(second):
    return f'{second//60}:{second%60:02}'


def page():
    timeline = load(OUT/BASE/'audition.json')
    full = load(OUT/INDEX)['tracks']
    cues = [dict(title='All eight turns', room='72 seconds', src='audition.mp3',
                 caption='Each excerpt runs from three seconds before the turn through six seconds after it.',
                 sha256=timeline['sha256'])]
    rows = ''
    for event, track in zip(timeline['events'], full, strict=True):
        assert event['sha256'] == track['exportSha256']
        cues.append(dict(title=track['title'], room=event['room'], src='../../../../'+track['export'],
                         caption=track['text'], sha256=event['sha256'],
                         timing=f"{track['frames']/track['hz']:g} s · {track['bars']} bars · {track['meter']}"))
        rows += (f'<li><b>{event["track"]:02}</b><span>{escape(event["title"])}'
                 f'<small>{escape(event["room"])}</small></span>'
                 f'<time>{clock(event["start"])} <span>→</span> {clock(event["join"])}</time></li>\n')
    options = '\n'.join(f'<option value="{i}">{i:02} · {escape(cue["title"])}</option>' for i,cue in enumerate(cues))
    page = """<!doctype html>
<!-- Copyright 2026 John Capobianco. Writing and project-controlled media CC BY 4.0. Code Apache-2.0. -->
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Iron City · Eight turns of the cylinder</title>
<style>
*{box-sizing:border-box}html{color-scheme:dark;font:1.08rem/1.4 Georgia,serif;background:#07181b;color:#fff0cb}
body{padding:clamp(.65rem,3vw,1.35rem);max-width:43rem;margin:auto;overflow-wrap:anywhere}
header,small{color:#a9d5d2}header,li b,time{font:700 .86em/1.35 system-ui,sans-serif;letter-spacing:.06em}
h1,h2{line-height:1.12;margin:.32em 0}h1{font-size:clamp(1.7rem,6vw,2.5rem)}h2,li b,time span{color:#efb66e}
section{position:relative;background:linear-gradient(120deg,#1a3f40,#0d282b 66%);border:5px ridge #b68654;
box-shadow:0 8px 24px #020d10,inset 0 0 0 3px #071819;padding:clamp(.65em,3vw,1.2em);border-radius:.48em}
section:before{content:"";float:right;width:4.45em;height:4.45em;border-radius:50%;margin-left:.5em;
background:radial-gradient(circle,#20190e 3%,#efb66e 4%,#96723c 30%,transparent 31%),
repeating-radial-gradient(circle,#091417 0 2px,#395250 2px 3px);box-shadow:0 0 0 2px #d29e64,2px 4px 5px #050d0e}
select,audio{display:block;width:100%;margin:.6em 0}label{font-weight:bold;font-size:1.12em}
button,select{border:1px solid #dda96a;background:#122326;color:inherit;font:inherit;padding:.4em .6em;border-radius:.3em;cursor:pointer;max-width:100%}
button,a,summary,select,audio{min-height:46px}button:first-child{background:linear-gradient(#ffefc6,#dfa353);color:#162322;font-weight:bold}
nav{display:flex;flex-wrap:wrap;gap:.5em;align-items:center}a{color:#ffdf9c;display:inline-flex;align-items:center;padding:0 .3em}
:focus-visible{outline:3px solid #fff7a8;outline-offset:3px}summary{cursor:pointer;padding:.7em 0}
section h2{font-size:1.37em}section p{margin:.42em 0}#caption{min-height:2.8em}
ol{padding:0;margin-top:.3em}li{display:flex;align-items:baseline;flex-wrap:wrap;gap:.2em .84em;padding:.5em 0;border-top:1px solid #425b59}
li>span{flex:1 1 11em}li small{display:block}time{margin-left:auto}li[aria-current]{background:#164244;box-shadow:inset 3px 0 #efb66e;padding-inline:.45em}
</style></head>
<body>
<header>NETWORK QUEST · IRON CITY</header>
<h1>Eight turns of the cylinder</h1>
<p>Play the short reel or choose a whole piece. Listen for a click, gap or sudden change in level as the music circles back.</p>
<section aria-label="Listening controls">
<label for="tracks">Recording</label>
<select id="tracks">OPTIONS</select>
<audio id="player" controls preload="none" src="audition.mp3">Use the audio link below.</audio>
<nav aria-label="Playback">
<button type="button" id="play">Play from start</button>
<button type="button" id="seam" hidden>Loop from last 3 s</button>
<a href="audition.mp3" id="file">Open audio</a>
</nav>
<aside aria-live="polite">
<h2 id="name">All eight turns</h2>
<p id="caption"></p><small id="location"></small></aside>
<details><summary>Recording SHA-256</summary><small id="hash"></small></details>
</section>
<h2>Reel times</h2>
<p>Excerpt start → loop point</p>
<ol>ROWS</ol>
<footer><small>John Capobianco / Network Quest · 2026 · <a href="NOTICE.md">Credits and sources</a></small></footer>
<script>
const cues=DATA
const byId=id=>document.getElementById(id)
const tracks=byId('tracks'), player=byId('player'), rows=Array.from(document.querySelectorAll('li'))
let active=-1
function show(i){
  if (i===active) return
  active=i
  const cue=cues[i]
  byId('name').textContent=(i?String(i).padStart(2,'0')+' · ':'')+cue.title
  byId('caption').textContent=cue.caption
  byId('location').textContent=[cue.room,cue.timing].filter(Boolean).join(' · ')
  rows.forEach((row,k)=>k+1===i ? row.setAttribute('aria-current','true') : row.removeAttribute('aria-current'))
}
function select(){
  player.pause()
  const i=Number(tracks.value)
  player.loop=false
  player.src=cues[i].src
  byId('file').href=cues[i].src
  byId('seam').hidden=i===0
  byId('hash').textContent=cues[i].sha256
  show(i)
}
function play(loop){
  player.loop=loop
  const cue=cues[Number(tracks.value)]
  player.currentTime=loop?cue.seconds-3:0
  player.play().catch(error=>{
    if(error.name!=='AbortError') byId('location').textContent='Use the direct audio link to retry.'
  })
}
tracks.addEventListener('change',select)
byId('play').addEventListener('click',()=>play(false))
byId('seam').addEventListener('click',()=>play(true))
player.addEventListener('timeupdate',()=>{
  if(tracks.value==='0' && !player.paused) show(Math.min(rows.length,1+Math.floor(player.currentTime/9)))
})
player.addEventListener('ended',()=>show(Number(tracks.value)))
select()
</script></body></html>
"""
    for cue, track in zip(cues[1:], full, strict=True):
        cue['seconds'] = track['frames']/track['hz']
    target = OUT/BASE/'listen.html'
    target.write_text(page.replace('OPTIONS', options).replace('ROWS', rows).replace(
        'DATA', json.dumps(cues, ensure_ascii=False, indent=2)))


if __name__ == '__main__':
    page()
