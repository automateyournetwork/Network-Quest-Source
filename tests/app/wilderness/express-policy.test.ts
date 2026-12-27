// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { WildernessSteps } from '../../../src/services/wilderness-policy.ts';

it('keeps exactly the nine isolated O18 import sets with matching client and PHP rules', () => {
  const raw = readFileSync('src/services/wilderness-policy.generated.json','utf8');
  expect(raw).toEqual(readFileSync('server/content/wilderness-policy.generated.json','utf8'));
  const steps:WildernessSteps = JSON.parse(raw).steps;
  const rules = steps['spec007:O18']!['field-18']!;
  const expected:string[] = [];
  // Independent bit mask on the four advertised targets. Even slots
  // belong to RED, odd slots to BLUE. Require both villages.
  for (let mask = 0; mask < 16; mask++) {
    if (!(mask & 5) || !(mask & 10)) continue;
    expected.push([101,102,111,112].filter((_,i) => mask & (1 << i)).map(n => '64496:' + n).join(','));
  }
  const actual = rules.map(rule => {
    expect(rule).toMatchObject({ sets:['imports','arrivals'],scope:'core',route:'field',kind:'proof',
      fields:{ steps:['push','swap','PHP','service-pop'],arrivals:['RED','BLUE'],vxlanOverhead:50,underlayMtu:1550 } });
    return [...(rule.fields['imports'] as string[])].sort().join(',');
  });
  expect(actual.sort()).toEqual(expected.sort());
});
