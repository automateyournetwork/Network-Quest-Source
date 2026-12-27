// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { engraving } from '../../ui/frame-ornaments.ts';
import type { TranscriptStep } from '../../domain/network/transcript.ts';
import type { packetView } from './packet-view.ts';

const ink = '#061c23', pine = '#115454', glass = '#7cdac6', brass = '#f6b45e', honey = '#efc47b',
  ivory = '#fff1bf', parchment = '#ffda92', shade = '#843b25', wax = '#c33727', red = '#ff7350';

/** Original graybox engraving. The SVG is decorative, all observations belong to HTML. */
export function packetArt(doc: Document, step: TranscriptStep, view: ReturnType<typeof packetView>) {
  const { pose, mark, arp } = view;
  const cuts: [string, string, number?][] = [];
  // The two watchtowers of the Postern or the hanging lanterns of the Dominion.
  if (step.family === 'ipv6') {
    cuts.push(
      [glass, 'M4 14Q31 0 55 14T107 14T159 14T217 14M28 8v31m164-36v23', 1.5],
      [pine, 'M11 46l17-13 16 13-4 36-12 14-12-14zM174 34l18-14 17 14-5 36-12 16-13-16z'],
      [glass, 'M15 49l13-11 12 11-4 29-8 10-8-10zM178 36l14-11 13 11-4 31-9 12-9-12z'],
      [ivory, 'M21 55l7-10 7 10-7 22zM185 42l7-10 7 10-7 23z'],
      [brass, 'M13 48h30M18 80h20M176 35h31M182 69h20', 3],
    );
  } else {
    cuts.push(
      [pine, 'M1 89l36-52 26 32 36-49 41 51 17-29 18 19 11-13 32 41v25H1z'],
      [glass, 'M23 57l14-20 13 16-9-4-4 4-5-4zM81 45l18-25 15 18-9-3-6 5-6-6zM147 59l10-17 14 16-11-6-4 4-3-2z'],
      [ink, 'M3 112V69l13-31 13 31v43h-4V78H9v34zM182 112V61l15-34 15 34v51h-4V70h-21v42z'],
      [brass, 'M3 69h26M182 61h30M197 33V12h15l-5 4 5 5h-15', 2],
      [ivory, 'M14 58h4v8h-4zM195 46h4v11h-4z'],
    );
  }
  cuts.push(
    [ink, 'M0 115Q52 98 102 110T220 105v20H0z'],
    [brass, 'M1 112h39m140 0h39M16 108l4 4-4 4-4-4zM204 108l4 4-4 4-4-4z', 1.5],
    [ivory, 'M47 4l2 7 7 2-7 2-2 7-2-7-7-2 7-2zM170 17l1 5 5 1-5 2-1 5-2-5-5-2 5-1z'],
  );
  if (pose === 'sent') cuts.push(
    [ivory, 'M75 69Q44 43 6 44l14 18 26 7H21l16 14 32 2zM145 69q31-26 69-25l-14 18-26 7h25l-16 14-32 2z'],
    [brass, 'M25 57l33 12m-20 7 24 3M195 57l-33 12m20 7-24 3', 3],
  );
  const closed = pose === 'sealed' || pose === 'sent';
  if (closed || pose === 'opening') {
    cuts.push(
      [ink, 'M49 37h122l4 5v73H45V42z'],
      [honey, 'M49 41h122v70H49z'],
      [shade, 'M48 42l62 43 62-43v-5H48z'],
      [parchment, 'M50 110l59-45 61 45z'],
      [shade, 'M49 110l60-45 62 45', 2],
    );
    if (closed) {
      cuts.push(
        [shade, 'M48 42h124l-62 49z'],
        [ivory, 'M49 40h122l-61 44z'],
        [parchment, 'M56 44h108l-54 37z'],
        [shade, 'M94 84l-2 22 11-6 6 7 2-19 8 19 10-7-6-18z'],
        [wax, 'M92 81l4-10 12-6 14 4 6 9-3 15-14 5-14-5z'],
        [red, 'M97 79q3-14 20-9', 3],
        [ivory, 'M110 72l3 6 7 2-7 3-3 7-3-7-7-3 7-2z'],
      );
    } else cuts.push(
      [ivory, 'M47 41l63-35 63 35z'],
      [honey, 'M54 40l56-29 51 29z'],
      [parchment, 'M66 28h88v44l-44 26-44-26z'],
      [shade, 'M77 39h66M77 49h36M77 59h53', 2],
      [wax, 'M72 74l13-6-4 11 6 3-8 14-11-5-1-12zM144 74l-11-6 4 11-6 3 8 14 11-5 1-12z'],
      [ivory, 'M95 80l6 5m10-9v8m8 2 7-6', 2.5],
    );
  } else if (mark) cuts.push(
    [ink, 'M57 16h104l6 8v80l-7 10H50l-6-9V92h13z'],
    [honey, 'M61 20h98l4 5v80l-3 5H61z'],
    [parchment, 'M61 20h84l8 7v73h-12l-4-7H61z'],
    [ivory, 'M59 22h87l-1 67H59z'],
    [shade, 'M70 34h63M70 40h45M70 78h63M70 83h37', 1.7],
    [parchment, 'M48 96h89l3 10 5 4H53l-5-5z'],
    [ivory, 'M52 99h82', 2],
    [brass, 'M63 29l3-4 4 4-4 3zM133 29l3-4 4 4-4 3z'],
  );
  if (arp) cuts.push(
    [ink, 'M132 68h75v48h-75z'], [glass, 'M136 72h67v40h-67z'],
    [pine, 'M136 73l34 25 33-25m-66 38 24-18m18 0 23 18', 2],
    [ink, 'M151 83h37v22h-37z'],
  );
  if (pose === 'stopped') cuts.push(
    [ink, 'M88 29h46l20 21v41l-20 20H88L67 91V50z'],
    [wax, 'M91 34h40l18 18v37l-18 17H91L72 89V52z'],
    [ivory, 'M95 54l31 31m0-31L95 85', 8],
  );
  if (pose === 'empty') cuts.push([brass, 'M85 75q1-30 25-30h31m-12-13 13 13-13 13', 6]);
  const svg = engraving(doc, '0 0 220 126', cuts);
  const label = (text: string, x: number, y: number, size: number, color: string) => {
    const node = doc.createElementNS('http://www.w3.org/2000/svg', 'text');
    node.setAttribute('x', String(x));
    node.setAttribute('y', String(y));
    node.setAttribute('text-anchor', 'middle');
    node.setAttribute('fill', color);
    node.setAttribute('font-size', String(size));
    node.textContent = text;
    svg.append(node);
  };
  if (mark && pose !== 'stopped') label(mark, closed ? 110 : 102, closed ? 57 : 69, closed ? 16 : mark.length > 4 ? 20 : 25, ink);
  if (arp) label('ARP', 170, 99, 15, ivory);
  return svg;
}
