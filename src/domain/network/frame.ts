// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { viewEthernetFrame, type EthernetFrameView } from '../ethernet-frame.ts';
import { ethernetFcs } from '../ethernet-integrity.ts';
import { formatMacAddress, parseMacAddress } from '../mac-address.ts';
import { encodeNeighborFrame } from '../neighbor-resolution.ts';
import type { ForwardEvent, ForwardResult } from './forwarding.ts';
import { parseIpv4Address } from './ipv4.ts';
import { readIpv4Packet } from './ipv4-header.ts';
import { readIpv6Packet } from './ipv6-header.ts';

const types = { ipv4: 0x0800, arp: 0x0806, ipv6: 0x86dd, mpls: 0x8847 } as const;
const zero = '00:00:00:00:00:00';
const broadcast = 'ff:ff:ff:ff:ff:ff';
const llc = [0xfe, 0xfe, 0x03] as const;
const hex = (bytes: Uint8Array) => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join(' ');
const macBytes = (mac: string) => mac.split(':').map(part => Number.parseInt(part, 16));
const protectedLength = (clientBytes: number) => 14 + Math.max(46, clientBytes);

export interface NetworkFrameInput {
  readonly src: string;
  readonly dst: string;
  readonly protocol: keyof typeof types | 'isis';
  /** Whole IP packet, Ethernet/IPv4 ARP body, MPLS stack with IPv4, or LAN Hello without LLC. */
  readonly payload: Uint8Array;
}

export interface FrameReceiver {
  readonly mac: string;
  readonly subscribedGroups?: readonly string[];
}

type CityField = EthernetFrameView['fields'][number];
type Field = Omit<CityField, 'id'> & {
  readonly id: CityField['id'] | NetworkFrameInput['protocol'] | 'length' | 'llc';
};

export interface NetworkFrame extends NetworkFrameInput {
  readonly outcome: 'accepted';
  readonly bytes: Uint8Array;
  readonly etherType: string | null;
  readonly lengthBytes: number | null;
  readonly fields: readonly Field[];
  readonly paddingBytes: number;
  readonly fcs: string;
}

function invalid(reason: string) {
  return { outcome: 'authoring-error', reason, recoverable: true } as const;
}
type Invalid = ReturnType<typeof invalid>;

function individual(value: unknown) {
  const mac = parseMacAddress(value, 'source');
  return mac.verdict === 'valid' && mac.canonical !== zero ? mac.canonical : null;
}

/** Shared with router ingress. Integrity precedes filtering, even for damaged type or IP fields.
 * With no receiver this is a wire inspection, with no claim of delivery to a particular port. */
export function checkFrameLink(bytes: Uint8Array, receiver?: FrameReceiver) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 64 || bytes.length > 1518) return invalid('invalid-ethernet-length');
  const supplied = bytes.subarray(-4);
  const computed = ethernetFcs(bytes.subarray(0, -4));
  if (!computed.every((byte, i) => byte === supplied[i])) {
    return { outcome: 'drop', reason: 'bad-fcs', supplied: hex(supplied), computed: hex(computed) } as const;
  }
  const fcs = hex(supplied);
  const fieldHex = hex(bytes.subarray(12, 14)).replace(' ', '');
  const dst = formatMacAddress(bytes.subarray(0, 6))!;
  let admission: 'own-unicast' | 'broadcast' | 'subscribed-group' | null = null;
  if (receiver !== undefined) {
    const own = individual(receiver?.mac);
    if (!own) return invalid('invalid-interface-mac');
    const { subscribedGroups = [] } = receiver;
    if (!Array.isArray(subscribedGroups)) return invalid('invalid-subscription');
    const groups = Array.from(subscribedGroups, value => parseMacAddress(value, 'destination'));
    if (groups.some(group => group.addressClass !== 'multicast')) return invalid('invalid-subscription');
    admission = dst === own ? 'own-unicast' : dst === broadcast ? 'broadcast'
      : groups.some(group => group.canonical === dst) ? 'subscribed-group' : null;
    if (!admission) {
      return { outcome: 'drop', reason: 'destination-mismatch', destinationMac: dst, interfaceMac: own, fcs, fieldHex } as const;
    }
  }
  const src = individual(formatMacAddress(bytes.subarray(6, 12)));
  if (!src) return invalid('invalid-source-mac');
  if (dst === zero) return invalid('invalid-destination-mac');
  return { outcome: 'accepted', src, dst, admission, fcs, fieldHex } as const;
}

