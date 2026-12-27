// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { buildIpv4Packet, decrementIpv4Ttl, fragmentIpv4Packet } from './ipv4-header.ts';
import { formatIpv6Address, ipv6Contains, parseIpv6Prefix } from './ipv6.ts';
import { eastMtu, mtu6Experiment } from './ipv6-routing-mtu.ts';
import { check, ipv6, keys, list, observed, server, valid, type Control, type Result } from './nat64-model.ts';

type Pieces = readonly Readonly<{ total: number; offset8: number; mf: boolean }>[];
export type ViewEvent = Readonly<
  | { type: 'prefix.out'; address: string; port: number; oneComplementAdjustmentHex: string }
  | { type: 'prefix.in'; address: string; port: number }
  | { type: 'segment.display'; active: string; segmentList: readonly string[]; segmentsLeft: number; function: number }
  | { type: 'ipv4.router.fragments' | 'ipv6.source.fragments'; id: number; fragments: Pieces }
  | { type: 'ipv6.router.drops'; icmpv6Type: number; mtu: number }
  | { type: 'toward.v4'; v6: number; v4: number; df: true }
  | { type: 'toward.v6'; v4: number; v6: number }
  | { type: 'drop.v4' | 'translated.too-large'; icmpType: 3; code: 4; mtu: number }
  | { type: 'drop.v6' | 'translated.ptb'; icmpv6Type: 2; code: 0; mtu: number }
  | { type: 'advertised.mss'; syn: number; synAck: number }
  | { type: 'both.delivered'; dataBytesPerDirection: number }
>;
type Details =
  | { portState: readonly []; checksumNeutral: true; mapping: 'one-to-one'; experimental: true }
  | { unusedBits: number; bindings: readonly []; scope: 'SID and SRH display only' }
  | { ipv4ReassembledPayload: number; ipv6ReassembledPayload: number }
  | { pmtuIPv4: number; pmtuIPv6: number; deliveredBothWays: false }
  | { udpAffected: false; ipMTUChanged: false; deliveredBothWays: true };
export type ViewResult = Control | Result<ViewEvent, Details, 'observed'>;

function fragmentStart() {
  return { ipv4Bytes: 1500, ipv4Header: 20, df: false, id: 23, mtuBytes: eastMtu,
    ipv6Input: 'NW22.mtu.source', ipv6Bytes: 1281 } as const;
}
export function galleryStart(view: 'npt' | 'segments' | 'fragment') {
  switch (view) {
    case 'npt': return { technique: 'Experimental NPTv6', internal: '2001:db8:23::/48', external: '2001:db8:24::/48',
      host: '2001:db8:23:10::7', port: 50023 } as const;
    case 'segments': return { technique: 'SRv6', visitOrder: ['2001:db8:23:1:a::', '2001:db8:23:2:b::'],
      locatorBits: 64, functionBits: 16, argumentBits: 0 } as const;
    case 'fragment': return fragmentStart();
  }
}
export function sizesStart(view: 'feedback' | 'mss') {
  return view === 'feedback' ? { dataBytes: 1440, ipv4DF: true, feedback: 'permitted' } as const
    : { offeredInSyn: 1440, offeredInSynAck: 1460, capOnBothOffers: 1436 } as const;
}

