// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { concertStart, echoValley, runMulticastTrial } from '../../domain/network/multicast.ts';
import type { PracticePage } from './practice.ts';

// This baton follows Lyre alone. No switch or audience receipt is implied.
export function backwardBaton(initial: unknown = concertStart()): PracticePage | null {
  const reading = runMulticastTrial('concert', initial, { type:'inspect' });
  const [shared, source] = reading.events.filter(e => e.type === 'tree.selected');
  const beats = reading.events.filter(e => e.type === 'rpf.accepted' || e.type === 'rpf.dropped');
  if (reading.outcome !== 'observed' || reading.residual.proof ||
    shared?.['target'] !== echoValley.RP || source?.['target'] !== echoValley.source ||
    beats.length !== 4 || beats[0]?.['required'] !== 'west' || beats[2]?.['required'] !== 'north') return null;

  const paths = [shared, source].map(e => (e['reversePath'] as string[]).join(' → ') + ' · ' + e['target']);
  const score = beats.map(e => e.ms + ' ms · ' + e['arrival'] + ' · ' + (e.type === 'rpf.accepted' ? 'forward' : 'drop'));
  const north = 'The source tree (S,G) leads to Stage in two links through North. Going west through Rupert would take three.';
  const final = (heading: string): PracticePage => ({
    heading, strip:score,
    lines:['Shared · ' + paths[0], 'Source · ' + paths[1],
      'West passed on the shared tree. Once the source tree takes over, only north passes. Lyre forwards the two matching copies to the grove. Listener receipt is a separate check.'],
  });
  return {
    heading:'Face the root',
    strip:['West · Rupert', 'North · North, then Stage', 'East · Side'],
    lines:['Lyre checks the reverse path (RPF). A copy must arrive on the interface Lyre would use to reach the current root. Each link costs one.',
      'On the shared tree (*,G) the root is Rupert, the rendezvous point. Which way should the baton point?'],
    actions:{
      'Point north': { heading:'The solo comes later', strip:[paths[0]!], lines:['Rupert is west of Lyre. North leads toward Stage, the source. The shared tree still uses Rupert.'] },
      'Point west': {
        heading:'A change of conductor',
        strip:score.slice(0,2),
        lines:['West passed. East failed. Lyre now joins the source tree toward Stage at ' + source.ms + ' ms.',
          'North connects directly to Stage. Rupert also connects to North. Which way gives Lyre the fewest links to Stage?'],
        actions:{
          'Point west': { heading:'The root changed', strip:paths, lines:[north] },
          'Point north': {
            heading:'One last echo',
            strip:[score[2]!], lines:[north, 'Another copy arrives from the west at ' + beats[3]!.ms + ' ms. What should Lyre do?'],
            actions:{
              'Forward the late copy': final('West is stale'),
              'Drop the late copy': final('The last echo falls silent'),
            },
          },
        },
      },
    },
  };
}
