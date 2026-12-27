// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { testProxyArp } from '../../../src/domain/network/proxy-arp.ts';
import deck from '../../fixtures/spec007/T008/cases.json' with { type: 'json' };

const cards = deck.cases.filter(c => c.variant === 'proxy');
describe('NW01 · the separate Proxy ARP station', () => {
  it('covers the entire frozen station', () => expect(cards).toHaveLength(8));
  it.each(cards)('$id', ({ action, expected, initial }) => {
    const mode = action.type === 'repair-mask' ? 'repair' : initial.proxyEnabled ? 'proxy' : 'off';
    const prediction = action.prediction;
    if (prediction && !prediction.arpFor) throw Error('Wrong prediction shape');
    const result = testProxyArp(mode, prediction);
    if (result.outcome === 'authoring-error') throw Error(result.reason);
    expect(result.outcome).toBe(expected.outcome);
    expect(result.events).toEqual(expected.events);
    expect(result.residual).toEqual(expected.residual);
    const refs = expected.events.flatMap(step => 'frameRef' in step && step.frameRef ? [step.frameRef] : []);
    expect(result.frames.map(frame => Buffer.from(frame.bytes).toString('hex')))
      .toEqual(refs.map(key => deck.evidence.frames[key as keyof typeof deck.evidence.frames].replaceAll(' ', '')));
  });
  it('has no unsupported station fallback', () => {
    expect(testProxyArp('other' as 'proxy').outcome).toBe('authoring-error');
    expect(testProxyArp('repair').outcome).toBe('authoring-error');
  });
});
