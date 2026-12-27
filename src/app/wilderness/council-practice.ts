// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { areaProfiles, councilStart, runAreaTrial, type AreaResult } from '../../domain/network/areas.ts';
import type { PracticePage } from './practice.ts';

export function electionTrace(accord: Parameters<typeof councilStart>[0]) {
  const start = councilStart(accord);
  let count = 1;
  let trial: AreaResult;
  do { trial = runAreaTrial('council', start, { type: 'step', count: count++ }); }
  while (trial.outcome === 'observed' && !trial.residual.finished);
  return trial;
}

export function seatsInWaiting(): PracticePage | null {
  // Use the NW10.election.timeline lab copy, even before EW-B1. This election is the
  // same on both accords and never requests the exclusive ABR assignment.
  const sample = electionTrace('Link-State');
  const seats = sample.events.filter(e => e.type === 'election.settled');
  const join = sample.events.find(e => e.type === 'member.joined');
  if (sample.outcome !== 'observed' || !join || seats.length !== 4) return null;
  const minutes = seats.map(s => s.atS + ' s · DR ' + s.dr + ' · backup ' + s.bdr);
  function silence(member: 'R3' | 'R2') {
    const last = sample.events.find(e => e.type === 'hello.last' && e.sender === member);
    const failed = sample.events.find(e => e.type === 'member.failed' && e.member === member);
    const vacant = sample.events.find(e => e.type === 'inactivity.expired' && e.member === member);
    if (!last || !failed || !vacant) return null;
    return member + ' sends its last Hello at ' + last.atS + ' s and fails at ' + failed.atS
      + ' s. The ' + areaProfiles.council.tables.deadS + ' s dead interval runs out at ' + vacant.atS + ' s.';
  }
  const first = silence('R3'), second = silence('R2');
  if (!first || !second) return null;
  const promotion = 'The backup takes over first. Bruno’s priority wins the newly empty backup seat.';
  const retained = 'OSPF keeps the declared pair when a new neighbour joins. Even priority 200 cannot displace either router.';
  const result: PracticePage = {
    heading: 'The crown finally fits',
    strip: minutes,
    lines: [second, 'Bruno is the backup this time, so he takes the crown. R1 is the only eligible candidate left for backup. Dora still has priority 0.'],
  };
  return {
    heading: 'Two seats filled',
    strip: minutes.slice(0,1),
    lines: ['Separate broadcast LAN · Virtual seconds. R3 won the designated router (DR) seat and R2 became backup. They beat R1 on router ID at equal priority. Dora’s priority 0 keeps her out.',
      'Bruno joins at ' + join.atS + ' s with priority ' + join.priority + '. Let him through the gate to see who stays seated.'],
    actions: {
      'Admit Bruno': {
        heading: 'A late arrival',
        strip: minutes.slice(0,1),
        lines: ['Bruno can now hear everyone and they can hear him. OSPF fills open seats. Both routers still declare their roles. Does his priority of 200 change the picture?'],
        actions: {
          'Seat Bruno now': { heading: 'No vacancy yet', strip: minutes.slice(0,2), lines: [retained] },
          'Keep both seated': {
            heading: 'An empty chair',
            strip: minutes.slice(0,2),
            lines: [retained, first, 'A declared backup has first claim on the empty DR seat. Who takes it?'],
            actions: {
              'Promote Bruno': { heading: 'The backup goes first', strip: minutes.slice(1,3), lines: [promotion] },
              'Promote R2': { heading: 'Bruno takes the easel', strip: minutes.slice(1,3), lines: [promotion],
                actions: { 'Follow the second vacancy': result } },
            },
          },
        },
      },
    },
  };
}
