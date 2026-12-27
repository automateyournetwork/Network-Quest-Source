// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { gateStart, runFhrpTrial } from '../../domain/network/fhrp.ts';
import { gateCard } from './gatehouse-visit.ts';
import type { PracticePage } from './practice.ts';

function returningKing(henryPreempt: boolean): PracticePage | null {
  const trace = runFhrpTrial('gate', gateStart({ henryPreempt }), { type: 'inspect', atMs: 33000 });
  if (trace.outcome !== 'observed') return null;
  const { events } = trace;
  const active = gateCard(events, 33000, 'Harriet')?.['active'];
  const brass = gateCard(events, 33000, 'Brass');
  const standby = events.find(e => e.type === 'hsrp.standby');
  const effect = events.find(e => e.type === 'hsrp.coup' || e.type === 'hsrp.defer');
  if (!brass || !standby || !effect || typeof active !== 'string') return null;
  const reveal = (pick: string): PracticePage => ({
    heading: pick === active ? 'The pennon agrees' : 'Check who holds the gate',
    strip: ['13,000 ms · ' + (effect.type === 'hsrp.coup' ? 'Henry takes over' : 'Henry defers'),
      standby.atMs.toLocaleString('en-US') + ' ms · ' + standby['router'] + ' becomes Standby'],
    lines: [
      '33,000 ms · ' + active + ' is Active. ' + (henryPreempt
        ? 'Henry hears the lower priority in Harriet’s hello and can preempt. His hello moves the shared address back to p1.'
        : 'Henry has higher priority but cannot displace a healthy Active with preemption off. Harriet keeps sending hellos on p2.'),
      'Brass · VLAN 30 · ' + brass['mac'] + ' → ' + brass['port'] + '. Hosts keep the same gateway mapping in either case.',
    ],
  });
  return {
    heading: 'Preemption ' + (henryPreempt ? 'on' : 'off'),
    lines: [
      '12,500 ms · Henry wakes in Listen. Harriet is still Active on p2. Her next hello is due at 13,000 ms.',
      'Step through the hello and the standby election. Who will be Active at 33,000 ms?',
    ],
    actions: { Henry: reveal('Henry'), Harriet: reveal('Harriet') },
  };
}

export function pennon(): PracticePage | null {
  const on = returningKing(true), off = returningKing(false);
  if (!on || !off) return null;
  return {
    heading: 'Set Henry’s takeover rule',
    strip: ['Henry · priority 110 · p1', 'Harriet · priority 100 · p2'],
    lines: ['HSRPv1 group 30 · 10,000 ms on the practice clock. Henry missed his greetings and Harriet took over.',
      'Preemption lets a higher-priority router reclaim the gate from a healthy keeper. Set the pennon before Henry returns.'],
    actions: { 'Turn preemption on': on, 'Turn preemption off': off },
  };
}
