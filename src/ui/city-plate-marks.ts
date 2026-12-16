// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { PlatePair } from './city-plate-readings';

/** Typeset into the blank enamel and paper. All meaningful text is repeated
 * at normal, reflowable size in the adjacent caption or observation list. */
export function setPlateMarks(well: HTMLElement, { slug, labels, marks }: PlatePair[number]) {
  const doc = well.ownerDocument;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 576 384');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('text-anchor', 'middle');
  svg.setAttribute('font-family', 'Menlo,monospace');
  svg.setAttribute('font-weight', 'bold');
  const ink = '#301d14', gold = '#ffe5a4';
  function print(value: string, x: number, y: number, size: number, angle = 0, color = ink) {
    const label = doc.createElementNS(ns, 'text');
    label.setAttribute('transform', 'translate(' + x + ' ' + y + ') rotate(' + angle + ')');
    label.setAttribute('font-size', String(size));
    label.setAttribute('fill', color);
    label.textContent = value;
    svg.append(label);
  }
  function path(shape: string, transform: string, fill: string) {
    const p = doc.createElementNS(ns,'path');
    p.setAttribute('d', shape);
    p.setAttribute('transform', transform);
    p.setAttribute('fill', fill);
    svg.append(p);
  }
  switch (slug) {
    case 'receiving-instrument':
      print(labels![0]!,231,174,34);
      print(labels![1]!,443,158,23,0,gold);
      break;
    case 'two-byte-letter':
      print(labels![0]!,210,215,41);
      print(labels![1]!,351,211,47);
      break;
    case 'first-octet-proof':
      // Print one block per bit. The last pair are U/L and I/G.
      labels!.forEach((bit,i) => {
        const x = 186 + 34*i, y = 226 + 2.7*i;
        path('M-15 -22H15V22H-15Z','translate(' + x + ' ' + y + ') rotate(5)',i >= 6 ? '#ffca6a' : '#ffe9bd');
        print(bit,x,y+10,34,5);
      });
      break;
    case 'station-move-slip':
      print(labels![0]!,140,175,22,6);
      print(labels![1]!,416,199,23,6);
      print('B',274,236,36,6);
      break;
    case 'two-ledgers':
      print('ARP',127,208,40,-9,gold);
      print('FDB',313,218,44,-8);
      break;
    case 'gateway-dispatch':
      print('MAC',309,220,42,-7,gold);
      break;
    case 'jack-assignment':
      // Keep the contacts countable even at loupe scale.
      for (const [x,y] of [[185,183],[367,188]] as const) {
        const transform = 'translate(' + x + ' ' + y + ')';
        path('M-1 -4H44V21H-1Z',transform,'#29180e');
        for (let i=0;i<8;i++) path('M6 0h2L3 19H0Z',transform + ' translate(' + 5*i + ' 0)','#edb051');
      }
      break;
    case 'two-native-settings':
      print(labels![0]!,129,176,39,-6,gold);
      print(labels![1]!,447,176,39,6,gold);
      break;
    case 'work-order-diagram':
      print(labels![0]!,144,266,32,1);
      print(labels![1]!,448,279,32,1);
      break;
    case 'radio-observation-ticket':
      print(labels![0]!,83,311,34,10);
      print(labels![1]!,478,357,42,9);
      break;
    case 'lower-span-report':
      if (marks.length === 3) print(marks.join(' '),292,112,42,5,gold);
      break;
    case 'bundle-member-sheet':
      print('Po7',436,126,36);
      break;
    case 'hearing-papers':
      print('XI',301,229,53);
      break;
    case 'frontier-envelope':
      print('IPv4',285,162,36,-3);
      print('MAC',295,279,37,-1);
      break;
    default: return;
  }
  well.append(svg);
}
