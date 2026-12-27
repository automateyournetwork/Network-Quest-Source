// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { lanternFrame, runLanternTrial } from '../../domain/network/ndp.ts';
import type { PracticePage } from './practice.ts';

// Compare separate recordings. Never submit a Teach the Seal prediction
// or dispatch an event into the live scene.
export function unfinishedSleeve(occupied = '2001:db8:21::10'): PracticePage | null {
  const ordinary = lanternFrame('ns.lookup'), check = lanternFrame('ns.dad'), reply = lanternFrame('na.duplicate');
  if (!('ipv6' in ordinary && 'ipv6' in check && 'ipv6' in reply) ||
    ordinary.icmpv6.type !== 135 || check.icmpv6.type !== 135 || reply.icmpv6.type !== 136 ||
    check.icmpv6.options.length || !ordinary.icmpv6.options.length || check.ipv6.src !== '::' ||
    ordinary.ipv6.src !== check.icmpv6.target || reply.icmpv6.target !== check.icmpv6.target) return null;
  function fit(inspectAtMs: number, dOwner: string | null, state: 'preferred' | 'duplicate') {
    const { events } = runLanternTrial({ host:'boot', role:'DAD', advertisement:'ra.011.1800', dOwner, inspectAtMs },
      { type:'predict-dad', state });
    const last = events.at(-1);
    const wait = events.find(e => e.type === 'dad.waiting');
    return last?.type === 'address.checked' && wait?.type === 'dad.waiting' ? { ...last, wait } : null;
  }
  const early = fit(1199, null, 'preferred'), clear = fit(1200, null, 'preferred');
  const claimed = fit(210, occupied, 'preferred'), duplicate = fit(210, occupied, 'duplicate');
  if (!early || early.accepted || early.state !== 'tentative' || !clear?.accepted || !clear.usable ||
    !claimed || claimed.accepted || !duplicate?.accepted || duplicate.usable || duplicate.state !== 'duplicate' ||
    duplicate.address !== check.icmpv6.target || clear.wait.deadlineMs !== clear.atMs) return null;

  const calls = [
    'Ordinary lookup · ' + ordinary.ipv6.src + ' → ' + ordinary.ipv6.dst + ' · source link address included',
    'Duplicate check · ' + check.ipv6.src + ' → ' + check.ipv6.dst + ' · no source link address option',
  ];
  const warning = 'At ' + duplicate.atMs + ' ms another host advertises the full address ' + duplicate.address +
    ' to all nodes (' + reply.ipv6.dst + '). H must leave that address unassigned.';
  return {
    heading:'Two Neighbor Solicitations',
    strip:calls,
    lines:['Both calls use ICMPv6 type 135. In the ordinary lookup H already owns its source address and asks for a neighbour’s link address.',
      'In Duplicate Address Detection (DAD), H is testing ' + clear.address + ' itself. H uses the unspecified source :: while the new address is tentative.',
      'Read the recording. H asks at ' + clear.wait.atMs + ' ms and waits 1000 ms in this example. Nobody answers. When can H use the address?'],
    actions:{
      'Wear it at 1199 ms':{
        heading:'Still tentative',
        lines:['At ' + early.atMs + ' ms one millisecond of the wait remains. Keep the address tentative until ' +
          early.wait.deadlineMs + ' ms. H cannot use it as the ordinary source yet.'],
      },
      'Wait through 1200 ms':{
        heading:'The first sleeve fits',
        lines:['At ' + clear.atMs + ' ms the wait ends without a conflict. The address becomes preferred and H can use it for the ordinary lookup.',
          'A second fitting starts fresh. This time a Neighbor Advertisement arrives for the exact address H is testing. What should H do?'],
        strip:['Tentative · ' + clear.address, 'Advertisement · ' + reply.icmpv6.target + ' · ' + claimed.atMs + ' ms'],
        actions:{
          'Leave it unassigned':{
            heading:'A sleeve set aside',
            lines:[warning, 'The ordinary lookup found a neighbour. This answer caught a duplicate before H could wear it.'],
          },
          'Wear the duplicate':{
            heading:'Another host answered',
            lines:[warning, 'Waiting longer will not turn a known duplicate into a free address.'],
          },
        },
      },
    },
  };
}
