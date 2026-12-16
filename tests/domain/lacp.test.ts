// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { cityPhysicalPort, scenarioTopology } from '../../src/content/schema-types.generated.ts';
import { observeFerry, type FerryConfiguration } from '../../src/domain/lacp.ts';
import { validateEpisodeCatalog } from '../../src/content/registry.ts';
import { validateTopologies } from '../../tools/validate-content.ts';
import manifest from '../../content/spec002/catalog.json';
import fixture from '../fixtures/spec002/lacp-wlan.json';

const { lacp } = fixture;
const catalog = validateEpisodeCatalog([{ manifest }]);
if (!catalog.ok) throw new Error('Expected the Iron City catalog');
const registry = catalog.registry;
const id = (label: string) => 'spec002:' + label.replace(':', '.');
const label = (id: string) => id.slice('spec002:'.length).replace('.', ':');
type FerryCase = typeof lacp.cases[number];
const probes = lacp.frames.map(({ id, src, dst }) => ({ mark: id, source: src, destination: dst }));
const access = (vid: number) => ({ mode: 'access' as const, dataVlanId: id('vid' + vid) });
const port = (name: string, vid: number): cityPhysicalPort => ({ id: id(name), medium: 'copper', membership: access(vid) });
const lookup = <T>(table: Record<string, T>, key: string) => {
  const result = table[key];
  if (result === undefined) throw new Error('Unknown answer-sheet entry ' + key);
  return result;
};

/** Translate only the authored starting facts into a two-ended T017 topology and operational readings. */
function example(row: FerryCase) {
  const readings = row.members.map(name => lookup(lacp.readings, name));
  const { accessVid, peer } = lacp.requirements;
  const dockPorts = lacp.members.map((m, i) => port(m.local, readings[i]!.accessVid));
  const quayPorts = lacp.members.map((m, i) => port(peer + ':' + m.peerPort, readings[i]!.accessVid));
  const links = lacp.members.map((m, i) => ({
    id: id(m.id), medium: 'copper' as const, ends: [id(m.local), id(readings[i]!.peer + ':' + m.peerPort)],
  }));
  const topology: scenarioTopology = {
    id: id('C10-ferry'), roomId: 'spec002:C10', vlans: [10, 20].map(vid => ({ id: id('vid' + vid), vid })),
    devices: [
      { id: id('Dock'), kind: 'bridge', ports: dockPorts, bundles: [{ id: id('Po7'), memberPortIds: dockPorts.map(p => p.id), membership: access(accessVid) }] },
      { id: id(peer), kind: 'bridge', ports: [...quayPorts, port('Quay:desk', accessVid)],
        bundles: [{ id: id('Quay:Po7'), memberPortIds: quayPorts.map(p => p.id), membership: access(accessVid) }] },
      { id: id('Elsewhere'), kind: 'bridge', ports: lacp.members.map((m, i) => port('Elsewhere:' + m.peerPort, readings[i]!.accessVid)) },
      { id: id('Desk'), kind: 'host', ports: [{ id: id('desk'), medium: 'copper', membership: { mode: 'endpoint' } }] },
    ],
    links: [...links, { id: id('desk-drop'), medium: 'copper', ends: [id('desk'), id('Quay:desk')] }],
    observationPortIds: [...dockPorts, ...quayPorts].map(p => p.id).concat(id('desk')),
  };
  const config: FerryConfiguration = {
    dockBundleId: id('Po7'), quayBundleId: id('Quay:Po7'),
    dockMode: row.modes[0] as FerryConfiguration['dockMode'], quayMode: row.modes[1] as FerryConfiguration['quayMode'],
    configuredMinimum: row.configuredMinimum as FerryConfiguration['configuredMinimum'],
    spans: readings.map((r, i) => ({ linkId: links[i]!.id, carrier: r.carrier, speedMbps: r.speedMbps, duplex: r.duplex as 'half' | 'full' | null })),
    deskNicId: id('desk'), deskMac: probes[0]!.destination, deskLinkUp: row.deskLinkUp,
  };
  return { topology, config };
}
function settled(...args: Parameters<typeof observeFerry>) {
  const result = observeFerry(...args);
  if (result.kind !== 'ferry-observation') throw new Error(result.reason);
  return result;
}
const healthy = () => example(lacp.cases[0]!);

