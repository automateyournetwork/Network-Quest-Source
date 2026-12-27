// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { runIpv6RoutingTrial, static6Start } from '../../domain/network/ipv6-routing.ts';
import type { PracticePage } from './practice.ts';

// The static replica has two reachable neighbours and no default zone.
// Its probes establish a local forwarding choice only.
export function rightCleat(initial: unknown = static6Start()): PracticePage | null {
  const short = 'fe80::2', long = 'FE80:0:0:0:0:0:0:2', ferry = '2001:db8:22:f::/64';
  function tie(via: string, first: string | null, second: string) {
    const routes = [{ prefix:'::/0', via, interface:first }, { prefix:ferry, via:short, interface:second }];
    return runIpv6RoutingTrial('static', initial, { type:'configure-static', routes });
  }
  const omit = tie(short, null, 'Gi0/2').events.at(-1);
  const mistaken = tie(short, 'Gi0/1', 'Gi0/1'), turn = mistaken.events.at(-2), miss = mistaken.events.at(-1);
  if (omit?.type !== 'configuration.refused' || !('candidates' in omit) ||
    omit.reason !== 'link-local-interface-required' || turn?.type !== 'lookup' ||
    miss?.type !== 'prediction.rejected' || miss.reason !== 'specific-route-selects-wrong-link') return null;
  const chart = ['Gi0/1 · Spire · ' + short, 'Gi0/2 · Ferry · ' + short];
  const wrong: PracticePage = {
    heading:'Back to Spire',
    strip:[turn.destination + ' → ' + turn.match.prefix, turn.match.interface + ' → ' + turn.peer],
    lines:['The /64 beats the default, but you tied it to Spire’s link. Keep the same next hop and move the /64 to Gi0/2 for Ferry.'],
  };
  function second(via: string): PracticePage | null {
    const trial = tie(via, 'Gi0/1', 'Gi0/2');
    const [one, two] = trial.events.filter(e => e.type === 'lookup');
    if (trial.outcome !== 'accepted' || !one || !two) return null;
    const slip = (event: typeof one) => event.destination + ' → ' + event.match.prefix +
      ' → ' + event.match.interface + ' → ' + event.peer;
    return {
      heading:'Spire takes the first letter',
      strip:chart,
      lines:[via + ' on ' + one.match.interface + ' selects ' + one.peer + '. The long and short spellings describe the same 128 bits.',
        one.destination + ' takes the default. Now tie ' + ferry + ' to Ferry. Which exit should ' + two.destination + ' take?'],
      actions:{
        ['Gi0/2 · ' + short]:{
          heading:'Ferry takes the second letter',
          strip:[slip(one),slip(two)],
          lines:['The /64 is the longest match for the second letter. Its exit picks Ferry’s ' + two.match.via +
            '. These lookups tell us where A would send each letter. We have no receipt yet.'],
        },
        ['Gi0/1 · ' + short]:wrong,
      },
    };
  }
  const compact = second(short), expanded = second(long);
  if (!compact || !expanded) return null;
  return {
    heading:'Two braids, one address',
    strip:chart,
    lines:['Each neighbour uses the link-local address ' + short + ' on its own link. Router A needs an exit as well as the address.',
      'Tie the default route ::/0 to Spire. Either spelling of the next hop works.'],
    actions:{
      ['Gi0/1 · ' + short]:compact,
      'Omit the exit':{
        heading:'Two possible links',
        lines:['A refuses the route. Both ' + omit.candidates.join(' and ') + ' reach a neighbour called ' + short +
          '. Name Gi0/1 to reach Spire.'],
      },
      ['Gi0/1 · ' + long]:expanded,
    },
  };
}
