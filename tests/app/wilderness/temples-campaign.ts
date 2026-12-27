// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Local test driver. Play both road gates. Supply only the upstream
// Observatory record when exercising an already signed branch.
import { masqueradeVisit } from '../../../src/app/wilderness/masquerade-visit.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import hearing from '../../../specs/007-network-endless-wilderness/contracts/examples/campaign-hearing.json' with { type: 'json' };
import { game, segment } from './road-campaign.ts';

export function templeHost(accord: 'Link-State' | 'DUAL' | null = null, source?: WildernessSnapshot) {
  const host = game(source);
  host.arrive();
  host.move('W08');
  const masks = masqueradeVisit(host)!;
  for (const action of ['unfold','summary','masks','v2','no-auto','match-LR',
    { type: 'retest', identify: 't60.LR', diagnosis: 'authentication-mismatch' }, 'L-to-R','R-to-L','file'] as const) {
    masks.advance(action, masks.state);
  }
  masks.dispose();
  host.move('W09');
  if (accord) {
    const image = structuredClone(host.current()), s = segment(image);
    const example = segment(hearing as unknown as WildernessSnapshot);
    const row = example.journal.evidence.find(r => r.subjectId === 'spec007:O09')!;
    Object.assign(s.journal, { evidence: [...s.journal.evidence, row] });
    Object.assign(s.proofs, { [row.subjectId]: row.id });
    Object.assign(s.choices, { 'spec007:EW-B1': { ...example.choices['spec007:EW-B1'], option: accord } });
    host.state.snapshot = image;
  }
  host.move(accord === 'Link-State' ? 'W10' : 'W11');
  host.move('W12');
  return host;
}
