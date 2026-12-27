// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { observatoryVisit } from '../../../src/app/wilderness/observatory-visit.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { toCanopy } from './observatory-campaign.ts';

// Test-only journey through both walking gates and the live W09 signature.
export async function takePass(host: ReturnType<typeof toCanopy>, accord: 'Link-State' | 'DUAL' | null) {
  if (accord) {
    const v = observatoryVisit(host)!;
    const before = { costs: { B:8,C:5,D:9,E:7 }, pathsToD: ['ACBD'] };
    const after = { costs: { B:10,C:5,D:11,E:7 }, pathsToD: ['ABD','ACED'] };
    for (const step of ['inspect', { type:'repair-and-predict', edit:{ 'C.area':0 }, before, after },
      'trace','cut','rebuild','file'] as const) v.advance(step,v.state);
    const warning = v.accord.review(accord);
    if (!warning || await v.accord.confirm(warning) !== 'signed') throw Error('No signed accord');
    v.dispose();
  }
  host.move('W11');
  return host;
}

export function toPass(accord: 'Link-State' | 'DUAL' | null = null, source?: WildernessSnapshot) {
  return takePass(toCanopy(source),accord);
}
