// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { Paper } from '../state/hearing-docket';

// Local engraving plates only. The inscriptions sit in the HTML beside each
// plate so an unavailable illustration can't hide a fact or an action.
function plate(doc: Document, view: string, ink: string) {
  const art = doc.createElementNS('http://www.w3.org/2000/svg','svg');
  art.setAttribute('viewBox',view);
  art.setAttribute('aria-hidden','true');
  art.innerHTML = ink;
  return art;
}

export function docketMark(doc: Document, key: Paper, courier: boolean) {
  const drawing = {
    ports:'<path fill="#eabb76" d="M6 17h52v27H6z"/><path d="M9 21h46M11 40h42"/>' +
      [16,32,48].map(x => '<circle fill="#286262" cx="' + x + '" cy="30" r="6"/><circle fill="#ffde82" cx="' + x + '" cy="30" r="2"/>').join('') +
      '<path d="M16 36v12q0 9 8 9t8-9V36m16 0v12q0 7 9 7"/>',
    address:'<path fill="#fcebc1" d="M15 18 44 5l10 20"/>' +
      '<path fill="#e9c489" d="M5 22h54v32H5z"/><path d="m5 54 23-20h9l22 20"/>' +
      '<path fill="#ffedba" d="m5 22 27 21 27-21z"/><circle cx="32" cy="41" r="7" fill="#a84026"/>',
    job:courier
      ? '<path d="M5 36h54L47 51H16z" fill="#39888a"/><path d="M31 6v30M35 8l19 22H35zM26 13 10 30h16z" fill="#ffedba"/>' +
        '<path d="M4 54q6 6 14 0t14 0 14 0 14 0"/>'
      : '<path d="M3 43h58v7H3zM12 51h7v9h-7zM45 51h7v9h-7z" fill="#eab66f"/>' +
        '<path d="M8 42 21 14h22l13 28M21 14l11 28 11-28M21 14v28m22-28v28" fill="none" stroke-width="3"/>' +
        '<circle cx="21" cy="14" r="5" fill="#eaac5c"/><circle cx="43" cy="14" r="5" fill="#eaac5c"/>',
  };
  return plate(doc,'0 0 64 64','<g stroke="#48291a" stroke-width="2" stroke-linejoin="round" fill="none">' + drawing[key] + '</g>');
}

