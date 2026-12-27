// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  espFields, greEnvelope, greLimits, messengerProbeStart, messengerRepairStart, mountainPath, overheadStart,
  passageStart, runTunnelTrial, type TunnelAction, type TunnelProfile, type TunnelResult,
} from '../../../src/domain/network/tunnel.ts';

type Pair = readonly [number, number];
interface Trial {
  id: string; model: string; version: number; profile: TunnelProfile; initial: object; action: TunnelAction;
  expected: TunnelResult & { alternatives: { caseId?: string; constraint?: string }[] };
}
const bytes = readFileSync('tests/fixtures/spec007/T021/cases.json');
const deck = JSON.parse(bytes.toString());
const profiles = ['passage', 'messenger', 'overhead'];
const trials: Trial[] = deck.cases.filter((c: Trial) => c.model === 'NW17' && profiles.includes(c.profile));
const refused = { outcome: 'authoring-error', residual: { learnerFailure: false, recovery: 'correct-fixture',
  stateChanged: false, objectiveProof: null, saveChanged: false, retry: false } };
const privacy = { greExposesContents: true, requiresConfidentiality: true };
const open = (n: number) => ({ type: 'open', innerIpMtu: n, testBytes: n, confidentiality: privacy, portalProtocol: 41 } as const);
const repair = (sourceIpMtus: Pair, offerCaps: Pair) =>
  ({ type: 'repair', sourceIpMtus, offerCaps, verify: ['forward', 'reverse'] } as const);
const account = (n: number) => ({ type: 'account', proposedMtu: n, proposedMss: n - 40, overheadRange: [58, 73] } as const);

function* omissions(input: object): Generator<object> {
  for (const [key, value] of Object.entries(input)) {
    const missing = structuredClone(input);
    Reflect.deleteProperty(missing, key);
    yield missing;
    if (value && typeof value === 'object') for (const child of omissions(value)) {
      const copy = structuredClone(input);
      Reflect.set(copy, key, child);
      yield copy;
    }
  }
}

describe('NW17 v1 · frozen size exercises', () => {
  it('pins the reviewed inputs and separates the passage from both stations', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('820e33262c026703b65e157d57ccd9c798cf9ccb14767afd5f99387c35645cdb');
    expect(profiles.map(p => trials.filter(c => c.profile === p).length)).toEqual([8, 16, 6]);
    expect(trials.flatMap(c => c.expected.events)).toHaveLength(143);
    for (const p of profiles) expect(deck.profiles[p]).toMatchObject({ version: 1, topology: mountainPath });
    expect(espFields).toStrictEqual(deck.profiles.overhead.fields);
    expect(greLimits).toMatchObject({ mtu: 1476, mss: 1436, added: 24 });
    for (const [id, initial] of [
      ['passage.fit', passageStart()], ['mtu.black-hole', messengerProbeStart()],
      ['repair.clamp', messengerRepairStart()], ['esp.tight', overheadStart()],
    ]) expect(trials.find(c => c.id === 'NW17.' + id)!.initial).toStrictEqual(initial);
  });

  it.each(trials)('$id', ({ profile, version, initial, action, expected }) => {
    expect(version).toBe(1);
    const before = structuredClone({ initial, action });
    const { alternatives, ...observations } = expected;
    const result = runTunnelTrial(profile, initial, action);
    expect(result).toStrictEqual(observations);
    expect(runTunnelTrial(profile, initial, action)).toStrictEqual(result);
    expect({ initial, action }).toStrictEqual(before);
    expect(Object.isFrozen(result.events[0]) && Object.isFrozen(result.residual)).toBe(true);
    for (const { caseId } of alternatives) if (caseId) {
      const other = trials.find(c => c.id === caseId)!;
      expect(other.profile).toBe(profile);
      expect(runTunnelTrial(profile, other.initial, other.action).outcome).toBe('accepted');
    }
  });

  it('refuses every missing input field and array slot before making a learner judgment', () => {
    let count = 0;
    for (const { profile, initial, action } of trials.filter(c => c.expected.outcome === 'accepted')) {
      for (const copy of omissions({ initial, action })) {
        const damaged = copy as Pick<Trial, 'initial' | 'action'>;
        const result = runTunnelTrial(profile, damaged.initial, damaged.action);
        expect(result).toMatchObject(refused);
        expect(result.events).toStrictEqual([{ type: 'fixture.refused', field: expect.any(String), reason: result.reason }]);
        count++;
      }
    }
    expect(count).toBe(245);
  });
});

