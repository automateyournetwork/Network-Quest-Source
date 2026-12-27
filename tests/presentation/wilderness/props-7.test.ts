// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { Box3, Mesh, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import library from '../../../src/presentation/wilderness/scenery/library/props-7.ts';
import second from '../../../src/presentation/wilderness/scenery/library/props-2.ts';
import own from '../../../src/presentation/wilderness/scenery/library/rooms/W24.ts';
import { choose, register } from '../../../src/presentation/wilderness/scenery/library.ts';
import { ipv4FieldOrder } from '../../../src/domain/network/ipv4-header.ts';
import { ipv6FieldOrder } from '../../../src/domain/network/ipv6-header.ts';
import { runMplsTrial, shimStart } from '../../../src/domain/network/mpls.ts';

const bench = 'assets/spec007/props/W24/props.glb';
const funnel = 'spec007:PROP-discard-funnel', press = 'spec007:PROP-return-witness-press';
const load = async (url: string) =>
  (await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/' + url)).buffer, '')).scene;
const stage = () => load('assets/spec007/rooms/W24/room.glb');
const files = choose('W24', register([library, second]), [own]);

/** Metres beyond the registered width, depth and height, hidden states included. */
function excess(model: Object3D, mount: Object3D) {
  const [w,d,h]: [number,number,number] = mount.userData['bounds'];
  const o = mount.getWorldPosition(new Vector3());
  const { min, max } = new Box3().setFromObject(model, true);
  return Math.max(o.x-w/2-min.x, max.x-o.x-w/2, o.z-d/2-min.z, max.z-o.z-d/2, o.y-min.y, max.y-o.y-h);
}
function mounts(scene: Object3D) {
  const found = new Map<string, Object3D>();
  scene.traverse(n => { if (n.userData['mountId']?.startsWith('spec007:PROP-')) found.set(n.userData['mountId'], n); });
  return found;
}
const root = (scene: Object3D, id: string) => {
  const found: Object3D[] = [];
  scene.traverse(n => { if (n.userData['assetId'] === id) found.push(n); });
  expect(found, id).toHaveLength(1);
  return found[0]!;
};
type Cue = [cue: string, value: string, effect: string, by: number | undefined];
const cueOf = (n: Object3D): Cue => [n.userData['cue'], n.userData['value'], n.userData['effect'], n.userData['by']];

it('registers fourteen new designs and two small reused files', () => {
  expect(Object.keys(library)).toHaveLength(14);
  expect(new Set(Object.values(library))).toEqual(new Set([bench]));
  expect(files.get(funnel)).toBe('assets/spec007/props/W24/reuse/discard-funnel.glb');
  expect(files.get(press)).toBe('assets/spec007/props/W24/reuse/return-witness-press.glb');
  // W06 keeps its own bench.
  expect(choose('W06', register([library, second]), [own]).get(funnel)).toBe('assets/spec007/props/W06/props.glb');
});

it('fills every harbor mount and retires each study', async () => {
  const scene = await stage();
  const places = mounts(scene);
  const studies = new Set<string>();
  scene.traverse(n => { if (n.userData['replaceWith']) studies.add(n.userData['replaceWith']); });
  expect(places.size).toBe(16);
  for (const [id, mount] of places) {
    expect(studies.has(id), id).toBe(true);
    const model = root(await load(files.get(id)!), id);
    expect(model.position.toArray()).toEqual([0,0,0]);
    model.traverse(n => {
      if (!(n instanceof Mesh)) return;
      expect(n.geometry.getAttribute('color').count).toBe(n.geometry.getAttribute('position').count);
      for (const m of [n.material].flat()) expect([m.transparent, m.opacity]).toEqual([false, 1]);
    });
    mount.add(model);
    scene.updateMatrixWorld(true);
    expect(excess(model, mount), id).toBeLessThan(.0002);
  }
});

it('keeps every reading that its studies gave, and adds none', async () => {
  const scene = await stage();
  const kept = new Set<string>(), lost = new Map<string, Cue>();
  scene.traverse(n => {
    if (!n.userData['cue']) return;
    if (n.userData['replaceWith']?.startsWith('spec007:PROP-')) lost.set(n.name, cueOf(n));
    else kept.add(cueOf(n).slice(0,2).join(' '));
  });
  const given: Cue[] = [];
  for (const id of mounts(scene).keys()) root(await load(files.get(id)!), id).traverse(n => { if (n.userData['cue']) given.push(cueOf(n)); });
  const short = ([cue, value, effect]: Cue) => [cue, value, effect].join(' ');
  const before = [...lost.values()].map(short).sort();
  // The furled pennant is the one extra part. The room opens its own on the same cue.
  expect(kept.has('out true')).toBe(true);
  expect(given.map(short).sort()).toEqual([...before, 'out true retire'].sort());
});

it('shows no proof, number, reply or report at rest', async () => {
  const scene = await load(bench);
  const revealed = (name: string) => scene.getObjectByName(name)!.userData['effect'] === 'reveal';
  const hidden = [...Array.from({ length: 23 }, (_, i) => 'W24_desk_tag_' + String(i+1).padStart(2,'0')),
    'W24_desk_accord', 'W24_chest_report', 'W24_sling_numbers'];
  expect(hidden.every(revealed)).toBe(true);
  const reused = await load(files.get(press)!);
  expect(cueOf(reused.getObjectByName('W24_press_impression')!)).toEqual(['reply', 'true', 'reveal', undefined]);
});

it('stays inside each volume when its cues move', async () => {
  const scene = await stage();
  const places = mounts(scene);
  for (const model of (await load(bench)).children.slice()) {
    const mount = places.get(model.userData['assetId'])!;
    if (!mount) throw new Error(model.name);
    model.traverse(n => {
      const by = n.userData['by'];
      if (n.userData['effect'] === 'raise') n.position.y += by;
      if (n.userData['effect'] === 'turn') n.rotation.z += by;
    });
    mount.add(model);
    scene.updateMatrixWorld(true);
    expect(excess(model, mount), model.name).toBeLessThan(.02);
  }
});

it('copies the funnel and press without a change of shape', async () => {
  const points = (node: Object3D, skip = '') => {
    const rows: unknown[] = [];
    node.traverse(n => {
      if (!(n instanceof Mesh) || n.name === skip || n.parent?.name === skip) return;
      rows.push(Array.from(n.geometry.index!.array), Array.from(n.geometry.getAttribute('position').array), Array.from(n.geometry.getAttribute('color').array));
    });
    return rows;
  };
  const cases = [[funnel, 'assets/spec007/props/W06/props.glb', 'W06_discard_funnel'],
    [press, 'assets/spec007/rooms/W05/room.glb', 'W05_return_witness_press']] as const;
  for (const [id, parent, node] of cases) {
    const copy = points((await load(files.get(id)!)).getObjectByName(node)!, 'W24_press_impression');
    expect(copy.length).toBeGreaterThan(0);
    expect(copy, node).toEqual(points((await load(parent)).getObjectByName(node)!));
  }
});

type Field = { node: string; field: string; bits: number; bitOffset: number; pull: number[]; word?: number; entry?: number;
  value?: number; header?: string; headerCode?: number; maximumBits?: number };
const sheet = JSON.parse(readFileSync('assets-src/spec007/props/W24/fields.json', 'utf8')) as {
  models: Record<string, { rotates: string | null; fields: Field[] }> };
const inOrder = (rows: Field[]) => [...rows].sort((a, b) => a.bitOffset - b.bitOffset || b.bits - a.bits);
const plain = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

it('models the headers of the domain modules, one node for each field', async () => {
  const four = inOrder(sheet.models['W24_ipv4_header_drum']!.fields);
  const words: Record<string, string> = { ihlWords: 'ihl', totalLength: 'totallength', fragmentOffset: 'fragmentoffset',
    checksum: 'headerchecksum', source: 'sourceaddress', destination: 'destinationaddress', payloadBytes: 'payloadlength' };
  const name = (key: string) => words[key] ?? plain(key);
  expect(four.map(r => plain(r.field))).toEqual(ipv4FieldOrder.map(name));
  expect(four.reduce((n, r) => n + r.bits, 0)).toBe(20*8);
  expect(four.at(-1)!.maximumBits).toBe(40*8);
  const six = inOrder(sheet.models['W24_ipv6_extension_chain']!.fields.filter(r => !r.header));
  expect(six.map(r => plain(r.field))).toEqual(ipv6FieldOrder.map(name));
  expect(six.reduce((n, r) => n + r.bits, 0)).toBe(40*8);
  const labels = sheet.models['W24_mpls_spindle']!.fields;
  const event = runMplsTrial('shim', shimStart(), { type: 'predict', stack: [[401,0,1,61]] });
  const text = JSON.stringify(event);
  expect(text).toContain('"shimOctets":4');
  expect(text).toContain('"widths":[20,3,1,8]');
  for (const entry of [1,2]) expect(inOrder(labels.filter(r => r.entry === entry)).map(r => r.bits)).toEqual([20,3,1,8]);
  // Only the lower entry closes the stack.
  expect(labels.filter(r => r.field === 'S').map(r => r.value)).toEqual([0,1]);
});

it('gives the bench page each header alone, with the same named fields', async () => {
  for (const [node, { rotates, fields }] of Object.entries(sheet.models)) {
    const scene = await load('guides/wilderness/bench/' + node.slice(4).replaceAll('_','-') + '.glb');
    const names: string[] = [];
    scene.traverse(n => names.push(n.name));
    expect(names).toContain(node);
    if (rotates) expect(names).toContain(rotates);
    for (const { node: field, pull } of fields) {
      expect(names.filter(n => n === field), field).toHaveLength(1);
      expect(Math.hypot(...pull)).toBeCloseTo(1, 3);
      let triangles = 0;
      scene.getObjectByName(field)!.traverse(n => { if (n instanceof Mesh) triangles += n.geometry.index!.count/3; });
      expect(triangles, field).toBeGreaterThan(0);
    }
  }
});
