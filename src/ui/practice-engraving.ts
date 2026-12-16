// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { Practice, PracticeTurn } from '../state/city-practices';

// Enamel medallions for the room controls. The selected instrument unfolds
// above its actual readings. No question or control depends on the drawing.
const reliefs = {
  sort: '<path fill="#be5c31" d="M19 22C19 16 11 15 13 8C15 1 25 1 27 8C29 15 21 16 21 22Z"/><path d="M9 24H31L36 31H4ZM6 31H34V36H6Z"/><path fill="#ffe4a6" d="M12 20H28V24H12Z"/><path stroke="#fff0cb" d="M16 10Q16 7 19 7"/>',
  loom: '<path d="M2 20L11 8H29L38 20L29 32H11Z"/><path fill="#0a393b" d="M8 20L13 13H27L32 20L27 27H13Z"/><path fill="#f09b4b" d="M14 12H26V28H14Z"/><path stroke="#fff0cb" d="M17 12V28M20 12V28M23 12V28"/>',
  choir: '<path d="M8 31C2 14 18 6 36 4Q35 35 8 31Z" fill="#55b69d"/><path d="M3 36L30 11M12 27L13 16M18 21L29 20M24 16L24 10" fill="none" stroke="#ffda8d" stroke-width="3"/>',
};
export function practiceMark(doc: Document, kind: Practice) {
  const icon = doc.createElementNS('http://www.w3.org/2000/svg','svg');
  icon.setAttribute('aria-hidden','true');
  icon.setAttribute('viewBox','0 0 40 40');
  icon.innerHTML = '<g fill="#efb66e" stroke="#261916" stroke-width="1.8" stroke-linejoin="round">' + reliefs[kind] + '</g>';
  return icon;
}

const ink = '#071e23';
const hub = (x: number, y: number, size: number) =>
  `<g transform="translate(${x} ${y}) scale(${size})">
    <circle r="22" fill="url(#pq-rim)"/><circle r="18" fill="#133e43"/>
    ${Array.from({ length:8 },(_,i) => `<path transform="rotate(${i * 45})" d="M-1 -17H1L3 -6H-3Z" stroke-width=".8" fill="url(#pq-copper)"/>`).join('')}
    <circle r="9" fill="url(#pq-rim)"/><circle r="4" fill="#7b4324"/>
    <path d="M-2 2L2 -2" stroke="#f2b369"/></g>`;

