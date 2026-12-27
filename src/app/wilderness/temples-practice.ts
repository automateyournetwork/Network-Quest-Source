// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { runIsisTrial, tabletStart, type IsisResult } from '../../domain/network/isis.ts';
import type { PracticePage } from './practice.ts';

type Glyph = { code: number; length: number; hex: string; areas?: string[]; protocols?: string[]; addresses?: string[] };
export const glyphsOf = (reading: IsisResult) =>
  reading.events.find(e => e.type === 'tablet.read')?.['tlvs'] as Glyph[] | undefined;
export const spaced = (s: string) => s.match(/../g)!.join(' ');
export const tablet = (capture = tabletStart()) => runIsisTrial('tablet', capture, { type: 'inspect-frame' });

export function tabletRubbing(capture = tabletStart()): PracticePage | null {
  const reading = tablet(capture);
  if (reading.outcome !== 'observed') return null;
  const [area, protocol, address] = glyphsOf(reading) ?? [];
  const frame = reading.events.find(e => e.type === 'frame.checked');
  const envelope = reading.events.find(e => e.type === 'envelope.opened');
  const hello = reading.events.find(e => e.type === 'hello.decoded');
  if (!area?.areas?.length || !protocol?.protocols?.length || !address?.addresses?.length ||
    !frame || !hello || !envelope || envelope['ipHeader'] !== false || envelope['etherType'] !== null) return null;
  const label = (g: Glyph) => 'Type ' + g.code + ' · length ' + g.length + ' · ' + spaced(g.hex).toUpperCase();
  const llc = [envelope['dsapHex'], envelope['ssapHex'], envelope['controlHex']].join(' ').toUpperCase();
  const count = 'The 03 counts the next three bytes, 49 00 01. Together those three give area ' + area.areas[0] + '.';
  const inside = 'CC says the sender supports ' + protocol.protocols[0] + '. Its interface address is ' + address.addresses[0] + '.';
  const result = (heading: string): PracticePage => ({
    heading, strip: [
      'MAC destination ' + frame['destination'], 'MAC source ' + frame['source'],
      'Length ' + spaced(String(frame['fieldHex'])).toUpperCase() + ' · ' + frame['lengthBytes'] + ' bytes',
      'LLC ' + llc, 'IS-IS Hello · ' + hello['pduBytes'] + ' bytes',
    ],
    lines: [inside, 'Read from the outside in. The length covers three bytes of logical link control (LLC) and the whole Hello, starting with 83. No IP header or IPv4 EtherType appears.'],
  });
  return {
    heading: 'One count inside another',
    strip: [label(area)],
    lines: ['Tablet LAN · The Sphinx’s first Level 1 Hello. This carving has a type, a length in bytes and a value in hex (TLV).',
      'The value starts with the size of the area address. Which part gives the address itself?'],
    actions: {
      'Area 03.4900.01': { heading: 'A spare number', strip: [label(area)], lines: [count] },
      'Area 49.0001': {
        heading: 'Lift two more carvings',
        strip: [label(protocol), label(address)],
        lines: [count, inside, 'On the sheet under the MAC addresses you find a length followed by ' + llc +
          ' and then 83. The first three bytes mark LLC. What wraps this IS-IS Hello?'],
        actions: {
          'An IPv4 header': result('The Sphinx names a capability'),
          'LLC carries IS-IS': result('Straight from the link'),
        },
      },
    },
  };
}
