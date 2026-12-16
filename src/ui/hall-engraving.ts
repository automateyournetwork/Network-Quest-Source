// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import hall from '../../content/spec002/rooms/C11.json';

// These are the cabinet's bright duplicate dial faces. The complete
// inscription is available as live text on the station and in the notebook.
function engrave(doc: Document, cls: string, viewBox: string, ink: string) {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox',viewBox);
  svg.setAttribute('aria-hidden','true');
  svg.classList.add(cls);
  svg.innerHTML = ink;
  return svg;
}

const brass = '<linearGradient id="hearingBrass"><stop stop-color="#874524"/><stop offset=".17" stop-color="#eaaa57"/><stop offset=".29" stop-color="#ffe29a"/><stop offset=".53" stop-color="#b36332"/><stop offset=".79" stop-color="#662b19"/><stop offset="1" stop-color="#e7974b"/></linearGradient>';
const iron = '<linearGradient id="hearingIron"><stop stop-color="#091923"/><stop offset=".23" stop-color="#325960"/><stop offset=".55" stop-color="#19323e"/><stop offset=".87" stop-color="#0d2229"/><stop offset="1" stop-color="#57797b"/></linearGradient>';
const amber = '<radialGradient id="hearingAmber" cx=".38" cy=".29" r=".76"><stop stop-color="#fffadb"/><stop offset=".43" stop-color="#ffd371"/><stop offset=".8" stop-color="#f59c3c"/><stop offset="1" stop-color="#93381a"/></radialGradient>';
const glass = '<radialGradient id="hearingGlass" cx=".38" cy=".29" r=".76"><stop stop-color="#f6ffef"/><stop offset=".43" stop-color="#99ffe8"/><stop offset=".8" stop-color="#42ccbb"/><stop offset="1" stop-color="#0d524e"/></radialGradient>';