describe('The Secret Passage', () => {
  it('requires a carried letter at the chosen MTU, then a separate 6in4 crossing', () => {
    for (let n = 68; n <= 1500; n++) {
      const result = runTunnelTrial('passage', passageStart(), open(n));
      const fits = n + 20 + 4 <= 1500;
      expect(result.residual).toMatchObject({ innerIpMtu: n, letterReceived: fits, opensW19: fits,
        portalUp: fits, objectiveProof: fits ? 'spec007:O17' : null, ipv6Proof: false, retry: !fits });
      expect(result.events.find(e => e.type === 'portal.wrapped')).toStrictEqual(fits
        ? { type: 'portal.wrapped', outer: 'IPv4', inner: 'opaque IPv6', protocol: 41, innerBytes: 1280, outerBytes: 1300 }
        : undefined);
    }
    expect(runTunnelTrial('passage', passageStart(), { ...open(1477), testBytes: 128 })).toMatchObject(refused);
  });

  it('checks the two privacy facts and outer protocol independently without relying on a password phrase', () => {
    for (const greExposesContents of [false, true]) for (const requiresConfidentiality of [false, true]) {
      for (const portalProtocol of [41, 47, 50]) {
        const result = runTunnelTrial('passage', passageStart(),
          { ...open(1371), portalProtocol, confidentiality: { greExposesContents, requiresConfidentiality } });
        const explained = greExposesContents && requiresConfidentiality;
        expect(result.events.some(e => e.type === 'song.overheard')).toBe(true);
        expect(result.events.some(e => e.type === 'privacy.identified')).toBe(explained);
        expect(result.outcome).toBe(explained && portalProtocol === 41 ? 'accepted' : 'rejected');
      }
    }
    for (const [confidentiality, accepted] of [
      ['GRE reveals the contents. A private crossing requires confidentiality.', true],
      ['GRE hides the song. A private crossing needs confidentiality.', false],
      ['GRE exposes the song. A private crossing needs no confidentiality.', false],
    ] as const) {
      const trial = runTunnelTrial('passage', passageStart(), { ...open(1383), confidentiality });
      expect(trial.outcome).toBe(accepted ? 'accepted' : 'rejected');
    }
  });
});

