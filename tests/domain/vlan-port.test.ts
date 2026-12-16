// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import catalog from '../../content/spec002/catalog.json';
import { validateEpisodeCatalog } from '../../src/content/registry';
import { admitVlanFrame } from '../../src/domain/vlan-port';
import { validateTopologies } from '../../tools/validate-content';
import deck from '../fixtures/spec002/vlan-trunks.json';
import { capture, configured, entry, portId, tagbridge, vlanId } from '../fixtures/spec002/tagbridge';

const loaded = validateEpisodeCatalog([{ manifest: catalog }]);
if (!loaded.ok) throw new Error('Expected the city catalog');
const registry = loaded.registry;

function tagged(tci: number) {
  const bytes = capture('tag20');
  bytes.writeUInt16BE(tci, 14);
  bytes.writeUInt32LE(crc32(bytes.subarray(0, -4)), bytes.length - 4);
  return bytes;
}

describe('DL04 ordinary ingress admission', () => {
  it.each(deck.cases)('$id matches every reviewed receive and wire tag', ({ config, hops }) => {
    const topology = configured(config);
    expect(validateTopologies([topology], registry)).toEqual([]);
    for (const hop of hops) {
      const ingressPortId = portId(hop.rx);
      const bytes = capture(hop.wire);
      const original = Buffer.from(bytes);
      const result = admitVlanFrame(topology, ingressPortId, bytes, 'included');
      const wire = entry(deck.wires, hop.wire);
      expect(result).toMatchObject({
        ingressPortId, bridgeId: portId(hop.rx.split('-')[0] + '-bridge'), reception: { outcome: 'accept' },
        wireTag: wire.vid === null ? null : { vid: wire.vid, pcp: wire.pcp, dei: wire.dei },
      });
      if (hop.admitVid === null) {
        expect(result).toMatchObject({ kind: 'rejected', code: hop.drop });
        expect(result).not.toHaveProperty('vlanId');
      } else {
        expect(result).toMatchObject({ kind: 'admitted', vid: hop.admitVid, vlanId: vlanId(hop.admitVid) });
      }
      expect(result.reason).toContain(String(wire.vid ?? hop.admitVid));
      expect(bytes).toEqual(original);
    }
  });

  it('uses the receiving end’s native configuration in an asymmetric pair', () => {
    const topology = configured('native-mismatch');
    for (const [port, vid] of [['west-span', 99], ['east-span', 10]] as const) {
      expect(admitVlanFrame(topology, portId(port), capture('plain'), 'included')).toMatchObject({
        kind: 'admitted', wireTag: null, vid, reason: expect.stringContaining(`native VLAN ${vid}`),
      });
    }
  });

  it('checks the allowed list even for untagged native traffic', () => {
    const topology = tagbridge();
    topology.devices[0]!.ports[1]!.membership.allowedVlanIds = [];
    expect(admitVlanFrame(topology, portId('west-span'), capture('plain'), 'included')).toMatchObject({
      kind: 'rejected', code: 'vid-omitted-on-ingress', wireTag: null, reason: expect.stringContaining('native VLAN 99'),
    });
  });

  it('keeps ordinary unlisted VIDs distinct from unsupported priority and reserved tags', () => {
    const topology = tagbridge();
    const inspect = (vid: number) => admitVlanFrame(topology, portId('west-span'), tagged(vid), 'included');
    expect(inspect(37)).toMatchObject({ kind: 'rejected', code: 'vid-omitted-on-ingress', wireTag: { vid: 37 } });
    for (const vid of [0, 4095]) expect(inspect(vid)).toMatchObject({ kind: 'authoring-error', wireTag: { vid } });
  });

  it('rejects a tagged data VID on both plain and phone-facing access ports', () => {
    const ingress = portId('west-office');
    const bytes = capture('tag10');
    expect(admitVlanFrame(configured('both-allow'), ingress, bytes, 'included')).toMatchObject({
      kind: 'rejected', code: 'tag-on-plain-access', wireTag: { vid: 10 },
    });
    expect(admitVlanFrame(configured('phone'), ingress, bytes, 'included')).toMatchObject({
      kind: 'rejected', code: 'not-configured-voice-vid', reason: expect.stringContaining('VID 20'),
    });
  });

  it.each([1, 4094])('resolves wire VID %i by the declaration, independent of the identity spelling', vid => {
    const topology = tagbridge();
    topology.vlans[1]!.vid = vid;
    expect(validateTopologies([topology], registry)).toEqual([]);
    const bytes = tagged(0x7000 | vid); // PCP 3, DEI 1, followed by the twelve-bit VID.
    expect(admitVlanFrame(topology, portId('west-span'), bytes, 'included')).toMatchObject({
      kind: 'admitted', vid, vlanId: vlanId(20), wireTag: { vid, pcp: 3, dei: 1 },
    });
  });

  it('admits tagged voice and untagged data when both use the same VID', () => {
    const topology = configured('phone');
    const office = topology.devices[0]!.ports.find(port => port.id === portId('west-office'))!;
    office.membership.dataVlanId = office.membership.voiceVlanId!;
    expect(admitVlanFrame(topology, office.id, capture('plain'), 'included')).toMatchObject({
      kind: 'admitted', vid: 20, wireTag: null, reason: expect.stringContaining('data VLAN 20'),
    });
    expect(admitVlanFrame(topology, office.id, capture('voice20'), 'included')).toMatchObject({
      kind: 'admitted', vid: 20, wireTag: { vid: 20, pcp: 5, dei: 0 }, reason: expect.stringContaining('voice VLAN 20'),
    });
  });

  it('leaves unmodeled untagged reception on a tagged-native trunk unscored', () => {
    const topology = tagbridge();
    topology.devices[0]!.ports[1]!.membership.tagNative = true;
    expect(admitVlanFrame(topology, portId('west-span'), capture('plain'), 'included').kind).toBe('authoring-error');
  });

  it('returns the T020 integrity observation before a plain access port can reject the tag', () => {
    const topology = tagbridge();
    const bytes = capture('voice20');
    bytes[bytes.length - 1] = bytes.at(-1)! ^ 1;
    const corrupt = admitVlanFrame(topology, portId('west-desk'), bytes, 'included');
    const omitted = admitVlanFrame(topology, portId('west-desk'), bytes.subarray(0, -4), 'omitted');
    expect(corrupt).toMatchObject({ kind: 'reception', outcome: 'drop' });
    expect(omitted).toMatchObject({ kind: 'reception', outcome: 'unobserved' });
    expect(corrupt).not.toHaveProperty('vlanId');
    expect(omitted).not.toHaveProperty('vlanId');
  });

  it('returns authoring diagnostics for an unknown ingress, an endpoint or an incomplete envelope', () => {
    const invalid = deck.authoringCase;
    const topology = configured(invalid.config);
    const bytes = capture(invalid.send.wire);
    expect(admitVlanFrame(topology, portId(invalid.send.port), bytes, 'included')).toMatchObject({
      kind: invalid.outcome, code: invalid.reason, ingressPortId: portId(invalid.send.port),
    });
    expect(admitVlanFrame(topology, portId('sender-nic'), bytes, 'included').kind).toBe('authoring-error');
    expect(admitVlanFrame(topology, portId('west-desk'), bytes.subarray(0, 20), 'included').kind).toBe('authoring-error');
  });
});
