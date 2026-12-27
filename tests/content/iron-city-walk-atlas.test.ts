// Copyright 2026 John Capobianco and Network Quest contributors. SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import survey from '../../assets-src/spec002/guides/room-plates.json';
import { plates } from '../../src/manual/iron-city/plate-index.json';
import { initialCityRun } from '../../src/state/navigation';
import { posternDirections } from '../../src/ui/city-map-page';
import { posternNotice, walkSurvey } from '../../src/ui/city-walk-map';
import { active, boundHall, move, reader, walk } from '../state/hall-walk';

it('publishes every street in the walking contract and no cables, one-way exits or future roads', () => {
  const map = walkSurvey();
  expect(map.stops.map(room => room.id)).toEqual(plates.map(plate => plate.id));
  expect(map.streets.map(e => e.from.slice(-2) + '-' + e.to.slice(-2))).toEqual([
    '01-02', '02-03', '03-04', '03-05', '04-06', '05-06', '06-07', '06-08',
    '07-09', '08-09', '09-10', '09-11', '10-11', '11-12',
  ]);
  expect(map.streets.filter(e => e.needs).map(e => [e.from, e.needs])).toEqual([
    ['spec002:C02', 'spec002:O01'], ['spec002:C03', 'spec002:O02'], ['spec002:C03', 'spec002:O02'],
  ]);
  expect(map).toMatchObject({ threshold:true, postern:true, crossing:'conditional', here:undefined });
  expect(posternNotice(map)).toMatch(/W01 needs a signed service ruling and a filed handover.*IC-E3 seals it in both directions/);
  expect(map.jobs.map(job => [job.name, job.roomId, job.status])).toEqual([
    ['Span Works', 'spec002:C07', 'Charter'], ['Courier Escort', 'spec002:C04', 'Charter'],
  ]);
});

it('keys the lens to the 50 landmarks, cast, enamel, modeled doors and all other visible fittings', () => {
  expect(plates.flatMap(plate => plate.stops.Landmarks)).toHaveLength(50);
  expect(plates.flatMap(plate => plate.stops.Cast)).toHaveLength(49);
  expect(plates.flatMap(plate => plate.stops.Exits)).toHaveLength(6);
  expect(plates.flatMap(plate => plate.stops.Fittings)).toHaveLength(98);
  for (const room of survey.rooms) {
    const plate = plates.find(p => p.id === room.roomId)!;
    expect(plate.alt).toBe(room.alt);
    const { Landmarks, Cast, Signs, Exits, Fittings } = plate.stops;
    expect(Landmarks.map(m => [m.name, m.x, m.y])).toEqual(room.landmarks.map(m => [m.label, ...m.point]));
    expect(Cast.map(m => [m.name, m.x, m.y])).toEqual(room.cast.map(m => [m.title, ...m.point]));
    for (const item of room.props) {
      if (!item.enabled) {
        expect(Fittings.map(m => m.name)).not.toContain(item.title);
      } else if (!room.landmarks.some(m => m.assetId === item.assetId)) {
        expect(Fittings.find(m => m.name === item.title)).toMatchObject({x:item.point![0], y:item.point![1]});
      }
    }
    for (const label of room.labels) {
      const [left, top, width, height] = label.rect;
      expect(Signs).toContainEqual({name:label.text.replaceAll('\n',' '), x:left!+width!/2, y:top!+height!/2});
    }
    for (const exit of room.doors) if (exit.anchor) {
      const [x,y] = Reflect.get(room.camera.anchors, exit.anchor) as number[];
      expect(Exits).toContainEqual({name:exit.name, x, y});
    }
  }
});