export function messengerCabinet(doc: Document, stations = hall.stations) {
  function dial(x: number, port: typeof hall.stations.messenger) {
    const color = port.vid === 10 ? 'Glass' : 'Amber';
    return '<g transform="translate(' + x + ' 148)">' +
      '<circle r="93" cy="5" fill="#081a23"/><circle r="92" fill="url(#hearingBrass)"/>' +
      '<circle r="82" fill="#123137"/><circle r="77" stroke="#dda15a" stroke-width="3" stroke-dasharray="2 15" fill="none"/>' +
      '<circle r="68" stroke="#7f4325" stroke-width="8" fill="url(#hearing' + color + ')"/>' +
      '<path d="M-54-13Q-44-51-5-54" fill="none" stroke="#fffbd0" opacity=".79" stroke-width="7"/>' +
      '<text text-anchor="middle" y="10" font-size="68" stroke="none" fill="#132a30">' + port.vid + '</text>' +
      '<text text-anchor="middle" y="39" font-size="20" letter-spacing="3" stroke="none" fill="#1b3637">VLAN</text>' +
      '<rect x="-42" y="58" width="84" height="42" rx="7" fill="#182f33" stroke="#eab466" stroke-width="3"/>' +
      '<text text-anchor="middle" y="90" font-size="35" stroke="none" fill="#fff1d3">' + port.port + '</text></g>';
  }
  const socket = '<path d="M-56 62h15v208h-15zM-60 77h23v14h-23zM-60 237h23v14h-23z" fill="url(#hearingBrass)"/>' +
    '<path d="M-56 142q-49 42 0 77" fill="none" stroke-width="18"/><path d="M-59 142q-49 42 0 77" fill="none" stroke="#c57841" stroke-width="9"/>' +
    '<path d="M-66 262h61v61h-61zM-71 308h72v22h-72z" fill="url(#hearingIron)"/>' +
    '<circle cx="-48" cy="124" r="15" fill="url(#hearingBrass)"/><circle cx="-48" cy="124" r="7" fill="#193038"/>';
  const hat = '<path d="M-20 62H40Q62 62 65 30h126" stroke-width="21" fill="none"/>' +
    '<path d="M-20 60H40Q61 60 65 27h126" stroke="#cb8141" stroke-width="11" fill="none"/>' +
    '<path d="M-20 57H40Q60 57 65 24h126" stroke="#ffdc90" stroke-width="4" fill="none"/>';
  const { messenger, gateway, comparison, spare } = stations;
  function mark(x: number, jack: typeof comparison | typeof spare) {
    return '<g transform="translate(' + x + ' 278)"><rect x="-80" y="-21" width="163" height="42" rx="6" fill="#081e26" stroke="#b67d42" stroke-width="2"/>' +
      '<circle cx="-57" r="12" fill="' + (jack.mac ? 'url(#hearingAmber)' : '#20282a') + '" stroke="#b67d42"/>' +
      '<text text-anchor="middle" x="10" y="10" font-size="29" fill="#fff2cc" stroke="none">' + jack.port + ' · ' + jack.vid + '</text></g>';
  }
  const art = engrave(doc,'hall-cabinet','0 0 566 364',
    '<defs>' + brass + iron + amber + glass + '</defs>' +
    '<ellipse cx="283" cy="338" rx="264" ry="22" fill="#0a181ce0"/>' +
    '<g stroke="#231c1a" stroke-width="5" stroke-linejoin="round" font-family="Georgia,serif" font-weight="bold">' +
    '<g transform="translate(90)">' + hat + socket + '</g><g transform="translate(476) scale(-1 1)">' + hat + socket + '</g>' +
    '<path fill="url(#hearingIron)" d="M67 94 103 58h360l36 36v231H67z"/>' +
    '<path stroke="#c88d53" d="M80 285V100l28-30h350l28 30v185" fill="none"/>' +
    '<rect x="179" y="8" width="208" height="53" rx="7" fill="url(#hearingBrass)"/><rect x="186" y="13" width="194" height="40" rx="6" fill="#0b3436"/>' +
    '<text text-anchor="middle" x="283" y="42" font-size="25" textLength="166" lengthAdjust="spacingAndGlyphs" fill="#fff0cb" stroke="none" letter-spacing="1">MESSENGER</text>' +
    dial(177,messenger) + dial(389,gateway) +
    '<path d="M281 93v134" stroke-width="16"/><path d="M281 93v134" stroke="#ce8741" stroke-width="5"/>' +
    '<circle cx="282" cy="149" r="25" fill="url(#hearingBrass)"/><circle cx="282" cy="149" r="17" fill="#2f2220"/>' +
    '<path d="M273 144h18m-18 10h18' + (messenger.vid === gateway.vid ? '' : 'm-13 5 9-20') + '" stroke="#ffc461"/>' +
    '<path d="M104 251h358l19 49H85z" fill="url(#hearingBrass)"/>' + mark(177,comparison) + mark(389,spare) +
    '<path d="M52 304h462v26H52zM84 330h395v10H84z" fill="url(#hearingIron)"/>' +
    '<path d="M64 317H505" stroke="#e3a14e" stroke-width="7" stroke-dasharray="5 34" stroke-linecap="round"/>' +
    '<path d="M241 325q-35 58-100 7Q83 290 37 338" fill="none" stroke-width="16"/>' +
    '<path d="M241 322q-35 58-100 7Q83 287 37 335" fill="none" stroke="#d27a2b" stroke-width="7"/>' +
    '<path d="M226 316h28v13h-28z" fill="url(#hearingBrass)"/></g>');
  return art;
}