describe('DL08 Chain Ferry', () => {
  it.each(lacp.cases)('$id reproduces both local state tables and all three marked frame paths', row => {
    const { topology, config } = example(row);
    expect(validateTopologies([topology], registry)).toEqual([]);
    const { members, bundle, frames } = settled(topology, config, probes);
    expect(members.map(m => m.reason)).toEqual(row.expected.memberReasons);
    expect(members.map(m => m.carrier)).toEqual(config.spans.map(s => s.carrier));
    const expected = lookup(lacp.bundleTables, row.expected.bundle);
    expect(bundle).toEqual({
      ...expected, eligible: expected.eligible.map(id), dataMembers: expected.dataMembers.map(id), stpPorts: expected.stpPorts.map(id),
      portId: id('Po7'), vlanId: id('vid20'), minimum: row.configuredMinimum ?? 1,
    });
    expect(frames.map(f => [
      f.dockEgress && label(f.dockEgress.linkId), f.peerIngress && label(f.peerIngress.portId),
      f.deskReceipt && label(f.deskReceipt.portId) + '/' + f.deskReceipt.mark,
    ])).toEqual(lookup(lacp.probeTraces, row.expected.trace));
    for (const frame of frames) {
      if (!frame.dockEgress) continue;
      const member = lacp.members.find(m => id(m.id) === frame.dockEgress!.linkId)!;
      expect(frame.dockEgress.portId).toBe(id(member.local));
      expect(frame.peerIngress).toEqual({ bridgeId: id('Quay'), portId: id('Quay:' + member.peerPort), mark: frame.mark });
    }
  });

  it('uses ordered local member IDs even when readings, links and peer member order differ', () => {
    const { topology, config } = healthy();
    topology.links.reverse();
    topology.devices[1]!.bundles![0]!.memberPortIds.reverse();
    const shuffled = { ...config, spans: [...config.spans].reverse() };
    const initial = settled(topology, shuffled, probes);
    expect(initial.frames.map(f => f.dockEgress?.linkId)).toEqual(['m1', 'm2', 'm1'].map(id));
    topology.devices[0]!.bundles![0]!.memberPortIds.reverse();
    expect(settled(topology, shuffled, probes).frames.map(f => f.dockEgress?.linkId)).toEqual(['m2', 'm1', 'm2'].map(id));
    expect(initial.bundle.dataMembers).toEqual(['m1', 'm2'].map(id));
  });

  it.each([0, 1])('tests each switch’s local access membership independently (end %i)', i => {
    const { topology, config } = healthy();
    topology.devices[i]!.ports[1]!.membership = access(10);
    const result = settled(topology, config, probes);
    expect(result.members[1]!.reason).toBe('wrong-access-vid');
    expect(result.frames.every(f => f.dockEgress?.linkId === id('m1'))).toBe(true);
  });

  it('requires membership in the selected group on the actual peer', () => {
    const { topology, config } = healthy();
    topology.devices[1]!.ports.push(port('Quay:spare', 20));
    topology.links[1]!.ends[1] = id('Quay:spare');
    const result = settled(topology, config, probes);
    expect(result.members[1]).toMatchObject({ peerId: id('Quay'), peerPortId: id('Quay:spare'), reason: 'wrong-peer' });
    expect(result.bundle.nominalMbps).toBe(100);
  });

  it('assigns addresses ending in 00 and ff to the first and second carrying spans', () => {
    const { topology, config } = healthy();
    const frames = ['0200.0000.0000', '02-00-00-00-00-FF'].map((source, i) => ({ ...probes[i]!, source }));
    expect(settled(topology, { ...config, configuredMinimum: 1 }, frames).frames.map(f => f.dockEgress?.linkId)).toEqual(['m1', 'm2'].map(id));
  });

  it('rejects incomplete or contradictory span observations', () => {
    const { topology, config } = healthy();
    for (const bad of [
      { ...config, dockBundleId: config.quayBundleId }, { ...config, deskNicId: 'absent' },
      { ...config, spans: [config.spans[0]!, config.spans[0]!] },
      { ...config, spans: [config.spans[0]!, { ...config.spans[1]!, linkId: 'absent' }] },
      { ...config, spans: [config.spans[0]!, { ...config.spans[1]!, carrier: false }] },
      { ...config, spans: [config.spans[0]!, { ...config.spans[1]!, speedMbps: null }] },
    ]) expect(observeFerry(topology, bad, probes).kind).toBe('authoring-error');
  });

  it('rejects local member jacks looped together on the same physical cable', () => {
    const { topology, config } = healthy();
    topology.links = [topology.links[0]!, topology.links[2]!];
    topology.links[0]!.ends[1] = id('Dock:d2');
    expect(observeFerry(topology, config, probes).kind).toBe('authoring-error');
  });

  it('with both carriers lost there is no forwarding path at either minimum', () => {
    const { topology, config } = healthy();
    const spans = config.spans.map(reading => ({ ...reading, carrier: false, speedMbps: null, duplex: null }));
    for (const configuredMinimum of [1, 2] as const) {
      const result = settled(topology, { ...config, spans, configuredMinimum }, probes);
      expect(result.members.map(m => m.reason)).toEqual(['no-carrier', 'no-carrier']);
      expect(result.bundle).toMatchObject({ eligible: [], operational: false, dataMembers: [], nominalMbps: 0 });
      expect(result.frames.every(frame => !frame.dockEgress && !frame.peerIngress && !frame.deskReceipt)).toBe(true);
    }
  });

  it('credits only an individual sender, the configured destination and a unique payload mark', () => {
    const { topology, config } = healthy();
    for (const probe of [
      { ...probes[0]!, mark: '' }, { ...probes[0]!, mark: 'F2' }, { ...probes[0]!, source: '0z' },
      { ...probes[0]!, source: 'ff:ff:ff:ff:ff:ff' }, { ...probes[0]!, destination: '02:00:00:00:20:bb' },
    ]) expect(observeFerry(topology, config, [probes[1]!, probe]).kind).toBe('authoring-error');
    expect(settled(topology, config, []).frames).toEqual([]);
  });
});
