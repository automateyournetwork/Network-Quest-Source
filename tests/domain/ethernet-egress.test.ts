// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { scenarioTopology } from '../../src/content/schema-types.generated';
import { forwardEthernetFrame } from '../../src/domain/ethernet-egress';
import { createForwardingDatabase, type IngressState } from '../../src/domain/forwarding-database';
import { viewEthernetFrame, type CaptureFcs } from '../../src/domain/ethernet-frame';
import { capture, configured, portId, vlanId } from '../fixtures/spec002/tagbridge';
import deck from '../fixtures/spec002/vlan-trunks.json';

function run(topology: scenarioTopology, port: string, bytes: Uint8Array, fcs: CaptureFcs = 'included', state: IngressState = 'forwarding') {
  const bridge = topology.devices.find(device => device.ports.some(p => p.id === portId(port)))!;
  const states: Record<string, Record<string, IngressState>> = {};
  for (const vlan of topology.vlans) {
    states[vlan.id] = Object.fromEntries(bridge.ports.map(p => [p.id, p.id === portId(port) ? state : 'forwarding']));
  }
  const database = createForwardingDatabase(bridge.id, 0, 10);
  if (database.kind === 'authoring-error') throw new Error(database.reason);
  return forwardEthernetFrame(topology, database, states, { ingressPortId: portId(port), tick: 1, capture: bytes, captureFcs: fcs });
}

function transmitted(result: ReturnType<typeof run>) {
  if (result.kind === 'authoring-error') throw new Error(result.reason);
  return result.copies;
}

function withFcs(protectedBytes: Buffer) {
  const wire = Buffer.concat([protectedBytes, Buffer.alloc(4)]);
  wire.writeUInt32LE(crc32(protectedBytes), protectedBytes.length);
  return wire;
}

