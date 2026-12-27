// Copyright 2026 John Capobianco and Network Quest contributors.
// Reader code: Apache-2.0. Original writing: CC BY 4.0.

// The three header models from T185, field by field in the order they are sent.
// wilderness-bench.test.ts compares every number here with
// assets-src/spec007/props/W24/fields.json and with the game's packet modules.
// The sample letters were made up for this bench. No room uses them.
export type BenchField = {
  readonly node: string;
  readonly name: string;
  readonly bits: number;
  /** First bit, counted from the start of its own header or label entry. */
  readonly from: number;
  readonly value: string;
  readonly note: string;
  /** The way out of the model, in the parent node of the field. */
  readonly pull: readonly [number, number, number];
};
export type BenchGroup = { readonly name: string; readonly fields: readonly BenchField[] };
export type BenchModel = {
  readonly id: 'ipv4' | 'ipv6' | 'mpls';
  readonly file: 'ipv4-header-drum' | 'ipv6-extension-chain' | 'mpls-spindle';
  readonly root: string;
  readonly assetId: string;
  /** Turns a part of the model, or only the camera where the back has no fields. */
  readonly turn: { readonly node: string; readonly axis: 'x' | 'y'; readonly step: number }
    | { readonly node: null; readonly step: number; readonly least: number; readonly most: number };
  readonly groups: readonly BenchGroup[];
  readonly bytes: readonly string[];
};

type Row = readonly [part: string, name: string, bits: number, value: string, note: string, pull: BenchField['pull']];
function group(prefix: string, name: string, ...rows: readonly Row[]): BenchGroup {
  let from = 0;
  return { name, fields: rows.map(([part, title, bits, value, note, pull]) => {
    const field = { node: prefix + part, name: title, bits, from, value, note, pull };
    from += bits;
    return field;
  }) };
}

const rows = [[0, .4, .91652], [0, -.74805, .66364], [0, -.86232, -.50636], [0, .21511, -.97659], [0, .99526, -.0972]] as const;
const out = [0, 0, 1] as const;
const label = [-.4714, 0, -.88192] as const, tc = [-.38268, 0, .92388] as const, ttl = [.77301, 0, .63439] as const;

export const ipv4: BenchModel = {
  id: 'ipv4', file: 'ipv4-header-drum', root: 'W24_ipv4_header_drum', assetId: 'spec007:PROP-ipv4-header-drum',
  turn: { node: 'W24_ipv4_barrel', axis: 'x', step: 72 },
  groups: [group('W24_ipv4_', 'IPv4 header',
    ['version', 'Version', 4, '4', 'Says which IP this is.', rows[0]],
    ['ihl', 'IHL', 4, '5', 'Internet header length. Count the rows on the drum.', rows[0]],
    ['dscp', 'DSCP', 6, '0', 'Asks for a kind of handling. This letter asks for none.', rows[0]],
    ['ecn', 'ECN', 2, '0', 'Room for a busy router to leave a mark. Not in use here.', rows[0]],
    ['total_length', 'Total Length', 16, '32', 'The header and its contents together, in bytes.', rows[0]],
    ['identification', 'Identification', 16, '23117', 'If a packet is cut up, its pieces share this number.', rows[1]],
    ['flags', 'Flags', 3, '010', 'Three switches. The middle one is up. It says don’t fragment.', rows[1]],
    ['fragment_offset', 'Fragment Offset', 13, '0', 'Where a piece belongs. This letter is whole.', rows[1]],
    ['ttl', 'TTL', 8, '57', 'Time to live. It limits how far the letter can go.', rows[2]],
    ['protocol', 'Protocol', 8, '17', 'Says what is inside. 17 means UDP.', rows[2]],
    ['checksum', 'Header Checksum', 16, '80a4', 'A check on the header alone, in hexadecimal.', rows[2]],
    ['source', 'Source Address', 32, 'c6 33 64 5a', 'Who sent it. Four bytes, in hexadecimal.', rows[3]],
    ['destination', 'Destination Address', 32, 'cb 00 71 4d', 'Who it is for. Four bytes, in hexadecimal.', rows[4]],
    ['options', 'Options', 0, 'None', 'Extra requests. The short pegs on the end cap keep room for them.', [1, 0, 0]],
  )],
  bytes: ['45 00 00 20 5a 4d 40 00 39 11 80 a4 c6 33 64 5a cb 00 71 4d'],
};
/** Options can grow to fill the largest header length that four bits can name. */
export const optionBits = 320;

