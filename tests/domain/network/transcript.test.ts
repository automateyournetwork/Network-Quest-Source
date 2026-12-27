// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ForwardInput, ForwardRouter } from '../../../src/domain/network/forwarding.ts';
import { buildNetworkFrame } from '../../../src/domain/network/frame.ts';
import { buildIpv4Packet } from '../../../src/domain/network/ipv4-header.ts';
import { recordTranscript, replayStep, type Transcript, type TranscriptInput, type TranscriptStep } from '../../../src/domain/network/transcript.ts';
import deck from '../../fixtures/spec007/T008/cases.json' with { type: 'json' };
import tribunal from '../../fixtures/spec007/T012/cases.json' with { type: 'json' };
import citadel from '../../fixtures/spec007/T024/cases.json' with { type: 'json' };
import { hallInput } from './rib-fixture.ts';

const bytes = (hex: string) => Uint8Array.from(Buffer.from(hex.replaceAll(' ', ''), 'hex'));
const capture = (key: string) => bytes(deck.evidence.frames[key as keyof typeof deck.evidence.frames]);
const postern = deck.profiles.postern;
const { ingress, egress, messenger, localPeer } = postern.topology;
const scope = { family: 'ipv4', vrf: postern.vrf } as const;
const limits = { ospfMaximumPaths: 1, maxNextHopLookups: 1 };
const identity = { room: 'spec007:W01', profile: 'postern', configuration: 'base', attempt: 1 } as const;
const card = (id: string) => deck.cases.find(row => row.id === 'NW01.' + id)!;
const linked = (name: string, prefix: string) =>
  ({ interface: name, source: 'connected', prefix, metric: null, unit: null, nextHop: null } as const);

function gary(row = card('spare')): TranscriptInput & ForwardInput {
  const { initial, action } = row;
  const { route, peer } = initial;
  const router: ForwardRouter = { ...limits, ...scope, interfaces: {
    [ingress.interface]: { address: ingress.ip, prefix: ingress.network, mac: ingress.mac, peer: messenger.ip,
      peerMac: messenger.mac, link: 'up', vrf: scope.vrf, mtuBytes: ingress.mtuBytes },
    [egress.interface]: { address: egress.ip, prefix: egress.network, mac: egress.mac, peer: peer?.ip ?? route!.nextHop,
      ...(peer && { peerMac: peer.mac }), link: 'up', vrf: scope.vrf, mtuBytes: egress.mtuBytes },
  }, candidates: { near: linked(ingress.interface, ingress.network), far: linked(egress.interface, egress.network),
    ...(route && { remote: { ...route, source: 'static', metric: null, unit: null } }) } };
  return { ...identity, id: row.id, attempt: initial.attempt ?? 1, router, observer: postern.topology.router,
    ingress: ingress.interface, frame: capture(initial.frameRef!), cache: initial.arp!.map(row => ({ ...scope, ...row })),
    atMs: initial.atMs + ('advanceMs' in action ? action.advanceMs! : 0), entryLifetimeMs: postern.resolution.entryLifetimeMs,
    icmp: { source: ingress.ip, identification: postern.icmp.identification, limit: postern.icmp.ttl },
    ...(initial.requires && { requires: 'C12-successful-hop', declaredIpBytes: initial.declaredIpBytes! }) };
}

function record(input: TranscriptInput) {
  const result = recordTranscript(input);
  if (result.outcome !== 'recorded') throw Error(result.reason);
  return result;
}

function find(trace: Transcript, type: TranscriptStep['event']['type']) {
  const step = trace.steps.find(step => step.event.type === type);
  if (!step) throw Error('Missing step ' + type);
  return step;
}

function checkFrozen(value: unknown, visited = new Set<unknown>()) {
  if (value && typeof value === 'object' && !visited.has(value)) {
    visited.add(value);
    expect(Object.isFrozen(value)).toBe(true);
    for (const part of Object.values(value)) checkFrozen(part, visited);
  }
}

