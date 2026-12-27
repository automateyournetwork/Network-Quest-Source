// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { forwardPacket, type ForwardContext, type ForwardInterface, type IcmpCandidate } from '../../../src/domain/network/forwarding.ts';
import { buildNetworkFrame, composeForwardFrames, inspectNetworkFrame } from '../../../src/domain/network/frame.ts';
import { buildEchoRequest, inspectIcmpReply, respondIcmp, type LocalIcmpInput } from '../../../src/domain/network/icmp.ts';
import { parseIpv4Prefix } from '../../../src/domain/network/ipv4.ts';
import { parseIpv6Prefix } from '../../../src/domain/network/ipv6.ts';
import type { RibCandidate, RibFamily } from '../../../src/domain/network/rib.ts';
import deck from '../../fixtures/spec007/T025/cases.json' with { type: 'json' };

const { packets, replyPolicy } = deck.evidence;
const packet = (key: string) => Uint8Array.from(Buffer.from(packets[key as keyof typeof packets], 'hex'));
const profile = (family: RibFamily) => family === 'ipv4' ? deck.profiles.path4 : deck.profiles.path6;
const row = (name: string) => deck.cases.find(c => c.id === 'NW24.' + name)!;
const reverse = (name: string) => name[1]! + name[0]!;

// Construct each node from the declared path tables. MACs outside the final
// pair are arbitrary distinct local values. They have no capture provenance.
function node(family: RibFamily, observer: string, atMs: number, mtu = 1500, onward = true): ForwardContext {
  const { topology, tables, vrf } = profile(family);
  const addresses: Record<string, string> = topology.interfaces;
  const toM: Record<string, string> = tables.toMessenger;
  const toH: Record<string, string> = tables.toHarbor;
  function mac(name: string) {
    if (name === 'LH') return tables.lastLinkSourceMac;
    if (name === 'HL') return tables.lastNeighbor.mac;
    return '02:00:00:00:ab:' + (16 + Object.keys(addresses).indexOf(name)).toString(16);
  }
  function prefix(name: string) {
    const index = topology.links.findIndex(pair => name === pair || name === reverse(pair));
    const cidr = addresses[name] + '/' + topology.prefixLengths[index];
    const parsed = family === 'ipv4' ? parseIpv4Prefix(cidr, 'interface') : parseIpv6Prefix(cidr, 'interface');
    if (parsed.outcome !== 'accepted') throw Error(parsed.reason);
    return parsed.network;
  }
  const interfaces: Record<string, ForwardInterface> = {};
  const candidates: Record<string, RibCandidate> = {};
  const base = { metric: null, unit: null };
  for (const [name, address] of Object.entries(addresses)) {
    if (name[0] !== observer) continue;
    const peer = reverse(name);
    interfaces[name] = { vrf, address, prefix: prefix(name), peer: addresses[peer]!, link: 'up', mtuBytes: name === 'GL' ? mtu : 1500,
      mac: mac(name), peerMac: mac(peer) };
    candidates[name] = { ...base, source: 'connected', prefix: prefix(name), interface: name, nextHop: null };
  }
  for (const [end, next] of [['MG', toM[observer]], ['HL', onward && toH[observer]]] as const) {
    if (!next || next === end[0]) continue;
    candidates[end] = { ...base, source: 'static', prefix: prefix(end), nextHop: addresses[next + observer]! };
  }
  return {
    observer, atMs, entryLifetimeMs: 60_000,
    cache: Object.entries(interfaces).map(([name, link]) => ({ family, vrf, interface: name, ip: link.peer,
      mac: link.peerMac!, learnedMs: 0, expiresMs: null })),
    router: { family, vrf, interfaces, candidates, ospfMaximumPaths: 1, maxNextHopLookups: 1 },
  };
}

function arrival(context: ForwardContext, ingress: string, payload: Uint8Array) {
  const link = context.router.interfaces[ingress]!;
  const result = buildNetworkFrame({ src: link.peerMac!, dst: link.mac, payload, protocol: context.router.family });
  if (result.outcome !== 'accepted') throw Error(result.reason);
  return result.bytes;
}