/** Only locate the client data boundaries. Label processing, TLV interpretation
 * and neighbor decisions belong to the lessons. */
function frameView(bytes: Uint8Array, { src, dst }: Pick<NetworkFrame, 'src' | 'dst'>): NetworkFrame | Invalid {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const typeOrLength = data.getUint16(12);
  const fieldHex = typeOrLength.toString(16).padStart(4, '0');
  const fcs = hex(bytes.subarray(-4));
  if (typeOrLength === types.arp || (typeOrLength === types.ipv4 && bytes[23] === 17 && !(data.getUint16(20) & 0x3fff))) {
    // Preserve the Iron City field layout, lengths and padding checks for the two original profiles.
    const view = viewEthernetFrame(bytes, 'included', 'quay');
    if (view.kind === 'authoring-error') return invalid('invalid-quay-frame');
    const padding = view.fields.find(item => item.id === 'padding')!;
    return { outcome: 'accepted', src, dst, protocol: typeOrLength === types.arp ? 'arp' : 'ipv4',
      bytes, fields: view.fields, payload: bytes.subarray(14, padding.offset), etherType: fieldHex,
      lengthBytes: null, paddingBytes: padding.frameOctets, fcs };
  }
  const fields: Field[] = [];
  function field(id: Field['id'], label: string, offset: number, frameOctets: number, display?: string) {
    const value = display ?? hex(bytes.subarray(offset, offset + frameOctets));
    fields.push({ id, label, offset, frameOctets, capturedOctets: frameOctets, value });
  }
  field('destination', 'Destination MAC', 0, 6, dst);
  field('source', 'Source MAC', 6, 6, src);
  let protocol: NetworkFrame['protocol'];
  let start = 14, end: number;
  if (typeOrLength <= 1500) {
    protocol = 'isis';
    if (typeOrLength < 30 || llc.some((octet, i) => bytes[14 + i] !== octet)
      || bytes[17] !== 0x83 || bytes[18] !== 27 || bytes[21] !== 15) return invalid('unsupported-llc-hello');
    const pduLength = data.getUint16(34);
    if (typeOrLength < llc.length + pduLength) return invalid('length-truncates-hello');
    if (typeOrLength !== llc.length + pduLength) return invalid('invalid-hello-length');
    field('length', 'Length', 12, 2);
    field('llc', '802.2 LLC', 14, llc.length);
    start += llc.length;
    end = start + pduLength;
    field('isis', 'IS-IS LAN Hello', start, pduLength);
  } else {
    field('etherType', 'EtherType', 12, 2);
    let ip = start;
    if (typeOrLength === types.mpls) {
      protocol = 'mpls';
      // NW18 carries a VPN label under at most one transport label. Label 3 is signaled only.
      do {
        if (ip >= start + 8 || data.getUint32(ip) >>> 12 === 3) return invalid('invalid-mpls-stack');
        ip += 4;
      } while (!(bytes[ip - 2]! & 1));
      field('mpls', 'MPLS label stack', start, ip - start);
    } else if (typeOrLength === types.ipv4) protocol = 'ipv4';
    else if (typeOrLength === types.ipv6) protocol = 'ipv6';
    else return invalid('unsupported-ether-type');
    const v6 = protocol === 'ipv6';
    const ipBytes = v6 ? 40 + data.getUint16(ip + 4) : data.getUint16(ip + 2);
    if (v6 ? bytes[ip]! >>> 4 !== 6 : bytes[ip] !== 0x45 || ipBytes < 20) return invalid('invalid-ip-envelope');
    end = ip + ipBytes;
    field(v6 ? 'ipv6' : 'ipv4', v6 ? 'IPv6 packet' : 'IPv4 packet', ip, ipBytes);
  }
  if (protectedLength(end - 14) !== bytes.length - 4) return invalid('invalid-client-length');
  const paddingBytes = bytes.length - end - 4;
  field('padding', 'Padding', end, paddingBytes);
  field('fcs', 'Frame check sequence (FCS)', bytes.length - 4, 4, fcs);
  return { outcome: 'accepted', src, dst, protocol, bytes, fields, payload: bytes.subarray(start, end),
    etherType: protocol === 'isis' ? null : fieldHex, lengthBytes: protocol === 'isis' ? typeOrLength : null, paddingBytes, fcs };
}

