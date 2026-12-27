// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ospf6Profiles } from '../../../src/domain/network/ipv6-routing-ospf.ts';
import type { WildernessSteps } from '../../../src/services/wilderness-policy.ts';
import deck from '../../fixtures/spec007/T024/cases.json' with { type:'json' };

it('limits the Mirror identity rule to the two O22 alternatives', () => {
  const raw = readFileSync('src/services/wilderness-policy.generated.json','utf8');
  expect(raw).toBe(readFileSync('server/content/wilderness-policy.generated.json','utf8'));
  const steps:WildernessSteps = JSON.parse(raw).steps;
  const variants = steps['spec007:O22']!['field-22']!;
  expect(variants.map(rule=>rule.accord)).toEqual(['Link-State','DUAL']);
  expect(Object.values(steps).flatMap(group=>Object.values(group).flat()).filter(rule=>rule.peerRouterId)).toEqual(variants);
  for (const rule of variants) {
    expect(rule.peerRouterId).toBe(deck.profiles.adj.tables.identity.Mirror);
    expect(rule.peerRouterId).toBe(ospf6Profiles.adj.tables.identity.Mirror);
    expect(rule.fields['routerId']).toBe('192.0.2.21');
    expect(rule.ipv6).toEqual(['defaultVia','linkLocal']);
    expect(rule.sets).toEqual(['after']);
  }
});