describe('Messenger station · IPv4 only', () => {
  it('separates the drop, feedback path and sender reading from the prediction', () => {
    for (const icmp of ['filter', 'permit'] as const) for (const n of [129, 1024, 1475, 1476, 1477, 1499, 1500]) {
      const initial = messengerProbeStart(icmp, n);
      const actual = n <= 1476 ? 'delivered' : icmp === 'permit' ? '3/4 mtu 1476' : 'silent';
      for (const large of ['delivered', '3/4 mtu 1476', 'silent'] as const) {
        const result = runTunnelTrial('messenger', initial, { type: 'predict', large });
        expect(result.outcome).toBe(large === actual ? 'accepted' : 'rejected');
        expect(result.events.at(-1)).toStrictEqual({ type: 'sender.observed', small: 'delivered', large: actual });
        expect(result.residual).toMatchObject({ learnedIpMtu: actual.startsWith('3/') ? 1476 : null, x6Complete: false });
      }
    }
  });

  it('uses the opposite offer on new TCP samples and skips it for UDP, in either test order', () => {
    for (const protocol of ['TCP', 'UDP'] as const) for (const west of [1405, 1476, 1477, 1500]) {
      for (const east of [1476, 1500]) for (const left of [1436, 1437, 1460]) for (const right of [1391, 1437, 2000]) {
        for (const verify of [['forward', 'reverse'], ['reverse', 'forward']] as const) {
          const result = runTunnelTrial('messenger', messengerRepairStart(protocol),
            { ...repair([west, east], [left, right]), verify });
          const sizes = verify.map(d => {
            const source = d === 'forward' ? west : east, peer = d === 'forward' ? right : left;
            return protocol === 'UDP' || source - 40 <= peer ? source : peer + 40;
          });
          const arrival = sizes.map(n => n + 24 <= 1500);
          const sent = result.events.filter(e => e.type === 'sample.sent');
          expect(sent.map(e => e['direction'])).toEqual(verify);
          expect(sent.map(e => e['innerBytes'])).toEqual(sizes);
          expect(result.residual).toMatchObject({ arrival, bothDirections: arrival.every(Boolean), x6Complete: false,
            effectiveOffers: protocol === 'TCP' ? [left, Math.min(right, 1460)] : null, priorReadings: 'stale' });
          expect(result.events.some(e => e.type === 'lead.parked' && e['credit'] === false)).toBe(protocol === 'TCP');
          expect(result.outcome).toBe(arrival.every(Boolean) ? 'accepted' : 'rejected');
        }
      }
    }
  });

  it('agrees with the separate X6 measurements on the first TCP sample without asserting all data arrived', () => {
    interface Ticket {
      id: string; action: { remedy: string; limits: { IPv4: Pair } };
      expected: { events: { type: string; observer: string; innerIp: number[]; wireIp: number[] }[] };
    }
    const x6: Ticket[] = JSON.parse(readFileSync('tests/fixtures/spec007/T026/cases.json', 'utf8')).cases;
    for (const variant of ['mtu', 'lower', 'mss', 'conservative', 'one-direction', 'v4-only', 'exceeds']) {
      const { action, expected } = x6.find(c => c.id === 'T026.X6.' + variant)!;
      const limits = action.limits.IPv4;
      const request = action.remedy === 'MTU' ? repair(limits, [1460, 1460]) : repair([1500, 1500], limits);
      const result = runTunnelTrial('messenger', messengerRepairStart(), request);
      const sample = expected.events.filter(e => e.observer === 'outer4' && e.type === 'large.retest');
      expect(result.events.filter(e => e.type === 'sample.sent').map(e => e['innerBytes'])).toEqual(sample.map(e => e.innerIp[0]));
      const receipts = expected.events.filter(e => e.observer === 'sink4' && e.type === 'large.received');
      expect(result.events.filter(e => e.type === 'gre.carried').map(e => e['outerBytes'])).toEqual(receipts.map(e => e.wireIp[0]));
      expect(result.residual).toMatchObject({ objectiveProof: null, x6Complete: false });
    }
    expect(greEnvelope(64)).toStrictEqual({ innerBytes: 64, outerBytes: 88, fits: true });
    expect(greEnvelope(1477)).toStrictEqual({ innerBytes: 1477, outerBytes: 1501, fits: false });
  });
});

describe('Separate ESP width illustration', () => {
  it('counts complete groups of 16 for every proposed MTU and checks all table columns', () => {
    const outer = (n: number) => 20 + 8 + 16 + 16 * Math.ceil((n + 2) / 16) + 12;
    for (let n = 68; n <= 1500; n++) {
      const result = runTunnelTrial('overhead', { ...overheadStart(), innerIpBytes: [n] }, account(n));
      const total = outer(n), overhead = total - n;
      expect(result.outcome).toBe(total <= 1500 ? 'accepted' : 'rejected');
      expect(result.events[1]?.['rows']).toStrictEqual([[n, overhead - 58, overhead, total]]);
      expect(result.residual).toMatchObject({ objectiveProof: null, stateChanged: false });
    }
    const wrong = runTunnelTrial('overhead', overheadStart(), { ...account(1438), proposedMss: 1397 });
    expect(wrong.outcome).toBe('rejected');
    expect(wrong.events.at(-1)).toMatchObject({ fits: true, rangeCorrect: true });
  });

  it('counts a short final packet separately from the configured MTU', () => {
    const short = runTunnelTrial('overhead', { ...overheadStart(), innerIpBytes: [64, 40, 64] }, account(1380));
    expect(short.outcome).toBe('accepted');
    expect(short.events[1]?.['rows']).toStrictEqual([[64, 14, 72, 136], [40, 6, 64, 104], [64, 14, 72, 136]]);
  });
});