export function pressEngraving(doc: Document) {
  const rib = '<path fill="url(#pressIron)" d="M90 352v-166a148 134 0 1 1 296 0v166h-37V181a111 95 0 0 0-222 0v171z"/>' +
    '<path d="M98 339V185a140 125 0 0 1 280 0v154" stroke="#dfaa67" stroke-width="3" fill="none"/>' +
    '<path d="M114 312V185a124 110 0 0 1 248 0v127" stroke="#bb7d44" stroke-width="8" stroke-dasharray="3 20" stroke-linecap="round" fill="none"/>';
  const hinge = '<path fill="url(#pressBrass)" d="M73 293h69v21H73zM85 313h48v33H85zM68 345h78v25H68z"/>' +
    '<circle cx="108" cy="180" r="32" fill="url(#pressBrass)"/><circle cx="108" cy="180" r="22" fill="#183236"/>' +
    '<path d="M91 180h34m-17-17v34" stroke="#af7d4b" stroke-width="5"/><circle cx="108" cy="180" r="9" fill="#ffe19f"/>' +
    '<path fill="url(#pressBrass)" d="M66 188h14v93H66zM62 193h22v9H62zM62 264h22v9H62z"/>';
  const lamp = '<path d="M13 39H97" stroke="#351c13" stroke-width="14"/><path d="M13 36H97" stroke="#dfa663" stroke-width="5"/>' +
    '<path d="M35 73V37" stroke="#dfaa67" stroke-width="4" stroke-dasharray="7 4"/>' +
    '<circle cx="35" cy="100" r="82" fill="url(#pressGlow)" stroke="none"/><path fill="#ffe498" d="M14 84h43l-6 40H20z"/>' +
    '<path fill="url(#pressBrass)" d="M6 85q29-45 58 0zM17 123h37v8H17z"/>' +
    '<path stroke="#684228" stroke-width="3" d="M25 85l4 38m16-38-4 38"/>';
  const clip = '<path fill="url(#pressBrass)" d="M-7 259H7v32H-7z"/><circle cy="258" r="11" fill="#c66733"/><circle cy="255" r="5" fill="#ffdc8c"/>';
  const art = plate(doc,'0 0 476 405',
    '<defs><linearGradient id="pressBrass"><stop stop-color="#7f4725"/><stop offset=".28" stop-color="#fff2bc"/><stop offset=".5" stop-color="#d99d53"/><stop offset=".8" stop-color="#7f3e23"/><stop offset="1" stop-color="#cf8a41"/></linearGradient>' +
    '<linearGradient id="pressIron"><stop stop-color="#12262e"/><stop offset=".4" stop-color="#466466"/><stop offset=".5" stop-color="#214344"/><stop offset=".83" stop-color="#0d2b32"/><stop offset="1" stop-color="#425457"/></linearGradient>' +
    '<radialGradient id="pressGlass"><stop stop-color="#ffc95b"/><stop offset=".58" stop-color="#f8a243"/><stop offset=".83" stop-color="#a6501f"/><stop offset="1" stop-color="#512316"/></radialGradient>' +
    '<radialGradient id="pressGlow"><stop stop-color="#ffd674"/><stop offset="1" stop-color="#ebac4a" stop-opacity="0"/></radialGradient></defs>' +
    '<ellipse cx="238" cy="376" rx="228" ry="23" fill="#06151a" opacity=".65"/>' +
    '<g stroke="#211e1c" stroke-width="4" stroke-linejoin="round">' +
    '<path d="M106 115h264v237H106z" fill="#0b20299f"/>' + rib +
    '<path d="M106 179H370" stroke-width="19"/><path d="M106 175H370" stroke="#c69456" stroke-width="6"/>' +
    hinge + '<g transform="translate(476) scale(-1 1)">' + hinge + '</g>' +
    '<path fill="url(#pressBrass)" d="M203 28h70v98h-70zM173 55h130v32H173zM179 11h118v23H179z"/>' +
    '<path d="M187 15 393 35" stroke="#231b1a" stroke-width="15"/><path d="M187 12 393 32" stroke="#eba756" stroke-width="5"/>' +
    '<circle cx="398" cy="35" r="22" fill="url(#pressGlass)"/>' +
    '<circle cx="238" cy="176" r="78" fill="url(#pressBrass)"/><circle cx="238" cy="176" r="66" fill="url(#pressIron)"/>' +
    '<circle cx="238" cy="176" r="60" stroke="#e4bd7b" stroke-dasharray="2 8" stroke-width="6" fill="none"/>' +
    '<circle cx="238" cy="176" r="51" fill="url(#pressGlass)"/><path d="M203 169q8-36 45-30" stroke="#ffecb1" stroke-width="9" fill="none"/>' +
    '<path d="M212 201q23 17 52-1" stroke="#ffc674" stroke-width="4" fill="none"/>' +
    '<path fill="#673824" d="M133 287h210l44 64H89z"/><path fill="#f8d799" d="M117 333l26-57 95 7 94-7 27 57-121 10z"/>' +
    '<path d="M238 283v60m-90-43 71 5m-75 5 75 5m-80 5 80 6m38-20 69-5m-69 15 76-5m-76 15 48-4" stroke="#9b6234" stroke-width="3"/>' +
    [169,238,307].map(x => '<g transform="translate(' + x + ')">' + clip + '</g>').join('') +
    '<path d="M48 347h380v27H48z" fill="url(#pressIron)"/><path stroke="#edb76b" d="M56 352h361"/>' +
    '<path d="M76 376h68v11H76zM332 376h68v11h-68z" fill="url(#pressBrass)"/>' +
    '</g><g stroke="#331e16" stroke-width="3" transform="translate(0 99)">' + lamp + '<g transform="translate(476) scale(-1 1)">' + lamp + '</g></g>');
  art.classList.add('city-machine','docket-press');
  return art;
}
