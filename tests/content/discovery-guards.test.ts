// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import sources from '../../content/spec002/sources.json';
import deck from '../fixtures/spec002/discovery-guards.json';

const { discovery, guards, admission, inspection, witnesses } = deck;

function record<T>(records: Record<string, T>, id: string): T {
  if (!Object.hasOwn(records, id)) throw new Error('Unknown case-file reference: ' + id);
  return records[id]!;
}

it('binds the reviewed sections, profile versions and distinct case IDs', () => {
  const bytes = readFileSync(new URL('../../content/spec002/sources.json', import.meta.url));
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(deck.sourceRegister.sha256);
  for (const id of ['DL07', 'DL10'] as const) {
    const sections = sources.rules.find(rule => rule.id === id)!.primarySections;
    for (const key of deck.sourceRegister[id]) {
      expect(sections.some(section => section.source === key)).toBe(true);
    }
  }
  expect([...deck.sourceRegister.DL07].sort()).toEqual(['catalyst-stp-options', 'cisco-loop-guard']);
  expect([...deck.sourceRegister.DL10].sort()).toEqual([
    'catalyst-8021x', 'catalyst-dai', 'catalyst-port-security', 'catalyst-tables',
  ]);
  const desks = [discovery, guards, admission, inspection, witnesses];
  expect(desks.map(d => d.profile)).toEqual([
    'spec002:neighbor-delivery-v1', 'spec002:watch-desk-rapid-pvst-v1', 'spec002:protection-desk-admission-v1',
    'spec002:protection-desk-dai-v1', 'spec002:inspector-observer-v1',
  ]);
  const ids = [...discovery.cases, ...guards.cases, ...admission.cases, ...inspection.cases, witnesses].map(c => c.id);
  expect(ids).toHaveLength(29);
  expect(new Set(ids).size).toBe(ids.length);
});

describe('LLDP and CDP delivery slips', () => {
  it('includes both protocols, a wrong recipient, a competing historical lead and the expiry boundary', () => {
    expect(discovery.records.leaf.protocol).toBe('LLDP');
    expect(discovery.records.bell.protocol).toBe('CDP');
    const inputs = discovery.cases.map(c => [c.target, c.atSec, c.records]);
    expect(inputs).toEqual([
      ['Canopy', 69, ['leaf', 'bell']], ['Canopy', 70, ['leaf', 'bell']],
      ['Quay', 70, ['oldBell', 'bell']], ['Quay', 91, ['bell']], ['Quay', 70, []],
    ]);
  });
  it.each(discovery.cases)('$id checks age and reports the two port owners at the requested instant', c => {
    const records = c.records.map(id => record(discovery.records, id));
    const ages = records.map(row => c.atSec - row.lastReceivedSec);
    expect(ages.every(age => Number.isInteger(age) && age >= 0)).toBe(true);
    const remaining = records.map(row => Math.max(0, row.lastReceivedSec + row.holdSecAtReceipt - c.atSec));
    const leads = records.flatMap((row, i) =>
      remaining[i]! > 0 && row.neighborId === c.target
        ? [[discovery.observer, row.localPort, row.neighborId, row.remotePort]] : []);
    expect(c.expected).toEqual({
      ageSec: ages, remainingSec: remaining, expired: c.records.filter((_, i) => remaining[i] === 0),
      leads, finding: leads.length ? 'advertised-neighbor' : 'insufficient-evidence',
    });
  });
});

describe('VLAN 10 watch desk', () => {
  // The reference comparison uses the effective feature, initial role and observed control event.
  // Wire reception is evidence from outside the switch, before any interface filtering.
  const comparisons = [
    ['none', 'designated', true, 'edge-up-no-bpdu', 'portfast', 'edge-forwarding-with-stp', 'file-edge'],
    ['bpdu-guard-interface', 'designated', true, 'edge-up-no-bpdu', 'bpdu-guard-idle', 'edge-forwarding-with-stp', 'file-edge'],
    ['bpdu-guard-interface', 'designated', true, 'bpdu-on-wire', 'bpdu-guard-triggered', 'interface-error-disabled', 'inspect-edge'],
    ['bpdu-filter-global-default', 'designated', true, 'bpdu-on-wire', 'global-filter-loses-operational-edge', 'filter-inactive-normal-stp', 'review-filter'],
    ['bpdu-filter-interface', 'designated', false, 'bpdu-on-wire', 'interface-filter', 'bpdu-tx-rx-suppressed', 'review-filter'],
    ['root-guard', 'designated', false, 'superior-root', 'root-guard-triggered', 'vlan-root-inconsistent', 'review-root'],
    ['root-guard', 'designated', false, 'inferior-root', 'root-guard-idle', 'vlan-designated-forwarding', 'file-normal'],
    ['loop-guard', 'alternate', false, 'peer-current', 'loop-guard-idle', 'vlan-alternate-discarding', 'file-normal'],
    ['loop-guard', 'alternate', false, 'peer-expired', 'loop-guard-triggered', 'vlan-loop-inconsistent', 'inspect-peer'],
    [null, null, null, 'state-only', 'insufficient-evidence', 'vlan-discarding-cause-unknown', 'request-port-report'],
  ] as const;

  function stimulus(id: string) {
    const event = record<(typeof guards.events)[keyof typeof guards.events]>(guards.events, id);
    if ('receivedRootPriorityWithVid' in event) {
      const { localRootPriorityWithVid: local, receivedRootPriorityWithVid: remote } = event;
      expect([local % 4096, remote % 4096]).toEqual([guards.vid, guards.vid]);
      expect(remote).not.toBe(local);
      return remote < local ? 'superior-root' : 'inferior-root';
    }
    if ('receiveInfoExpired' in event) {
      expect(event.linkUp).toBe(true);
      return event.receiveInfoExpired ? 'peer-expired' : 'peer-current';
    }
    if ('ingressBpdus' in event) {
      if (event.kind === 'host-link-up' && event.ingressBpdus === 0) return 'edge-up-no-bpdu';
      if (event.kind === 'wire-receipt' && event.ingressBpdus === 1) return 'bpdu-on-wire';
      throw new Error('Unexpected edge report ' + id);
    }
    expect(event.linkUp).toBe(true);
    return event.kind;
  }

  it.each(comparisons)('%s on %s (PortFast %s) with %s', (feature, role, edge, event, finding, residual, response) => {
    const matches = guards.cases.filter(c => {
      const port = record(guards.ports, c.port);
      return port.protection === feature && port.beforeRole === role && port.portFast === edge && stimulus(c.event) === event;
    });
    expect(matches).toHaveLength(1);
    expect(matches[0]!.expected).toEqual({ finding, residual, response });
    expect(record(guards.responses, response)).toBeTruthy();
  });
});

