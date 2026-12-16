// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { verifiedOriginal } from '../../tools/distribution-sources.ts';
import { readFileSync } from 'node:fs';
import { Mesh, OrthographicCamera, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import register from '../../assets-src/spec002/asset-manifest.json';
import batch from '../../assets-src/spec002/props/C07-C09.json';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { createAviary } from '../../src/state/aviary';
import { leafOrder, readCanopy } from '../../src/state/canopy-reading';
import { createRootCourt } from '../../src/state/root-court';
import type { CampaignState } from '../../src/state/types';
import { setCanopyProps } from '../../src/ui/canopy-props';
import { readHeights } from '../../src/ui/heights';
import { fitIronProps, loadIronProps } from '../../src/ui/iron-props';
import stable from '../fixtures/spec002/tree-stable.json';
import events from '../fixtures/spec002/tree-events.json';

const hash = (path: string) => verifiedOriginal(path, createHash('sha256').update(readFileSync(path)).digest('hex'));
const model = (path: string) => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(path)).buffer, '');
const planned = register.assets.filter(item => item.batch === 'T117');
async function open(code: keyof typeof batch.rooms) {
  const { path, sha256 } = batch.rooms[code];
  expect(hash(path)).toBe(sha256);
  const { scene: room } = await model(path);
  room.updateMatrixWorld(true);
  const props = await loadIronProps(code, (id, file, use) => {
    expect(use).toBe('prop-placement');
    expect(planned.find(item => item.assetId === id)?.export).toBe(file);
    return model(file);
  });
  const fittings = fitIronProps(room, code, props);
  function active(tag: string) {
    const prefix = tag + '_if_';
    return fittings.get(tag).children.filter(part => part.visible && part.name.startsWith(prefix))
      .map(part => part.name.slice(prefix.length)).sort();
  }
  return { room, props, fittings, active };
}
const run = () => {
  const value = structuredClone((example as unknown as CampaignState).episodes.spec002.activeRun);
  return { ...value, journal:{ ...value.journal, evidence:[] }, completedObjectiveIds:['spec002:O01','spec002:O02'] };
};

