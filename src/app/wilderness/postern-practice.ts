// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { inspectNetworkFrame } from '../../domain/network/frame.ts';
import { posternCapture, readPosternLetter } from '../../domain/network/ipv4-header.ts';
import type { PracticePage } from './practice.ts';

export function paddingComb(): PracticePage | null {
  const frame = inspectNetworkFrame(posternCapture());
  if (frame.outcome !== 'accepted' || frame.protocol !== 'ipv4') return null;
  const packet = readPosternLetter(frame.payload, 30);
  if (packet.outcome !== 'accepted') return null;
  const { totalLength, ihlWords } = packet.header;
  const { paddingBytes } = frame;
  const field = packet.headerHex.split(' ').slice(2, 4).join(' ');
  const letters = Array.from(packet.payload.slice(8), n => n.toString(16)).join(' ');
  const length = totalLength + paddingBytes;
  const reveal = (heading: string): PracticePage => ({
    heading,
    strip: ['Ethernet · 14', 'IPv4 · ' + totalLength, 'Padding · ' + paddingBytes, 'FCS · 4'],
    lines: [
      'IPv4 Total Length reads ' + field + ' in hex. That is ' + totalLength + ' bytes, including the ' +
        ihlWords * 4 + '-byte IP header and ' + packet.payload.length + ' bytes of UDP. NQ (' + letters + ') ends the packet.',
      'The comb lifts ' + paddingBytes + ' zero bytes after NQ. They fill out the Ethernet frame to ' +
        frame.bytes.length + ' bytes including its frame check sequence (FCS). Trust Total Length, even when a letter ends in zeros.',
    ],
  });
  return {
    heading: 'Find the last byte',
    strip: ['Ethernet · 14', 'Packet and padding · ' + length, 'FCS · 4'],
    lines: ['The untagged frame holds ' + frame.bytes.length + ' bytes. The first IPv4 bytes read ' +
      packet.headerHex.slice(0, 11) + ' in hex. The last two of those give Total Length.',
    'A 20-byte IP header and 10-byte UDP message end at NQ. What should the comb do with the zeros that follow?'],
    actions: {
      ['Keep all ' + length + ' bytes']: reveal('That would wrap the packing in the letter'),
      'Peel off the zero padding': reveal('The teeth stop at NQ'),
    },
  };
}
