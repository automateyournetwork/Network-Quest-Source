// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import authored from '../../content/spec002/topologies.json';
import catalog from '../../content/spec002/catalog.json';
import { validateEpisodeCatalog } from '../../src/content/registry';
import type { scenarioTopology } from '../../src/content/schema-types.generated';
import { validateTopologies } from '../../tools/validate-content';

const loaded = validateEpisodeCatalog([{ manifest: catalog }]);
if (!loaded.ok) throw new Error('Expected the city catalog');
const check = (value: unknown) => validateTopologies(value, loaded.registry);
const fresh = () => structuredClone(authored[0]) as scenarioTopology;

// Edit decoded JSON before validation so unsupported field values reach the checker.
function edit(pointer: string, value: unknown) {
  const document = [fresh()];
  const keys = pointer.slice(1).split('/');
  const field = keys.pop()!;
  let parent = document as unknown as Record<string, unknown>;
  for (const key of keys) parent = parent[key] as Record<string, unknown>;
  if (value === undefined) delete parent[field];
  else parent[field] = value;
  return check(document);
}

describe('Iron City authored topologies', () => {
  it('accepts the Tagbridge sample against the city catalog', () => {
    expect(check(authored)).toEqual([]);
  });

  it.each<[string, unknown]>([
    ['/0/links/1/ends/0', 'spec002:missing'],
    ['/0/links/1/ends/1', 'spec002:east-bridge'],
    ['/0/links/1/ends', ['spec002:west-span']],
    ['/0/links/1/ends/1', 'spec002:west-span'],
    ['/0/links/2/ends/0', 'spec002:west-span'],
    ['/0/links/1/medium', 'coax-mystery'],
    ['/0/links/1/medium', 'copper'],
    ['/0/devices/1/ports/1/medium', 'unknown'],
    ['/0/devices/3/ports/0/id', 'spec002:sender-nic'],
    ['/0/links/2/id', 'spec002:VLAN-20'],
    ['/0/id', 'spec002:C06'],
    ['/0/roomId', 'spec002:O01'],
    ['/0/roomId', 'spec001:R01'],
    ['/0/vlans/1/vid', 10],
    ['/0/vlans/1/vid', 0],
    ['/0/vlans/1/vid', 4095],
    ['/0/devices/0/ports/0/membership/dataVlanId', 'spec002:missing'],
    ['/0/devices/0/ports/0/membership/voiceVlanId', 'spec002:VLAN-10'],
    ['/0/devices/0/ports/0/membership/allowedVlanIds', ['spec002:VLAN-20']],
    ['/0/devices/0/ports/1/membership/dataVlanId', 'spec002:VLAN-10'],
    ['/0/devices/0/ports/1/membership/allowedVlanIds/1', 'spec002:VLAN-10'],
    ['/0/devices/0/ports/1/membership/allowedVlanIds/2', 'spec002:missing'],
    ['/0/devices/0/ports/1/membership/nativeVlanId', 'spec002:missing'],
    ['/0/devices/0/ports/1/membership/tagNative', undefined],
    ['/0/observationPortIds/1', 'spec002:bridge-span'],
  ])('identifies the offending field %s (%j)', (pointer, value) => {
    expect(edit(pointer, value).map(issue => issue.path)).toContain(pointer);
  });

  it('accepts a misassigned access port, asymmetric trunks, and a spare jack', () => {
    const topology = fresh();
    const ports = topology.devices[1]!.ports;
    ports[0]!.membership.dataVlanId = 'spec002:VLAN-10';
    ports[1]!.membership.allowedVlanIds = ['spec002:VLAN-10'];
    ports[1]!.membership.nativeVlanId = 'spec002:VLAN-20';
    ports[1]!.membership.tagNative = true;
    ports.push({ ...ports[0]!, id: 'spec002:spare' });
    expect(check([topology])).toEqual([]);
  });

  it.each(['spec002:VLAN-10', 'spec002:VLAN-20'])('accepts tagged voice on %s with data on VLAN 20', voiceVlanId => {
    expect(edit('/0/devices/0/ports/0/membership', {
      mode: 'voice-access', dataVlanId: 'spec002:VLAN-20', voiceVlanId,
    })).toEqual([]);
  });

  it('identifies an undeclared VLAN on a voice-access port', () => {
    const path = '/0/devices/0/ports/0/membership';
    expect(edit(path, {
      mode: 'voice-access', dataVlanId: 'spec002:VLAN-20', voiceVlanId: 'spec002:missing',
    })).toEqual([{ code: 'topology', path: path + '/voiceVlanId', message: 'Unknown VLAN spec002:missing' }]);
  });

  it('accepts a radio end pair and the boundary VIDs', () => {
    const topology = fresh();
    topology.vlans[0]!.vid = 1;
    topology.vlans[2]!.vid = 4094;
    topology.devices[0]!.kind = 'access-point';
    topology.devices[0]!.ports[0]!.medium = 'radio';
    topology.devices[2]!.ports[0]!.medium = 'radio';
    topology.links[0]!.medium = 'radio';
    expect(check([topology])).toEqual([]);
  });

  it('scopes port references to one topology and locates duplicate scenario identities', () => {
    const first = fresh();
    const second = fresh();
    expect(check([first, second]).map(issue => issue.path)).toEqual(['/1/id']);
    second.id = 'spec002:TOPOLOGY-variant';
    expect(check([first, second])).toEqual([]);
    second.devices[0]!.ports[1]!.id = 'spec002:other-span';
    expect(check([first, second]).map(issue => issue.path)).toEqual(['/1/links/1/ends/0', '/1/observationPortIds/1']);
  });

  it('keeps ordered local bundle members, physical ends and logical observers distinct', () => {
    const topology = fresh();
    const bridge = topology.devices[0]!;
    const physical = bridge.ports[1]!;
    bridge.ports.push({ ...physical, id: 'spec002:west-spare-span' });
    const bundle = { id: 'spec002:west-channel', memberPortIds: [physical.id, 'spec002:west-spare-span'], membership: physical.membership };
    bridge.bundles = [bundle];
    topology.observationPortIds.push(bundle.id);
    expect(check([topology])).toEqual([]);
    topology.links[1]!.ends[0] = bundle.id;
    expect(check([topology]).map(issue => issue.path)).toEqual(['/0/links/1/ends/0']);
    topology.links[1]!.ends[0] = physical.id;
    bundle.memberPortIds[1] = 'spec002:east-span';
    expect(check([topology]).map(issue => issue.path)).toEqual(['/0/devices/0/bundles/0/memberPortIds/1']);
    bundle.memberPortIds[1] = 'spec002:west-spare-span';
    bridge.bundles.push({ ...bundle, id: 'spec002:second-channel' });
    expect(check([topology]).map(issue => issue.path)).toEqual([
      '/0/devices/0/bundles/1/memberPortIds/0', '/0/devices/0/bundles/1/memberPortIds/1',
    ]);
  });
});