describe('NW01 observation without proof or scoring', () => {
  const trials = deck.cases.filter(row => ['hand-over', 'retest', 'predict-cache', 'observe-hop', 'open-fixture'].includes(row.action.type));
  it.each(trials)('matches the actual ordered messages through the final observed step for $id', row => {
    const input = gary(row);
    const copy = structuredClone(input);
    const trace = recordTranscript(input);
    expect(input).toEqual(copy);
    expect(recordTranscript(copy)).toEqual(trace);
    const { expected } = row;
    if (expected.outcome === 'authoring-error') {
      expect(trace).toEqual({ outcome: expected.outcome, reason: expected.reason, recoverable: true, events: expected.events });
      return;
    }
    if (trace.outcome !== 'recorded') throw Error(trace.reason);
    const start = expected.events.findIndex(event => event.type === 'physical.received');
    const sent = expected.events.findIndex(event => event.type === 'ethernet.sent');
    const actual = expected.events.slice(start, sent < 0 ? undefined : sent + 1).filter(event => event.type !== 'seal.refused');
    const messages = actual.map((observation, index) => {
      const { frameRef, headerRef, quoteFrame, ...event } = observation as Record<string, unknown>;
      const step = trace.steps[index]!;
      expect(step).toMatchObject({ index, id: row.id + '#' + index, room: identity.room, family: scope.family,
        observer: postern.topology.router, vrf: scope.vrf, atMs: input.atMs, profile: row.profile, attempt: input.attempt });
      if (index) expect(step.before).toBe(trace.steps[index - 1]!.after);
      if (typeof frameRef === 'string') {
        const original = trace.steps[0]!.wire;
        const image = step.wire ?? step.after.frame ?? original;
        expect(image!.bytes).toEqual([...capture(frameRef)]);
      }
      if (typeof headerRef === 'string') {
        const header = deck.evidence.headers[headerRef as keyof typeof deck.evidence.headers];
        expect(step.after.packet!.headerHex).toBe(header.headerHex);
        expect(step.after.packet!.fields.map(field => field.id)).toEqual(deck.evidence.fieldOrder);
        expect(step.after.packet!.fields.map(field => field.value)).toEqual(header.fields);
      }
      if (typeof quoteFrame === 'string') expect(step.after.packet!.payload.slice(8)).toEqual([...capture(quoteFrame).slice(14, 44)]);
      return event;
    });
    expect(trace.steps.map(step => step.event)).toEqual(messages);
    const outbound = trace.steps.filter(step => step.leg === 'forward' && step.event.type === 'ethernet.sent');
    expect(outbound).toHaveLength(expected.residual.forwarded!.length);
    expect(trace.steps.filter(step => step.event.type === 'arp.request')).toHaveLength(expected.residual.farArpRequests!);
    const last = trace.steps.at(-1)!;
    if (last.after.tables) expect(last.after.tables.cache).toEqual(expected.residual.arp!.map(row => ({ ...scope, ...row })));
    if (sent >= 0) expect(last.after).toMatchObject({ status: 'sent', reason: null });
    else {
      const loss = trace.steps.find(step => step.after.status === 'drop')!;
      expect(loss.after.reason).toBe(expected.residual.drop);
      expect(trace.steps.slice(0, loss.index).every(step => step.after.reason === null)).toBe(true);
    }
  });

  it('discloses new evidence only at each step and reserves a story slot without simulating the Seal', () => {
    const trace = record(gary());
    const arrival = find(trace, 'physical.received');
    expect(arrival.after).toEqual({ status: 'active', reason: null, frame: arrival.wire, packet: null, tables: null, selection: null });
    expect(arrival.wire).toMatchObject({ protocol: null, fields: [] });
    expect(find(trace, 'ethernet.removed').after.frame).toBeNull();
    expect(find(trace, 'ipv4.validated').before.packet).toBeNull();
    expect(find(trace, 'fib.selected').before.tables).toBeNull();
    expect(find(trace, 'fib.selected').after.tables!.cache).toEqual([]);
    const limit = find(trace, 'ttl.decremented');
    expect(limit.after.packet!.header).toMatchObject({ ttl: 63, checksum: '8e74' });
    expect(limit.after.packet!.bytes.slice(8, 12)).toEqual([63, 17, 142, 116]);
    expect(find(trace, 'checksum.updated').after.packet!.bytes.slice(8, 12)).toEqual([63, 17, 143, 116]);
    const slot = trace.steps.filter(step => step.slotAfter);
    expect(slot.map(step => step.event.type)).toEqual(['egress.checked']);
    expect(slot[0]!.slotAfter).toBe('seal.refused');
    expect(trace.steps[slot[0]!.index + 1]!.event.type).toBe('arp.miss');
    const learned = find(trace, 'arp.learned');
    expect(learned.before.tables!.cache).toEqual([]);
    expect(learned.after.tables!.cache).toHaveLength(1);
    expect(learned.after.frame).toBeNull();
    expect(find(trace, 'ethernet.built').wire).toBeNull();
    expect(trace.steps.filter(step => step.wire).map(step => step.wire!.bytes))
      .toEqual(['arrival', 'farRequest', 'farReply', 'departure'].map(name => [...capture(name)]));
    for (const type of ['arp.request', 'arp.reply'] as const) {
      const step = find(trace, type);
      expect(step.wire!.protocol).toBe('arp');
      expect(step.after.packet).toBe(step.before.packet);
      expect(step.after.frame).toBeNull();
    }
  });

  it('uses the same observations for a wrong guess, a warm spelling variant and an untouched replay', () => {
    const input = gary();
    const trace = record(input);
    expect(record({ ...gary(card('ttl-kept')), id: input.id })).toEqual(trace);
    expect(record({ ...input, ...{ prediction: 'guess', proof: 'forged' } })).toEqual(trace);
    const warm = gary(card('warm'));
    const cached = record(warm);
    expect(cached.steps.filter(step => step.wire)).toHaveLength(2);
    expect(cached.steps.at(-1)!.wire).toEqual(trace.steps.at(-1)!.wire);
    expect(record({ ...warm, cache: warm.cache.map(row => ({ ...row, mac: '0200.0000.3002' })) })).toEqual(cached);
    expect(record({ ...warm, cache: warm.cache.map(row => ({ ...row, hidden: { proof: true } })) })).toEqual(cached);
    expect(record({ ...warm, cache: [...warm.cache, { ...warm.cache[0]!, vrf: 'other' },
      { ...warm.cache[0]!, family: 'ipv6', ip: '2001:db8::2' }] })).toEqual(cached);
    checkFrozen(cached);
    const saved = JSON.stringify(cached);
    warm.frame.fill(0);
    Object.assign(warm.cache[0]!, { mac: messenger.mac });
    Object.assign(warm.router.candidates['remote']!, { nextHop: messenger.ip });
    Object.assign(warm, { atMs: 999, observer: 'Someone' });
    expect(() => Object.assign(cached.steps.at(-1)!.wire!.bytes, { 0: 255 })).toThrow();
    for (const step of [...cached.steps].reverse()) {
      expect(replayStep(cached, step.index)).toBe(step);
      expect(replayStep(JSON.parse(saved) as Transcript, step.index)).toEqual(step);
    }
    expect(JSON.stringify(cached)).toBe(saved);
    for (const index of [-1, 0.1, NaN, Infinity, cached.steps.length, Number.MAX_SAFE_INTEGER]) {
      expect(replayStep(cached, index)).toBeNull();
    }
  });

  it('keeps a reply distinct from an expired transit packet, including independent ARP, silence and suppression', () => {
    const input = gary(card('ttl-one'));
    const expired = record(input);
    const loss = find(expired, 'ipv4.discarded');
    expect(loss.after).toMatchObject({ status: 'drop', reason: 'ttl-expired', packet: { header: { ttl: 0 } }, frame: null });
    expect(find(expired, 'icmp.eligible').after).toMatchObject({ packet: null, status: 'active', selection: null, reason: null });
    expect(find(expired, 'reply.routed').after.selection!.immediate).toBe(messenger.ip);
    expect(expired.steps.at(-1)).toMatchObject({ leg: 'reply', after: { status: 'sent', reason: null } });
    expect(expired.steps.some(step => step.slotAfter)).toBe(false);
    const cold = record({ ...input, atMs: input.entryLifetimeMs });
    expect(find(cold, 'arp.request')).toMatchObject({ leg: 'reply', event: { targetIp: messenger.ip } });
    expect(cold.steps.at(-1)!.wire).toEqual(expired.steps.at(-1)!.wire);
    const interfaces = { ...input.router.interfaces, [ingress.interface]: { ...input.router.interfaces[ingress.interface]!, peerMac: null } };
    const silent = record({ ...input, cache: [], router: { ...input.router, interfaces } });
    expect(silent.steps.at(-1)).toMatchObject({ leg: 'reply', after: { status: 'drop', reason: 'no-arp-reply', frame: null } });
    expect(find(silent, 'reply.routed').after.selection).toEqual(find(expired, 'reply.routed').after.selection);
    expect(silent.steps.at(-1)!.after.selection!.immediate).toBe(messenger.ip);
    const { near: _missing, ...candidates } = input.router.candidates;
    const missing = record({ ...input, router: { ...input.router, candidates } });
    expect(missing.steps.at(-1)).toMatchObject({ leg: 'reply', after: { status: 'drop', reason: 'no-route', frame: null } });
    const limited = record({ ...input, icmp: { ...input.icmp!, errorBudget: 0 } });
    expect(limited.steps.at(-1)).toMatchObject({ leg: 'reply', after: { status: 'suppressed', reason: 'rate-limit', packet: null } });
    expect(limited.steps.filter(step => step.wire)).toHaveLength(1);
    const { icmp: _unobserved, ...firstLeg } = input;
    expect(record(firstLeg).steps).toEqual(expired.steps.filter(step => step.leg === 'forward'));
  });

  it('records the on-link host without routing through Gary or charging a hop', () => {
    const row = card('on-link');
    const exit = messenger.interface;
    const router: ForwardRouter = { ...scope, ...limits, interfaces: {
      [exit]: { address: messenger.ip, prefix: ingress.network, mac: messenger.mac, peer: localPeer.ip,
        peerMac: localPeer.mac, link: 'up', vrf: scope.vrf, mtuBytes: ingress.mtuBytes },
    }, candidates: { local: linked(exit, ingress.network) } };
    const trace = record({ ...identity, id: row.id, observer: 'Messenger', router, packet: bytes(row.initial.ipHex!),
      cache: [], atMs: 0, entryLifetimeMs: postern.resolution.entryLifetimeMs });
    expect(trace.steps.every(step => step.observer === 'Messenger' && !step.slotAfter)).toBe(true);
    expect(trace.steps.map(step => step.event.type)).toEqual(row.expected.events.slice(0, 7).map(event => event.type));
    expect(trace.steps.filter(step => step.wire).map(step => step.wire!.bytes))
      .toEqual(['localRequest', 'localReply', 'onLink'].map(name => [...capture(name)]));
    expect(trace.steps.at(-1)!.after.packet!.header).toMatchObject({ ttl: 64 });
  });
});

