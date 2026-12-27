// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { expressLfib, expressVpnv4, traceExpressLabels } from '../../domain/network/mpls.ts';
import type { PracticePage } from './practice.ts';

// Follow just the BLUE leg from the checked pair. This is a label trace
// after route selection. It cannot prove both VPN imports or open W24.
export function lastTag(service: number = expressVpnv4.BLUE.label): PracticePage | null {
  const trace = traceExpressLabels(service);
  if (trace.outcome !== 'observed' || trace.egress.vrf !== 'BLUE') return null;
  const [west,pine,ridge,east] = trace.events;
  const [transport] = west.stack[0], [next] = pine.stack[0], [remaining,,,ttl] = ridge.stack[0];
  const push = transport + ' above ' + service;
  const swap = next + ' above ' + service;
  const loaded = 'W pushes ' + west.pushOrder.join(' then ') + '. The last label pushed sits on top.';
  const exchanged = 'Pine replaces ' + pine.inLabel + ' with ' + next + ' and keeps ' + service + ' underneath.';
  const pop = 'E signaled implicit null ' + ridge.advertised + '. That asks Ridge, the next-to-last hop, to pop ' +
    ridge.inLabel + '. Only the service label ' + remaining + ' goes on to E.';
  const route = ['W · ' + push, 'Pine · ' + swap, 'Ridge · ' + remaining + ' alone'];
  return {
    heading:'Load at W',
    strip:['BLUE service · ' + service, 'Transport to Pine · ' + expressLfib.W[0].outLabel],
    lines:['W has a route to BLUE. Put the village tag on the trunk first, then push the transport tag on top.',
      'Pine reads just the top label. Which MPLS stack should leave W?'],
    actions:{
      [push]:{
        heading:'Pine swaps',
        strip:[route[0]!, 'Pine · swap ' + pine.inLabel + ' for ' + next],
        lines:[loaded, 'A swap replaces just the top label. Which stack leaves Pine?'],
        actions:{
          '160 above 240':{ heading:'Leave the service tag', lines:[exchanged, 'The village must still be identifiable at the far end.'] },
          [swap]:{
            heading:'Ridge pops',
            strip:route.slice(0,2),
            lines:[exchanged, 'E has sent Ridge a request called implicit null (' + ridge.advertised +
              '). It asks for the transport tag to come off one stop early. Which labels travel from Ridge to E?'],
            actions:{
              'No labels':{ heading:'One pop too many', lines:[pop, 'E needs that last tag to tell BLUE from RED. Both use ' + trace.egress.destination + '.'] },
              [remaining + ' alone']:{
                heading:'BLUE gets the trunk', strip:route,
                lines:[pop, 'E reads ' + east.inLabel + ', removes it and uses the ' + east.vrf + ' table for ' +
                  trace.egress.destination + ' on ' + trace.egress.port + '.',
                  'On this line the exposed label inherits the reduced time to live (TTL). It reaches E with ' + ttl + ' left.'],
              },
              '3 above 402':{ heading:'The unprinted tag', lines:[pop, 'The number 3 carries an instruction. It never appears on the trunk.'] },
            },
          },
        },
      },
      '402 above 160':{ heading:'The top tag matters', lines:[loaded, 'Pine expects ' + pine.inLabel + '. Leave ' + service + ' underneath for E.'] },
    },
  };
}