function answer(context: ForwardContext, cause: IcmpCandidate | LocalIcmpInput, errorBudget = 1, limit = replyPolicy.initialLimit) {
  const { observer, router, atMs } = context;
  const { tables } = profile(router.family);
  const source = router.interfaces[observer + tables.toMessenger[observer as keyof typeof tables.toMessenger]]!.address;
  return respondIcmp(context, cause, { source, limit, errorBudget,
    ...(router.family === 'ipv4' && { identification: 8192 + atMs,
      tos: observer === 'H' ? replyPolicy.othersTos : replyPolicy.routerIpv4Tos }) });
}

function verifyReply(context: ForwardContext, cause: IcmpCandidate | LocalIcmpInput, key: string, invoking: string, card: ReturnType<typeof row>) {
  const result = answer(context, cause);
  if (result.outcome !== 'sent') throw Error(result.reason);
  const { observer, atMs, router } = context;
  const expected = card.expected.events.find(event => event.type === 'icmp.sent' && 'packet' in event && event.packet === key);
  expect({ ms: atMs, observer, type: 'icmp.sent', packet: key, invoking, ...result.message }).toEqual(expected);
  expect(cause.original).toEqual(packet(invoking));
  expect(result.packet.bytes).toEqual(packet(key));
  expect(result.frame.payload).toEqual(result.packet.bytes);
  let frame = result.frame;
  let cursor = observer;
  let time = atMs;
  const reversePath: Record<string, string> = profile(router.family).tables.toMessenger;
  while (cursor !== 'G') {
    const next = reversePath[cursor]!;
    const transit = forwardPacket({ ...node(router.family, next, ++time), ingress: next + cursor, frame: frame.bytes });
    const outgoing = composeForwardFrames(transit);
    if (outgoing.outcome !== 'sent') throw Error(outgoing.reason);
    frame = outgoing.frames[0]!;
    key += '.' + next;
    expect(frame.payload).toEqual(packet(key));
    cursor = next;
  }
  expect(card.expected.events).toContainEqual({ ms: time + 1, observer: 'M', type: 'reply.received', packet: key });
  expect(inspectIcmpReply(cause.original, frame.payload)).toEqual({
    outcome: 'accepted', message: result.message, mtu: cause.reason === 'local' ? null : cause.mtuBytes,
  });
  return result;
}

function echo(family: RibFamily, limit: number, ping = false) {
  const { tables } = profile(family);
  const request = buildEchoRequest({ family, source: tables.source, destination: tables.familyLocalDestination, limit,
    ...(family === 'ipv4' && { identification: ping ? 601 : 400 + limit }),
    identifier: 0x2400, sequence: ping ? 256 : limit, data: Uint8Array.of(78, 81) });
  if (request.outcome !== 'accepted') throw Error(request.reason);
  return request.bytes;
}

