// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// The bench prints numbers. Each one is compared here with the accepted
// models or worked out again by the game's own packet modules.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { models } from '../../assets-src/spec007/props/W24/fields.json';
import discoveries from '../../content/spec007/discoveries.json';
import dispatches from '../../content/spec007/dispatches.json';
import inventory from '../../assets-src/spec007/inventory.json';
import stills from '../../docs/evidence/spec007/T204/stills.json';
import { buildIpv4Packet, ipv4FieldOrder } from '../../src/domain/network/ipv4-header';
import { buildIpv6Packet, ipv6FieldOrder } from '../../src/domain/network/ipv6-header';
import { runMplsTrial, shimStart, traceExpressLabels } from '../../src/domain/network/mpls';
import { fieldBench, sections } from '../../src/manual/wilderness/bench';
import { benches, facing, fieldsOf, ipv4, ipv6, mpls, optionBits, size, span, type BenchModel } from '../../src/manual/wilderness/bench-fields';
import { bookmarks, contents } from '../../src/manual/wilderness/navigation';

const value = (model: BenchModel, name: string, nth = 0) => fieldsOf(model).filter(field => field.name === name)[nth]!.value;
const octets = (hex: string) => Uint8Array.from(hex.split(' '), byte => parseInt(byte, 16));
const spaced = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(' ');
const files = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? files(folder + '/' + entry.name) : [folder + '/' + entry.name]);
const words = JSON.stringify([fieldBench.title, fieldBench.body, benches.map(fieldsOf)]);