describe('MAC list and 802.1X exhibits', () => {
  it.each([
    [true, 'authenticating-unauthorized', 'withheld'], [true, 'authenticated-authorized', 'admitted'],
    [false, 'authenticated-authorized', 'admitted'], [true, null, 'insufficient-evidence'],
  ] as const)('secure MAC match %s, single-host session %s', (permitted, session, ordinaryDataAtControlledPort) => {
    const matches = admission.cases.filter(c => c.session === session && c.secureMacs.includes(admission.frameSource) === permitted);
    expect(matches).toHaveLength(1);
    const c = matches[0]!;
    expect(c.secureMacs).toHaveLength(1);
    expect(c.expected).toEqual({
      source: permitted ? 'permitted' : 'drop-restrict-port-up', ordinaryDataAtControlledPort, person: 'unestablished',
    });
  });
});

describe('DAI evidence at Hall ingress', () => {
  it('includes independent missing, mismatched, other-VLAN and trusted observations', () => {
    expect(inspection.cases.map(c => [c.trust, c.inventory, c.bindings, c.acls])).toEqual([
      ['untrusted', 'leased', ['press'], []], ['untrusted', 'leased', ['otherDistrict'], []],
      ['untrusted', 'leased', ['previousStation'], []], ['untrusted', null, [], []],
      ['untrusted', 'fixed', [], ['pressPermit']], ['untrusted', 'fixed', [], []],
      ['untrusted', 'fixed', [], ['eastPermit']], ['untrusted', 'fixed', [], null], ['trusted', 'fixed', [], []],
    ]);
  });

  it.each(inspection.cases)('$id compares the ARP with the effective policy and distinguishes an unavailable page', c => {
    const { senderIp, senderMac, vid, ingress } = inspection.arp;
    const asset = c.inventory === null ? null : record(inspection.inventory, c.inventory);
    if (asset) expect([asset.ip, asset.mac, asset.vid, asset.port]).toEqual([senderIp, senderMac, vid, ingress]);
    const permit = c.acls?.find(key => {
      const acl = record(inspection.aclRows, key);
      return acl.appliedVid === vid && acl.permitIp === senderIp && acl.permitMac === senderMac;
    });
    const binding = c.bindings.find(key => {
      const row = record(inspection.bindingRows, key);
      return row.expiresSec > inspection.atSec && row.vid === vid && row.port === ingress && row.ip === senderIp && row.mac === senderMac;
    });

    let answer;
    if (c.trust === 'trusted') answer = ['pass-without-inspection', 'ingress-trust', 'record-trust'];
    else if (c.acls === null) answer = ['insufficient-evidence', 'acl-page-unavailable', 'request-vlan-acl'];
    else if (permit || binding) answer = ['permit', permit ?? binding, 'record-local-check'];
    else {
      let response = 'request-asset-ticket';
      if (asset) response = asset.assignment === 'approved-static' ? 'request-approved-policy' : 'request-binding';
      answer = ['drop', 'no-applicable-permit', response];
    }
    expect([c.expected.disposition, c.expected.basis, c.expected.response]).toEqual(answer);
    expect(record(inspection.responses, c.expected.response)).toBeTruthy();
  });
});

it('attributes the marked ARP, bridge location, older host mapping and interval counter to their witnesses', () => {
  const { tap, fdb, cache, counters } = witnesses.records;
  expect(witnesses.readOrder).toEqual(['tap', 'fdb', 'cache', 'counters']);
  expect([tap.direction, fdb.kind, counters.field]).toEqual(['ingress-mirror', 'dynamic', 'inputErrors']);
  expect([fdb.observer, fdb.vid, fdb.mac, fdb.port]).toEqual([tap.observer, tap.vid, tap.senderMac, tap.port]);
  expect([cache.ip, cache.vid]).toEqual([tap.senderIp, tap.vid]);
  expect(cache.sec).toBeLessThan(tap.sec);
  expect(cache.mac).not.toBe(tap.senderMac);
  expect(cache.observer).not.toBe(tap.observer);
  expect([counters.observer, counters.port]).toEqual([tap.observer, tap.port]);
  expect(counters.startSec).toBeLessThan(tap.sec);
  expect(counters.endSec).toBeGreaterThan(fdb.sec);
  expect(witnesses.expected).toMatchObject({
    senderClaim: [tap.observer, tap.port, tap.frame, tap.senderIp, tap.senderMac],
    learnedLocation: [fdb.observer, fdb.vid, fdb.mac, fdb.port],
    historicalMapping: [cache.observer, cache.port, cache.sec, cache.ip, cache.mac],
    inputErrorDelta: counters.end - counters.start,
    person: 'unestablished', destinationReceipt: 'unobserved', cause: 'insufficient-evidence',
  });
});