describe('Invalid authored sizes and starts', () => {
  it('allows content checks without sending, scoring, changing state or authenticating a proof', () => {
    const valid = [
      ['passage', passageStart()], ['messenger', messengerProbeStart()], ['messenger', messengerRepairStart()],
      ['overhead', overheadStart()],
    ] as const;
    for (const [profile, initial] of valid) {
      expect(runTunnelTrial(profile, initial, { type: 'validate' })).toStrictEqual({
        outcome: 'observed', events: [{ type: 'fixture.valid' }],
        residual: { objectiveProof: null, retry: false, saveChanged: false, stateChanged: false },
      });
      expect(runTunnelTrial(profile, { ...initial, expected: true }, { type: 'validate' })).toMatchObject(refused);
    }
    for (const n of [-1, 0, 19, 40.3, Infinity, NaN, 1501]) expect(greEnvelope(n)).toBeNull();
  });

  it('refuses unsupported shapes, contradictory presets, damaged numbers and stale results', () => {
    const send = repair([1476, 1476], [1460, 1460]);
    const cases: [string, unknown, unknown][] = [
      ['bad', {}, open(1476)], ['passage', passageStart(), null], ['passage', [], open(1460)],
      ['passage', { ...passageStart(), df: false }, open(1460)],
      ['passage', { ...passageStart(), greUp: true }, open(1460)],
      ['passage', { ...passageStart(), objectiveProof: 'spec007:O17' }, open(1460)],
      ['passage', passageStart(), { ...open(1460), confidentiality: { greExposesContents: true } }],
      ['passage', passageStart(), { ...open(1460), portalProtocol: 256 }],
      ['passage', passageStart(), { type: 'inspect', result: 'accepted' }],
      ['messenger', messengerProbeStart(), send],
      ['messenger', messengerProbeStart(), { type: 'predict', large: '3/4 mtu 65536' }],
      ['messenger', { ...messengerProbeStart(), probes: [128, 100] }, { type: 'predict', large: 'silent' }],
      ['messenger', messengerRepairStart(), { ...send, verify: ['forward', 'forward'] }],
      ['messenger', messengerRepairStart(), { ...send, verify: ['forward'] }],
      ['messenger', messengerRepairStart(), { ...send, offerCaps: [1436, -1] }],
      ['messenger', messengerRepairStart(), { ...send, sourceIpMtus: [1476, 1476, 1476] }],
      ['messenger', messengerRepairStart(), { ...send, x6Complete: true }],
      ['overhead', { ...overheadStart(), innerIpBytes: [] }, account(1400)],
      ['overhead', { ...overheadStart(), innerIpBytes: [39] }, account(1400)],
      ['overhead', { ...overheadStart(), innerIpBytes: new Array(65536).fill(1024) }, account(1400)],
      ['overhead', overheadStart(), { ...account(1427), overheadRange: [73, 58] }],
    ];
    for (const patch of [{ options: ['key'] }, { encapsulation: 'ESP' }, { units: 'bits' }, { df: false },
      { tunnelIpMtu: 1500 }, { icmp: 'permit' }, { desiredIpBytes: 128 }, { previousResult: 'received' },
      { senderIpMtu: [1476, 1476] }, { offers: [1400, 1400] }, { protocol: 'other' }]) {
      cases.push(['messenger', { ...messengerRepairStart(), ...patch }, send]);
    }
    for (const n of [NaN, Infinity, 0, -1, 67, 68.1, 1501, Number.MAX_SAFE_INTEGER]) {
      cases.push(['passage', passageStart(), open(n)], ['messenger', messengerRepairStart(), repair([n, 1476], [1460, 1460])],
        ['overhead', overheadStart(), account(n)]);
      if (n !== 67) cases.push(['overhead', { ...overheadStart(), innerIpBytes: [n] }, account(1400)]);
    }
    for (const [profile, initial, action] of cases) {
      expect(runTunnelTrial(profile as TunnelProfile, initial, action as TunnelAction)).toMatchObject(refused);
    }
  });

  it('does not retain or freeze mutable controls across trials', () => {
    const mtus: [number, number] = [1476, 1476];
    const action = repair(mtus, [1460, 1460]);
    const trial = runTunnelTrial('messenger', messengerRepairStart(), action);
    mtus[1]++;
    expect(trial.residual['senderIpMtu']).toStrictEqual([1476, 1476]);
    expect(Object.isFrozen(trial.residual['senderIpMtu'])).toBe(true);
    expect(runTunnelTrial('messenger', messengerRepairStart(), action).outcome).toBe('rejected');
  });
});