describe('Volume III inspection bench', () => {
  it('matches every field of the accepted models by node, name, size, order and pull', () => {
    for (const model of benches) {
      const source = models[model.root as keyof typeof models] as { rotates: string | null; fields: readonly Record<string, unknown>[] };
      expect(model.turn.node).toBe(source.rotates);
      const rows = fieldsOf(model);
      expect(rows).toHaveLength(source.fields.length);
      for (const { node, name, bits, from, pull } of rows) {
        const field = source.fields.find(entry => entry['node'] === node)!;
        expect({ name, bits, from, pull }, node).toEqual({ name: field['field'], bits: field['bits'], from: field['bitOffset'], pull: field['pull'] });
        if (field['maximumBits']) expect([field['maximumBits'], node]).toEqual([optionBits, 'W24_ipv4_options']);
        if (field['value'] !== undefined) expect(value(model, name, Number(field['entry']) - 1)).toBe(String(field['value']));
      }
      const glb = readFileSync('public/guides/wilderness/bench/' + model.file + '.glb');
      const { nodes } = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))) as { nodes: { name: string; extras?: { assetId: string } }[] };
      expect(nodes.find(({ name }) => name === model.root)?.extras?.assetId).toBe(model.assetId);
      for (const { node } of rows) expect(nodes.filter(({ name }) => name === node), node).toHaveLength(1);
    }
    expect(models.W24_ipv6_extension_chain.fields.filter(field => 'header' in field).map(field => field.header))
      .toEqual(ipv6.groups.slice(1).flatMap(({ name, fields }) => fields.map(() => name)));
  });

  it('prints an IPv4 letter that the game’s own header module builds byte for byte', () => {
    const dotted = (hex: string) => [...octets(hex)].join('.');
    const packet = buildIpv4Packet({ source: dotted(value(ipv4, 'Source Address')), destination: dotted(value(ipv4, 'Destination Address')),
      identification: Number(value(ipv4, 'Identification')), ttl: Number(value(ipv4, 'TTL')), protocol: Number(value(ipv4, 'Protocol')),
      dscp: Number(value(ipv4, 'DSCP')), ecn: Number(value(ipv4, 'ECN')), flags: parseInt(value(ipv4, 'Flags'), 2),
      payload: new Uint8Array(12) });
    if (packet.outcome !== 'accepted') throw Error(packet.reason);
    expect([packet.headerHex]).toEqual(ipv4.bytes);
    expect({ version: value(ipv4, 'Version'), ihl: value(ipv4, 'IHL'), length: value(ipv4, 'Total Length'), offset: value(ipv4, 'Fragment Offset'), checksum: value(ipv4, 'Header Checksum') })
      .toEqual({ version: String(packet.header.version), ihl: String(packet.header.ihlWords), length: String(packet.header.totalLength),
        offset: String(packet.header.fragmentOffset), checksum: packet.header.checksum });
    expect(ipv4FieldOrder).toHaveLength(fieldsOf(ipv4).length);
    expect(fieldsOf(ipv4).map(size).at(-1)).toBe('0 bits here, 320 at most');
    // Four bits can name at most 15 rows. Five are always in use.
    expect(optionBits).toBe((15 - packet.header.ihlWords) * 32);
  });

  it('prints an IPv6 chain that the game’s own header module reads the same way', () => {
    const base = ipv6.groups[0]!.fields;
    expect(base).toHaveLength(ipv6FieldOrder.length);
    const [head, ...extensions] = ipv6.bytes;
    const packet = buildIpv6Packet({ trafficClass: Number(value(ipv6, 'Traffic Class')), flowLabel: parseInt(value(ipv6, 'Flow Label'), 16),
      nextHeader: Number(value(ipv6, 'Next Header')), hopLimit: Number(value(ipv6, 'Hop Limit')),
      source: value(ipv6, 'Source Address').replaceAll(' ', ':'), destination: value(ipv6, 'Destination Address').replaceAll(' ', ':'),
      payload: new Uint8Array([...extensions.flatMap(hex => [...octets(hex)]), ...new Uint8Array(10)]) });
    if (packet.outcome !== 'accepted') throw Error(packet.reason);
    expect(packet.headerHex).toBe(head);
    expect([packet.header.version, packet.header.payloadBytes].map(String)).toEqual([value(ipv6, 'Version'), value(ipv6, 'Payload Length')]);
    const names = [0, 1, 2].map(i => Number(value(ipv6, 'Next Header', i)));
    expect(packet.chain.slice(0, 3).map(entry => 'nextHeader' in entry ? entry.nextHeader : null)).toEqual(names);
    expect(packet.terminalProtocol).toBe(names[2]);
    for (const [i, hex] of extensions.entries()) {
      const [next, length, ...rest] = octets(hex);
      expect([next, length].map(String)).toEqual([value(ipv6, 'Next Header', i + 1), value(ipv6, 'Hdr Ext Len', i)]);
      expect(spaced(Uint8Array.from(rest))).toBe(value(ipv6, 'Options', i));
      expect(packet.chain[i + 1]!.bytes).toBe((length! + 1) * 8);
    }
    // The signs on the model name the header each one stands over.
    const codes = models.W24_ipv6_extension_chain.fields.filter(field => 'headerCode' in field && field.bitOffset === 0).map(field => field.headerCode);
    expect(codes).toEqual(names.slice(0, 2));
  });

  it('packs both MPLS entries the way the game packs its own', () => {
    const trial = runMplsTrial('shim', shimStart(), { type: 'predict', stack: [] });
    const decoded = trial.events.find(event => event.type === 'entry.decoded') as unknown as { widths: number[]; shimOctets: number; stack: number[][] };
    const pack = (entry: readonly number[]) => {
      const word = decoded.widths.reduce((sum, width, i) => sum * 2 ** width + entry[i]!, 0);
      return word.toString(16).padStart(decoded.shimOctets * 2, '0');
    };
    // First prove this packing against a frame the game really sends.
    const trace = traceExpressLabels(shimStart().stack[1][0]);
    if (trace.outcome !== 'observed') throw Error(trace.reason);
    const push = trace.events[0];
    expect(push.frame).toContain(push.stack.map(pack).join(''));
    for (const [i, { fields }] of mpls.groups.entries()) {
      expect(fields.map(field => field.bits)).toEqual(decoded.widths);
      expect(pack(fields.map(field => Number(field.value)))).toBe(mpls.bytes[i]!.replaceAll(' ', ''));
      expect(fields[2]!.value).toBe(String(decoded.stack[i]![2]));
    }
  });

  it('counts squares, rows and bytes in its answers as the fields do', () => {
    const answers = (id: BenchModel['id']) => sections.find(({ model }) => model.id === id)!.questions.flat().join(' ');
    const at = (model: BenchModel, number: number) => fieldsOf(model)[number - 1]!;
    expect([at(ipv4, 12).name, at(ipv4, 13).name]).toEqual(['Source Address', 'Destination Address']);
    expect(answers('ipv4')).toContain('field 12, the source address');
    expect([at(ipv4, 12).bits, at(ipv4, 13).bits]).toEqual([32, 32]);
    expect([5, 9, 12].map(n => at(ipv6, n).name)).toEqual(['Next Header', 'Next Header', 'Next Header']);
    expect([10, 13].map(n => [at(ipv6, n).name, at(ipv6, n).value])).toEqual([['Hdr Ext Len', '0'], ['Hdr Ext Len', '0']]);
    for (const { fields } of ipv6.groups.slice(1)) expect(fields.reduce((sum, { bits }) => sum + bits, 0)).toBe(64);
    for (const { fields } of mpls.groups) expect(fields.reduce((sum, { bits }) => sum + bits, 0)).toBe(32);
    for (const model of benches) for (const { fields } of model.groups) expect(span(fields[0]!)).toMatch(/^bits 0–\d+$/);
  });

  it('says which side faces the reader after each turn', () => {
    expect([0, 1, 2, 3, 4, 5].map(i => facing(ipv4, -72 * i).slice(0, 10))).toEqual([1, 2, 3, 4, 5, 1].map(row => 'Row ' + row + ' of 5'));
    expect(facing(ipv4, -72)).toBe('Row 2 of 5 faces you. Identification, Flags, Fragment Offset.');
    expect(facing(ipv4, 72)).toBe('Row 5 of 5 faces you. Destination Address.');
    expect([0, 45, 180, -45, 315].map(angle => facing(mpls, angle))).toEqual(['S', 'Label', 'Label', 'TTL', 'TTL'].map(name => `The ${name} side faces you.`));
    for (let angle = -720; angle <= 720; angle += 3) expect(facing(mpls, angle), String(angle)).toMatch(/^The (?:Label|TC|S|TTL) side faces you\.$/);
    expect(facing(ipv6, 0)).toBe('You are looking from straight ahead.');
    expect(facing(ipv6, 60)).toMatch(/60° to the right\. It turns no farther/);
    expect(facing(ipv6, -30)).toMatch(/30° to the left\. It turns no farther/);
    // The safe limits come from T185's own visibility check.
    expect(readFileSync('docs/evidence/spec007/T185/verification.md', 'utf8')).toContain('Keep the camera\'s yaw between −30° and +60°');
  });

  it('keeps the rooms’ answers, finds and values out of the page', () => {
    expect(words).not.toMatch(/(?:\d{1,3}\.){3}\d{1,3}|(?:[\da-f]{2}:){5}[\da-f]{2}|2001:db8|\b(?:64510|64498|1476|1,476|10050|10051|401|402)\b|tag (?:77|88)|VLAN \d|TTL \d|(?:[A-Z] → ){2}|living globe|1, 3, 4, 3|Quartermaster.s Invitation/i);
    for (const { title, fact } of discoveries.discoveries) { expect(words).not.toContain(title); expect(words).not.toContain(fact); }
    for (const route of Object.values(dispatches.routes)) for (const text of [route.reply, route.report, route.filed]) expect(words).not.toContain(text);
    // The page says no room asks for these values, so none may appear in play.
    const play = [...files('content/spec007'), ...files('src/domain/network'), ...files('src/app/wilderness'), 'public/guides/wilderness/faq.txt']
      .filter(name => /\.(?:json|ts|txt)$/.test(name)).map(name => readFileSync(name, 'utf8')).join('\n');
    const made = [...[value(ipv4, 'Source Address'), value(ipv4, 'Destination Address')].map(hex => [...octets(hex)].join('.')),
      '2001:db8:5a::', '2001:db8:4d::', value(ipv4, 'Identification'), value(ipv4, 'Header Checksum'), value(ipv6, 'Flow Label'), value(mpls, 'Label'), value(mpls, 'Label', 1)];
    for (const word of made) expect(play.includes(word), word).toBe(false);
  });

  it('gives each bench an address, its chapter, its room and its FAQ code', () => {
    expect(contents.map(([id]) => id).indexOf('bench')).toBe(contents.map(([id]) => id).indexOf('fieldcraft') + 1);
    const faq = readFileSync('public/guides/wilderness/faq.txt', 'ascii');
    expect(sections.map(({ id, links }) => [id, links.flat().flatMap(word => typeof word === 'string' ? [] : [word.href])])).toEqual([
      ['bench/ipv4', ['#letter', '#atlas/W01', '../../guides/wilderness/faq.txt']],
      ['bench/ipv6', ['#dominion', '#citadel', '#atlas/W22', '../../guides/wilderness/faq.txt']],
      ['bench/mpls', ['#labels', '#atlas/W18', '../../guides/wilderness/faq.txt']],
    ]);
    for (const { id, links, questions, still } of sections) {
      expect(bookmarks.chapterOf(id)).toBe('bench');
      const text = links.flat().map(word => typeof word === 'string' ? word : word.label).join('');
      const code = /Find \[(EW\d\d)\]/.exec(text)![1]!;
      expect(faq).toMatch(RegExp('^\\[' + code + '\\] ' + code.replace('E', '') + ' ', 'm'));
      for (const word of links.flat()) if (typeof word !== 'string') {
        const chapter = contents.find(([id]) => '#' + id === word.href);
        if (chapter) expect(word.label).toBe(chapter[1]);
      }
      expect(questions).toHaveLength(3);
      for (const [question, answer] of questions) { expect(question).toMatch(/\?$/); expect(answer).toMatch(/\.$/); }
      expect(still.alt.length).toBeGreaterThan(80);
    }
  });

  it('pins each picture to its model, size and credit', () => {
    expect(stills.license).toBe('CC-BY-4.0');
    expect(stills.stills.map(({ id }) => id)).toEqual(inventory.additional.filter(({ id }) => id.startsWith('spec007:STILL-')).map(({ id }) => id));
    for (const [i, { model, still, fields }] of stills.stills.entries()) {
      const slot = inventory.additional.find(({ id }) => id === stills.stills[i]!.id)! as { export: string; author: string };
      expect(slot.export).toBe(still.path);
      expect(stills.credit).toContain(slot.author);
      const bench = sections[i]!;
      expect(model.path).toBe('public/guides/wilderness/bench/' + bench.model.file + '.glb');
      expect([still.width, still.height]).toEqual([bench.still.width, bench.still.height]);
      expect(fields).toBe(fieldsOf(bench.model).length);
      for (const file of [model, still]) {
        expect(existsSync(file.path)).toBe(true);
        expect(readFileSync(file.path)).toHaveLength(file.bytes);
      }
      const image = readFileSync(still.path);
      expect(image.toString('ascii', 8, 16)).toBe('WEBPVP8 ');
      expect([image.readUInt16LE(26) & 0x3fff, image.readUInt16LE(28) & 0x3fff]).toEqual([still.width, still.height]);
    }
  });
});