describe('NW05 settled configuration and illustrative pair assignment', () => {
  const { router, vrf, tables, packets } = tribunal.profiles.hall;
  const cache = Object.entries(tables.cache).map(([ip, row]) => ({ family: 'ipv4' as const, vrf, ip, mac: row.mac,
    interface: row.interface, learnedMs: 0, expiresMs: null }));

  function r5(name: keyof typeof packets, configuration = 'base', atMs = 1): TranscriptInput & ForwardInput {
    const current = hallInput(configuration);
    const packet = packets[name];
    return { ...identity, id: 'NW05.' + name, profile: 'hall', room: 'spec007:W05', configuration, atMs, observer: router,
      cache: structuredClone(cache), entryLifetimeMs: 60000, ingress: packet.ingress, frame: bytes(packet.arrival.frameHex),
      router: { ...current, interfaces: current.interfaces as ForwardRouter['interfaces'], pairs: tables.pairs } };
  }

  it.each(['pass', 'collision', 'withdraw-members', 'cycle', 'restore-inner'])('preserves each station snapshot and wire in %s', id => {
    const row = tribunal.cases.find(item => item.id === 'NW05.' + id)!;
    let configuration = row.initial.configuration;
    const events = row.expected.events as Record<string, unknown>[];
    for (const event of events) {
      if (event['type'] === 'tables.shown') configuration = String(event['configuration']);
      if (event['type'] !== 'frame.sent') continue;
      const atMs = Number(event['atMs']);
      const trace = record(r5(event['packet'] as keyof typeof packets, configuration, atMs));
      const final = trace.steps.at(-1)!;
      expect(final.wire!.bytes).toEqual([...bytes(String(event['frameHex']))]);
      expect(final.after.packet!.header).toMatchObject({ ttl: event['ttl'], checksum: event['checksumHex'] });
      expect(final).toMatchObject({ configuration, atMs, family: 'ipv4', vrf, observer: router, leg: 'forward' });
      expect(trace.steps.some(step => step.slotAfter || step.event.type === 'arp.request')).toBe(false);
      const selected = events.find(item => item['type'] === 'fib.selected' && item['atMs'] === atMs)!;
      expect(final.after.selection).toMatchObject({
        matches: selected['matches'], prefix: selected['prefix'], entry: { route: selected['route'] }, memberKey: selected['memberKey'],
      });
      const expected = tribunal.evidence.views[configuration as keyof typeof tribunal.evidence.views];
      const { rib, fib, cache: rows } = final.after.tables!;
      expect(rib.installed).toHaveLength(expected.rib.length);
      expect(fib.entries).toHaveLength(expected.fib.length);
      for (const route of expected.rib) expect(rib.installed.find(item => item.route === route.route)).toMatchObject(route);
      for (const { adjacency: _alias, ...route } of expected.fib) expect(fib.entries.find(item => item.route === route.route)).toMatchObject(route);
      expect(rib.excluded).toHaveLength(expected.excluded.length);
      for (const rejection of expected.excluded) expect(rib.excluded).toContainEqual(rejection);
      expect(rows).toEqual(cache);
    }
  });

  it('preserves the first view after withdrawing members and refuses an undeclared pair', () => {
    const input = r5('letter');
    const original = record(input);
    expect(record(structuredClone(input))).toEqual(original);
    expect(record({ ...input, router: { ...input.router, pairs: [...tables.pairs].reverse() } })).toEqual(original);
    expect(recordTranscript({ ...input, router: { ...input.router, pairs: [] } })).toMatchObject({
      outcome: 'authoring-error', reason: 'unmapped-pair',
    });
    const first = find(original, 'fib.selected');
    expect(first.after.selection!.members).toHaveLength(2);
    const change = r5('letter', 'single', 2);
    Object.assign(input, change);
    expect(find(record(input), 'fib.selected').after.selection!.entry.route).toBe('right');
    expect(replayStep(original, first.index)!.after.selection!.entry.route).toBe('left');
    expect(record(r5('letter', 'wide', 3)).steps.at(-1)!.after.selection!.entry.route).toBe('s24');
    expect(original).toEqual(record(r5('letter')));
  });
});

