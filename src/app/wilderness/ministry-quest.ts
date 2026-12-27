// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { ritaStart, runPolicyTrial } from '../../domain/network/policy.ts';
import type { Compact } from './ministry-visit.ts';
import type { QuestPage } from './quest.ts';

// NW15 · A private BACKBONE example. Use the visitor’s actual direction
// if known. An unsigned visit rehearses the Link-State sample only.
export function pulley(accord: Compact | null): QuestPage {
  const sample = accord ?? 'Link-State';
  const { selected, setTag } = ritaStart(sample);
  function turn(start: ReturnType<typeof ritaStart>, offeredToOrigin: boolean): QuestPage | null {
    const { outcome, events, residual } = runPolicyTrial('Rita', start, { type: 'predict-feedback', offeredToOrigin });
    const [out, incoming, back] = events;
    if (residual.newProof || out?.type !== 'route.exported' || incoming?.type !== 'route.selected-at-east'
      || !back?.['stop'] || residual['furtherCrossings'] !== 0) return null;
    const trace = [
      'West copied ' + out['prefix'] + ' from ' + out['source'] + ' to ' + out['target'] + '. East selected that copy.',
      'Tag · ' + (incoming['tag'] ?? 'none') + '. Deny tag · ' + (back['denyTag'] ?? 'none') + '. Return to ' +
        back['target'] + (residual['offerToOrigin'] ? ' offered.' : ' suppressed.'),
    ];
    if (outcome === 'rejected') return { heading: 'The scroll comes back', lines: [
      ...trace, start.setTag === null ? 'A filter cannot match ink that washed off. The route is offered back.'
        : 'Ink needs a matching deny rule at East. Without that match, East offers the route back.',
      'The trace stops at the offer. A later loop is still unproven.',
    ] };
    if (outcome !== 'accepted') return null;
    if (start.setTag === null) return { heading: 'Fresh ink', lines: [
      ...trace, 'Rita marks a fresh copy with tag ' + setTag + ' at West. East keeps the mark.',
      'Choose a return policy at East that will suppress this offer. A deny rule checks the tag on the returning route.',
    ], actions: {
      'Rely on the tag alone': () => turn(ritaStart(sample, setTag, null), false),
      'Deny tag 77': () => turn(ritaStart(sample, setTag, 77), false),
      'Deny tag 88': () => turn(ritaStart(sample, setTag, 88), false),
    } };
    return { complete: true, heading: 'The hook catches', lines: [
      ...trace, 'East blocked the copy before it could return to the original protocol. This test ends at the filter.',
      '“Fine,” sighs Rita. “I’ll sell them a different scroll.”',
    ] };
  }
  return { heading: 'A rainstained scroll', lines: [
    (accord ? accord + ' rehearsal.' : 'Unsigned · Link-State example only.') +
      ' West redistributes a route from ' + selected + ' into ' + (selected === 'OSPF' ? 'EIGRP' : 'OSPF') + '. East selects that copy.',
    'East denies a return to ' + selected + ' only if the copy carries tag ' + setTag + '. The first scroll lost all its ink. What happens at East?',
  ], actions: {
    'Return blocked': () => turn(ritaStart(sample, null), false),
    'Return offered': () => turn(ritaStart(sample, null), true),
  } };
}
