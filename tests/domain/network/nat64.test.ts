// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  bridgeReply, bridgeRequest, bridgeRows, bridgeStart, dns64Start, galleryStart, nativeStart, runNat64Trial,
  sizesStart, type Nat64Action, type Nat64Profile, type Nat64Result,
} from '../../../src/domain/network/nat64.ts';

interface Trial {
  id: string; model: string; version: number; profile: Nat64Profile; initial: unknown; action: Nat64Action;
  expected: Nat64Result & { alternatives: readonly unknown[] };
}
const bytes = readFileSync('tests/fixtures/spec007/T024/cases.json');
const trials: Trial[] = JSON.parse(bytes.toString()).cases.filter((r: Trial) => r.model === 'NW23');
const answer = '2001:db8:23:64::c633:6407';
const mixed = '2001:DB8:0023:64::198.51.100.7';
const client = ['2001:db8:23:1::10', 50023] as const;
const inspect = { type: 'inspect' } as const;
const exchange = {
  type: 'exchange', request: bridgeRequest(answer), replyAtMs: 1000,
  expectBinding: 'b23', expectSession: 's23', expectClient: client,
} as const;
const receive = { type: 'receive', packet: bridgeReply(), atMs: 1000, expectClient: client } as const;

function refused(profile: unknown, initial: unknown, action: unknown) {
  const trial = runNat64Trial(profile as Nat64Profile, initial, action as Nat64Action);
  expect(trial.outcome).toBe('authoring-error');
  expect(trial.events).toStrictEqual([{ type: 'scenario.refused', field: expect.any(String), reason: trial.reason }]);
  expect(trial.residual).toStrictEqual({ unchanged: true, learnerFailure: false, recovery: 'correct-input-and-reload',
    credit: 'none', retry: true, saveWrites: 0 });
}

describe('NW23 v1 · The Impossible Friendship', () => {
  it('pins the reviewed T024 cases in file order', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('24e81617dbdf8da0c37f5e391b009892aee0bfa00844f5478beaed29cb77a96f');
    expect(createHash('sha256').update(JSON.stringify(trials)).digest('hex')).toBe('a557a06ef9e069a1a5beb150531e69cb42096e628bcddd691d35a2a37d843a2b');
    expect(trials).toHaveLength(30);
    expect(new Set(trials.map(t => t.profile))).toEqual(new Set(['dns', 'bridge', 'native', 'gallery', 'sizes']));
    expect(trials.reduce((n, t) => n + t.expected.events.length, 0)).toBe(124);
  });
  it.each(trials)('$id · replays every observation, in order, on fresh state', row => {
    const { initial, action, profile, expected } = row;
    const { alternatives: _alternatives, ...trace } = expected;
    const before = structuredClone({ initial, action });
    const actual = runNat64Trial(profile, initial, action);
    expect(row.version).toBe(1);
    expect(actual).toStrictEqual(trace);
    expect(runNat64Trial(profile, initial, action)).toStrictEqual(actual);
    expect({ initial, action }).toStrictEqual(before);
    expect(Object.isFrozen(initial) || Object.isFrozen(action)).toBe(false);
    expect(Object.isFrozen(actual) && Object.isFrozen(actual.events) &&
      actual.events.every(Object.isFrozen) && Object.isFrozen(actual.residual)).toBe(true);
    expect(actual.residual.saveWrites).toBe(0);
  });
  it('offers the reviewed starts to W23 without importing a fixture in the evaluator', () => {
    const starts = {
      dns: [dns64Start(), dns64Start('notation')],
      bridge: [bridgeStart(answer), bridgeStart(answer, true), bridgeRows('empty'), bridgeRows(), bridgeRows('both')],
      native: [nativeStart(), nativeStart('tower')],
      gallery: [galleryStart('npt'), galleryStart('segments'), galleryStart('fragment')],
      sizes: [sizesStart('feedback'), sizesStart('mss')],
    };
    for (const [profile, group] of Object.entries(starts)) for (const start of group) {
      expect(trials.filter(t => t.profile === profile).map(t => t.initial)).toContainEqual(start);
      const action = profile === 'sizes' ? inspect : { type: 'validate' } as const;
      const r = runNat64Trial(profile as Nat64Profile, start, action);
      expect(r.outcome).toBe('observed');
      expect(r.residual.credit).toBe('none');
    }
    for (const source of ['server', 'other-port', 'other-address', 'other-binding'] as const) {
      expect(trials.flatMap(t => t.action.type === 'receive' ? [t.action.packet] : [])).toContainEqual(bridgeReply(source));
    }
  });
  it('links the canonical DNS answer to the exact UDP request and original session, then compares native delivery', () => {
    const dns = runNat64Trial('dns', dns64Start(), { type: 'synthesize', address: mixed });
    if (dns.outcome !== 'accepted') throw new Error('missing synthesis');
    expect(dns.residual.answer).toBe(answer);
    const request = bridgeRequest(dns.residual.answer);
    const bridge = runNat64Trial('bridge', bridgeStart(dns.residual.answer, true), { ...exchange, request });
    if (bridge.outcome !== 'accepted') throw new Error('missing exchange');
    expect(bridge.residual.delivered.dst).toEqual(request.src);
    expect(bridge.residual.delivered.src).toEqual(request.dst);
    expect(bridge.residual.sessions[1]).toMatchObject({ id: 's23', binding: 'b23', expiresMs: 301000 });
    const creation = bridge.events.find(e => e.type === 'session.created');
    expect(creation).toMatchObject({ row: { expiresMs: 300000 } });
    expect(Object.isFrozen(request.src)).toBe(false);
    expect(Object.isFrozen(bridge.residual.delivered.src)).toBe(true);
    const native = runNat64Trial('native', nativeStart(), { type: 'select', path: '198.51.100.7' });
    if (native.outcome !== 'accepted') throw new Error('missing comparison');
    expect(native.residual).toMatchObject({ bindings: [], family: 'ipv4', delivered: true });
  });
});