export const ipv6: BenchModel = {
  id: 'ipv6', file: 'ipv6-extension-chain', root: 'W24_ipv6_extension_chain', assetId: 'spec007:PROP-ipv6-extension-chain',
  turn: { node: null, step: 15, least: -30, most: 60 },
  groups: [
    group('W24_ipv6_', 'IPv6 header',
      ['version', 'Version', 4, '6', 'Says which IP this is.', out],
      ['traffic_class', 'Traffic Class', 8, '0', 'Asks for a kind of handling. This letter asks for none.', out],
      ['flow_label', 'Flow Label', 20, '5a2c7', 'Marks packets that belong together. In hexadecimal.', out],
      ['payload_length', 'Payload Length', 16, '26', 'Everything behind this first header, in bytes.', out],
      ['next_header', 'Next Header', 8, '0', 'Says what comes next. 0 means Hop-by-Hop Options.', out],
      ['hop_limit', 'Hop Limit', 8, '57', 'Limits how far the letter can go.', out],
      ['source', 'Source Address', 128, '2001 0db8 005a 0000 0000 0000 0000 005a', 'Who sent it. Eight groups, all written out.', out],
      ['destination', 'Destination Address', 128, '2001 0db8 004d 0000 0000 0000 0000 004d', 'Who it is for. Eight groups, all written out.', out]),
    group('W24_ipv6_hop_by_hop_', 'Hop-by-Hop Options',
      ['next_header', 'Next Header', 8, '60', 'Says what comes next. 60 means Destination Options.', out],
      ['length', 'Hdr Ext Len', 8, '0', 'Header extension length. It counts blocks of 8 bytes after the first.', out],
      ['options', 'Options', 48, '01 04 00 00 00 00', 'Padding here. Routers on the way may read this header.', out]),
    group('W24_ipv6_destination_options_', 'Destination Options',
      ['next_header', 'Next Header', 8, '17', 'Says what comes next. 17 means UDP.', out],
      ['length', 'Hdr Ext Len', 8, '0', 'Header extension length. It counts blocks of 8 bytes after the first.', out],
      ['options', 'Options', 48, '01 04 00 00 00 00', 'Padding here. This header is meant for the destination.', out]),
  ],
  bytes: ['60 05 a2 c7 00 1a 00 39 20 01 0d b8 00 5a 00 00 00 00 00 00 00 00 00 5a 20 01 0d b8 00 4d 00 00 00 00 00 00 00 00 00 4d',
    '3c 00 01 04 00 00 00 00', '11 00 01 04 00 00 00 00'],
};

export const mpls: BenchModel = {
  id: 'mpls', file: 'mpls-spindle', root: 'W24_mpls_spindle', assetId: 'spec007:PROP-mpls-spindle',
  turn: { node: 'W24_mpls_stack', axis: 'y', step: 45 },
  groups: [
    group('W24_mpls_entry_1_', 'Top entry',
      ['label', 'Label', 20, '70210', 'A number agreed with the router that will read it.', label],
      ['tc', 'TC', 3, '0', 'Traffic class. Asks for a kind of handling.', tc],
      ['s', 'S', 1, '0', 'Marks the bottom of the stack. This isn’t it.', out],
      ['ttl', 'TTL', 8, '57', 'Time to live. It limits how far the letter can go.', ttl]),
    group('W24_mpls_entry_2_', 'Bottom entry',
      ['label', 'Label', 20, '81234', 'A number agreed with the router that will read it.', label],
      ['tc', 'TC', 3, '0', 'Traffic class. Asks for a kind of handling.', tc],
      ['s', 'S', 1, '1', 'Marks the bottom of the stack. This is it.', out],
      ['ttl', 'TTL', 8, '57', 'Time to live. It limits how far the letter can go.', ttl]),
  ],
  bytes: ['11 24 20 39', '13 d5 21 39'],
};

export const benches = [ipv4, ipv6, mpls] as const;
export const fieldsOf = (model: BenchModel) => model.groups.flatMap(({ name, fields }) => fields.map(field => ({ ...field, group: name })));
export const size = ({ node, bits }: BenchField) => node === 'W24_ipv4_options' ? `0 bits here, ${optionBits} at most` : bits + (bits === 1 ? '\u00a0bit' : '\u00a0bits');
export const span = ({ bits, from }: BenchField) => !bits ? 'from bit ' + from : bits === 1 ? 'bit ' + from : `bits ${from}–${from + bits - 1}`;

/** Where to stand for a lifted field, in radians. Seen a little from the side,
 * a field that comes towards the reader also moves clear of its place. */
export function liftPose(model: BenchModel, field: BenchField, pitch: number) {
  const [x, y, z] = field.pull;
  if (model.turn.node === null) return { angle: 0, yaw: Math.PI / 6 };
  // The options sit on the end cap. Walk round to it.
  if (x === 1) return { angle: 0, yaw: .8 };
  if (model.turn.axis === 'x') return { angle: Math.atan2(y, z) + pitch - .35, yaw: -.4 };
  return { angle: .7 - Math.atan2(x, z), yaw: 0 };
}

/** What the reader sees after a turn. Degrees are the angle of the turned part or of the camera. */
export function facing(model: BenchModel, degrees: number) {
  if (model.turn.node === null) {
    const where = degrees ? `You are looking from ${Math.abs(degrees)}° to the ${degrees > 0 ? 'right' : 'left'}.` : 'You are looking from straight ahead.';
    return where + (degrees >= model.turn.most || degrees <= model.turn.least ? ' It turns no farther this way.' : '');
  }
  if (model.id === 'ipv4') {
    // Each fifth of a turn brings up one 32-bit row.
    const row = ((Math.round(-degrees / model.turn.step) % 5) + 5) % 5;
    const names = ipv4.groups[0]!.fields.filter(({ bits, from }) => bits && Math.floor(from / 32) === row).map(({ name }) => name);
    return `Row ${row + 1} of 5 faces you. ${names.join(', ')}.`;
  }
  // The ring holds 32 bits, each an equal slice of the circle.
  const slice = 360 / 32, at = (pull: BenchField['pull']) => Math.atan2(pull[0], pull[2]) * 180 / Math.PI;
  const off = (pull: BenchField['pull']) => Math.abs(((at(pull) + degrees) % 360 + 540) % 360 - 180);
  const front = model.groups[0]!.fields.find(({ bits, pull }) => off(pull) <= bits * slice / 2 + .5)!;
  return `The ${front.name} side faces you.`;
}