/** Link evidence only. A valid FCS does not establish a correct IP or ICMP checksum. */
export function inspectNetworkFrame(capture: Uint8Array, receiver?: FrameReceiver) {
  const link = checkFrameLink(capture, receiver);
  return link.outcome === 'accepted' ? frameView(Uint8Array.from(capture), link) : link;
}

/** Compare a prediction against an observed MAC without using that prediction to build a frame. */
export function matchesFrameMac(frame: NetworkFrame, field: 'source' | 'destination', prediction: unknown) {
  const parsed = parseMacAddress(prediction, field);
  return parsed.verdict === 'valid' && parsed.canonical === (field === 'source' ? frame.src : frame.dst);
}

function encapsulate(input: NetworkFrameInput, forwardedFragment: boolean): NetworkFrame | Invalid {
  if (!(input?.payload instanceof Uint8Array)) return invalid('invalid-frame-input');
  const { protocol, payload } = input;
  if (typeof protocol !== 'string' || (protocol !== 'isis' && !Object.hasOwn(types, protocol))) {
    return invalid('unsupported-frame-protocol');
  }
  const src = individual(input.src);
  if (!src) return invalid('invalid-source-mac');
  const dst = parseMacAddress(input.dst, 'destination').canonical;
  if (!dst || dst === zero) return invalid('invalid-destination-mac');
  const llcBytes = protocol === 'isis' ? llc.length : 0;
  const clientBytes = payload.length + llcBytes;
  if (!payload.length || clientBytes > 1500) return invalid('invalid-client-length');
  const size = protectedLength(clientBytes);
  const bytes = new Uint8Array(size + 4);
  bytes.set(macBytes(dst));
  bytes.set(macBytes(src), 6);
  new DataView(bytes.buffer).setUint16(12, protocol === 'isis' ? clientBytes : types[protocol]);
  if (protocol === 'isis') bytes.set(llc, 14);
  bytes.set(payload, 14 + llcBytes);
  bytes.set(ethernetFcs(bytes.subarray(0, size)), size);
  const view = frameView(bytes, { src, dst });
  if (view.outcome !== 'accepted') return view;
  if (payload.length !== view.payload.length) return invalid('invalid-client-length');
  // T040 has already checked and split outbound pieces. The ordinary authored packet
  // reader stays strict about received fragments, expired limits and header checksums.
  if (!forwardedFragment && protocol !== 'isis' && protocol !== 'arp') {
    const ip = view.fields.find(item => item.id === 'ipv4' || item.id === 'ipv6')!;
    const packet = bytes.subarray(ip.offset, ip.offset + ip.frameOctets);
    const reading = protocol === 'ipv6' ? readIpv6Packet(packet) : readIpv4Packet(packet);
    if (reading.outcome !== 'accepted') return invalid(reading.reason);
  }
  return view;
}

export function buildNetworkFrame(input: NetworkFrameInput) {
  return encapsulate(input, false);
}

type ArpMessage = { readonly senderIp: string; readonly senderMac: string; readonly targetIp: string }
  & ({ readonly type: 'arp.request' } | { readonly type: 'arp.reply'; readonly targetMac: string });

