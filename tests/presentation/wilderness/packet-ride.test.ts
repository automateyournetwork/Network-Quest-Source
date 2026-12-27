// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { Transcript, TranscriptEvent } from '../../../src/domain/network/transcript.ts';
import { packetView } from '../../../src/presentation/wilderness/packet-view.ts';
import { citadelRide, posternRide, tribunalRide } from './ride-fixture.ts';

function viewAt(ride: Transcript, type: TranscriptEvent['type']) {
  const step = ride.steps.find(step => step.event.type === type);
  if (!step) throw Error('Missing observation ' + type);
  const view = packetView(step);
  return { ...view, fields: Object.fromEntries(view.labels) };
}

describe('Wilderness packet ride', () => {
  it('reveals the Postern envelope and its contents only when observed', () => {
    const ride = posternRide();
    expect(viewAt(ride, 'physical.received')).toMatchObject({ pose: 'sealed', mark: '', fields: {} });
    expect(viewAt(ride, 'physical.received').labels).toEqual([]);
    expect(viewAt(ride, 'ethernet.verified').fields).toEqual({
      'Source MAC': '02:00:00:00:10:31', 'Destination MAC': '02:00:00:00:10:01', FCS: 'b2 b9 48 2d',
    });
    expect(viewAt(ride, 'ethernet.removed')).toMatchObject({ pose: 'opening', labels: [], mark: '' });
    expect(viewAt(ride, 'ipv4.validated')).toMatchObject({
      pose: 'letter', mark: 'NQ', fields: { 'Source IP': '192.0.2.31', 'Destination IP': '198.51.100.7', TTL: '64' },
    });
    expect(viewAt(ride, 'ingress.checked').fields).not.toHaveProperty('Next hop');
    expect(viewAt(ride, 'fib.selected').fields).toHaveProperty('Next hop', '203.0.113.2');
    expect(viewAt(ride, 'ttl.decremented').fields).toMatchObject({ TTL: '63', 'IP checksum': '8e74' });
    expect(viewAt(ride, 'checksum.updated').fields).toMatchObject({ TTL: '63', 'IP checksum': '8f74' });
  });

  it('keeps the letter on the desk during both ARP frames, then fits a fresh envelope before sending', () => {
    const ride = posternRide();
    const request = viewAt(ride, 'arp.request'), reply = viewAt(ride, 'arp.reply');
    for (const view of [request, reply]) {
      expect(view).toMatchObject({ arp: true, pose: 'arp', mark: 'NQ' });
      expect(view.fields).not.toHaveProperty('Destination MAC');
      expect(view.fields).toHaveProperty('Destination IP', '198.51.100.7');
    }
    expect(request.fields).toHaveProperty('ARP Destination MAC', 'ff:ff:ff:ff:ff:ff');
    expect(reply.fields).toHaveProperty('ARP Source MAC', '02:00:00:00:30:02');
    expect(viewAt(ride, 'arp.learned')).toMatchObject({ pose: 'letter', arp: false });
    expect(viewAt(ride, 'ethernet.built')).toMatchObject({ pose: 'sealed', mark: 'NQ' });
    const send = viewAt(ride, 'ethernet.sent');
    expect(send).toMatchObject({ pose: 'sent', mark: 'NQ', fields: {
      'Source IP': '192.0.2.31', 'Destination IP': '198.51.100.7', TTL: '63', 'IP checksum': '8f74',
      'Source MAC': '02:00:00:00:30:01', 'Destination MAC': '02:00:00:00:30:02', FCS: '32 1b 53 eb',
    } });
    expect(send.description).toContain('Receipt is unconfirmed');
    const warm = posternRide('warm');
    expect(warm.steps.map(packetView).some(step => step.arp)).toBe(false);
    expect(viewAt(warm, 'ethernet.sent')).toEqual(send);
  });

  it('shows TTL expiry and a separately originated ICMP message even when it quotes NQ', () => {
    const ride = posternRide('ttl-one');
    expect(viewAt(ride, 'ipv4.discarded')).toMatchObject({ pose: 'stopped', fields: { TTL: '0' } });
    expect(viewAt(ride, 'icmp.eligible')).toMatchObject({ pose: 'empty', mark: '', labels: [] });
    expect(viewAt(ride, 'icmp.generated')).toMatchObject({ title: 'Time Exceeded', mark: 'ICMP', nq: false });
    expect(viewAt(ride, 'reply.sent')).toMatchObject({ pose: 'sent', fields: {
      'Source IP': '192.0.2.1', 'Destination IP': '192.0.2.31', TTL: '64', Exit: 'Gi0/0',
    } });
    expect(ride.steps.map(packetView).some(step => step.arp)).toBe(false);
  });

  it.each([
    ['corrupt-trailer', 'Broken seal'], ['wrong-interface', 'Wrong counter'], ['corrupt-header', 'Packet discarded'],
  ])('keeps %s distinct and never reveals an unvalidated packet', (name, title) => {
    const ride = posternRide(name);
    const views = ride.steps.map(packetView);
    expect(views.at(-1)).toMatchObject({ pose: 'stopped', title });
    expect(views.every(view => view.mark === '')).toBe(true);
  });

  it('stops at the actual unanswered request', () => {
    const ride = posternRide('spare', true);
    expect(packetView(ride.steps.at(-1)!)).toMatchObject({ pose: 'stopped', arp: true, description: expect.stringContaining('No reply') });
  });

  it.each([
    ['letter', '198.51.100.0/25', '203.0.113.10', 'Gi0/1'],
    ['outer', '198.51.100.0/24', '203.0.113.6', 'Gi0/0'],
    ['away', '0.0.0.0/0', '203.0.113.14', 'Gi0/2'],
  ] as const)('reads the actual installed match at the Hall for %s', (key, prefix, hop, exit) => {
    const ride = tribunalRide(key);
    expect(viewAt(ride, 'fib.selected').description).toContain(prefix);
    expect(viewAt(ride, 'ethernet.sent').fields).toMatchObject({ 'Next hop': hop, Exit: exit });
  });

  it('separates the Dominion Hop Limit, Packet Too Big and an incomplete IPv6 neighbor lookup', () => {
    const ride = citadelRide('large');
    const hop = viewAt(ride, 'hop.decremented');
    expect(hop.fields).toHaveProperty('Hop Limit', '1');
    expect(hop.fields).not.toHaveProperty('IP checksum');
    expect(viewAt(ride, 'icmp.generated')).toMatchObject({ title: 'Packet Too Big', mark: 'ICMPv6' });
    expect(viewAt(ride, 'reply.sent').fields).toHaveProperty('Destination IP', '2001:db8:22:a::1');
    expect(viewAt(citadelRide('fit'), 'ethernet.sent').mark).toBe('IPv6');
    const pending = citadelRide('large', true);
    expect(packetView(pending.steps.at(-1)!)).toMatchObject({ title: 'Reply waiting', pose: 'letter' });
    expect(pending.steps.map(packetView).some(step => step.arp)).toBe(false);
  });

  it('produces the same views in both directions without changing a recording', () => {
    for (const ride of [posternRide(), posternRide('ttl-one'), tribunalRide('letter'), citadelRide('large')]) {
      const before = JSON.stringify(ride);
      const views = ride.steps.map(packetView);
      expect([...ride.steps].reverse().map(packetView).reverse()).toEqual(views);
      expect(JSON.stringify(ride)).toBe(before);
      expect(views.every(view => view.title && view.description && !view.description.includes('undefined'))).toBe(true);
    }
  });
});
