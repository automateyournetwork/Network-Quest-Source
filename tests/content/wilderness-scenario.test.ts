// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { readWildernessScenario, readWildernessScenarios, type WildernessScenario } from '../../src/content/wilderness-scenario.ts';
import { composeForwardFrames } from '../../src/domain/network/frame.ts';
import { forwardPacket } from '../../src/domain/network/forwarding.ts';
import { wildernessScenarioArtifacts } from '../../tools/validate-content.ts';
import models from '../../specs/007-network-endless-wilderness/contracts/models.json' with { type: 'json' };
import postern from '../fixtures/spec007/T008/cases.json' with { type: 'json' };
import valley from '../fixtures/spec007/T009/cases.json' with { type: 'json' };
import tribunal from '../fixtures/spec007/T012/cases.json' with { type: 'json' };
import { hallInput } from '../domain/network/rib-fixture.ts';

function scene(n: string, node: string, vrf: string): WildernessScenario {
  return {
    schemaVersion: 1, id: 'spec007:trial-' + n, roomId: 'spec007:W' + n, modelId: 'spec007:NW' + n, modelVersion: 1,
    scope: 'core', profileId: 'spec007:profile-' + n, profileVersion: 1, allowedActions: ['inspect'],
    allowedObservations: ['table'], observer: 'first', atMs: 0, links: [],
    snapshots: [{ id: 'first', node, vrf, family: 'ipv4', interfaces: [] }],
  };
}

function gary() {
  const { topology, resolution, vrf, allowedActions } = postern.profiles.postern;
  const { ingress, egress, messenger } = topology;
  const { peer, route } = postern.cases[0]!.initial;
  const doc = scene('01', topology.router, vrf);
  doc.allowedActions = [...allowedActions];
  doc.links = ['city', 'road'];
  const snapshot = doc.snapshots[0]!;
  snapshot.interfaces = [ingress, egress].map((port, i) => {
    const far = i ? peer! : messenger;
    return { name: port.interface, linkId: doc.links[i]!, prefix: port.network, address: port.ip,
      link: 'up', mtuBytes: port.mtuBytes, mac: port.mac, peer: far.ip, peerMac: far.mac };
  });
  snapshot.forwarding = {
    ingress: ingress.interface, entryLifetimeMs: resolution.entryLifetimeMs, maxNextHopLookups: 1, ospfMaximumPaths: 1,
    candidates: [...snapshot.interfaces.map(port => ({ id: port.name, interface: port.name, prefix: port.prefix,
      source: 'connected' as const, metric: null, unit: null, nextHop: null })),
    { id: 'remote', ...route!, source: 'static', metric: null, unit: null }],
    pairs: [], cache: [], packets: [{ source: messenger.ip, destination: topology.farHostDistractor.ip }],
  };
  return doc;
}

function hall() {
  const { vrf, router, tables, packets } = tribunal.profiles.hall;
  const { candidates, interfaces, ospfMaximumPaths, maxNextHopLookups } = hallInput('base');
  const doc = scene('05', router, vrf);
  doc.links = Object.keys(interfaces);
  const snapshot = doc.snapshots[0]!;
  snapshot.interfaces = Object.entries(interfaces).map(([name, { vrf: _vrf, ...port }]) => ({ name, linkId: name, ...port }));
  snapshot.forwarding = {
    entryLifetimeMs: 60000, maxNextHopLookups, ospfMaximumPaths, pairs: structuredClone(tables.pairs),
    candidates: Object.entries(candidates).map(([id, row]) => ({ id, ...row })),
    cache: Object.entries(tables.cache).map(([ip, row]) => ({
      ip, interface: row.interface, mac: row.mac, learnedMs: 0, expiresMs: null,
    })),
    packets: Object.values(packets).map(({ source, destination }) => ({ source, destination })),
  };
  return doc;
}

function fences() {
  const { topology, vrf, allowedActions } = valley.profiles.fences;
  const doc = scene('02', 'Surveyor', vrf);
  doc.allowedActions = [...allowedActions];
  doc.allocation = structuredClone(topology) as Required<WildernessScenario>['allocation'];
  return doc;
}

function islands() {
  const doc = scene('20', 'R', 'island');
  doc.links = ['cove', 'shore'];
  const snapshot = doc.snapshots[0]!;
  snapshot.family = 'ipv6';
  snapshot.interfaces = doc.links.map((linkId, i) => ({
    name: i ? 'east' : 'west', linkId, address: i ? 'FE80:0:0::1' : 'fe80::1', prefix: 'fe80::/64', link: 'up',
  }));
  return doc;
}

function accepted(input: unknown) {
  const result = readWildernessScenario(input);
  if (result.outcome !== 'accepted') throw Error(JSON.stringify(result.issues));
  return result;
}