describe('DNS64 and dual stack', () => {
  it('compares all 128 bits and rejects malformed learner text without contacting a translator', () => {
    for (const address of ['', '2001:db8:23:64::198.51.100.07', '2001:db8::23::7', answer + '%zone',
      '2001:db8:23:64:1::c633:6407', '2001:db8:23:64::c633:6408', '64:FF9B::198.51.100.7']) {
      const r = runNat64Trial('dns', dns64Start(), { type: 'synthesize', address });
      expect(r.outcome).toBe('rejected');
      expect(r.residual).toMatchObject({ answer, bindings: [], sentToTranslator: false, retry: true, credit: 'none' });
      expect(r.events.at(-1)).toMatchObject({ type: 'prediction.rejected' });
    }
  });
  it('keeps the notation and usable AAAA views isolated', () => {
    refused('dns', dns64Start('notation'), { type: 'synthesize', address: answer });
    refused('native', nativeStart('tower'), { type: 'select', path: 'native-ipv4' });
    refused('native', { ...nativeStart('tower'), aaaa: '2001:db8::2' }, inspect);
    for (const withValue of ['2001:db8:23:64::1/96', '2001:db8:23:64::/64', '64:FF9B::/96', 96]) {
      refused('dns', { ...dns64Start(), replacePath: 'topology.networkSpecificPrefix', withValue }, { type: 'validate' });
    }
    const tower = runNat64Trial('native', { ...nativeStart('tower'), aaaa: '2001:0DB8:22:3:0:0:0:A' }, inspect);
    expect(tower.residual).toMatchObject({ family: 'ipv6', synthesized: false, bindings: [], credit: 'none' });
  });
});

