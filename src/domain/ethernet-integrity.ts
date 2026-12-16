// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { viewEthernetFrame, type CaptureFcs, type FrameProfile } from './ethernet-frame.ts';

/** Calculate the four FCS octets in capture order over destination MAC through data/padding. */
export function ethernetFcs(protectedBytes: Uint8Array): Uint8Array {
  let crc = 0xffffffff;
  for (const octet of protectedBytes) {
    crc ^= octet;
    for (let bit = 0; bit < 8; bit++) {
      const lowBit = crc & 1;
      crc >>>= 1;
      if (lowBit) crc ^= 0xedb88320; // Reflected Ethernet CRC-32 polynomial.
    }
  }
  const fcs = new Uint8Array(4);
  new DataView(fcs.buffer).setUint32(0, ~crc, true);
  return fcs;
}

/** DL01 integrity stage for one authored C02 capture at an available receiving port. */
export function receiveEthernetFrame(capture: Uint8Array, captureFcs: CaptureFcs, profile: FrameProfile = 'foundry') {
  const frame = viewEthernetFrame(capture, captureFcs, profile);
  if (frame.kind === 'authoring-error') return frame;

  const computedFcs = ethernetFcs(capture.subarray(0, frame.protectedOctets));
  const observation = { kind: 'reception', frame, computedFcs } as const;
  if (frame.captureFcs === 'omitted') {
    return {
      ...observation, outcome: 'unobserved', suppliedFcs: null,
      events: ['inspect-capture', 'fcs-omitted', 'record-integrity-unobserved'],
      reason: 'The capture omits the FCS. The calculated value alone leaves reception unobserved.',
    } as const;
  }

  const suppliedFcs = Uint8Array.from(capture.subarray(frame.protectedOctets));
  if (computedFcs.every((octet, index) => octet === suppliedFcs[index])) {
    return {
      ...observation, outcome: 'accept', suppliedFcs,
      events: ['inspect-capture', 'compare-supplied-fcs', 'fcs-match', 'pass-integrity'],
      reason: 'The supplied FCS matches the calculated FCS. The frame can proceed to port admission.',
    } as const;
  }
  return {
    ...observation, outcome: 'drop', suppliedFcs,
    events: ['inspect-capture', 'compare-supplied-fcs', 'fcs-mismatch', 'drop-at-reception'],
    reason: 'The supplied FCS differs from the calculated FCS. The receiver drops the frame before learning or forwarding.',
  } as const;
}