// RFC 6296 §§3.1, 3.4. Experimental /48 example. Adjust word 4 with
// one's-complement arithmetic. The port never participates in the map.
function npt(initial: Record<'internal' | 'external' | 'host' | 'port' | 'technique', unknown>): ViewResult {
  const a = parseIpv6Prefix(initial.internal, 'network', 'author');
  const b = parseIpv6Prefix(initial.external, 'network', 'author');
  const host = ipv6(initial.host, 'host');
  const { port } = initial;
  check(initial.technique === 'Experimental NPTv6' && a.outcome === 'accepted' && a.network === '2001:db8:23::/48' &&
    b.outcome === 'accepted' && b.network === '2001:db8:24::/48' && host.address === '2001:db8:23:10::7' &&
    ipv6Contains(a, host.value) && port === 50023, 'initial');
  const sum = (words: readonly number[]) => words.reduce((n, word) => (n + word) % 65535, 0);
  const adjustment = (sum(a.hextets) + 65535 - sum(b.hextets)) % 65535;
  function rewrite(address: bigint, prefix: bigint, delta: number) {
    const subnet = (Number(address >> 64n & 0xffffn) + delta) % 65535;
    return prefix | (BigInt(subnet) << 64n) | (address & 0xffff_ffff_ffff_ffffn);
  }
  const outside = ipv6(formatIpv6Address(rewrite(host.value, b.first, adjustment)), 'external');
  const inside = rewrite(outside.value, a.first, 65535 - adjustment);
  check(inside === host.value && sum(outside.hextets) === sum(host.hextets), 'adjustment');
  return observed([
    { type: 'prefix.out', address: outside.address, port, oneComplementAdjustmentHex: adjustment.toString(16).padStart(4, '0') },
    { type: 'prefix.in', address: formatIpv6Address(inside)!, port },
  ], { portState: [], checksumNeutral: true, mapping: 'one-to-one', experimental: true });
}

// Compare IPv4 transit fragmentation against the same IPv6 source and
// reassembly experiment that W22 uses. No ticket or transport verdict.
function fragments(): ViewResult {
  const start = fragmentStart();
  const packet = buildIpv4Packet({ source: '192.0.2.10', destination: server, identification: start.id, ttl: 64,
    protocol: 17, payload: new Uint8Array(start.ipv4Bytes - start.ipv4Header) });
  check(packet.outcome === 'accepted', 'ipv4');
  const hop = decrementIpv4Ttl(packet.bytes);
  check(hop.outcome === 'accepted', 'hop');
  const pieces = fragmentIpv4Packet(hop.bytes, start.mtuBytes);
  check(pieces.outcome === 'accepted', 'ipv4.fragments');
  const v4 = pieces.packets.map(({ header }) => ({
    total: header.totalLength, offset8: header.fragmentOffset, mf: !!(header.flags & 1),
  }));
  const experiment = mtu6Experiment();
  check(experiment.probe('large') === 'ptb', 'ipv6');
  experiment.sourceFragments();
  const ptb = experiment.events.find(e => e.type === 'icmpv6.generated');
  const split = experiment.events.find(e => e.type === 'source.fragmented');
  const joined = experiment.events.find(e => e.type === 'reassembled');
  check(ptb && ptb.mtu === start.mtuBytes && split && joined && joined.udpBytes + 40 === start.ipv6Bytes, 'ipv6.fragments');
  const v6 = split.pieces.map(p => ({ total: p.totalBytes, offset8: p.offset8, mf: p.more }));
  return observed([
    { type: 'ipv4.router.fragments', id: packet.header.identification, fragments: v4 },
    { type: 'ipv6.router.drops', icmpv6Type: ptb.messageType, mtu: ptb.mtu },
    { type: 'ipv6.source.fragments', id: split.identification, fragments: v6 },
  ], { ipv4ReassembledPayload: v4.reduce((n, p) => n + p.total - start.ipv4Header, 0), ipv6ReassembledPayload: joined.udpBytes });
}