function errors(input: unknown) {
  const before = structuredClone(input);
  const result = readWildernessScenario(input);
  expect(input).toEqual(before);
  if (result.outcome !== 'authoring-error') throw Error('Accepted bad content');
  expect(result).toEqual({ outcome: 'authoring-error', recoverable: true, issues: expect.any(Array) });
  return result.issues.map(item => item.path);
}

function edit(doc: WildernessScenario, path: string, value: unknown) {
  const keys = path.slice(1).split('/');
  const field = keys.pop()!;
  const target = keys.reduce((item: Record<string, unknown>, key) => item[key] as Record<string, unknown>, doc);
  if (value === undefined) delete target[field];
  else target[field] = value;
  return doc;
}

const bytes = (text: string) => Uint8Array.from(Buffer.from(text.replaceAll(' ', ''), 'hex'));
const base = '/snapshots/0';
const records = base + '/forwarding';

describe('Wilderness scenario preflight', () => {
  it('rebuilds the static browser validator and its types exactly', async () => {
    const files = await wildernessScenarioArtifacts();
    expect(files.size).toBe(2);
    for (const [path, text] of files) {
      expect(await readFile(new URL('../../' + path, import.meta.url), 'utf8')).toBe(text);
      expect(text).not.toMatch(/require\(|new Function\(|eval\(|tests\/fixtures|contracts\/models/);
    }
  });

  it('keeps room, version and model associations synchronized without importing a deck into the reader', () => {
    for (const model of models.models) {
      const doc = scene(model.id.slice(-2), 'station', 'blue');
      doc.scope = 'station';
      if (['NW19', 'NW20', 'NW21', 'NW22', 'NW23'].includes(model.id)) doc.snapshots[0]!.family = 'ipv6';
      expect(accepted(doc).scenario).toMatchObject({ roomId: model.room, modelVersion: model.version, modelId: 'spec007:' + model.id });
    }
  });

  it('supplies the unmodified W01 declaration to the actual forwarding and frame evaluators', () => {
    const doc = gary();
    const before = structuredClone(doc);
    const { scenario, snapshot, context } = accepted(doc);
    expect(doc).toEqual(before);
    const result = composeForwardFrames(forwardPacket({ ...context!, ingress: snapshot.forwarding!.ingress!,
      frame: bytes(postern.evidence.frames.arrival), requires: 'C12-successful-hop' }));
    expect(result.frames.map(frame => frame.bytes)).toEqual([bytes(postern.evidence.frames.departure)]);
    doc.snapshots[0]!.interfaces[1]!.link = 'down';
    expect(scenario).toEqual(before);
    expect(Object.isFrozen(snapshot.interfaces[1])).toBe(true);
    expect(Object.isFrozen(context!.router.interfaces['Gi0/1'])).toBe(true);
    expect(Object.isFrozen(doc)).toBe(false);
  });

  it('reads the tribunal in either order and resolves each of its three walks', () => {
    const doc = hall();
    const snap = doc.snapshots[0]!;
    const { letter, outer, away } = tribunal.profiles.hall.packets;
    for (let n = 0; n < 2; n++) {
      const { context } = accepted(doc);
      const results = [letter, outer, away].map(packet => {
        const result = forwardPacket({ ...context!, ingress: packet.ingress, frame: bytes(packet.arrival.frameHex) });
        if (result.outcome !== 'ready') throw Error(result.reason);
        return [result.selection.prefix, result.rewrite.nextHop];
      });
      expect(results).toEqual([['198.51.100.0/25', '203.0.113.10'], ['198.51.100.0/24', '203.0.113.6'], ['0.0.0.0/0', '203.0.113.14']]);
      snap.interfaces.reverse();
      snap.forwarding!.candidates.reverse();
      snap.forwarding!.cache.reverse();
      snap.forwarding!.pairs.reverse();
    }
  });

  it('separates an installed host route from the attached network that contains it', () => {
    const doc = gary();
    doc.snapshots[0]!.forwarding!.candidates.push({
      id: 'host', prefix: '192.0.2.20/32', source: 'static', nextHop: '203.0.113.2', metric: null, unit: null,
    });
    expect(accepted(doc).context?.router.candidates['host']?.prefix).toBe('192.0.2.20/32');
  });

  it('requires forwarding for the crossing and tribunal, leaving observation stations independent', () => {
    for (const doc of [gary(), hall()]) {
      const snap = doc.snapshots[0]!;
      delete snap.forwarding;
      expect(errors(doc)).toContain(records);
      doc.scope = 'station';
      expect(accepted(doc).context).toBeNull();
    }
  });

  it('rejects a local address in the neighbor cache, even if the MAC and spelling differ', () => {
    const doc = gary();
    const cache = doc.snapshots[0]!.forwarding!.cache;
    cache.push({ interface: 'Gi0/1', ip: '203.0.113.1', mac: '02:00:00:02:04:05', learnedMs: 0, expiresMs: null });
    expect(errors(doc)).toContain(records + '/cache/0/ip');
    cache[0]!.ip = ' 203.0.113.1 ';
    expect(errors(doc)).toContain(records + '/cache/0/ip');
    cache[0]!.ip = '203.0.113.2';
    expect(accepted(doc).context?.cache[0]?.ip).toBe('203.0.113.2');
  });

  it('keeps W02 starter data valid across deliberately wrong learner submissions', () => {
    const doc = fences();
    const rejected = valley.cases.filter(row => row.profile === 'fences' && row.expected.outcome === 'rejected');
    expect(rejected.length).toBeGreaterThan(0);
    for (const row of rejected) {
      const trial = { declaration: doc, proposal: row.action };
      expect(accepted(trial.declaration).context).toBeNull();
    }
    expect(errors({ ...doc, proposal: rejected[0]!.action })).toContain('/proposal');
  });

  it('rejects the independent broken W02 requirements before receiving a submission', () => {
    const cases = valley.cases.filter(row => row.initial.definition?.exercise === 'fences');
    expect(cases).toHaveLength(5);
    for (const row of cases) {
      const { parents, links } = row.initial.definition!;
      expect(errors({ ...fences(), allocation: { parents, links } })[0]).toMatch(/^\/allocation\//);
    }
  });

  it('permits independent VRFs and a shared LAN with the same local interface name on two nodes', () => {
    const doc = scene('15', 'R1', 'RED');
    doc.links = ['one', 'two'];
    const table = doc.snapshots[0]!;
    const nic = { name: 'eth0', linkId: 'one', address: '10.1.1.1', prefix: '10.1.1.0/24', link: 'up' as const };
    table.interfaces = [nic];
    doc.snapshots.push({ ...table, id: 'second', node: 'R2', interfaces: [{ ...nic, address: '10.1.1.2' }] },
      { ...table, id: 'third', vrf: 'BLUE', interfaces: [{ ...nic, linkId: 'two' }] });
    expect(accepted(doc).snapshot.node).toBe('R1');
    doc.snapshots.reverse();
    expect(accepted(doc).snapshot.node).toBe('R1');
    table.interfaces.push({ ...nic, name: 'eth1', linkId: 'two', prefix: '10.1.1.128/25', address: '10.1.1.129' });
    expect(errors(doc)).toContain('/snapshots/2/interfaces/1/prefix');
  });

  it('keeps link-local zones separate, never ordinary attached ranges', () => {
    const doc = islands();
    expect(accepted(doc).snapshot.interfaces).toHaveLength(2);
    const [west, east] = doc.snapshots[0]!.interfaces;
    east!.linkId = west!.linkId;
    expect(errors(doc)).toContain(base + '/interfaces/1/prefix');
    east!.linkId = 'shore';
    Object.assign(east!, { prefix: '2001:db8:20::/64', address: '2001:db8:20::2' });
    Object.assign(west!, { prefix: '2001:0DB8:20::/64', address: '2001:db8:20::1' });
    expect(errors(doc)).toContain(base + '/interfaces/1/prefix');
    Object.assign(east!, { prefix: 'fd4b:7e23:91ac::/64', address: 'fd4b:7e23:91ac::2' });
    expect(accepted(doc).snapshot.family).toBe('ipv6');
  });

  it('permits separate observers for W17 carriage and the W21 comparison', () => {
    for (const n of ['17', '21', '23', '24']) {
      const doc = scene(n, 'router', 'island');
      doc.snapshots.push({ ...doc.snapshots[0]!, id: 'second', family: 'ipv6' });
      expect(accepted(doc).snapshot.family).toBe('ipv4');
      doc.observer = 'second';
      expect(accepted(doc).snapshot.family).toBe('ipv6');
    }
  });

  it('checks exercise ranges, point-to-point endpoints, masks and AS numbers at their boundaries', () => {
    const doc = scene('15', 'R1', 'RED');
    doc.links = ['bridge'];
    const snap = doc.snapshots[0]!;
    const port = { name: 'west', linkId: 'bridge', address: '172.31.255.254', peer: '172.31.255.255',
      prefix: '172.31.255.254 255.255.255.254', link: 'up' as const };
    snap.interfaces = [port];
    for (const asn of [64496, 64511, 65536, 65551]) {
      snap.asn = asn;
      expect(accepted(doc).snapshot.asn).toBe(asn);
    }
    Object.assign(port, { address: '172.32.0.0', peer: '172.32.0.1', prefix: '172.32.0.0/31' });
    expect(errors(doc)).toContain(base + '/interfaces/0/prefix');
    Object.assign(port, { address: '192.168.0.1', peer: '192.168.0.2', prefix: '192.168.0.0/23' });
    expect(accepted(doc).snapshot.interfaces[0]?.prefix).toBe('192.168.0.0/23');
  });

  it('resolves an interface on the selected node only', () => {
    const doc = gary();
    const first = doc.snapshots[0]!;
    doc.snapshots.push({ id: 'elsewhere', node: 'Elsewhere', family: 'ipv4', vrf: first.vrf,
      interfaces: [{ ...first.interfaces[0]!, name: 'foreign' }] });
    first.forwarding!.ingress = 'foreign';
    expect(errors(doc)).toContain(records + '/ingress');
  });

  it('rejects duplicate module identities and snapshot scopes in either order', () => {
    const docs = [gary(), fences(), hall(), islands()];
    expect(readWildernessScenarios(docs).outcome).toBe('accepted');
    docs[2]!.profileId = docs[1]!.id;
    for (const path of ['/2/profileId', '/2/id']) {
      expect(readWildernessScenarios(docs)).toMatchObject({ outcome: 'authoring-error', recoverable: true, issues: [{ path }] });
      docs.reverse();
    }
    const doc = gary();
    doc.snapshots.push(structuredClone(doc.snapshots[0]!));
    expect(errors(doc)).toEqual(['/snapshots/1/id', '/snapshots/1/node']);
  });

  it.each([
    ['/expected', {}], ['/attempt', 1], ['/observations', []], ['/id', 'spec007:O01'], ['/id', 'spec002:C01'],
    ['/profileId', 'spec007:trial-05'], ['/roomId', 'spec007:W01'], ['/roomId', 'spec007:NW05'],
    ['/modelId', 'spec007:W05'], ['/modelId', 'spec007:NW01'], ['/modelId', 'spec007:NW25'], ['/modelVersion', 2], ['/profileVersion', 2],
    ['/schemaVersion', 0], ['/scope', 'optional'], ['/allowedActions', []], ['/observer', 'unknown'], ['/atMs', -1],
    ['/links/1', 'Gi0/0'], ['/snapshots/0/asn', 64512], [base + '/vrf', ''], [base + '/family', 'ipv6'],
    [base + '/interfaces/1/linkId', 'nowhere'], [base + '/interfaces/1/name', 'Gi0/0'],
    [base + '/interfaces/1/address', '2001:db8::1'], [base + '/interfaces/1/address', '203.0.113.11'],
    [base + '/interfaces/1/peer', '203.0.113.14'], [base + '/interfaces/1/prefix', '2001:db8::/64'],
    [base + '/interfaces/1/prefix', '203.0.113.0/28'], [base + '/interfaces/1/mac', '01:00:00:00:00:01'],
    [base + '/interfaces/1/peerMac', '02:00:00:05:00:09'], [base + '/interfaces/1/mtuBytes', undefined],
    [records + '/ingress', 'unknown'], [records + '/maxNextHopLookups', undefined], [records + '/candidates/1/id', 'c6'],
    [records + '/candidates/1/interface', 'Gi0/5'], [records + '/candidates/1/prefix', '203.0.113.4/30'],
    [records + '/candidates/5/unit', 'classic-composite'], [base + '/interfaces/0/prefix', '203.0.113.0/28'],
    [records + '/candidates/4/nextHop', '2001:db8::5'], [records + '/candidates/4/prefix', '8.8.8.0/24'],
    [records + '/cache/2/interface', 'elsewhere'], [records + '/cache/0/ip', 'fe80::1'], [records + '/cache/1/expiresMs', 0],
    [records + '/packets/1/destination', '2001:db8::5'], [records + '/packets/0/source', '8.8.8.8'],
    [records + '/pairs/0/interface', 'Gi0/10'], [records + '/pairs/1/nextHop', '203.0.113.6'], [records + '/pairs', []],
  ] as const)('reports a recoverable field error at %s for %j', (path, value) => {
    expect(errors(edit(hall(), path, value))).toContain(path);
  });

  it('escapes JSON Pointer metacharacters, rejects malformed collections and withholds partial results', () => {
    expect(errors({ ...fences(), 'unused/~': 0 })).toContain('/unused~1~0');
    expect(readWildernessScenarios(null)).toMatchObject({ outcome: 'authoring-error', recoverable: true });
    expect(readWildernessScenarios([gary(), null])).toEqual({ outcome: 'authoring-error', recoverable: true,
      issues: [{ code: 'scenario-schema', path: '/1', message: expect.any(String) }] });
  });
});