for (const family of ['ipv4', 'ipv6'] as const) {
  const version = family.slice(-1);
  describe('NW24 ' + family, () => {
    it.each(['echo', 'udp'])('follows three %s probes and their independent asymmetric return paths', style => {
      const card = row('trace' + version + '.' + style);
      for (const probe of card.initial.probes!) {
        const { ms, limit, packet: key } = probe;
        const original = style === 'echo' ? echo(family, limit) : packet(key);
        expect(original).toEqual(packet(key));
        const input = node(family, 'G', ms + 1);
        let frame = arrival(input, 'GM', original);
        let invoking = key;
        const route = ['GM', 'LG', 'HL'];
        for (const [i, ingress] of route.entries()) {
          const at = node(family, ingress[0]!, ms + i + 1);
          if (ingress === 'HL') {
            const received = inspectNetworkFrame(frame, at.router.interfaces[ingress]);
            if (received.outcome !== 'accepted') throw Error(received.reason);
            const local: LocalIcmpInput = { family, admission: 'own-unicast', reason: 'local',
              original: received.payload, udpOpen: profile(family).tables.udpOpen };
            const result = verifyReply(at, local, key + '.reply', invoking, card);
            expect(result.errorBudget).toBe(style === 'echo' ? 1 : 0);
            expect(result.message.quotedBytes).toBe(style === 'echo' ? 0 : original.length);
            break;
          }
          const transit = forwardPacket({ ...at, ingress, frame });
          if (i + 1 === limit) {
            if (transit.outcome !== 'drop' || !transit.icmp) throw Error(transit.outcome);
            expect(transit.events.some(event => event.type === 'mtu.checked' || /^(arp|ndp)\./.test(event.type))).toBe(false);
            const result = verifyReply(at, transit.icmp, key + '.reply', invoking, card);
            expect(result.errorBudget).toBe(0);
            expect(result.packet.payload.slice(8)).toEqual(packet(invoking));
            break;
          }
          const outgoing = composeForwardFrames(transit);
          if (outgoing.outcome !== 'sent') throw Error(outgoing.reason);
          frame = outgoing.frames[0]!.bytes;
          invoking += '.' + at.observer;
          expect(outgoing.frames[0]!.payload).toEqual(packet(invoking));
        }
      }
    });

    it.each(['oversize', 'one-over', 'fits', 'no-route'])('observes %s without resolving a discarded packet', name => {
      const key = 'v' + version + '.' + name;
      const card = row(key);
      const { linkMtuBytes, routePresent } = card.initial;
      const input = node(family, 'G', 1, linkMtuBytes, routePresent);
      const frame = arrival(input, 'GM', packet(key));
      const transit = forwardPacket({ ...input, frame, ingress: 'GM' });
      if (transit.outcome === 'authoring-error') throw Error(transit.reason);
      if (routePresent) expect(transit.decremented?.bytes).toEqual(packet(key + '.G'));
      if (name === 'fits') {
        expect(transit.outcome).toBe('ready');
        return;
      }
      if (transit.outcome !== 'drop' || !transit.icmp) throw Error(transit.outcome);
      expect(transit.events.some(event => /^(arp|ndp)\./.test(event.type))).toBe(false);
      verifyReply(input, transit.icmp, key + '.reply', key, card);
    });
  });
}

it('keeps ping distinct from a listener or service check', () => {
  const card = row('X7.filter');
  expect(echo('ipv4', 64, true)).toEqual(packet('ping4'));
  const probe = { family: 'ipv4', admission: 'own-unicast', reason: 'local',
    original: packet('ping4.G.L'), udpOpen: [] } as const;
  const context = node('ipv4', 'H', 3);
  const result = verifyReply(context, probe, 'ping4.reply', 'ping4.G.L', card);
  expect(answer(context, probe, 0)).toMatchObject({ outcome: 'sent', message: result.message, errorBudget: 0 });
  expect(result).not.toHaveProperty('service');
});

