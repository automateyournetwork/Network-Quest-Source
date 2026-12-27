// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { creekStart, runRipTrial, type Horizon } from '../../domain/network/rip.ts';
import { exchanges } from './creek-reader.ts';
import type { PracticePage } from './practice.ts';

function firstTurn(mode: Horizon) {
  const start = creekStart(mode);
  const trial = runRipTrial('creek', start, { type: 'inspect', through: start.periodicAt });
  const round = exchanges(trial)[0];
  if (trial.outcome !== 'observed' || !round || round.messages.length !== start.order.length) return null;
  return round.messages.map(m => m.direction[0] + ' → ' + m.direction[1] + ' · ' + (m.sent ?? 'omitted')
    + ' · ' + m.direction[1] + ' now reads ' + m.receiver[0]);
}

export function paddle(): PracticePage | null {
  const rumour = firstTurn('off'), omit = firstTurn('omit'), reverse = firstTurn('poison-reverse');
  if (!rumour || !omit || !reverse) return null;
  const reveal = (heading: string): PracticePage => ({
    heading, strip: reverse,
    lines: ['B sends 16 back to C as poison reverse. C already knows the village is gone.',
      'B withdraws its own route when C, its next hop, sends 16 to B. The same withdrawal follows omission. A hears the bad news in a later round.'],
  });
  const ink: PracticePage = {
    heading: 'Poison reverse · 1 s',
    strip: reverse,
    lines: ['Another fresh turn. This time B warns C explicitly. Both directions carry 16. Which update makes B stop using its route?'],
    actions: { 'B → C at 16': reveal('That warns C'), 'C → B at 16': reveal('B takes down the sign') },
  };
  const shutter: PracticePage = {
    heading: 'Simple split horizon · 1 s',
    strip: omit,
    lines: ['Back at the start. B learned the route from C, so it leaves N out of the update back to C. C can now tell B that N is unreachable.'],
    actions: { 'Try poison reverse': ink },
  };
  const open: PracticePage = {
    heading: 'Stale news · 1 s',
    strip: rumour,
    lines: ['B sends its old 2 to C. C adds one and sends 3 back. B trusts C and raises its own count to 4. The two point at each other.',
      'Rewind and stop B from advertising the learned route back to C.'],
    actions: { 'Try omission': shutter },
  };
  return {
    heading: 'A → B → C → village N',
    lines: ['RIPv1 · At 0 s C loses N. A still counts 3 via B and B counts 2 via C. Each receiver adds one hop up to 16, which means unreachable.',
      'At 1 s the routers speak in order. Turn the paddle once to see the distances sent and each receiver’s new reading.'],
    actions: { 'Turn without a guard': open },
  };
}