function press(bits: string) {
  const towers = [42,290].map(x => `<g transform="translate(${x} 0)">
    <rect x="-10" y="10" width="20" height="78" rx="4" fill="url(#pq-post)"/>
    <path d="M-14 81H14L18 92H-18ZM-13 42H13V51H-13Z" fill="url(#pq-rim)"/>
    ${hub(0,24,.65)}</g>`).join('');
  const windows = Array.from(bits,(b,i) => `<g transform="translate(${72+i*24} 48)">
    <rect width="21" height="32" rx="3" fill="#071a20"/>
    <rect x="2" y="3" width="17" height="25" rx="3" stroke="${i>=6?'#ffcc70':'#658986'}" fill="${b==='1'?'url(#pq-light)':'#19414a'}"/>
    <text x="10" y="22" text-anchor="middle" stroke="none" fill="${b==='1'?ink:'#fff0cb'}" font-size="17" font-family="monospace">${b}</text></g>`).join('');
  return `<path d="M31 18H301V28H31ZM22 90H310V95H22Z" fill="url(#pq-rim)"/>
    <path d="M145 38C146 27 130 26 136 14Q166 -5 196 14C202 26 186 27 187 38Z" fill="url(#pq-copper)"/>
    <path d="M71 35H261L273 44V85H59V44Z" fill="url(#pq-rim)"/>
    <path d="M66 82H266L271 90H61Z" fill="#833728"/>
    ${towers}${windows}`;
}
function loom(flags: readonly string[]) {
  const posts = [38,294].map(x => `<g transform="translate(${x} 0)">
    <rect x="-16" y="18" width="32" height="71" rx="6" fill="url(#pq-post)"/>
    <path d="M-24 82H24L29 94H-29Z" fill="url(#pq-rim)"/>
    ${hub(0,28,1.1)}${hub(0,65,.69)}</g>`).join('');
  const lamps = flags.map(value => /^(plain|none|10|20|99)$/.test(value) ? value : '').map((f,i) => `<g data-wire="${f}" transform="translate(${97+i*69} 82)">
    <circle r="11" fill="url(#pq-rim)"/><circle r="7.4" fill="${f && f!=='none'?'url(#pq-light)':'#16383f'}"/>
    ${f==='none'?'<path d="M-4 -4L4 4M-4 4L4 -4" stroke="#f7e2b0"/>':
        f==='plain'?'<path d="M-5 0H5" stroke="#1d241a"/>':
        f?`<text x="0" y="3" font-family="system-ui" font-weight="bold" font-size="9" text-anchor="middle" fill="#0b2627" stroke="none">${f}</text>`:''}</g>`).join('');
  return `<path d="M30 17H302M30 64H302M26 85H302" stroke="#41291e" stroke-width="7"/>
    <path d="M30 16H302M30 63H302M26 84H302" stroke="#efb66e"/>
    ${Array.from({length:11},(_,i)=>`<path d="M${72+i*18} 17l20 47" stroke="#99c9b3" stroke-width="1.1"/>`).join('')}
    <path d="M86 40L116 24H218L246 40L218 56H116Z" fill="url(#pq-rim)"/>
    <path d="M105 40L121 31H211L227 40L211 49H121Z" fill="#17363a"/>
    <rect x="136" y="25" width="60" height="30" rx="6" fill="url(#pq-copper)"/>
    <path d="M143 27V53M151 27V53M159 27V53M167 27V53M175 27V53M183 27V53M191 27V53" stroke="#ffdf9e"/>
    ${posts}${lamps}`;
}
function choir() {
  const branches = [0,1].map(side => `<g transform="${side?'translate(332) scale(-1 1)':''}">
    <path d="M158 70Q104 21 35 34M95 39Q89 27 71 19" stroke="#301f17" stroke-width="12" fill="none"/>
    <path d="M158 67Q104 18 35 31M95 37Q89 26 71 17" stroke="url(#pq-rim)" stroke-width="7" fill="none"/>
    <path d="M71 17Q23 -11 8 22Q32 44 71 17Z" fill="url(#pq-leaf)"/>
    <path d="M15 20L65 17M27 19L35 11M36 19L43 24" stroke="#efd58e" fill="none"/>
    ${[41,78,115].map((x,i)=>`<g transform="translate(${x} ${32+i*5})">
    <path d="M0 0V16" stroke="#ffe9ae"/><circle r="4" fill="url(#pq-rim)"/>
    <path d="M-10 18H10L14 ${44-i*6}L0 ${58-i*6}L-14 ${44-i*6}Z" fill="url(#pq-leaf)"/>
    <path d="M-13 25H13V29H-13ZM0 30V${56-i*6}" fill="url(#pq-rim)" stroke="#ffc577"/>
    </g>`).join('')}</g>`).join('');
  return `${branches}<path d="M136 94L155 61V31H177V61L196 94Z" fill="url(#pq-post)"/>
    ${hub(166,52,1.15)}<circle cx="166" cy="52" r="9" fill="url(#pq-light)"/>`;
}

export function practiceMachine(doc: Document, turn: PracticeTurn) {
  const machine = doc.createElementNS('http://www.w3.org/2000/svg','svg');
  machine.setAttribute('viewBox','0 0 332 100');
  machine.setAttribute('aria-hidden','true');
  machine.classList.add('practice-machine');
  function draw(flags: string[] = []) {
    machine.innerHTML = `<defs>
      <linearGradient id="pq-rim" x2="0" y2="1"><stop stop-color="#ffe7a0"/><stop offset=".37" stop-color="#e0a154"/><stop offset=".76" stop-color="#874421"/><stop offset=".98" stop-color="#e1a953"/></linearGradient>
      <linearGradient id="pq-post"><stop stop-color="#573922"/><stop offset=".21" stop-color="#efb66e"/><stop offset=".45" stop-color="#42837f"/><stop offset=".77" stop-color="#175357"/><stop offset="1" stop-color="#0c262c"/></linearGradient>
      <linearGradient id="pq-copper"><stop stop-color="#5f291a"/><stop offset=".38" stop-color="#e4843d"/><stop offset=".49" stop-color="#ffc87b"/><stop offset=".8" stop-color="#a8401b"/></linearGradient>
      <linearGradient id="pq-leaf"><stop stop-color="#132f36"/><stop offset=".47" stop-color="#67c4a7"/><stop offset="1" stop-color="#185056"/></linearGradient>
      <radialGradient id="pq-light"><stop stop-color="#fff7cc"/><stop offset=".72" stop-color="#ffcf69"/><stop offset="1" stop-color="#e57926"/></radialGradient>
      </defs>
      <g stroke="${ink}" stroke-width="2" stroke-linejoin="round">
      <ellipse cx="166" cy="94" rx="160" ry="4" fill="#081c2199" stroke="none"/>
      ${turn.kind==='sort'?press(turn.bits):turn.kind==='loom'?loom(flags):choir()}</g>`;
  }
  draw();
  return { machine, draw };
}
