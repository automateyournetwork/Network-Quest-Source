// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { masqueradeVisit } from '../../../src/app/wilderness/masquerade-visit.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { game, segment } from './road-campaign.ts';

export const rows09 = (s: WildernessSnapshot) => segment(s).journal.evidence.filter(e => e.subjectId === 'spec007:O09');

// Disposable walk, using the Bridge and Masquerade for the two real gates.
export function toCanopy(snapshot?: WildernessSnapshot) {
  const host = game(snapshot);
  host.arrive();
  host.move('W08');
  const v = masqueradeVisit(host);
  if (!v) throw Error('No ballroom');
  for (const action of ['unfold','summary','masks','v2','no-auto','match-LR',
    { type: 'retest', identify: 't60.LR', diagnosis: 'authentication-mismatch' }, 'L-to-R','R-to-L','file'] as const) {
    v.advance(action, v.state);
  }
  if (v.state.phase !== 'proven') throw Error('Missing O08');
  v.dispose();
  host.move('W09');
  return host;
}
