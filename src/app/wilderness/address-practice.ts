// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { addressGroups, appendAddressText } from '../../ui/wilderness/address-groups.ts';
import type { GuestContext } from './guest-room.ts';
import { practiceButton, type PracticePage } from './practice.ts';

// The written spelling matters here. Two choices may have the very same
// expanded bits. Keep the original label for voice control and copying.
export function addressPracticeButton(ctx: Pick<GuestContext,'doc'|'open'>, opener: HTMLElement,
  room: Parameters<typeof practiceButton>[2], start: () => PracticePage | null) {
  const { doc } = ctx;
  const open: GuestContext['open'] = (title,sheet,...rest) => {
    for (const button of sheet.querySelectorAll('button')) {
      const label = button.textContent;
      const [copy,zone] = label.split('%');
      const words = doc.createElement('span');
      const [ip] = appendAddressText(words,copy ?? '');
      if (!ip?.expanded) continue;
      const spelling = ip.literal.split('::').map(side =>
        side.split(':').map(group => [...group].join(' ')).join(', ')).join(' double colon ');
      button.setAttribute('aria-label',label);
      button.setAttribute('aria-description','As written · ' + spelling + (zone ? ' · zone ' + zone : ''));
      button.replaceChildren(words);
      if (zone) button.append(doc.createElement('wbr'),'%' + zone);
    }
    const addresses = new Set(Array.from(sheet.querySelectorAll('[role=img]'), s => s.textContent));
    const guide = doc.createElement('section'), fold = doc.createElement('details'), summary = doc.createElement('summary');
    guide.className = 'nq-gate-reader';
    summary.textContent = 'Read eight hextets';
    fold.append(summary);
    for (const literal of addresses) {
      const groups = addressGroups(literal);
      if (!groups?.expanded || groups.expanded === literal) continue;
      const row = doc.createElement('p');
      appendAddressText(row,literal + ' → ' + groups.expanded);
      fold.append(row);
    }
    if (fold.childElementCount > 1) {
      guide.append(fold);
      sheet.querySelector('button')?.parentElement?.before(guide);
    }
    ctx.open(title,sheet,...rest);
  };
  return practiceButton({ doc,open },opener,room,start);
}