it('a dormant C01 anchor reveals no room, and an early walk to the Hall never fills in skipped streets', () => {
  expect(walkSurvey(initialCityRun('12213456-4444-4444-8000-000000001132'))).toEqual({
    stops:[], streets:[], jobs:[], here:undefined, threshold:false, postern:false, crossing:'future',
  });
  const visit = walk('span-works', true);
  const map = walkSurvey(active(visit));
  expect(map.stops.map(r => r.id.slice(-3))).toEqual(['C01','C02','C03','C05','C06','C07','C09','C11']);
  expect(map.streets).toHaveLength(7);
  expect(map.streets.every(street => street.needs === null)).toBe(true);
  expect(map).toMatchObject({here:'spec002:C11', threshold:true, postern:false, jobs:[]});
  move(visit, 'C12');
  expect(walkSurvey(active(visit))).toMatchObject({postern:true, crossing:'future', jobs:[]});
  expect(posternNotice(walkSurvey(active(visit)))).toContain('No passage beyond the Postern');
  expect(posternNotice(walkSurvey(active(visit), true))).toContain('needs a signed service ruling');
  expect(posternDirections(active(visit))).toContain('Visit C11');
});

it('marks the W01 crossing sealed only for a discovered Postern with this run’s signed shutdown', () => {
  const visit = boundHall('courier-escort');
  const review = visit.reviewSignature('IC-E3', null)!;
  expect(review.beginWarning() && review.confirm() && visit.continueVerdict()).toBe(true);
  expect(walkSurvey(active(visit), true)).toMatchObject({ postern:false, crossing:'conditional' });
  move(visit, 'C12');
  const before = structuredClone(visit.capture());
  const map = walkSurvey(active(visit), true);
  expect(map).toMatchObject({ postern:true, crossing:'sealed' });
  expect(posternNotice(map)).toMatch(/IC-E3 seals the road to W01 in both directions.*Replay Iron City/);
  expect(posternDirections(active(visit))).toContain('W01 · Sealed');
  expect(visit.capture()).toEqual(before);
});

it('gives the next step for W01 only after the corresponding signed service, local receipt and filing', () => {
  const visit = boundHall('courier-escort');
  const { incident } = reader(visit);
  expect(incident.change('port-reassignment') && incident.send()).toBe(true);
  const review = visit.reviewSignature('IC-E2', 'port-reassignment')!;
  expect(review.beginWarning() && review.confirm() && visit.continueVerdict()).toBe(true);
  move(visit, 'C12');
  const desk = visit.postern();
  expect(posternDirections(active(visit))).toContain('Send to the gateway');
  expect(desk.send()).toBe(true);
  expect(posternDirections(active(visit))).toContain('File the handover');
  expect(desk.file()).toBe(true);
  expect(posternDirections(active(visit))).toContain('Check Wilderness routes');
});

for (const charter of ['span-works','courier-escort'] as const) {
  it('reads the active ' + charter + ' dispatch without changing a visit, then retires both labels on replay', () => {
    const visit = walk(charter, 'canopy');
    expect(walkSurvey(active(visit)).jobs).toEqual([]);
    const signature = visit.reviewSignature(charter, null)!;
    expect(signature.beginWarning()).toBe(true);
    expect(walkSurvey(active(visit)).jobs).toEqual([]);
    expect(signature.confirm()).toBe(true);
    const before = structuredClone(visit.capture());
    const map = walkSurvey(active(visit));
    expect(map.jobs.find(job => job.key === charter)?.status).toBe('Chosen job');
    expect(map.jobs.find(job => job.key !== charter)?.status).toBe('Closed job');
    expect(map.stops.map(room => room.id)).toEqual(expect.arrayContaining(['spec002:C04','spec002:C07']));
    expect(visit.capture()).toEqual(before);
    const replay = visit.reviewReplay()!;
    expect(replay.beginWarning()).toBe(true);
    expect(replay.confirm()).toBe(true);
    const next = walkSurvey(active(visit));
    expect(next.stops.map(room => room.id)).toEqual(['spec002:C01']);
    expect(next).toMatchObject({here:'spec002:C01', jobs:[], streets:[], threshold:true, postern:false});
    expect(visit.archivedRuns[0]!.choices['IC-B1']!.option).toBe(charter);
    expect(visit.archivedRuns[0]!.journal.mapRoomIds).toEqual(before.episodes.spec002.activeRun.journal.mapRoomIds);
  });
}