describe('NW24 controls and alternate inputs', () => {
  it('distinguishes denial of a probe from denial of its generated reply and stops error loops', () => {
    const context = node('ipv4', 'L', 22);
    const frame = arrival(context, 'LG', packet('v4.udp.2.G'));
    const ingress = { ...context, ingress: 'LG', frame };
    const denied = forwardPacket({ ...ingress, policy: { ingressAcl: 'deny' } });
    expect(denied).toMatchObject({ outcome: 'drop', reason: 'ingress-acl-denied', icmp: null });
    const relay = forwardPacket(ingress);
    if (relay.outcome !== 'drop' || !relay.icmp) throw Error(relay.outcome);
    const sent = answer(context, relay.icmp);
    if (sent.outcome !== 'sent') throw Error(sent.reason);
    const filter = row('silent.filtered').initial.controls![0]!;
    if (!('ingress' in filter) || !('typeCode' in filter)) throw Error('Missing filter');
    expect(sent.message).toMatchObject({ typeCode: filter.typeCode, source: filter.fromIp, destination: filter.toIp });
    const next = node('ipv4', filter.node, 23);
    const lost = forwardPacket({ ...next, ingress: filter.ingress, frame: sent.frame.bytes, policy: { ingressAcl: 'deny' } });
    expect(lost).toMatchObject({ outcome: 'drop', reason: 'ingress-acl-denied', icmp: null });
    const short = answer(context, relay.icmp, 1, 1);
    if (short.outcome !== 'sent') throw Error(short.reason);
    const expired = forwardPacket({ ...next, ingress: filter.ingress, frame: short.frame.bytes });
    if (expired.outcome !== 'drop' || !expired.icmp) throw Error(expired.outcome);
    expect(expired.reason).toBe('ttl-expired');
    const noLoop = answer(next, expired.icmp);
    expect(noLoop).toMatchObject({ outcome: 'suppressed', reason: 'icmp-error', errorBudget: 1 });
    expect(noLoop).not.toHaveProperty('frame');
  });

  it('reports the exhausted budget at the replying node and instant, independent of filtering', () => {
    const card = row('silent.rate');
    const control = card.initial.controls![0]!;
    if (!('errorBudget' in control)) throw Error('Missing limit');
    const context = node('ipv6', control.node, 22);
    const ingress = { ...context, ingress: 'LG', frame: arrival(context, 'LG', packet('v6.echo.2.G')) };
    const relay = forwardPacket(ingress);
    if (relay.outcome !== 'drop' || !relay.icmp) throw Error(relay.outcome);
    expect(context.atMs).toBeLessThan(control.refillMs!);
    const response = answer(context, relay.icmp, control.errorBudget);
    expect(response).toMatchObject({ outcome: 'suppressed', reason: 'rate-limit', errorBudget: 0 });
    expect(response.events).toEqual(card.expected.events.filter(e => e.type === 'error.suppressed'));
    expect(response).not.toHaveProperty('packet');
  });

  it.each(['ipv4', 'ipv6'] as const)('requires a sound local %s probe and a closed matching port', family => {
    const context = node(family, 'H', 43);
    const original = packet('v' + family.slice(-1) + '.udp.3.G.L');
    const local = { family, reason: 'local', admission: 'own-unicast', original, udpOpen: [33436] } as const;
    expect(answer(context, local)).toMatchObject({ outcome: 'suppressed', reason: 'udp-listener-present' });
    const bytes = original.slice();
    bytes[bytes.length - 1] = bytes.at(-1)! ^ 1;
    expect(answer(context, { ...local, original: bytes })).toMatchObject({ outcome: 'suppressed', reason: 'invalid-udp-checksum' });
    const wrong = node(family, 'L', 43);
    expect(answer(wrong, local)).toMatchObject({ outcome: 'authoring-error', reason: 'wrong-local-destination' });
    expect(answer(context, { ...local, udpOpen: [-1] })).toMatchObject({ outcome: 'authoring-error', reason: 'invalid-udp-listeners' });
  });

  it.each(['ipv4', 'ipv6'] as const)('echoes odd data and both 16-bit field boundaries in %s', family => {
    const { tables } = profile(family);
    const input = { family, source: tables.source, destination: tables.familyLocalDestination,
      ...(family === 'ipv4' && { identification: 65535 }), limit: 1, identifier: 65535, sequence: 0, data: Uint8Array.of(8, 0, 1) };
    const request = buildEchoRequest(input);
    if (request.outcome !== 'accepted') throw Error(request.reason);
    const context = node(family, 'H', 3);
    const local = { family, admission: 'own-unicast', reason: 'local', original: request.bytes, udpOpen: [] } as const;
    const reply = answer(context, local);
    if (reply.outcome !== 'sent') throw Error(reply.reason);
    expect(reply.packet.payload.slice(4)).toEqual(Uint8Array.of(255, 255, 0, 0, ...input.data));
    expect(inspectIcmpReply(request.bytes, reply.packet.bytes)).toMatchObject({ outcome: 'accepted', message: reply.message });
    const changed = buildEchoRequest({ ...input, sequence: 1 });
    if (changed.outcome !== 'accepted') throw Error(changed.reason);
    expect(inspectIcmpReply(changed.bytes, reply.packet.bytes)).toEqual({ outcome: 'ignored', reason: 'echo-mismatch' });
    const damaged = request.bytes.slice();
    damaged[damaged.length - 1] = damaged.at(-1)! ^ 1;
    expect(answer(context, { ...local, original: damaged })).toMatchObject({ outcome: 'suppressed', reason: 'invalid-icmp-checksum' });
    for (const patch of [{ identifier: 65536 }, { sequence: -1 }, { data: new Uint8Array(1500) }]) {
      expect(buildEchoRequest({ ...input, ...patch })).toMatchObject({ outcome: 'authoring-error', recoverable: true });
    }
  });
});
