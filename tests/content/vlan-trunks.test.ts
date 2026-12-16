// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import deck from '../fixtures/spec002/vlan-trunks.json';
import octets from '../fixtures/spec002/ethernet-octets.json';

function entry<T extends object>(table: T, key: string): T[keyof T] {
  if (!Object.hasOwn(table, key)) throw new Error(`Unknown fixture reference: ${key}`);
  return table[key as keyof T];
}

function portsFor(config: string): Record<string, string> {
  return { ...deck.baselinePorts, ...entry(deck.configurations, config).replace };
}

function hex(text: string) {
  expect(text).toMatch(/^(?:[0-9a-f]{2}(?: [0-9a-f]{2})*)?$/);
  return Buffer.from(text.replaceAll(' ', ''), 'hex');
}

type Port = typeof deck.portProfiles[keyof typeof deck.portProfiles];

function memberVids(port: Port): number[] {
  if ('allowedVids' in port) return port.allowedVids;
  if ('voiceVid' in port) return [port.dataVid, port.voiceVid];
  return [port.dataVid];
}

describe('T008 Tagbridge wire observations', () => {
  it('starts all paired sends at the specified edge of the same cold two-bridge exercise', () => {
    expect(deck.initialState.edgesInCounterOrder).toEqual([
      'west-desk', 'west-office', 'west-registry', 'east-desk', 'east-office', 'east-registry',
    ]);
    expect(deck.initialState.spanEnds).toEqual(['west-span', 'east-span']);
    expect([deck.initialState.westFdb, deck.initialState.eastFdb]).toEqual([[], []]);
    expect(deck.initialState.edgeCopyCounters).toEqual([0, 0, 0, 0, 0, 0]);
    expect(deck.cases.map(c => [c.id, c.config, c.send.port, c.send.wire])).toEqual([
      ['allowed-20', 'both-allow', 'west-desk', 'plain'],
      ['omitted-20', 'both-omit20', 'west-desk', 'plain'],
      ['still-allowed-10', 'both-omit20', 'west-office', 'plain'],
      ['omitted-at-receiver', 'east-omits20', 'west-desk', 'plain'],
      ['native-99', 'both-allow', 'west-registry', 'plain'],
      ['spare-access-20', 'spare-jack', 'west-office', 'plain'],
      ['plain-port-voice-tag', 'both-allow', 'west-office', 'voice20'],
      ['phone-workstation', 'phone', 'west-office', 'plain'],
      ['phone-voice', 'phone', 'west-office', 'voice20'],
      ['phone-voice-dei', 'phone', 'west-office', 'voice20-marked'],
      ['phone-other-tag', 'phone', 'west-office', 'tag99'],
      ['toward-phone', 'phone', 'east-desk', 'plain'],
      ['toward-workstation', 'phone', 'east-office', 'plain'],
    ]);
  });

  it('pins both trunk records including the receiving allowed list when the sender emits zero copies', () => {
    expect(deck.portProfiles.allNative99).toEqual({ mode: 'trunk', allowedVids: [10, 20, 99], nativeVid: 99, tagNative: false });
    expect(deck.portProfiles.omit20).toEqual({ mode: 'trunk', allowedVids: [10, 99], nativeVid: 99, tagNative: false });
    expect(deck.portProfiles.allNative10).toEqual({ mode: 'trunk', allowedVids: [10, 20, 99], nativeVid: 10, tagNative: false });
    expect(deck.portProfiles.officePhone).toEqual({ mode: 'voice-access', dataVid: 10, voiceVid: 20 });
    expect(deck.configurations['both-omit20'].replace).toEqual({ 'west-span': 'omit20', 'east-span': 'omit20' });
    expect(deck.configurations['east-omits20'].replace).toEqual({ 'east-span': 'omit20' });
  });

  it.each(Object.entries(deck.wires))('decodes the complete %s capture and recomputes its FCS', (_, wire) => {
    const tag = hex(wire.tagHex);
    const addresses = hex(deck.addressHex);
    const payload = hex(deck.typePacketPadHex);
    const reference = octets.cases.find(c => c.id === 'c02-good')!;
    const plain = hex(reference.captureHex.join(' '));
    expect(Buffer.concat([addresses, payload])).toEqual(plain.subarray(0, -4));
    expect(addresses.toString('hex')).toBe(
      (deck.initialState.destination + deck.initialState.source).replaceAll(':', ''),
    );
    if (tag.length) {
      expect(tag.length).toBe(4);
      expect(tag.readUInt16BE(0)).toBe(0x8100);
      const tci = tag.readUInt16BE(2);
      expect([wire.vid, wire.pcp, wire.dei]).toEqual([tci & 0xfff, tci >>> 13, (tci >>> 12) & 1]);
    } else {
      expect([wire.vid, wire.pcp, wire.dei]).toEqual([null, null, null]);
    }
    const body = Buffer.concat([addresses, tag, payload]);
    const fcs = Buffer.alloc(4);
    fcs.writeUInt32LE(crc32(body));
    expect(hex(wire.fcsHex)).toEqual(fcs);
    expect(wire.length).toBe(body.length + fcs.length);
  });

  it('retains voice VID 20 and PCP 5 across the two DEI readings', () => {
    const voice = deck.wires.voice20;
    const marked = deck.wires['voice20-marked'];
    expect([voice.vid, voice.pcp, voice.dei]).toEqual([20, 5, 0]);
    expect([marked.vid, marked.pcp, marked.dei]).toEqual([20, 5, 1]);
    expect(marked.fcsHex).not.toBe(voice.fcsHex);
  });

  it.each(['allowed-20', 'spare-access-20'])('%s reaches the intended desk and leaves both other districts quiet', id => {
    const c = deck.cases.find(card => card.id === id)!;
    expect(c.hops.map(h => [h.rx, h.wire, h.admitVid])).toEqual([
      [c.send.port, 'plain', 20], ['east-span', 'tag20', 20],
    ]);
    expect(c.edgeCopies).toEqual([0, 0, 0, 1, 0, 0]);
  });

  it.each(deck.cases)('$id reconciles every tap, admission, exclusion, source row and station counter', c => {
    const ports = portsFor(c.config);
    let arrival: { port: string; wire: string } | undefined = c.send;
    const learned: [string, number, string][] = [];
    const stationCopies = new Map(deck.initialState.edgesInCounterOrder.map(port => [port, 0]));
    for (const hop of c.hops) {
      expect({ port: hop.rx, wire: hop.wire }).toEqual(arrival);
      arrival = undefined;
      const bridge = hop.rx.split('-')[0]!;
      const port = entry(deck.portProfiles, entry(ports, hop.rx));
      const input = entry(deck.wires, hop.wire);
      const vid = input.vid ?? ('nativeVid' in port ? port.nativeVid : port.dataVid);
      let drop: string | undefined;
      if (input.vid !== null && port.mode === 'access') drop = 'tag-on-plain-access';
      if ('voiceVid' in port && input.vid !== null && input.vid !== port.voiceVid) drop = 'not-configured-voice-vid';
      if ('allowedVids' in port && !port.allowedVids.includes(vid)) drop = 'vid-omitted-on-ingress';
      if (drop) {
        expect(hop).toEqual({ rx: hop.rx, wire: hop.wire, drop, admitVid: null, tx: {} });
        continue;
      }
      expect(hop.admitVid).toBe(vid);
      expect(hop).not.toHaveProperty('drop');
      learned.push([bridge, vid, hop.rx]);

      // A cold unicast selects precisely the other local ports in this broadcast domain.
      const copies: string[] = [], outside: string[] = [], omitted: string[] = [];
      for (const [id, name] of Object.entries(ports)) {
        if (id === hop.rx || !id.startsWith(bridge + '-')) continue;
        const out = entry(deck.portProfiles, name);
        if (!memberVids(out).includes(vid)) {
          const excluded = 'allowedVids' in out ? omitted : outside;
          excluded.push(id);
          continue;
        }
        copies.push(id);
        const wireName: string | undefined = entry(hop.tx, id);
        if (!wireName) throw new Error(`Missing emitted capture at ${id}`);
        const wire = entry(deck.wires, wireName);
        const tagged = 'nativeVid' in out ? out.tagNative || vid !== out.nativeVid : 'voiceVid' in out && vid === out.voiceVid;
        expect(wire.vid).toBe(tagged ? vid : null);
        if (tagged) expect([wire.pcp, wire.dei]).toEqual([input.pcp ?? 0, input.dei ?? 0]);
        if ('allowedVids' in out) {
          const peer = deck.initialState.spanEnds.find(end => end !== id)!;
          arrival = { port: peer, wire: wireName };
        } else {
          stationCopies.set(id, stationCopies.get(id)! + 1);
        }
      }
      expect(Object.keys(hop.tx).sort()).toEqual(copies.sort());
      expect([...(hop.outsideVlan ?? [])].sort()).toEqual(outside.sort());
      const omittedOnTrunk = 'omittedOnTrunk' in hop ? hop.omittedOnTrunk : [];
      expect([...omittedOnTrunk].sort()).toEqual(omitted.sort());
    }
    expect(arrival).toBeUndefined();
    expect(c.fdbAfter).toEqual(learned);
    expect(c.edgeCopies).toEqual([...stationCopies.values()]);
  });

  it('pairs the incomplete native observation with both complete configuration comparisons', () => {
    expect(deck.nativeInspections.map(i => [i.config, i.read, i.finding])).toEqual([
      ['native-mismatch', ['west-span'], 'insufficient-evidence'],
      ['both-allow', ['west-span', 'east-span'], 'native-vids-match'],
      ['native-mismatch', ['west-span', 'east-span'], 'native-vid-mismatch'],
    ]);
  });

  it.each(deck.nativeInspections)('$id uses only the native VIDs visible at this revision', inspection => {
    const ports = portsFor(inspection.config);
    const observed = Object.fromEntries(inspection.read.map(id => {
      expect(deck.initialState.spanEnds).toContain(id);
      const port = entry(deck.portProfiles, entry(ports, id));
      if (!('nativeVid' in port)) throw new Error('Expected a trunk record');
      return [id, port.nativeVid] as const;
    }));
    expect(inspection.observedNative).toEqual(observed);
    if (Object.keys(observed).length < 2) {
      expect(inspection.finding).toBe('insufficient-evidence');
    } else {
      expect(inspection.finding).toBe(observed['west-span'] === observed['east-span'] ? 'native-vids-match' : 'native-vid-mismatch');
    }
  });

  it('keeps a missing port separate from a received frame denied by admission', () => {
    const c = deck.authoringCase;
    expect(portsFor(c.config)).not.toHaveProperty(c.send.port);
    expect([c.outcome, c.reason, c.learnerVerdict]).toEqual(['authoring-error', 'unknown-ingress', null]);
    expect([c.hops, c.fdbAfter, c.edgeCopies]).toEqual([[], [], deck.initialState.edgeCopyCounters]);
  });
});
