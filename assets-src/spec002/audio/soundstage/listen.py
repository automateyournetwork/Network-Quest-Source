# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Local review deck, derived directly from the chapter sheet and final game tracks."""
from html import escape
import json

import numpy as np

from studio import BASE, INDEX, decode, load, output, sha


def clock(second):
    return f'{second//60}:{second%60:02}'


def page():
    target = output()
    sheet = load(target/BASE/'audition.json')
    assert sha(target/INDEX) == sheet['registerSha256']
    assert sha(target/BASE/'audition.mp3') == sheet['sha256']
    rows = {t['assetId']:t for t in load(target/INDEX)['tracks']}
    rooms, list_items = [], []
    for mark in sheet['chapters']:
        code = mark['room'][-3:]
        clips = []
        for key in [mark['ambience'], *[s['assetId'] for s in mark['sounds']]]:
            t = rows[key]
            clips.append(dict(name='Room air' if t['loop'] else t['title'], text=t['text'], use=t['use'],
                              src='../../../../'+t['export'], seconds=t['frames']/t['hz'],
                              sha256=t['exportSha256']))
        rooms.append(dict(name=mark['name'], code=code, start=mark['start'], clips=clips))
        list_items.append('<li><button class="jump" type="button" data-room="'+code+'"><b>'+code+
                          '</b><span>'+escape(mark['name'])+'</span><time>'+clock(mark['start'])+'</time></button>'+
                          '<small>'+escape(' · '.join(t['name'] for t in clips[1:]))+'</small></li>')
    pcm = decode(target/BASE/'audition.mp3')
    trace = ''
    for i, chunk in enumerate(np.array_split(pcm, 340)):
        amp = round(np.sqrt(np.max(np.abs(chunk)))*112)
        trace += f'M{i*2+1} {52-amp}v{2*amp}'
    data = dict(rooms=rooms, hash=sheet['sha256'], length=sheet['seconds'])
    doc = """<!doctype html>
<!-- Copyright 2026 John Capobianco. Writing and project-controlled media CC BY 4.0. Code Apache-2.0. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>A working day in Iron City · Network Quest</title>
<style>
*{box-sizing:border-box}html{font:1.06rem/1.45 Georgia,serif;color-scheme:dark;background:#071416;color:#fff0cb}
body{margin:auto;max-width:50rem;padding:clamp(.65rem,3vw,1.9rem);overflow-wrap:anywhere}
header,small,footer{color:#adcfcd}header{letter-spacing:.12em;font:700 .84em/1.35 system-ui,sans-serif}
h1,h2,p{margin:.36em 0}h1,h2{line-height:1.03}h1{font-size:clamp(1.85rem,6vw,3.1rem)}
h2{color:#efb66e;font-size:1.58em}p{max-width:64ch}nav{display:flex;align-items:center;gap:.35em;flex-wrap:wrap}
section{position:relative;padding:clamp(.76em,3vw,1.38em);margin:.8em 0 1.3em;border:5px ridge #cc914e;border-radius:.72em;
background:radial-gradient(ellipse at 75% 0,#285357,#0d282b 76%);box-shadow:0 8px 24px #010809,inset 0 0 0 3px #08181b}
section:before,section:after{content:"";position:absolute;top:7px;border-radius:50%;height:8px;width:8px;
background:linear-gradient(47deg,#cc915c,#815525 42%,#38201c 43% 55%,#ffd099 56%,#95602d)}
section:before{left:6px}section:after{right:6px}
#dial{display:block;width:100%;background:#061417;border-radius:.24em;border:1px inset #996635;margin:.7em 0}
audio,select{display:block;width:100%;min-width:0;margin:.7em 0}
:focus-visible{outline:3px solid #fffabb;outline-offset:3px}
button,select,summary,a{cursor:pointer;min-height:46px;max-width:100%;font:inherit}
button,select{padding:.36em .64em;color:inherit;border:1px solid #d6a868;background:#0c2124;border-radius:.24em}
button:hover,select:hover{background:#256365}
button#play{background:linear-gradient(#fff0cb,#eda75e);color:#162322;font-weight:bold}
button#play:hover{background:#ffe7a8}
a,summary{color:#ffe3a1;padding:.55em .24em}a{display:inline-flex;align-items:center}
#caption{min-height:2.9em}#readout{font-variant-numeric:tabular-nums}
ol{padding:0;margin:.3em 0 1em;list-style:none}li{padding:.35em 0 .59em;border-top:1px solid #425b59}
.jump{width:100%;display:flex;flex-wrap:wrap;align-items:baseline;gap:.26em .75em;text-align:left;
background:transparent;border-color:transparent;font-size:1.09em}
.jump span{flex:1 1 12em}.jump b,.jump time{color:#efb66e;font:700 .88em/1.3 system-ui,sans-serif;font-variant-numeric:tabular-nums}
li[aria-current] .jump{background:#193e42;border-left:4px solid #efb66e;text-decoration:underline}
li small{display:block;padding-inline:.8em}footer{border-top:1px solid #40605a;padding:.65em 0}
</style>
</head>
<body>
<header>NETWORK QUEST &nbsp; · &nbsp; MUNICIPAL RECORD OFFICE &nbsp; / &nbsp; VOL. II</header>
<h1>A working day in Iron City</h1>
<p>From the first stamp at Customs to the last mailbag at the Postern. Hear the twelve rooms and forty actions in 104 seconds. The room sound loops two seconds into each stop. Listen for a gap or a click, then follow each action to the end of its sound.</p>
<section aria-label="Listening controls">
<label for="pick">Record</label>
<select id="pick"><option value="all">All twelve rooms · 1:44</option></select>
<svg id="dial" viewBox="0 0 680 104" aria-label="Peaks in the full listening reel" role="img">
<path fill="none" stroke="#d2a76f" stroke-width="1.45" d="TRACE"/>
<line id="needle" x1="0" x2="0" y1="0" y2="104" stroke="#a8fff0" stroke-width="4"/>
</svg>
<audio id="deck" controls preload="none" src="audition.mp3">Use the direct recording link.</audio>
<nav aria-label="Playback"><button id="play" type="button">Play from start</button>
<button id="turn" type="button" hidden>Loop from last 3 s</button><a id="file" href="audition.mp3">Open recording</a></nav>
<aside aria-live="polite"><h2 id="room">Iron City</h2><p id="caption"></p><small id="readout"></small></aside>
<details><summary>Recording SHA-256</summary><small id="hash"></small></details>
</section>
<h2>Stop list</h2>
<p>Select a stop to start the reel there. Choose a single recording above for a whole loop or the sound of an action alone.</p>
<ol>STOPS</ol>
<footer>John Capobianco / Network Quest · 2026 · <a href="NOTICE.md">Credits and editable sources</a></footer>
<script>
const data=DATA
const get=id=>document.getElementById(id)
const deck=get('deck'), pick=get('pick'), items=Array.from(document.querySelectorAll('li'))
let selected=null, previous=null
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
function read(position){
  const room=selected?.room || data.rooms.findLast(r=>r.start<=position)
  const clip=selected?.clip || room.clips[Math.max(0,Math.floor((position-room.start-.225)/2))] || room.clips[0]
  if(clip===previous)return
  previous=clip
  get('room').textContent=room.code+' · '+room.name
  get('caption').textContent=clip.text
  get('readout').textContent=clip.name+' · '+clip.seconds+' s · '+clip.use
  items.forEach((li,i)=>room===data.rooms[i]?li.setAttribute('aria-current','true'):li.removeAttribute('aria-current'))
}
function select(){
  deck.pause()
  deck.loop=false
  const [i,j]=pick.value.split('.').map(Number)
  const room=data.rooms[i]
  selected=room?{room,clip:room.clips[j]}:null
  get('dial').style.display=selected?'none':'block'
  get('turn').hidden=!selected || j!==0
  deck.src=selected?.clip.src || 'audition.mp3'
  get('file').href=deck.getAttribute('src')
  get('hash').textContent=selected?.clip.sha256 || data.hash
  read(0)
}
function play(start,loop=false){
  deck.loop=loop
  deck.currentTime=start
  deck.play().catch(error=>{
    if(error.name!=='AbortError')get('readout').textContent='Recording unavailable. Try the direct recording link.'
  })
}
data.rooms.forEach((room,i)=>{
  const group=document.createElement('optgroup')
  group.label=room.name
  room.clips.forEach((c,j)=>group.append(new Option(room.code+' · '+c.name,i+'.'+j)))
  pick.append(group)
  items[i].querySelector('button').onclick=()=>{
    if(selected){pick.value='all';select()}
    play(room.start)
    deck.focus()
  }
})
deck.ontimeupdate=()=>{
  if(selected)return
  const position=deck.currentTime
  for(const key of ['x1','x2'])get('needle').setAttribute(key,680*position/data.length)
  read(position)
}
pick.onchange=select
get('play').onclick=()=>play(0)
get('turn').onclick=()=>play(selected.clip.seconds-3,true)
select()
</script>
</body></html>
"""
    assert sheet['seconds'] == 104
    target.joinpath(BASE, 'listen.html').write_text(doc.replace('TRACE', trace)
        .replace('STOPS', '\n'.join(list_items)).replace('DATA', json.dumps(data, ensure_ascii=False, indent=2)))


if __name__ == '__main__':
    page()