/** The Quay encoder supplies the ARP body, zero pad and FCS for the same Ethernet/IPv4 profile. */
export function buildArpFrame(event: ArpMessage): NetworkFrame | Invalid {
  if (event?.type !== 'arp.request' && event?.type !== 'arp.reply') return invalid('invalid-arp-operation');
  const request = event.type === 'arp.request';
  const src = individual(event.senderMac);
  const dst = request ? broadcast : individual(event.targetMac);
  const sender = parseIpv4Address(event.senderIp, 'author');
  const target = parseIpv4Address(event.targetIp, 'author');
  if (!src || !dst || sender.outcome !== 'accepted' || target.outcome !== 'accepted') return invalid('invalid-arp-address');
  const bytes = encodeNeighborFrame({
    ethernet: { type: '0x0806', src, dst },
    arp: { operation: request ? 1 : 2, hardwareType: 1, protocolType: '0x0800', hardwareLength: 6, protocolLength: 4,
      senderHardware: src, senderProtocol: sender.address, targetHardware: request ? zero : dst, targetProtocol: target.address },
  });
  const result = inspectNetworkFrame(bytes);
  return result.outcome === 'drop' ? invalid(result.reason) : result;
}

export type DepartureEvent = { readonly observer: string; readonly interface: string } & (
  | { readonly type: 'ethernet.built'; readonly sourceMac: string; readonly destinationMac: string;
      readonly etherType: string; readonly paddingBytes: number; readonly fcs: string }
  | { readonly type: 'ethernet.sent'; readonly nextHop: string }
);

/** Complete step 12 in packet order. The frames are outgoing data only. ARP observations
 * can be viewed separately with buildArpFrame, including unanswered requests. */
export function composeForwardFrames(result: ForwardResult) {
  if (result.outcome !== 'ready') return { ...result, frames: [] } as const;
  function refuse(reason: string) {
    return { ...invalid(reason), frames: [], events: [{ type: 'fixture.refused', reason, recoverable: true }] } as const;
  }
  const { rewrite, packets, hop } = result;
  const binding = result.events.at(-1);
  if (!binding || (binding.type !== 'arp.hit' && binding.type !== 'arp.learned' && binding.type !== 'ndp.hit')
    || !packets.length || rewrite.interface !== hop.interface || rewrite.nextHop !== hop.immediate
    || binding.interface !== rewrite.interface || binding.ip !== rewrite.nextHop || binding.mac !== individual(rewrite.dst)) {
    return refuse('invalid-rewrite');
  }
  const { observer } = binding;
  const frames: NetworkFrame[] = [];
  const events: (ForwardEvent | DepartureEvent)[] = [...result.events];
  for (const packet of packets) {
    const fragment = packets.length > 1;
    if (fragment && (hop.family !== 'ipv4' || !('ttl' in packet.header) || !(packet.header.flags & 1 || packet.header.fragmentOffset)
      || hex(packet.bytes.subarray(0, 20)) !== packet.headerHex)) return refuse('invalid-forwarded-fragment');
    const frame = encapsulate({ src: rewrite.src, dst: rewrite.dst, protocol: hop.family, payload: packet.bytes }, fragment);
    if (frame.outcome !== 'accepted') return refuse(frame.reason);
    if (hex(frame.bytes.subarray(0, 14)).replaceAll(' ', '') !== rewrite.headerHex) return refuse('invalid-rewrite');
    frames.push(frame);
    events.push({ type: 'ethernet.built', observer, interface: rewrite.interface, sourceMac: frame.src,
      destinationMac: frame.dst, etherType: frame.etherType!, paddingBytes: frame.paddingBytes, fcs: frame.fcs },
    { type: 'ethernet.sent', observer, interface: rewrite.interface, nextHop: rewrite.nextHop });
  }
  return { outcome: 'sent', frames, events } as const;
}