describe('Dynamic UDP exchange', () => {
  it('normalizes equivalent addresses across DNS, request and prediction while preserving the proof', () => {
    const result = runNat64Trial('bridge', bridgeStart(mixed), { ...exchange,
      request: { ...exchange.request, dst: [mixed, 50230], src: ['2001:db8:23:1::0.0.0.16', 50023] },
      expectClient: ['2001:DB8:23:1:0::10', 50023] });
    expect(result).toStrictEqual(runNat64Trial('bridge', bridgeStart(answer), exchange));
  });
  it('distinguishes an incorrect prediction from failed delivery', () => {
    for (const prediction of [{ expectClient: ['2001:db8:23:1::11', 50023] as const },
      { expectClient: [client[0], 50024] as const }, { expectSession: 's17' as const }, { expectSession: 's23alt' as const }]) {
      const trial = runNat64Trial('bridge', bridgeStart(answer, true), { ...exchange, ...prediction });
      expect(trial.outcome).toBe('rejected');
      expect(trial.residual).toMatchObject({ delivered: { dst: client }, credit: 'none', retry: true });
      expect(trial.events.at(-1)).toMatchObject({ type: 'prediction.rejected' });
    }
  });
  it('expires the decoy before a late reply and removes the original at the exact deadline', () => {
    for (const replyAtMs of [298999, 299000, 299999, 300000, 300001]) {
      const trial = runNat64Trial('bridge', bridgeStart(answer, true), { ...exchange, replyAtMs });
      expect(trial.outcome).toBe(replyAtMs < 300000 ? 'observed' : 'rejected');
      const expired = trial.events.filter(e => e.type === 'session.expired').map(e => e.id);
      expect(expired).toEqual(replyAtMs < 299000 ? [] : replyAtMs < 300000 ? ['s17'] : ['s17', 's23']);
      expect(trial.residual.credit).toBe('none');
      if (trial.outcome === 'observed' && 'sessions' in trial.residual) {
        expect(trial.residual.sessions.at(-1)?.expiresMs).toBe(replyAtMs + 300000);
      } else {
        expect(trial.residual).toMatchObject({ bib: [], sessions: [], delivered: null, credit: 'none' });
        expect(trial.events.slice(-2)).toEqual([{ type: 'packet.dropped', reason: 'missing-binding', atMs: replyAtMs },
          { type: 'prediction.rejected', reason: 'no-return', atMs: replyAtMs }]);
      }
    }
  });
  it.each([false, true])('reuses returned rows through the refreshed session boundary (decoy %s)', decoy => {
    const result = runNat64Trial('bridge', bridgeStart(answer, decoy), exchange);
    if (result.outcome !== 'accepted') throw new Error('missing exchange');
    const { bib, sessions, atMs } = result.residual;
    const start = { bib, sessions, atMs };
    for (const now of [300999, 301000, 301001]) for (const source of ['server', 'other-port'] as const) {
      const next = runNat64Trial('bridge', start, { ...receive, packet: bridgeReply(source), atMs: now, expectSession: 's23' });
      expect(next.residual.credit).toBe('none');
      const deadlines = next.events.filter(e => e.type === 'session.expired' || e.type === 'bib.removed');
      expect(deadlines.map(e => e.atMs)).toEqual([
        ...(decoy ? [299000, 299000] : []), ...(now >= 301000 ? [301000, 301000] : []),
      ]);
      if (now < 301000) {
        expect(next.residual).toMatchObject({ bib: [{ id: 'b23' }], delivered: { dst: client } });
        expect(next.residual).toMatchObject({ sessions: source === 'server' ? [{ id: 's23', expiresMs: now + 300000 }]
          : [{ id: 's23', expiresMs: 301000 }, { id: 's23alt', expiresMs: now + 300000 }] });
        expect(next.outcome).toBe(source === 'server' ? 'observed' : 'rejected');
      } else {
        expect(next.residual).toMatchObject({ bib: [], sessions: [], delivered: null });
        expect(next.events.at(-2)).toEqual({ type: 'packet.dropped', atMs: now, reason: 'missing-binding' });
      }
    }
    refused('bridge', start, { ...receive, atMs: atMs - 1 });
  });
  it('reserves credit for the reviewed reply time, even when an adjacent time permits delivery', () => {
    for (const replyAtMs of [999, 1000, 1001]) {
      const trial = runNat64Trial('bridge', bridgeStart(answer), { ...exchange, replyAtMs });
      expect(trial.residual).toMatchObject({ delivered: { dst: client }, atMs: replyAtMs, retry: false,
        credit: replyAtMs === 1000 ? 'component-only' : 'none' });
    }
  });
  it('looks up both tables by tuple and association, independent of table order', () => {
    const { bib, sessions } = bridgeRows('both');
    for (const rows of [bib, [...bib].reverse()]) for (const table of [sessions, [...sessions].reverse()]) {
      const result = runNat64Trial('bridge', { bib: rows, sessions: table, atMs: 0 }, receive);
      expect(result.outcome).toBe('observed');
      expect(result.events).toContainEqual(expect.objectContaining({ type: 'reply.v6', binding: 'b23', session: 's23' }));
      expect(result.residual).toMatchObject({ delivered: { dst: client }, credit: 'none' });
      const other = runNat64Trial('bridge', { bib: rows, sessions: table, atMs: 0 },
        { ...receive, packet: bridgeReply('other-binding') });
      expect(other.outcome).toBe('rejected');
      expect(other.residual).toMatchObject({ delivered: { dst: ['2001:db8:23:1::11', 50023] }, credit: 'none' });
    }
    expect(Object.isFrozen(bib[0]!.outside)).toBe(false);
  });
  it('keeps the binding while a sibling session survives and never promotes a receive-only trace', () => {
    const alternate = runNat64Trial('bridge', bridgeRows(), { ...receive, packet: bridgeReply('other-port'), expectSession: 's23' });
    if (!('sessions' in alternate.residual)) throw new Error('missing table');
    const { bib, sessions } = alternate.residual;
    const late = runNat64Trial('bridge', { bib, sessions: [{ ...sessions[0], expiresMs: 1 }, { ...sessions[1], expiresMs: 1001 }], atMs: 0 },
      { ...receive, packet: bridgeReply('other-port'), expectSession: 's23alt' });
    expect(late.events.map(e => e.type)).toEqual(['session.expired', 'incoming.v4', 'bib.matched', 'filter.allowed',
      'session.refreshed', 'reply.v6', 'client.received']);
    expect(late.residual).toMatchObject({ sessions: [{ id: 's23alt', expiresMs: 301000 }], bib, credit: 'none' });
  });
  it('refuses mismatched or incomplete author images before creating any learner evidence', () => {
    const bad = '2001:db8:23:64::c633:6408';
    refused('bridge', bridgeStart(bad), exchange);
    for (const change of [{ checksum: '0000' }, { checksum: '434b' }, { payloadHex: '4e512d3232' }, { udpBytes: 12 },
      { transport: 'TCP' }, { family: 'ipv4' }, { dst: [bad, 50230] }, { src: [client[0], 50024] }, { hopLimitOrTTL: 1 }]) {
      refused('bridge', bridgeStart(answer), { ...exchange, request: { ...exchange.request, ...change } });
    }
    refused('bridge', bridgeRows(), { ...receive, packet: { ...receive.packet, checksum: '034c' } });
    for (const atMs of [-1, 0.5, NaN, Number.MAX_SAFE_INTEGER, '1000']) {
      refused('bridge', bridgeStart(answer), { ...exchange, replyAtMs: atMs });
      refused('bridge', bridgeRows(), { ...receive, atMs });
    }
  });
  it('rejects dangling, ambiguous, expired or inconsistent rows, even for inspection', () => {
    const { bib, sessions } = bridgeRows();
    for (const change of [{ bib: [] }, { sessions: [] }, { bib: [...bib, ...bib] }, { sessions: [...sessions, ...sessions] },
      { atMs: -1 }, { bib: [{ ...bib[0], protocol: 'TCP' }] }, { bib: [{ ...bib[0], outside: ['192.0.2.64', 0] }] }]) {
      refused('bridge', { ...bridgeRows(), ...change }, inspect);
    }
    for (const change of [{ id: 's17' }, { binding: 'b17' }, { src6: [client[0], 50024] }, { dst6: [answer, 50231] },
      { dst4: ['198.51.100.8', 50230] }, { src4: ['192.0.2.64', 40017] }, { expiresMs: 0 }, { expiresMs: 300001 }]) {
      refused('bridge', { bib, sessions: [{ ...sessions[0], ...change }], atMs: 0 }, inspect);
    }
    refused('bridge', { bib, sessions, dnsAnswer: answer }, exchange);
  });
});

