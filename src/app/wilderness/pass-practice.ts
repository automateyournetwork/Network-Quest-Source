// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { eigrpProfiles, runEigrpTopology } from '../../domain/network/eigrp.ts';
import type { PracticePage } from './practice.ts';

export function altitudeCord(): PracticePage | null {
  const { equalRD, outside } = eigrpProfiles.pass.topologies;
  const equal = runEigrpTopology(equalRD), lower = runEigrpTopology(outside);
  if (equal.outcome !== 'observed' || lower.outcome !== 'observed') return null;
  const z1 = equal.rows.find(r => r.via === 'Z'), z2 = lower.rows.find(r => r.via === 'Z');
  if (!z1 || z1.passes || z1.rd !== equal.fd || !z2?.passes || lower.installed.includes('Z')) return null;
  const strip = (sample: typeof equal) => sample.rows.map(r => r.via + ' · ' + r.rd + ' + ' + r.link + ' = ' + r.cd);
  const test = 'On the first map Y clears the cord with 25 < 30. Z touches it at 30 = 30. That fails the test. It leaves the risk of a loop unresolved.';
  const result = (heading: string): PracticePage => ({
    heading, strip: strip(lower),
    lines: [
      'Z qualifies as a backup because 20 < 30. Its long approach brings the total to 61, outside the sharing window of ' + lower.window + '.',
      'At variance 2 this healthy network shares traffic through ' + lower.installed.join(' and ') + '. Z stays in reserve.',
    ],
  });
  return {
    heading: 'The report comes first',
    strip: strip(equal),
    lines: ['EIGRP · Illustrative points to N. Each row shows a neighbour’s reported distance plus the link to it. X has the lowest total.',
      'Felix sets the cord at the historical feasible distance, FD ' + equal.fd + '. A report must be strictly below the cord to qualify. Which alternates clear it?'],
    actions: {
      'Y and Z': { heading: 'A whisker catches', strip: strip(equal), lines: [test] },
      'Y only': {
        heading: 'Move the trail to Z',
        strip: strip(lower),
        lines: [test, 'Try a second map with FD ' + lower.fd + '. Z now reports 20 but the approach costs 41.',
          'At variance 2 compare each qualifying total with twice the best cost, 2 × 30 = 60. Will Z carry traffic alongside X and Y?'],
        actions: {
          'Share with Z': result('The approach is too long'),
          'Keep Z in reserve': result('A spare trail'),
        },
      },
    },
  };
}
