// Copyright 2026 John Capobianco. Original engravings CC BY 4.0. Code Apache-2.0.
import type { Delivery } from '../domain/neighbor-delivery';

export function letterMark(doc: Document) {
  const art = doc.createElementNS('http://www.w3.org/2000/svg','svg');
  art.setAttribute('viewBox','0 0 48 36');
  art.setAttribute('aria-hidden','true');
  art.innerHTML = '<g stroke="#4f291b" stroke-width="2" stroke-linejoin="round">' +
    '<path fill="#cc813a" d="M2 5H46V33H2Z"/><path fill="#ffe5a4" d="M2 30L24 12L46 30Z"/>' +
    '<path fill="#fff0cb" d="M2 4L24 23L46 4Z"/><circle cx="24" cy="21" r="7" fill="#ae3622"/>' +
    '<path d="M20 19L24 23L28 19" fill="none" stroke="#ffa968"/></g>';
  return art;
}

// The glass shows remaining lifetime, independent of which name is on the
// package. The two arrowheads point back to the observer on the left.
export function timeGlass(doc: Document, row: Delivery['readings'][number]) {
  const art = doc.createElementNS('http://www.w3.org/2000/svg','svg');
  art.setAttribute('viewBox','0 0 294 54');
  art.setAttribute('aria-hidden','true');
  const live = row.remainingSec > 0;
  const symbol = row.neighborId === 'Canopy'
    ? '<path fill="#96efc3" d="M-12 7Q-15-10 12-12Q12 13-9 10Z"/><path d="M-13 14L6-6M-1 1V-5M-6 6H2"/>'
    : '<path fill="#ffd274" d="M-3 10Q0 17 3 10M-12 8Q-7 3-8-3Q-7-14 0-12Q7-14 8-3Q7 3 12 8ZM-12 5H12M-3-15H3"/>';
  // A scoped gradient lets both retained records sit in the same instrument.
  const metal = 'post-metal-' + row.localPort;
  art.innerHTML = `<defs>
    <linearGradient id="${metal}" x2="0" y2="1">
      <stop stop-color="#ffe7a0"/><stop offset=".23" stop-color="#ac5f32"/><stop offset=".46" stop-color="#ffe399"/>
      <stop offset=".76" stop-color="#9c4826"/><stop offset="1" stop-color="#ffc468"/>
    </linearGradient></defs>
    <g fill="url(#${metal})" stroke="#201d1f" stroke-width="2" stroke-linejoin="round">
      <path d="M21 18H272V37H21Z"/><path d="M36 23H262" stroke="#fce2a1"/>
      <path d="M33 13H45V41H33ZM249 13H261V41H249ZM119 12H130V42H119ZM164 12H175V42H164Z"/>
      <rect x="47" y="15" width="70" height="24" rx="10"/><rect x="177" y="15" width="70" height="24" rx="10"/>
      <path d="M57 20H107Q115 27 107 34H57Q49 27 57 20M187 20H237Q245 27 237 34H187Q179 27 187 20" fill="#0b2931"/>
      <path d="M82 22L74 27L82 32M93 22L85 27L93 32M212 22L204 27L212 32M223 22L215 27L223 32" fill="none" stroke="#fff2b4" stroke-width="3"/>
      <path d="M1 13L8 6H29L36 13V41L29 48H8L1 41Z"/>
      <path d="M6 16H30V35H23V39H13V35H6Z" fill="#123136"/>
      <path d="M10 18V25M14 18V25M18 18V25M22 18V25M26 18V25" stroke="#f5ba57"/>
      <circle cx="147" cy="27" r="25"/><circle cx="147" cy="27" r="20" fill="#112930"/>
      <circle cx="147" cy="27" r="16" stroke="#436261" stroke-width="4" fill="none"/>
      <path d="M139 16Q147 11 154 16" stroke="#96e6d0" fill="none" opacity=".7"/>
      <g transform="translate(270 27)"><circle r="23"/><circle r="18" fill="#12454c"/>${symbol}</g>
    </g>`;
  const mark = doc.createElementNS('http://www.w3.org/2000/svg','path');
  mark.setAttribute('fill','none');
  mark.setAttribute('stroke',live ? '#92f9dd' : '#ffc393');
  mark.setAttribute('stroke-width','4');
  mark.setAttribute('stroke-linecap','round');
  mark.setAttribute('d', live ? 'M147 27v-8m0 8 6 3' : 'M140 20l14 14m0-14-14 14');
  art.append(mark);
  if (live) {
    const remaining = doc.createElementNS('http://www.w3.org/2000/svg','circle');
    remaining.setAttribute('cx','147');
    remaining.setAttribute('cy','27');
    remaining.setAttribute('r','16');
    remaining.setAttribute('transform','rotate(-90 147 27)');
    remaining.setAttribute('fill','none');
    remaining.setAttribute('stroke','#ffd081');
    remaining.setAttribute('stroke-width','4');
    remaining.setAttribute('pathLength','1');
    remaining.setAttribute('stroke-dasharray',(row.remainingSec / row.holdSecAtReceipt) + ' 1');
    art.append(remaining);
  }
  return art;
}