export function hallCrew(doc: Document, works: boolean) {
  const boot = '<path d="M-22-56L-23-16q-12 0-13 9v3h29l4-49" fill="#162b37"/>' +
    '<path d="M-27-25h21v8h-21z" fill="#8e4826"/><path d="M-27-24h20" stroke="#efb66e"/>' +
    '<path d="M-25-19v8l-8 6H-8v-14z" fill="#72432a"/>';
  function figure(x: number, y: number, hat: boolean, flip = false) {
    const suit = hat ? '#b95125' : '#1b6a6e';
    const skin = flip ? '#ecaa6e' : '#aa5932';
    const uniform = hat
      ? '<path d="M-25-95q0-31 23-31t23 29z" fill="#e79f36"/>' +
        '<path d="M-8-128h11l6 25h-19z" fill="#ffcf65"/><path d="M-28-100h60v8h-60z" fill="#d68128"/>' +
        '<path d="M-22-111l6-7" stroke="#ffdf91"/><path d="M-32-107h9v16h-9z" fill="#623820"/>'
      : '<path d="M-27-96q-14-28-1-30l47 5q10 0 3 20l-14 8z" fill="#0d585b"/>' +
        '<path d="M-23-106l49-3v11l-49 3z" fill="#cf7942"/><path d="m5-99 13 3 21-7-15-4z" fill="#172833"/>' +
        '<path d="M-10-108q-30-2-32-28l14 9-8-16q33 15 32 31z" fill="#ffe5a2"/><circle cx="-9" cy="-108" r="6" fill="#e5a450"/>';
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + (flip ? '-1' : '1') + ' 1)">' +
      '<ellipse rx="46" ry="7" fill="#0b1b22cc" stroke="none"/>' + boot + '<g transform="scale(-1 1)">' + boot + '</g>' +
      '<path d="M-25-74q22-13 46 0l7 44-56-1z" fill="' + suit + '"/>' +
      '<path d="M-19-75h9v19h20v-20h7v45h-35z" fill="#173842"/>' +
      '<path d="M-25-45h50v9h-50z" fill="#71321e"/><path d="M-2-46h13v9H-2z" fill="#f9c96b"/>' +
      '<path d="M-18-82h31l6 9-20 11-17-8z" fill="#f6c15a"/>' +
      '<path d="M-22-99q-4 26 24 24 22-2 19-28z" fill="' + skin + '"/><circle cx="-18" cy="-87" r="6" fill="' + skin + '"/>' +
      '<path d="M-4-82q10 5 14-1" stroke="#5f291a" stroke-width="2" fill="none"/>' +
      uniform + '<g fill="#f4ba63"><circle cx="-4" cy="-92" r="9"/><circle cx="15" cy="-92" r="8"/></g>' +
      '<g fill="#9adbd1" stroke="#19272f"><circle cx="-4" cy="-92" r="5"/><circle cx="15" cy="-92" r="4"/></g>' +
      '<path d="M-24-73q-18 6-7 23l16 3 3-14h-8l3-9M19-75q13 1 14 14h-14l-3-5" fill="' + suit + '"/>' +
      '<path d="M-22-58h11v14h-12zM20-63h14v12H20z" fill="#dc9658"/></g>';
  }
  const letter = '<path fill="#603521" d="M95 67h58l11 44h-62z"/><path fill="#ffe3a2" d="M97 63h60v40H97z"/>' +
    '<path d="m97 65 30 24 30-24" fill="#fff3c1"/><circle cx="128" cy="86" r="8" fill="#bd432b" stroke="#7d301a"/>' +
    '<path d="M124 86h8" stroke="#f9bd63"/><path d="m90 88 12-2 4 13-10 5z" fill="#d0924c"/>';
  const trolley = '<ellipse cx="120" cy="155" rx="108" ry="7" fill="#091f26ba" stroke="none"/>' +
    '<path d="M16 127h210v14H16z" fill="#94502a"/><g fill="#203a3c"><circle cx="57" cy="145" r="12"/><circle cx="182" cy="145" r="12"/></g>' +
    '<g fill="#dd9050"><circle cx="57" cy="145" r="6"/><circle cx="182" cy="145" r="6"/></g>' +
    '<path d="M24 123 58 86h124l34 37h-192zm34-37 33 37 29-37 31 37 31-37" fill="#0e292ec5" stroke-width="11"/>' +
    '<path d="M24 121 58 84h124l34 37h-192zm34-37 33 37 29-37 31 37 31-37" fill="none" stroke="#efaa58" stroke-width="6"/>' +
    '<path d="M51 82v42m135-42v42" stroke="#0e2429" stroke-width="11"/><path d="M51 88v31m135-31v31" stroke="#80c4b2"/>';
  return engrave(doc,'hall-crew',works ? '0 0 241 168' : '43 0 141 168',
    '<g stroke="#191f22" stroke-width="3.5" stroke-linejoin="round">' +
      (works ? figure(74,141,true) + figure(174,138,true,true) + trolley : figure(112,153,false) + '<g transform="translate(16 26) scale(.86)">' + letter + '</g>') +
    '</g>');
}

/** The clerk's physical closure order. The lever stays in the upper detent
 * throughout review. Only a signed isolation replaces the live gauges. */
export function shutdownLever(doc: Document) {
  return engrave(doc,'hall-shutoff','0 0 394 95',
    '<defs><linearGradient id="leverRim" x2="0" y2="1">' +
    '<stop stop-color="#fce4af"/><stop offset=".3" stop-color="#d89859"/><stop offset=".68" stop-color="#8f4c27"/><stop offset="1" stop-color="#e6b469"/></linearGradient></defs>' +
    '<g stroke="#071b22" stroke-width="3" stroke-linejoin="round">' +
    '<path d="M9 54H383v25H9z" fill="#071921"/><path d="M9 59H382" stroke="#daa85f" stroke-width="3"/>' +
    '<path d="M14 69H379" stroke="#8eb5a5" stroke-dasharray="5 14" stroke-width="5"/>' +
    '<path d="M104 14H290L304 72L288 88H104L89 72Z" fill="url(#leverRim)"/>' +
    '<rect x="109" y="24" width="175" height="54" rx="9" fill="#173538"/>' +
    '<rect x="121" y="35" width="151" height="31" rx="15" fill="#0a1821" stroke="#bc8548"/>' +
    '<path d="M169 43v14m19-14v14m19-14v14m19-14v14" stroke="#577574"/>' +
    '<circle cx="142" cy="50" r="19" fill="url(#leverRim)"/><circle cx="142" cy="50" r="13" fill="#174b52"/>' +
    '<path d="M138 54L123 12h17l8 38z" fill="url(#leverRim)"/>' +
    '<rect x="105" y="3" rx="8" width="51" height="19" fill="#a74d2b"/><path d="M111 9h37" stroke="#ffda8d"/>' +
    '<g fill="url(#leverRim)"><circle cx="29" cy="66" r="12"/><circle cx="365" cy="66" r="12"/></g>' +
    '<path d="M24 69l9-6m328 6 9-6"/><path d="M244 43l14 14m0-14-14 14" stroke="#eabe79"/></g>');
}