describe('DL04 emitted Ethernet captures', () => {
  it.each(deck.cases)('$id reproduces every reviewed capture on its actual link', example => {
    const topology = configured(example.config);
    const atPort = new Map<string, Uint8Array>([[portId(example.send.port), capture(example.send.wire)]]);
    for (const hop of example.hops) {
      const bytes = atPort.get(portId(hop.rx))!;
      expect(Buffer.from(bytes)).toEqual(capture(hop.wire));
      const original = Buffer.from(bytes);
      const copies = transmitted(run(topology, hop.rx, bytes));
      expect(copies.map(c => c.portId).sort()).toEqual(Object.keys(hop.tx).map(portId).sort());
      for (const { portId: tx, capture: out } of copies) {
        const label = Object.entries(hop.tx).find(([name]) => portId(name) === tx)![1]!;
        expect(Buffer.from(out)).toEqual(capture(label));
        expect(Buffer.from(out).readUInt32LE(out.length - 4)).toBe(crc32(out.subarray(0, -4)));
        const peer = topology.links.find(link => link.ends.includes(tx))!.ends.find(id => id !== tx)!;
        atPort.set(peer, out);
      }
      expect(Buffer.from(bytes)).toEqual(original);
    }
  });

  it('pads a short tagged frame on tag removal and preserves nonzero incoming pad', () => {
    const body = capture('tag20').subarray(0, 60);
    body.set([0xaa, 0x55], 58);
    const input = withFcs(body);
    const expected = withFcs(Buffer.concat([body.subarray(0, 12), body.subarray(16), Buffer.alloc(4)]));
    const [copy] = transmitted(run(configured('both-allow'), 'east-span', input));
    expect(copy?.portId).toBe(portId('east-desk'));
    expect(Buffer.from(copy!.capture)).toEqual(expected);
    expect(viewEthernetFrame(copy!.capture, 'included')).toMatchObject({ kind: 'frame-view', frameOctets: 64 });
  });

  it('tags the largest supported IPv4 packet from a nonzero capture offset', () => {
    const protectedBytes = Buffer.alloc(1514, 0x6b);
    capture('plain').copy(protectedBytes, 0, 0, 54);
    protectedBytes.writeUInt16BE(1500, 16);
    protectedBytes.writeUInt16BE(1480, 38);
    const image = withFcs(protectedBytes);
    const backing = Buffer.concat([Buffer.alloc(7, 0xae), image, Buffer.alloc(3, 0xef)]);
    const [copy] = transmitted(run(configured('both-allow'), 'west-desk', backing.subarray(7, -3)));
    const body = Buffer.concat([protectedBytes.subarray(0, 12), Buffer.from([0x81, 0, 0, 20]), protectedBytes.subarray(12)]);
    expect(Buffer.from(copy!.capture)).toEqual(withFcs(body));
    expect(copy!.capture.length).toBe(1522);
    expect(backing.subarray(7, -3)).toEqual(image);
  });

  it('uses the declared tagged-native transmit policy', () => {
    const topology = configured('both-allow');
    const span = topology.devices[0]!.ports.find(p => p.id === portId('west-span'))!;
    span.membership.tagNative = true;
    const [copy] = transmitted(run(topology, 'west-registry', capture('plain')));
    expect(copy?.portId).toBe(span.id);
    expect(Buffer.from(copy!.capture)).toEqual(capture('tag99'));
  });

  it('keeps the receiving native VID local across a mismatch', () => {
    const topology = configured('native-mismatch');
    const [span] = transmitted(run(topology, 'west-registry', capture('plain')));
    const result = run(topology, 'east-span', span!.capture);
    expect(result).toMatchObject({ admission: { vid: 10 }, copies: [{ portId: portId('east-office') }] });
    expect(Buffer.from(transmitted(result)[0]!.capture)).toEqual(capture('plain'));
  });

  it('keeps source and sibling captures independent and preserves every priority and DEI value', () => {
    const topology = configured('phone');
    for (let pcp = 0; pcp < 8; pcp++) {
      for (const dei of [0, 1]) {
        const body = capture('voice20').subarray(0, -4);
        body.writeUInt16BE((pcp << 13) | (dei << 12) | 20, 14);
        const input = withFcs(body);
        const copies = transmitted(run(topology, 'west-office', input));
        const span = copies.find(c => c.portId === portId('west-span'))!;
        const desk = copies.find(c => c.portId === portId('west-desk'))!;
        expect(Buffer.from(span.capture)).toEqual(input);
        desk.capture.fill(0);
        expect(Buffer.from(span.capture)).toEqual(input);
        span.capture.fill(0);
        expect(input).toEqual(withFcs(body));
      }
    }
  });

  it('reports an unmodeled shared voice/data egress without exposing a partial hop', () => {
    const topology = configured('phone');
    const jack = topology.devices[0]!.ports.find(p => p.id === portId('west-office'))!;
    jack.membership.dataVlanId = vlanId(20);
    const result = run(topology, 'west-span', capture('tag20'));
    expect(result).toMatchObject({ kind: 'authoring-error', reason: expect.stringContaining(jack.id) });
    expect(result).not.toHaveProperty('copies');
    expect(result).not.toHaveProperty('learning');
  });

  it('emits zero captures after a bad FCS, omitted FCS, or nonforwarding ingress', () => {
    const topology = configured('both-allow');
    const plain = capture('plain');
    const bad = Buffer.from(plain);
    bad[bad.length - 1] = bad.at(-1)! ^ 1;
    expect(run(topology, 'west-desk', bad)).toMatchObject({ selection: { decision: 'drop-bad-fcs' }, copies: [] });
    expect(run(topology, 'west-desk', plain.subarray(0, -4), 'omitted')).toMatchObject({ selection: { decision: 'integrity-unobserved' }, copies: [] });
    for (const state of ['learning', 'discarding'] as const) {
      expect(transmitted(run(topology, 'west-desk', plain, 'included', state))).toEqual([]);
    }
  });
});