describe('Native portable instruments in the registered game shots', () => {
  it('matches the frozen 12/12/15 allocation and seats 39 different bodies on the survey', async () => {
    expect(hash('assets-src/spec002/asset-manifest.json')).toBe(batch.registerSha256);
    expect(batch.assets).toHaveLength(39);
    expect(batch.assets.map(a=>a.assetId)).toEqual(planned.map(a=>a.assetId));
    const distinctBodies = new Set<string>();
    for (const code of ['C07','C08','C09'] as const) {
      const { room, props, fittings } = await open(code);
      expect(props).toHaveLength(code === 'C09' ? 15 : 12);
      const camera = room.getObjectByName(code + '_camera');
      if (!(camera instanceof OrthographicCamera)) throw Error('Missing registered camera');
      for (const { assetId, tag } of props) {
        const source = batch.assets.find(a => a.assetId === assetId)!;
        expect(planned.find(a => a.assetId === assetId)).toMatchObject({ title:source.title, source:source.source,
          export:source.export, roomId:'spec002:' + code, semanticIdentity:'spec002:' + tag });
        expect(hash(source.source)).toBe(source.sourceSha256);
        expect(hash(source.export)).toBe(source.exportSha256);
        expect(source.bevels).toBeGreaterThan(0);
        expect(source.materials).toBeGreaterThan(2);
        const pivot = fittings.get(tag);
        expect(pivot.userData['anchor']).toBe(source.anchor);
        const point = pivot.position.clone().project(camera);
        expect((1+point.x)*600).toBeCloseTo(source.plateXY[0]!,2);
        expect((1-point.y)*270).toBeCloseTo(source.plateXY[1]!,2);
        let count = 0;
        for (const part of pivot.children) {
          if (!(part instanceof Mesh)) throw Error('Expected a mechanical group');
          const mesh = part.geometry;
          const n = mesh.index.count / 3;
          expect(n).toBe(Reflect.get(source.groups,part.name.slice(tag.length+1)));
          count += n;
          const positions = mesh.getAttribute('position');
          expect(mesh.getAttribute('color').count).toBe(positions.count);
          if (part.name === tag + '_body') distinctBodies.add(createHash('sha256')
            .update(Buffer.from(positions.array.buffer,positions.array.byteOffset,positions.array.byteLength)).digest('hex'));
        }
        expect(count).toBe(source.triangles);
      }
    }
    expect(distinctBodies.size).toBe(39);
  });

  it('cannot substitute an unnamed body, a foreign socket or an unbound shutter', async () => {
    const { room, props, fittings } = await open('C07');
    expect(()=>fittings.show({})).toThrow('Unbound');
    const pivot = fittings.get('PR081');
    pivot.userData['anchor'] = 'C07_PR082';
    expect(()=>fitIronProps(room,'C07',props)).toThrow('Unregistered');
    pivot.userData['anchor'] = 'C07_PR081';
    pivot.getObjectByName('PR081_body')!.name = 'unmarked';
    expect(()=>fitIronProps(room,'C07',props)).toThrow('Unregistered');
  });

  it('keeps election wax separate from crew orders', async () => {
    const { fittings, active } = await open('C07');
    const court = createRootCourt(run(),[],()=>true);
    const show = (spanWorks: boolean) => fittings.show({ ...readHeights(court).switches, spanWorks });
    show(false);
    expect(active('PR082')).toEqual(['open']);
    expect(active('PR089')).toEqual([]);
    court.judge('Alder','priority');
    show(true);
    expect(active('PR082')).toEqual(['alder']);
    expect(active('PR089')).toEqual(['spanWorks']);
    court.choose('survivors');
    show(true);
    expect(active('PR082')).toEqual(['open']);
    court.judge('Birch','mac');
    show(false);
    expect(active('PR082')).toEqual(['birch']);
    expect(active('PR089')).toEqual([]);
  });

  it('covers unread instruments and only hangs a receipt for local W1 delivery', async () => {
    const { fittings, active } = await open('C08');
    const birds = createAviary(run(),[],()=>true);
    function read() {
      fittings.show(readHeights(birds).switches);
      return ['PR095','PR097','PR098','PR103'].flatMap(active);
    }
    for (const [scenario, ...result] of [
      ['no-association','absent','excellent','twenty'],
      ['wrong-district','west','excellent','ten'],
      ['awaiting-authorization','pending','excellent','twenty'],
      ['trunk-omits-district','west','excellent','twenty'],
      ['west-delivery','west','excellent','twenty','receipt'],
      ['east-delivery','east','excellent','twenty','receipt'],
    ]) {
      birds.choose(scenario!);
      expect(read()).toEqual(['closed','unknown','covered']);
      birds.read('register');
      birds.read('beacons');
      birds.read('policy');
      expect(read()).toEqual(result.slice(0,3));
      birds.queue();
      expect(read()).toEqual(result);
    }
  });

  it('keeps the C2 lantern, state, Cedar cost, prediction and C3 receipt independent', async () => {
    const { fittings, room, active } = await open('C09');
    const port = (name: string) => room.getObjectByName('C09_' + name)!;
    const pin = fittings.get('PR109');
    const stamp = fittings.get('PR118');
    for (const [source, exercise] of [[events.linkLoss,'span'],[events.rootLoss,'root']] as const) {
      for (const step of [0,1,2,3,4]) {
        const view = readCanopy(exercise,step);
        setCanopyProps(fittings,port,view,null);
        const actual = stable.settledTree.ends.C2;
        const expected = step === 0 ? [actual.role,actual.state] : step === 1
          ? ['prior',source.paused.ends.C2[1]] : source.settled.ends.C2;
        expect(active('PR106')).toEqual([...expected].sort());
        expect(active('PR107')).toEqual(['live']);
        expect(active('PR114')).toEqual([step === 1 ? 'pending' : step > 1 && source.settled.rootCosts.C === 8 ? 'eight' : 'four']);
        expect(pin.visible).toBe(false);
        expect(stamp.visible).toBe(step === 4);
      }
    }
    for (const [exercise,expected,cost] of [['crossed',events.crossedPorts.settled,'four'],
      ['vlan',events.secondVlan.settledVlan20,'zero']] as const) {
      const view = readCanopy(exercise,1);
      setCanopyProps(fittings,port,view,'C2');
      expect(active('PR106')).toEqual([...expected.ends.C2].sort());
      expect(active('PR114')).toEqual([cost]);
      expect(stamp.visible).toBe(false);
    }
    for (const id of leafOrder) {
      setCanopyProps(fittings,port,readCanopy('span',0),id);
      expect(pin.visible).toBe(true);
      const offset = new Vector3().fromArray(pin.userData['offset']);
      expect(pin.position.distanceTo(port('leaf_' + id).position.clone().add(offset))).toBeLessThan(1e-6);
    }
  });
});