export function sealedPostern(doc: Document) {
  const pier = '<path d="M18 132h61v175H18z" fill="url(#hearingIron)"/>' +
    '<path d="M12 116h74v25H12zM9 296h79v23H9z" fill="url(#hearingBrass)"/>' +
    '<path d="M36 141v153m24-153v153" stroke="#7b9289" stroke-width="3"/>' +
    '<path d="M23 168h52v82H23z" fill="#101b21"/><rect x="29" y="173" width="40" height="64" rx="18" fill="url(#hearingAmber)"/>' +
    '<path d="M17 184h64m-64 38h64m-32-50v69" stroke="#452916"/>' +
    '<g fill="#eab466"><circle cx="29" cy="128" r="6"/><circle cx="68" cy="128" r="6"/>' +
    '<circle cx="29" cy="307" r="6"/><circle cx="68" cy="307" r="6"/></g>';
  const bolt = '<circle r="11" fill="#56331d"/><circle r="7" fill="#efb66e" stroke="#080f18" stroke-width="3"/><path d="M-4 3L4-3" stroke-width="3"/>';
  const bars = Array.from({length:9},(_,i) => '<path d="M' + (134+i*37) + ' 25v246l9 22 9-22V25z" fill="url(#hearingIron)"/>').join('');
  return engrave(doc,'hall-cabinet','0 0 566 364',
    '<defs>' + brass + iron + amber +
    '<clipPath id="portcullis"><path d="M95 301V162Q109 38 283 32Q457 38 471 162V301Z"/></clipPath></defs>' +
    '<ellipse cx="283" cy="332" rx="270" ry="25" fill="#071821e0"/>' +
    '<g stroke="#07131b" stroke-linejoin="round" stroke-width="6">' +
    '<path d="M60 324V158Q81 14 283 11Q485 14 506 158V324Z" fill="url(#hearingIron)"/>' +
    '<path d="M82 313V161Q97 32 283 29Q469 32 484 161V313" stroke="#d59b58" stroke-width="7" fill="none"/>' +
    '<g clip-path="url(#portcullis)"><rect x="85" width="410" height="305" fill="#071f25"/>' +
    '<path d="M95 244L471 68M95 68L471 244" stroke="#946039" stroke-width="19"/>' + bars +
    '<path d="M89 104H478v24H89zM89 236H478v20H89z" fill="url(#hearingBrass)"/>' +
    '<path d="M112 115h340m-340 130h340" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 22"/></g>' +
    '<g transform="translate(14)">' + pier + '</g><g transform="translate(552) scale(-1 1)">' + pier + '</g>' +
    '<path d="M28 318h510l14 22H14Z" fill="url(#hearingIron)"/><path d="M40 308H526" stroke="#d7a25d" stroke-width="7"/>' +
    '<rect x="90" y="136" width="386" height="100" rx="12" fill="url(#hearingBrass)"/>' +
    '<rect x="100" y="145" width="366" height="82" rx="8" fill="#0d282b"/>' +
    '<text text-anchor="middle" x="283" y="203" fill="#fff0cb" font-family="Georgia,serif" font-weight="bold" font-size="53" letter-spacing="4" stroke="none">CLOSED</text>' +
    '<g transform="translate(122 185)">' + bolt + '</g><g transform="translate(444 185)">' + bolt + '</g>' +
    '<path d="M251 74V56a32 32 0 0 1 64 0v18" stroke="#0b151b" stroke-width="21" fill="none"/>' +
    '<path d="M251 74V56a32 32 0 0 1 64 0v18" stroke="#e8ac5c" stroke-width="12" fill="none"/>' +
    '<rect x="235" y="64" width="96" height="74" rx="9" fill="url(#hearingBrass)"/>' +
    '<path d="M277 104a13 13 0 1 1 12 0l6 17h-24z" fill="#0b2027"/></g>');
}
