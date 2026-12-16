// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { formatMacAddress, parseMacAddress } from './mac-address.ts';

export type CaptureFcs = 'included' | 'omitted';
export type FrameProfile = 'foundry' | 'quay';

const labels = {
  destination: 'Destination MAC', source: 'Source MAC',
  tpid: 'Tag protocol identifier (TPID)', tci: 'Tag control information (TCI)',
  etherType: 'EtherType', ipv4: 'IPv4 packet', arp: 'ARP message', padding: 'Padding',
  fcs: 'Frame check sequence (FCS)',
} as const;

interface FrameField {
  readonly id: keyof typeof labels;
  readonly label: string;
  /** Offset zero is the first destination octet. */
  readonly offset: number;
  readonly frameOctets: number;
  readonly capturedOctets: number;
  readonly value: string;
}

export interface EthernetFrameView {
  readonly kind: 'frame-view';
  readonly captureFcs: CaptureFcs;
  readonly frameOctets: number;
  readonly capturedOctets: number;
  readonly protectedOctets: number;
  readonly fields: readonly FrameField[];
  readonly highlight: { readonly label: 'NQ'; readonly offset: number; readonly octets: 2 } | null;
}

interface FrameAuthoringError {
  readonly kind: 'authoring-error';
  readonly reason: string;
}

function authoringError(reason: string): FrameAuthoringError {
  return { kind: 'authoring-error', reason };
}

/** Inspect a complete protected region and its explicitly declared capture trailer.
 * Both profiles support the NQ UDP letter. The Quay additionally supports ordinary Ethernet/IPv4 ARP.
 * Inspection describes the supplied octets. Reception evaluates integrity separately.
 */
export function viewEthernetFrame(capture: Uint8Array, captureFcs: CaptureFcs, profile: FrameProfile = 'foundry'): EthernetFrameView | FrameAuthoringError {
  if (!(capture instanceof Uint8Array)) return authoringError('Supply the captured octets as a byte array.');
  if (captureFcs !== 'included' && captureFcs !== 'omitted') {
    return authoringError('Declare whether the capture includes or omits the FCS.');
  }
  const trailerLength = captureFcs === 'included' ? 4 : 0;
  const protectedOctets = capture.length - trailerLength;
  if (protectedOctets < 60) return authoringError('C02 requires at least 60 octets before the FCS.');

  const data = new DataView(capture.buffer, capture.byteOffset, capture.byteLength);
  const tagged = data.getUint16(12) === 0x8100;
  const typeOffset = tagged ? 16 : 12;
  const arp = profile === 'quay' && data.getUint16(typeOffset) === 0x0806;
  if (!arp && data.getUint16(typeOffset) !== 0x0800) return authoringError(profile === 'foundry'
    ? 'C02 requires the IPv4 EtherType.' : 'The Quay requires an IPv4 or ARP EtherType.');
  const destination = formatMacAddress(capture.subarray(0, 6))!;
  const source = formatMacAddress(capture.subarray(6, 12))!;
  if (parseMacAddress(source, 'source').verdict === 'authoring-error') {
    return authoringError('An ordinary C02 frame requires an individual source MAC.');
  }

  function field(id: FrameField['id'], offset: number, frameOctets: number, display?: string): FrameField {
    const bytes = capture.subarray(offset, offset + frameOctets);
    const value = display ?? Array.from(bytes, octet => octet.toString(16).padStart(2, '0')).join(' ');
    return { id, label: labels[id], offset, frameOctets, capturedOctets: bytes.length, value };
  }
  const fields = [field('destination', 0, 6, destination), field('source', 6, 6, source)];
  if (tagged) fields.push(field('tpid', 12, 2), field('tci', 14, 2));
  if (arp) {
    const start = typeOffset + 2, end = start + 28;
    if (data.getUint16(start) !== 1 || data.getUint16(start + 2) !== 0x0800
      || capture[start + 4] !== 6 || capture[start + 5] !== 4 || ![1, 2].includes(data.getUint16(start + 6))
      || protectedOctets > start + 46) return authoringError('The Quay requires ordinary Ethernet/IPv4 ARP and valid padding.');
    fields.push(field('etherType', typeOffset, 2), field('arp', start, 28), field('padding', end, protectedOctets - end),
      field('fcs', protectedOctets, 4, captureFcs === 'omitted' ? 'Omitted from capture. Integrity unobserved.' : undefined));
    return { kind: 'frame-view', captureFcs, capturedOctets: capture.length, protectedOctets, frameOctets: protectedOctets + 4, fields, highlight: null };
  }

  const ipStart = typeOffset + 2;
  const flagsAndOffset = data.getUint16(ipStart + 6);
  if (capture[ipStart] !== 0x45 || capture[ipStart + 9] !== 17 || (flagsAndOffset & ~0x4000) !== 0) {
    return authoringError('C02 requires an unfragmented UDP packet with a 20-octet IPv4 header.');
  }
  const ipLength = data.getUint16(ipStart + 2);
  const ipEnd = ipStart + ipLength;
  if (ipLength < 28 || ipLength > 1500 || ipEnd > protectedOctets) {
    return authoringError('The IPv4 total length must fit the captured body, both headers and the 1,500-octet MTU.');
  }
  const udpStart = ipStart + 20;
  if (data.getUint16(udpStart + 4) !== ipLength - 20) {
    return authoringError('The UDP length must match the payload of the authored IPv4 packet.');
  }
  // A tagged copy may retain the padding from the original untagged frame.
  if (protectedOctets > ipStart + Math.max(46, ipLength)) {
    return authoringError('The capture extends past the packet and its permitted Ethernet padding.');
  }

  fields.push(
    field('etherType', typeOffset, 2),
    field('ipv4', ipStart, ipLength),
    field('padding', ipEnd, protectedOctets - ipEnd),
    field('fcs', protectedOctets, 4, captureFcs === 'omitted' ? 'Omitted from capture. Integrity unobserved.' : undefined),
  );

  const appStart = udpStart + 8;
  const hasNq = appStart + 2 <= ipEnd && capture[appStart] === 0x4e && capture[appStart + 1] === 0x51;
  return {
    kind: 'frame-view', captureFcs, capturedOctets: capture.length, protectedOctets,
    frameOctets: protectedOctets + 4, fields,
    highlight: hasNq ? { label: 'NQ', offset: appStart, octets: 2 } : null,
  };
}
