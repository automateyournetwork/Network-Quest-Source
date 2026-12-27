// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { observatoryVisit } from '../../../src/app/wilderness/observatory-visit.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { toCanopy } from './observatory-campaign.ts';

// Disposable journeys. Play both open-road gates, optionally sign at W09,
// then approach from either branch without claiming O10, O11 or O12.
export async function toBazaar(accord: 'Link-State' | 'DUAL' | null = null, source?: WildernessSnapshot) {
  const host = toCanopy(source);
  if (accord) {
    const web = observatoryVisit(host)!;
    const before = { costs: { B:8,C:5,D:9,E:7 }, pathsToD: ['ACBD'] };
    const after = { costs: { B:10,C:5,D:11,E:7 }, pathsToD: ['ABD','ACED'] };
    for (const step of ['inspect', { type:'repair-and-predict', edit:{ 'C.area':0 }, before, after },
      'trace','cut','rebuild','file'] as const) web.advance(step, web.state);
    const warning = web.accord.review(accord);
    if (!warning || await web.accord.confirm(warning) !== 'signed') throw Error('Missing accord');
    web.dispose();
  }
  host.move(accord === 'DUAL' ? 'W11' : 'W10');
  host.move('W12');
  host.move('W13');
  return host;
}
