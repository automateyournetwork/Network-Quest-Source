// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { table } from './hall-reader.ts';
import './runes.css';

// The spoken names keep b, d and e apart when an address is read aloud.
const spoken = ['zero','one','two','three','four','five','six','seven','eight','nine',
  'alfa','bravo','charlie','delta','echo','foxtrot'];
export const runeColumns = ['Digit','Rune and name','Binary','Value'];
export const runeSheet = 'assets/spec007/images/runes/legend.webp';
export const runeRows = () => spoken.map((name,i) => [i.toString(16),name,i.toString(2).padStart(4,'0'),String(i)]);

/** Every row reads as plain text. The picture is an extra and leaves if it fails to load. */
export function runeLegend(doc:Document,title:string) {
  const legend = table(doc,title,runeColumns,runeRows());
  legend.classList.add('nq-rune-legend');
  for (const [i,row] of [...legend.tBodies[0]!.rows].entries()) {
    const tile = doc.createElement('span'), art = doc.createElement('img');
    tile.className = 'nq-rune';
    // The sheet has four columns of four.
    tile.style.setProperty('--across',String(i % 4));
    tile.style.setProperty('--down',String(Math.floor(i/4)));
    art.alt = '';
    art.onerror = () => tile.remove();
    art.src = import.meta.env.BASE_URL + runeSheet;
    tile.append(art);
    const cell = row.cells[1]!;
    cell.insertBefore(tile,cell.lastChild);
  }
  return legend;
}
