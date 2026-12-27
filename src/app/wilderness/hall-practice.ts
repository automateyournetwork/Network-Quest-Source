// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { selectFib } from '../../domain/network/fib.ts';
import { openTribunal, tribunalPackets } from '../../domain/network/tribunal.ts';
import type { PracticePage } from './practice.ts';

/** Use the base FIB even during Metrick’s cost change. This only aims paper copies. */
export function catapult(): PracticePage | null {
  const view = openTribunal('base');
  if (view.outcome !== 'accepted') return null;
  const packets = [tribunalPackets.letter, tribunalPackets.outer, tribunalPackets.away];
  const readings = packets.map(p => selectFib(view.fib, p, view.pairs));
  const notes = [
    'The /25 covers .0 through .127. The static /24 won on administrative distance against other /24 offers. Among installed matches for .7, the longer /25 wins. This pair takes the left path.',
    'The /25 ends at .127. The /24 still covers .200 and beats the default.',
    'The two 198.51.100 prefixes miss this destination. Only the default matches.',
  ];
  const receipts: string[] = [];
  const choices = [...new Set(view.fib.entries.filter(e => e.mode === 'forward').map(e => e.prefix))];
  for (const hit of readings) {
    if (hit.outcome !== 'selected' || !choices.includes(hit.prefix)) return null;
    receipts.push(hit.destination + ' → ' + hit.prefix + ' via ' + hit.immediate);
  }
  let next: PracticePage = {
    heading: 'Three arms released',
    strip: receipts,
    lines: [notes[2]!, 'R5 picked a next hop for each copy. No reply or delivery was observed. Longshot’s hearing is unchanged.'],
  };
  for (let i = packets.length - 1; i >= 0; i--) {
    const hit = readings[i]!;
    if (hit.outcome !== 'selected') return null;
    const actions: Record<string, PracticePage> = {};
    for (const prefix of choices) {
      actions[prefix] = prefix === hit.prefix ? next : {
        heading: 'Arm held',
        lines: ['You aimed at ' + prefix + '. For ' + hit.destination + ' the longest installed match is ' + hit.prefix + '.', notes[i]!],
      };
    }
    next = {
      heading: 'Arm ' + (i + 1) + ' of 3',
      ...(i && { strip: receipts.slice(0, i) }),
      lines: [
        ...(i ? [notes[i - 1]!] : ['R5 · HALL · Original forwarding table. The /25 covers the lower half of the /24. The /0 default covers every destination.']),
        'Letter from ' + hit.source + ' to ' + hit.destination + '. Release it along the longest installed match.',
      ],
      actions,
    };
  }
  return next;
}