export function gallery(initial: unknown, validating: boolean): ViewResult {
  if (keys(initial, 'technique', 'internal', 'external', 'host', 'port')) {
    const panel = npt(initial);
    return validating ? valid() : panel;
  }
  if (keys(initial, 'technique', 'visitOrder', 'locatorBits', 'functionBits', 'argumentBits')) {
    const { visitOrder, locatorBits, functionBits, argumentBits } = initial;
    check(initial.technique === 'SRv6' && list(visitOrder, 2) && visitOrder.length === 2 &&
      locatorBits === 64 && functionBits === 16 && argumentBits === 0, 'initial');
    const sids = visitOrder.map(sid => ipv6(sid, 'visitOrder'));
    check(sids[0]!.address === '2001:db8:23:1:a::' && sids[1]!.address === '2001:db8:23:2:b::', 'visitOrder');
    if (validating) return valid();
    // RFC 8986 §3.1. The SRH stores the last segment at index zero.
    const segmentList = sids.map(sid => sid.address).reverse();
    const events = sids.map((sid, i) => ({ type: 'segment.display', active: sid.address,
      segmentList, segmentsLeft: sids.length - 1 - i, function: sid.hextets[4] } as const));
    return observed(events, { unusedBits: 128 - locatorBits - functionBits - argumentBits, bindings: [], scope: 'SID and SRH display only' });
  }
  const start = fragmentStart();
  check(keys(initial, 'ipv4Bytes', 'ipv4Header', 'df', 'id', 'mtuBytes', 'ipv6Input', 'ipv6Bytes') &&
    Object.entries(start).every(([key, value]) => initial[key as keyof typeof initial] === value), 'initial');
  return validating ? valid() : fragments();
}

// RFC 7915 §§4.2, 5.2 and RFC 6691 §2. Fixed headers, no options.
// The established TCP mapping here is separate from the UDP exchange.
export function sizes(initial: unknown): ViewResult {
  const tcp = 20, ipv4 = 20, ipv6 = 40;
  const limit4 = 1476, limit6 = 1496, link4 = 1500, link6 = 1500;
  const delta = ipv6 - ipv4;
  const sizesFor = (bytes: number) => ({ v4: bytes + tcp + ipv4, v6: bytes + tcp + ipv6 });
  if (keys(initial, 'dataBytes', 'ipv4DF', 'feedback')) {
    check(initial.dataBytes === 1440 && initial.ipv4DF === true && initial.feedback === 'permitted', 'initial');
    const packet = sizesFor(initial.dataBytes);
    check(packet.v4 > limit4 && packet.v6 > limit6, 'downstreamLimits');
    const pmtuIPv6 = Math.max(1280, Math.min(limit4 + delta, link4 + delta, link6));
    const pmtuIPv4 = Math.min(limit6 - delta, link4, link6 - delta);
    return observed([
      { type: 'toward.v4', ...packet, df: true }, { type: 'drop.v4', icmpType: 3, code: 4, mtu: limit4 },
      { type: 'translated.ptb', icmpv6Type: 2, code: 0, mtu: pmtuIPv6 },
      { type: 'toward.v6', ...packet }, { type: 'drop.v6', icmpv6Type: 2, code: 0, mtu: limit6 },
      { type: 'translated.too-large', icmpType: 3, code: 4, mtu: pmtuIPv4 },
    ], { pmtuIPv4, pmtuIPv6, deliveredBothWays: false });
  }
  const cap = Math.min(limit4 - ipv4, limit6 - ipv6) - tcp;
  check(keys(initial, 'offeredInSyn', 'offeredInSynAck', 'capOnBothOffers') &&
    initial.offeredInSyn === 1440 && initial.offeredInSynAck === 1460 && initial.capOnBothOffers === cap, 'initial');
  const syn = Math.min(initial.offeredInSyn, cap), synAck = Math.min(initial.offeredInSynAck, cap);
  const to4 = sizesFor(synAck), to6 = sizesFor(syn);
  check(to4.v4 <= limit4 && to6.v6 <= limit6 && syn === synAck, 'advertised.mss');
  return observed([
    { type: 'advertised.mss', syn, synAck }, { type: 'toward.v4', ...to4, df: true },
    { type: 'toward.v6', ...to6 }, { type: 'both.delivered', dataBytesPerDirection: syn },
  ], { udpAffected: false, ipMTUChanged: false, deliveredBothWays: true });
}
