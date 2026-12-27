// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { addressReading, readObservation } from '../../../src/ui/wilderness/console.ts';
import type { Transcript, TranscriptEvent } from '../../../src/domain/network/transcript.ts';
import { citadelRide, posternRide, tribunalRide } from '../../presentation/wilderness/ride-fixture.ts';
import deck from '../../fixtures/spec007/T008/cases.json' with { type: 'json' };

function at(record: Transcript, type: TranscriptEvent['type']) {
  const index = record.steps.findIndex(step => step.event.type === type);
  const reading = readObservation(record, index);
  if (!reading) throw Error('Missing ' + type);
  return reading;
}

describe('Semantic packet inspection', () => {
  it('shows only observed facts and preserves distinct link and IP checks', () => {
    const record = posternRide();
    const first = readObservation(record, 0)!;
    expect(first).toMatchObject({ packet: [], routes: [], cache: [], compare: [], addresses: [] });
    expect(first.frame[0]!.rows).toEqual([['Capture', deck.evidence.frames.arrival]]);
    const decoded = at(record, 'ethernet.verified');
    expect(decoded.packet).toEqual([]);
    expect(decoded.frame[0]!.caption).toBe('Incoming Ethernet frame · Gi0/0');
    expect(decoded.frame[0]!.rows[0]).toEqual(['Destination MAC', '0 · 6', '02:00:00:00:10:01']);
    expect(decoded.frame[0]!.rows.at(-1)).toEqual(['Frame check sequence (FCS)', '60 · 4', 'b2 b9 48 2d']);
    const removed = at(record, 'ethernet.removed');
    expect(removed).toMatchObject({ packet: [], frame: [], compare: [] });
    const checked = at(record, 'ipv4.validated');
    expect(checked.routes).toEqual([]);
    expect(checked.packet[0]!.rows.map(row => row[1])).toEqual(
      deck.evidence.headers.arrival.fields.map(value => Array.isArray(value) ? 'None' : String(value)));
    expect(checked.packet[1]!.rows).toEqual([
      ['Header', deck.evidence.headers.arrival.headerHex], ['Payload', '9c 40 9c 41 00 0a 00 00 4e 51'],
    ]);
    const inFlight = Object.fromEntries(at(record, 'ttl.decremented').packet[0]!.rows);
    expect(inFlight).toMatchObject({ 'Time to live (TTL)': '63', 'Header checksum': '8e74' });
    expect(at(record, 'checksum.updated').packet[0]!.rows).toContainEqual(['Header checksum', '8f74']);
    expect(JSON.stringify(at(record, 'egress.checked'))).not.toMatch(/ARP request|02:00:00:00:30:02|32 1b 53 eb/);
    expect(at(record, 'ethernet.sent').compare).toEqual([{
      caption: 'Across this router', columns: ['Field', 'In · Gi0/0', 'Out · Gi0/1'],
      rows: [
        ['Destination MAC', '02:00:00:00:10:01', '02:00:00:00:30:02'],
        ['Source MAC', '02:00:00:00:10:31', '02:00:00:00:30:01'],
        ['FCS', 'b2 b9 48 2d', '32 1b 53 eb'], ['Source IP', '192.0.2.31', '192.0.2.31'],
        ['Destination IP', '198.51.100.7', '198.51.100.7'], ['TTL', '64', '63'], ['IP checksum', '8e74', '8f74'],
      ],
    }]);
  });

  it('keeps ARP distinct from both Ethernet delivery and the waiting packet', () => {
    const record = posternRide();
    const request = at(record, 'arp.request'), reply = at(record, 'arp.reply');
    expect(request.packet).toEqual(reply.packet);
    expect(request.frame[0]!.rows).toEqual([
      ['Hardware type', '00 01'], ['Protocol type', '08 00'], ['Hardware length', '6'], ['Protocol length', '4'],
      ['Operation', '00 01'], ['Sender MAC', '02:00:00:00:30:01'], ['Sender IP', '203.0.113.1'],
      ['Target MAC', '00:00:00:00:00:00'], ['Target IP', '203.0.113.2'],
    ]);
    expect(request.frame[1]!.rows[0]).toEqual(['Destination MAC', '0 · 6', 'ff:ff:ff:ff:ff:ff']);
    expect(reply.frame[0]!.rows).toContainEqual(['Sender MAC', '02:00:00:00:30:02']);
    expect(reply.cache[0]!.rows).toEqual([]);
    expect(at(record, 'arp.learned').cache[0]!.rows).toEqual([
      ['203.0.113.2', '02:00:00:00:30:02\nGi0/1', 'Learned 0\nExpires 60000'],
    ]);
    expect(at(posternRide('warm'), 'ethernet.sent').compare).toEqual(at(record, 'ethernet.sent').compare);
    const silent = at(posternRide('spare', true), 'arp.request');
    expect(silent.event[0]!.rows).toContainEqual(['Stop reason', 'no-arp-reply']);
    expect(silent.compare).toEqual([]);
  });

  it.each([
    ['letter', 'left', '198.51.100.0/25', '203.0.113.10'],
    ['partner', 'right', '198.51.100.0/25', '203.0.113.26'],
    ['outer', 's24', '198.51.100.0/24', '203.0.113.6'],
    ['away', 's0', '0.0.0.0/0', '203.0.113.14'],
  ] as const)('shows the exact forwarded member, installed and excluded rows for %s', (key, route, prefix, immediate) => {
    const answer = at(tribunalRide(key), 'fib.selected');
    const [choice, rib, excluded, fib] = answer.routes;
    expect(Object.fromEntries(choice!.rows)).toMatchObject({
      'Selected route': route, 'Longest match': prefix, 'Next hop on link': immediate,
    });
    for (const table of [rib!, fib!]) {
      expect(table.rows.map(([id]) => id)).toEqual(['c10', 'c14', 'c26', 'c6', 'left', 'right', 's0', 's24']);
    }
    expect(rib!.rows[4]).toEqual(['left', '198.51.100.0/25\nospf · AD 110\n20 cost', '203.0.113.10\nGi0/1']);
    expect(fib!.rows.at(-1)).toEqual(['s24', '198.51.100.0/24\nforward\ns24 → c6', '203.0.113.6\nGi0/0']);
    expect(excluded!.rows.map(row => row.slice(0, 2))).toEqual([['b24', 'higher-ad'], ['o24', 'higher-ad']]);
    expect(answer.cache[0]!.rows).toHaveLength(4);
  });

  it('keeps zero internal TTL and the ICMP quote separate', () => {
    const record = posternRide('ttl-one');
    const drop = at(record, 'ipv4.discarded');
    expect(drop.packet[0]!.rows).toContainEqual(['Time to live (TTL)', '0']);
    expect(drop.frame).toEqual([]);
    const reply = at(record, 'icmp.generated');
    expect(reply.event[0]!.rows).toContainEqual(['quote ttl', '1']);
    expect(reply.packet[0]!.rows).toContainEqual(['Time to live (TTL)', '64']);
    expect(at(record, 'reply.sent').compare).toEqual([]);
  });

  it('reads the whole IPv6 chain, fragment fields, scope and expanded hextets', () => {
    const chain = at(citadelRide('chain'), 'ipv6.validated');
    expect(chain.packet[0]!.rows.map(row => row[1])).toEqual([
      '6', '42', '74565', '32', '0', '4', '2001:db8:22:a::1', '2001:db8:22:b::2',
    ]);
    expect(chain.packet[1]!.rows.map(row => row[0])).toEqual(['IPv6', 'Hop-by-Hop', 'Destination', 'UDP']);
    expect(chain.packet[2]!.rows).toEqual([['Protocol', '17'], ['Byte offset', '56']]);
    expect(chain.addresses[0]!.rows[0]![1]).toContain('2001:0db8:0022:000a:0000:0000:0000:0001');
    expect(at(citadelRide('first'), 'ipv6.validated').packet[1]!.rows[1]![2]).toContain('more true');
    expect(at(citadelRide('large'), 'icmp.generated').event[0]!.rows).toContainEqual(['icmp type', '2']);
    expect(at(citadelRide('fit'), 'ethernet.sent').compare[0]!.rows.at(-1)).toEqual(['Hop Limit', '2', '1']);
    expect(addressReading('::/0')).toBe('0000:0000:0000:0000:0000:0000:0000:0000\nIPv6 hextets · ' +
      Array(8).fill('0 0 0 0').join(', ') + ' · prefix length 0');
    expect(addressReading('198.51.100.0/25')).toBe('IPv4 octets · 198, 51, 100, 0 · prefix length 25');
    expect(addressReading('02:00:00:00:30:01')).toBe('MAC bytes · 0 2, 0 0, 0 0, 0 0, 3 0, 0 1');
  });

  it('refuses invalid positions and reads immutable histories in either direction', () => {
    for (const record of [posternRide('corrupt-header'), posternRide(), tribunalRide('away'), citadelRide('chain')]) {
      const initial = JSON.stringify(record);
      for (const index of [-1, 0.1, NaN, Infinity, record.steps.length]) expect(readObservation(record, index)).toBeNull();
      const views = record.steps.map(step => readObservation(record, step.index));
      for (const step of [...record.steps].reverse()) {
        const view = readObservation(record, step.index)!;
        expect(view).toEqual(views[step.index]);
        expect(view.history[0]!.rows).toHaveLength(step.index + 1);
      }
      expect(JSON.stringify(record)).toBe(initial);
    }
  });
});