describe('Labeled views and untrusted controls', () => {
  it('rejects out-of-profile panels without awarding a score or proof', () => {
    refused('gallery', { ...galleryStart('npt'), technique: 'NAT64' }, inspect);
    refused('gallery', { ...galleryStart('npt'), external: '2001:db8:24::/64' }, inspect);
    refused('gallery', { ...galleryStart('segments'), locatorBits: 80 }, inspect);
    refused('gallery', { ...galleryStart('fragment'), df: true }, inspect);
    refused('sizes', { ...sizesStart('feedback'), feedback: 'filtered' }, inspect);
    refused('sizes', { ...sizesStart('mss'), capOnBothOffers: 1437 }, inspect);
    refused('sizes', sizesStart('feedback'), { type: 'validate' });
  });
  it('never runs getters or accepts inherited, missing, excess or cross-profile controls', () => {
    const trap = { get type() { throw new Error('getter executed'); } };
    for (const bad of [null, 0, {}, trap, Object.create(exchange), { ...exchange, active: true },
      { ...exchange, expectClient: new Array(2) }, { ...exchange, expectClient: [client[0], 50023, 1] }]) {
      refused('bridge', bridgeStart(answer), bad);
    }
    refused('bridge', { ...bridgeRows(), sessions: [trap] }, inspect);
    refused('bridge', { ...bridgeRows(), sessions: new Array(1) }, inspect);
    refused('dns', dns64Start(), { type: 'synthesize', address: null });
    refused('dns', { ...dns64Start(), answer }, { type: 'synthesize', address: answer });
    refused('native', nativeStart(), exchange);
    refused('unknown', {}, inspect);
  });
});