describe('NW22 Hop Limit, extensions and independently routed replies', () => {
  const { topology, tables, observer, vrf, inputsHex, resultsHex } = citadel.profiles.mtu;
  const { S, D, east, west } = topology.addresses;
  const mac = (key: keyof typeof topology.mac) => topology.mac[key].match(/../g)!.join(':');
  const [a, b] = Object.keys(tables.connected) as [string, string];

  function crystal(key: keyof typeof inputsHex): TranscriptInput & ForwardInput {
    const frame = buildNetworkFrame({ protocol: 'ipv6', src: mac('S'), dst: mac('west'), payload: bytes(inputsHex[key]) });
    if (frame.outcome !== 'accepted') throw Error(frame.reason);
    return { ...identity, room: 'spec007:W22', profile: 'mtu', id: 'NW22.' + key, atMs: 42, observer, ingress: topology.ingress,
      frame: frame.bytes, entryLifetimeMs: 60000, icmp: { source: west, limit: 64 },
      router: { ...limits, family: 'ipv6', vrf, interfaces: {
        west: { vrf, address: west, prefix: a, mac: mac('west'), peer: S, link: 'up', mtuBytes: topology.links['S-west'] },
        east: { vrf, address: east, prefix: b, mac: mac('east'), peer: D, link: 'up', mtuBytes: topology.links['east-D'] },
      }, candidates: { west: linked('west', a), east: linked('east', b) } },
      cache: Object.entries(tables.ndp).map(([ip, peer]) => ({ family: 'ipv6', vrf, ip, learnedMs: 0, expiresMs: null,
        interface: peer === 'S' ? 'west' : 'east', mac: mac(peer as 'S' | 'D') })) };
  }

  it.each(Object.keys(inputsHex) as (keyof typeof inputsHex)[])('shows exact network-order packet bytes for %s', key => {
    const input = crystal(key);
    const trace = record(input);
    expect(trace.steps.every(step => step.family === 'ipv6' && step.vrf === vrf && step.atMs === 42)).toBe(true);
    const result = key === 'large' ? 'ptb' : key === 'expired' ? 'timeup' : key + 'Out';
    const after = trace.steps.at(-1)!.after;
    expect(after.packet!.bytes).toEqual([...bytes(resultsHex[result as keyof typeof resultsHex])]);
    expect(after.frame).toMatchObject({ protocol: 'ipv6', payload: after.packet!.bytes });
    expect(after.packet!.fields.map(field => field.id)).toEqual(
      ['version', 'trafficClass', 'flowLabel', 'payloadBytes', 'nextHeader', 'hopLimit', 'source', 'destination']);
    expect(trace.steps.some(step => step.event.type.startsWith('arp.') || step.event.type === 'checksum.updated')).toBe(false);
    if (key === 'chain') expect(after.packet).toMatchObject({ upperLayerOffset: 56, chain: [
      { name: 'IPv6', offset: 0 }, { name: 'Hop-by-Hop', offset: 40 }, { name: 'Destination', offset: 48 }, { name: 'UDP', offset: 56 },
    ] });
    const miss = record({ ...input, cache: [] });
    const reply = key === 'large' || key === 'expired';
    expect(miss.steps.at(-1)).toMatchObject({ leg: reply ? 'reply' : 'forward',
      after: { status: 'pending', reason: 'ndp-required', frame: null, selection: { immediate: reply ? S : D } } });
    expect(miss.steps.filter(step => step.wire)).toHaveLength(1);
    if (reply) {
      expect(find(trace, 'ipv6.discarded').after.reason).toBe(key === 'large' ? 'packet-too-big' : 'hop-limit-exceeded');
      expect(after.packet!.payload.slice(8)).toEqual([...input.frame.slice(14, 14 + 1232)]);
      expect(find(trace, 'reply.routed').after.selection).toEqual(find(miss, 'reply.routed').after.selection);
      expect(find(trace, 'hop.decremented').after.packet!.bytes[7]).toBe(key === 'large' ? 1 : 0);
    }
  });
});

