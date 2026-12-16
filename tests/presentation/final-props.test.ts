// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { verifiedOriginal } from '../../tools/distribution-sources.ts';
import { readFileSync } from 'node:fs';
import { Mesh, OrthographicCamera } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import register from '../../assets-src/spec002/asset-manifest.json';
import batch from '../../assets-src/spec002/props/C10-C12.json';
import postern from '../../content/spec002/rooms/C12.json';
import { readFinalStation } from '../../src/ui/final-stations';
import { active as run, boundHall, move, reader, restored, walk } from '../state/hall-walk';
import reference from '../fixtures/spec002/lacp-wlan.json';
import { fitIronProps, loadIronProps } from '../../src/ui/iron-props';

const hash = (path: string) => verifiedOriginal(path, createHash('sha256').update(readFileSync(path)).digest('hex'));
const model = (path: string) => new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(path)).buffer, '');
const planned = register.assets.filter(item => item.batch === 'T118');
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
  function read({ switches, props: values }: ReturnType<typeof readFinalStation>) {
    fittings.show({ ...switches, ...values });
    return Object.fromEntries(props.map(({tag})=>[tag,active(tag)]));
  }
  return { room, props, fittings, read };
}
describe('Ferry, Hall and Postern fittings', () => {
  it('matches the frozen 12/11/8 allocation and seats 31 different bodies on the survey', async () => {
    expect(hash('assets-src/spec002/asset-manifest.json')).toBe(batch.registerSha256);
    expect(batch.assets).toHaveLength(31);
    expect(batch.assets.map(a=>a.assetId)).toEqual(planned.map(a=>a.assetId));
    const distinctBodies = new Set<string>();
    for (const code of ['C10','C11','C12'] as const) {
      const { room, props, fittings } = await open(code);
      expect(props).toHaveLength({ C10: 12, C11: 11, C12: 8 }[code]);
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
    expect(distinctBodies.size).toBe(31);
  });

  it.each(['C10','C11','C12'] as const)('rejects a valid mesh on a foreign seat · %s', async code => {
    const { room, props, fittings } = await open(code);
    const pivot = fittings.get(props[0]!.tag);
    pivot.userData['anchor'] = code + '_' + props[1]!.tag;
    expect(() => fitIronProps(room,code,props)).toThrow('Unregistered');
    expect(() => fittings.show({})).toThrow('Unbound');
  });

  const { cases, bundleTables, probeTraces } = reference.lacp;
  it.each(cases)('separates carrier, admission, member choice, landing and receipt · $id', async row => {
    const { read } = await open('C10');
    const visit = walk('span-works',true);
    move(visit,'C10');
    const desk = visit.instruments.ferry;
    const show = () => read(readFinalStation(desk,run(visit)));
    expect(desk.choose(row.id)).toBe(true);
    desk.hint(3);
    const closed = show();
    expect(closed).toMatchObject({
      PR120:[], PR121:['unread'], PR122:[], PR123:[], PR124:['covered'], PR125:['covered'],
      PR126:['covered'], PR127:['pending'], PR128:[], PR130:['pending'],
    });
    expect(desk.inspect(1)).toBe(true);
    expect(show()).toMatchObject({
      PR120:[row.members[0] === 'lost' ? 'm1_down' : 'm1_up'],
      PR121:['unread'], PR123:[row.expected.memberReasons[0] === 'eligible' ? 'coupled' : 'released'],
      PR124:[row.modes[1] === 'active' ? 'quayActive' : 'quayPassive'],
      PR125:[row.modes[0] === 'active' ? 'dockActive' : 'dockPassive'],
      PR126:[row.members[1] === 'lost' ? 'm2_down' : 'm2_up'], PR127:['pending'], PR128:[], PR130:['pending'],
    });
    expect(desk.inspect(2)).toBe(true);
    const data: string[] = bundleTables[row.expected.bundle as keyof typeof bundleTables].dataMembers;
    expect(show()).toMatchObject({
      PR121:[row.configuredMinimum === 2 ? 'minTwo' : 'minOne'], PR127:['pending'],
      PR128:['m1','m2'].map(m=>m + (data.includes(m) ? '_carries' : '_idle')), PR130:['pending'],
    });
    expect(desk.inspect(3)).toBe(true);
    const marks = probeTraces[row.expected.trace as keyof typeof probeTraces];
    const route = marks[0]?.[0];
    const view = readFinalStation(desk,run(visit));
    expect(read(view)).toMatchObject({
      PR122:[], PR127:[route === 'm1' ? 'viaOne' : route === 'm2' ? 'viaTwo' : 'noCopy'],
      PR130:[marks.every(m=>m[1]) ? 'atQuay' : 'noLanding'],
    });
    expect(view.switches['delivered']).toBe(marks.every(m=>m[2]));
    expect(desk.records()).toEqual([]);
    expect(desk.choose(row.id)).toBe(true);
    expect(show()).toEqual(closed);
  });

  it('exposes the slip only on an optical measurement, independently of copper', async () => {
    const { read } = await open('C10');
    const visit = walk('span-works',true);
    move(visit,'C10');
    const desk = visit.instruments.ferry, ticket = desk.optical;
    const show = () => read(readFinalStation(desk,run(visit)));
    expect(ticket.issue('local-station','weak-member') && ticket.inspect()).toBe(true);
    expect(show()).toMatchObject({ PR122:[], PR121:['unread'] });
    expect(ticket.measure()).toBe(true);
    expect(show()).toMatchObject({ PR122:['opticalSlip'], PR121:['unread'], PR127:['pending'] });
    expect(ticket.close()).toBe(true);
    expect(show()).toMatchObject({ PR122:[] });
  });

  it('keeps the seat and claim windows empty before the hearing', async () => {
    const visit = walk('span-works',true);
    const hall = await open('C11'), desk = await open('C12');
    expect(hall.read(readFinalStation(reader(visit),run(visit)))).toMatchObject({
      PR132:['vacant'], PR133:['idle'], PR134:['released'], PR135:['covered'],
      PR136:[], PR139:[], PR140:[], PR141:[], PR142:['released'],
    });
    move(visit,'C12');
    expect(desk.read(readFinalStation(visit.postern(),run(visit)))).toMatchObject({
      PR143:[], PR144:[], PR146:[], PR149:['waiting'],
    });
  });

  for (const crew of ['span-works','courier-escort'] as const) {
    for (const repair of [null,'spare-jack','port-reassignment'] as const) {
      it('retains only the current signature and local desk receipt · '+crew+' · '+(repair ?? 'shutdown'), async () => {
        const visit = boundHall(crew), span = crew === 'span-works';
        const hall = await open('C11'), desk = await open('C12');
        const incident = reader(visit).incident;
        const show = () => hall.read(readFinalStation(reader(visit),run(visit)));
        const seal = !repair ? 'isolated' : span ? 'crown' : 'branch';
        const stamps = !repair ? [] : span ? ['confirmed','rehearsed'] : ['confirmed'];
        expect(show()).toMatchObject({
          PR132:['hearing'], PR133:[span ? 'works' : 'escort'], PR135:['original'], PR136:[],
          PR139:[], PR140:[], PR141:['pending'],
        });
        if (repair) {
          expect(incident.send()).toBe(true);
          expect(show()).toMatchObject({ PR140:['silent'], PR141:['c5One'] });
          expect(incident.change(repair)).toBe(true);
          expect(show()).toMatchObject({
            PR135:[repair==='spare-jack' ? 'spare' : 'reassigned'], PR140:[], PR141:['pending'],
          });
          if (span) expect(incident.span.install()).toBe(true);
          expect(incident.send()).toBe(true);
          expect(show()).toMatchObject({ PR140:['confirmed'], PR141:['c5Zero'] });
          if (span) {
            expect(incident.span.rehearse() && incident.span.converge()).toBe(true);
            expect(show()).toMatchObject({ PR140:['confirmed'] });
            expect(incident.span.send()).toBe(true);
            expect(show()).toMatchObject({ PR140:stamps });
          }
        }
        const review = visit.reviewSignature(!repair ? 'IC-E3' : span ? 'IC-E1' : 'IC-E2',repair)!;
        expect(review.beginWarning()).toBe(true);
        expect(show()).toMatchObject({ PR134:['released'], PR136:[], PR139:[], PR142:['released'] });
        expect(review.confirm() && visit.continueVerdict()).toBe(true);
        expect(show()).toMatchObject({
          PR132:['vacant'], PR133:[seal], PR134:['latched'], PR136:repair ? [] : ['isolated'],
          PR139:[seal], PR140:stamps, PR141:repair ? ['c5Zero'] : [], PR142:['latched'],
        });
        move(visit,'C12');
        const letters = (v = visit) => desk.read(readFinalStation(v.postern(),run(v)));
        const first = visit.capture();
        expect(letters()).toMatchObject({
          PR143:[], PR144:[], PR146:[repair ? 'addressed' : 'sealed'], PR147:[], PR149:[repair ? seal : 'sealed'],
        });
        expect(visit.capture()).toEqual(first);
        if (repair) {
          expect(postern.letter.destinationIp).toBe('198.51.100.7');
          expect(visit.postern().send()).toBe(true);
          expect(letters()).toMatchObject({ PR143:['unfiled'], PR144:['received'], PR146:['addressed'] });
          expect(visit.postern().file()).toBe(true);
          expect(letters()).toMatchObject({ PR143:['filed'], PR144:['received'], PR146:['addressed'] });
        } else {
          expect(visit.postern().send() || visit.postern().file()).toBe(false);
          expect(letters()).toMatchObject({ PR143:[], PR144:[], PR146:['sealed'] });
        }
        expect(letters(restored(visit.capture()))).toEqual(letters());
      });
    }
  }
});
