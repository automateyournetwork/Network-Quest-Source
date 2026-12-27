// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { bgpCouncil, runBgpTrial, treatyStart } from '../../domain/network/bgp.ts';
import { purse, rivalArches } from './parliament-debate.ts';
import type { PracticePage } from './practice.ts';

// Three read-only ballots. The full staircase still offers every comparison.
export function parliamentDebate(): PracticePage | null {
  const treaty = treatyStart();
  const inspect = (initial: unknown) => runBgpTrial('council', initial, { type:'inspect' });
  const coin = inspect(purse), tied = inspect(treaty), arches = inspect(rivalArches);
  const skipped = arches.events.find(e => e.type === 'comparison' && e['attribute'] === 'med');
  if ([coin, tied, arches].some(r => r.outcome !== 'observed') ||
    coin.residual['decision'] !== 'weight' || tied.residual['decision'] !== 'localPref' ||
    arches.residual['decision'] !== 'external' || skipped?.['reason'] !== 'different-neighbor-AS') return null;

  const coinRule = 'Weight comes first here. Both next hops are reachable. P’s one coin beats Q’s empty purse before local preference gets a vote.';
  const treatyRule = 'The treaty still applies. With Weight tied at zero, Q’s LOCAL_PREF 200 beats P’s 100 before anyone counts AS_PATH entries.';
  const [u,v] = rivalArches.paths;
  const med = 'Skip MED. The first AS numbers differ, ' + u.asPath[0] + ' and ' + v.asPath[0] +
    '. This profile compares MED only for the same neighbouring AS.';
  const final = (heading: string): PracticePage => ({
    heading, strip: ['Tied through ORIGIN', 'MED skipped', 'External over internal'],
    lines: [med, 'At the next step ' + arches.residual['selected'] + ' wins. Its external BGP session (eBGP) outranks U’s internal one (iBGP). ' +
      'That settles the vote for this prefix. Packet delivery is still untested.'],
  });
  return {
    heading:'One brass coin',
    strip:purse.paths.map(p => p.id + ' · Weight ' + p.weight + ' · LOCAL_PREF ' + p.localPref),
    lines:[
      'Both roads to ' + bgpCouncil.prefix + ' have reachable next hops. This abridged Cisco IOS XE profile checks local Weight, then local preference (LOCAL_PREF). Higher wins at each step.',
      'Which road wins the first vote?',
    ],
    actions:{
      'Q by LOCAL_PREF': { heading:'A coin on the lower stair', lines:[coinRule] },
      'P by Weight': {
        heading:coin.residual['selected'] + ' wins the first vote',
        strip:treaty.paths.map(p => p.id + ' · LOCAL_PREF ' + p.localPref + ' · AS_PATH ' + p.asPath.join(' ')),
        lines:[coinRule, 'Take away P’s coin. Weight now ties at zero. Shorter paths get a vote only if local preference and local origination tie. Who wins now?'],
        actions:{
          'P by AS_PATH': { heading:'Too far up the staircase', lines:[treatyRule] },
          'Q by LOCAL_PREF': {
            heading:tied.residual['selected'] + ' wins the second vote',
            strip:rivalArches.paths.map(p => p.id + ' · MED ' + p.med + ' · AS_PATH ' + p.asPath.join(' ') + ' · ' + p.session),
            lines:[treatyRule, 'New pair, same destination. U and V tie through ORIGIN. A lower multi-exit discriminator (MED) can win when both paths come through the same neighbouring AS. Compare their first AS numbers.',
              'If MED is skipped, an external route beats an internal one here. Which comparison decides?'],
            actions:{
              'U by MED': final('Check the two customs arches'),
              'V by eBGP': final('V takes the floor'),
            },
          },
        },
      },
    },
  };
}