describe('bounded replay and input errors', () => {
  it('keeps each fragment paired with its own frame and transmission', () => {
    const input = gary();
    const packet = buildIpv4Packet({ source: messenger.ip, destination: postern.topology.farHostDistractor.ip,
      protocol: 253, identification: 900, ttl: 5, payload: Uint8Array.from({ length: 1480 }, (_, i) => i) });
    if (packet.outcome !== 'accepted') throw Error(packet.reason);
    const frame = buildNetworkFrame({ src: messenger.mac, dst: ingress.mac, protocol: 'ipv4', payload: packet.bytes });
    if (frame.outcome !== 'accepted') throw Error(frame.reason);
    Object.assign(input.router.interfaces[egress.interface]!, { mtuBytes: 68 });
    const trace = record({ ...input, frame: frame.bytes });
    const pieces = trace.steps.filter(step => step.event.type === 'ethernet.sent');
    expect(pieces).toHaveLength(31);
    expect(pieces.flatMap(step => step.after.packet!.payload)).toEqual([...packet.payload]);
    expect(new Set(trace.steps.map(step => step.id)).size).toBe(trace.steps.length);
    for (const [index, step] of pieces.entries()) {
      expect(step.after.packet!.header).toMatchObject({ ttl: 4, fragmentOffset: index * 6, identification: 900 });
      expect(step.wire).toBe(step.before.frame);
      expect(step.wire).toMatchObject({ payload: step.after.packet!.bytes });
    }
  });

  it('exposes changed policy only at the relevant checks and marks the actual terminal reason', () => {
    const input = gary();
    const policy = { sourceNat: egress.ip, destinationNat: messenger.ip, egressAcl: 'deny' } as const;
    const trace = record({ ...input, policy });
    expect(find(trace, 'ingress.checked').before.packet!.header.destination).toBe(postern.topology.farHostDistractor.ip);
    expect(find(trace, 'ingress.checked').after.packet!.header.destination).toBe(messenger.ip);
    expect(find(trace, 'egress.checked').before.packet!.header.source).toBe(messenger.ip);
    expect(find(trace, 'egress.checked').after.packet!.header.source).toBe(egress.ip);
    expect(trace.steps.at(-1)!.after).toMatchObject({ status: 'drop', reason: 'egress-acl-denied', frame: null });
    expect(trace.steps.filter(step => step.wire)).toHaveLength(1);
    Object.assign(input.router.interfaces[egress.interface]!, { peerMac: null });
    expect(record(input).steps.at(-1)).toMatchObject({
      event: { type: 'arp.request' }, after: { status: 'drop', reason: 'no-arp-reply', frame: null },
    });
  });

  it('returns only a recoverable refusal for malformed inputs, including a bad reply policy', () => {
    const input = gary(card('ttl-one'));
    for (const changes of [{ id: 'one#1' }, { id: '' }, { id: 'a'.repeat(129) }, { room: 'spec002:C12' }, { room: 'spec007:W25' },
      { configuration: ' ' }, { profile: 0 }, { observer: ' ' }, { atMs: -1 }, { atMs: 1.5 }, { attempt: 0 }, { attempt: NaN },
      { attempt: Number.MAX_SAFE_INTEGER + 1 }, { cache: [null] }, { packet: input.frame.slice(14, 44) },
      { icmp: { ...input.icmp, source: egress.ip } }, { frame: new Uint8Array(15) }]) {
      const result = recordTranscript({ ...input, ...changes } as TranscriptInput);
      expect(result).toMatchObject({ outcome: 'authoring-error', recoverable: true, events: [{ type: 'fixture.refused' }] });
      expect(result).not.toHaveProperty('steps');
    }
  });
});
