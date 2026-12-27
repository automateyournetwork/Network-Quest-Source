// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { ospfProfiles, runOspfSpf } from '../../domain/network/ospf.ts';
import { routeText } from './observatory-web.ts';
import type { PracticePage } from './practice.ts';

// The orrery carries two synchronized copies of the same point-to-point web.
// Neither copy can repair the original greeting or supply the Observatory proof.
export function silverThread(): PracticePage | null {
  const { topology: { routers, root, links }, tables: { failure } } = ospfProfiles.web;
  const remaining = Object.entries(links).filter(([edge]) => edge !== failure);
  const before = runOspfSpf({ routers, root, links });
  const after = runOspfSpf({ routers, root, links: Object.fromEntries(remaining) });
  if (before.outcome !== 'observed' || after.outcome !== 'observed' ||
    before.unreachable.length || after.unreachable.length || after.paths['D']?.length !== 2) return null;

  const routes = (web: typeof after) => web.steps.slice(1).map(({ router, cost }) =>
    router + ' · ' + cost + ' by ' + web.paths[router]!.map(routeText).join(' and '));
  const neighbours = routers.map(r => r + ' to ' + remaining.filter(([edge]) => edge.includes(r))
    .map(([edge,cost]) => edge.replace(r,'') + ' ' + cost).join(', '));
  const final = (heading: string): PracticePage => ({
    heading, strip: routes(after),
    lines: [
      'Through B the cost is 10 + 1 = 11. Through E it is 5 + 2 + 4 = 11. The direct strand from C gives 5 + 9 = 14.',
      'Both cheapest routes fit. With equal-cost multipath (ECMP), A can send toward D through either first hop, B or C.',
    ],
  });
  const choose: PracticePage = {
    heading: 'Tie off the last star',
    strip: ['C · 5 from A', 'E · 7 through C', 'B · 10 from A'],
    lines: ['Only D remains. The two branches through B and E cost another 1 and 4 respectively. Going directly from C costs another 9.',
      'Keep every cheapest route. The orrery has room for two. Which strands should meet at D?'],
    actions: {
      'Only via B': final('A second strand fits'),
      'Directly from C': final('That costs three extra'),
      'Keep both branches': final('Two strands meet at D'),
      'Only via E': final('A second strand fits'),
    },
  };
  return {
    heading: 'The intact web',
    strip: routes(before),
    lines: ['OSPF · A and C have already exchanged maps on this copy. Each star shows its least cost from A.',
      'The thread from C to B costs 3. Pull it loose and rebuild from A.'],
    actions: {
      'Pull C–B': {
        heading: 'A new map',
        strip: neighbours,
        lines: ['C–B is gone in both directions. The numbers above are the surviving link costs.',
          'Start at A with zero. C costs 5 and E costs 5 + 2 = 7. What is the cheapest way to reach B now?'],
        actions: {
          'B costs 8': { heading: 'A loose end', lines: [
            'The old route A → C → B cost 5 + 3 = 8. C can no longer reach B on that strand. A → B still costs 10. The detour through E and D costs 12.',
          ] },
          'B costs 10': choose,
        },
      },
    },
  };
}
