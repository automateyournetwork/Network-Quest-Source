// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { observatoryVisit } from '../../../src/app/wilderness/observatory-visit.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { toCanopy } from './observatory-campaign.ts';

export async function convene(host: ReturnType<typeof toCanopy>, accord: 'Link-State' | 'DUAL' | null) {
  if (accord) {
    const web = observatoryVisit(host)!;
    const before = { costs: { B:8,C:5,D:9,E:7 }, pathsToD: ['ACBD'] };
    const after = { costs: { B:10,C:5,D:11,E:7 }, pathsToD: ['ABD','ACED'] };
    for (const action of ['inspect', { type:'repair-and-predict', edit:{ 'C.area':0 }, before, after },
      'trace','cut','rebuild','file'] as const) web.advance(action, web.state);
    const warning = web.accord.review(accord);
    if (!warning || await web.accord.confirm(warning) !== 'signed') throw Error('No accord');
    web.dispose();
  }
  host.move('W10');
  return host;
}

export function toCouncil(accord: 'Link-State' | 'DUAL' | null, source?: WildernessSnapshot) {
  return convene(toCanopy(source), accord);
}
