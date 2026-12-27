// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { Box3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { loadIntroductionContent } from '../../src/app/content';
import { resolveRoomMedia, type Triple } from '../../src/presentation/room-media';
import { createRoomWalk } from '../../src/presentation/room-walk';
import { resolveLayeredRoomMedia } from '../../src/presentation/layered-room';
import { arrivalWalkHint } from '../../src/ui/scene-objects';
import cavern from '../../content/spec001/presentation/R04.json';

const { registry } = loadIntroductionContent();
const media = (id: string) => id === 'R01' ? resolveRoomMedia(registry)
  : resolveLayeredRoomMedia(registry, JSON.parse(readFileSync(`content/spec001/presentation/${id}.json`, 'utf8')));
function marksFor(id: string) {
  if (id === 'R04') return cavern.walkStops;
  const stage = media(id).composition;
  return stage.anchors.filter(a => stage.walkStops!.includes(a.objectId));
}
it.each(Array.from({ length: 12 }, (_, index) => 'R' + String(index + 1).padStart(2, '0')))(
  '%s has distinct outward and return stops with animated and instant travel', id => {
    const room = registry.record('spec001:' + id);
    if (room?.kind !== 'room') throw new Error(id);
    const stops = new Map(marksFor(id).map(a => [a.objectId, a.position as Triple]));
    const entry = room.safePositions[0]!.id, floor = room.walkRegions[0]!.id;
    expect([...stops.keys()].sort()).toEqual([entry, floor].sort());
    const start = stops.get(entry)!, [x, , z] = stops.get(floor)!;
    const walk = createRoomWalk(start, stops);
    walk.begin(floor, false);
    walk.advance(.4);
    expect(walk.moving).toBe(true);
    if (id === 'R05') expect(walk.position.x).toBeGreaterThan(5);
    else expect(walk.heading).toBeCloseTo(Math.atan2(x - start[0], z - start[2]));
    expect(walk.position.toArray()).not.toEqual(start);
    expect(walk.position.toArray()).not.toEqual([x, 0, z]);
    walk.advance(.4);
    expect(walk.heading).toBe(0);
    expect(walk.position.toArray()).toEqual([x, 0, z]);
    walk.begin(entry, true);
    expect(walk.moving).toBe(false);
    expect(walk.heading).toBe(0);
    expect(walk.position.toArray()).toEqual(start);
  });

it.each(['R05', 'R06'])('%s keeps the apprentice clear of the real inspection stand and residents', async id => {
  const { composition, bindings } = media(id);
  const stops = new Map(marksFor(id).map(a => [a.objectId, a.position as Triple]));
  const entry = composition.safePositionId, floor = 'spec001:WALK-' + id;
  const walk = createRoomWalk(stops.get(entry)!, stops);
  const boxes = await Promise.all(composition.models.filter(model => model.semanticId !== composition.roomId &&
    model.semanticId !== 'spec001:CH01').map(async model => {
    const bytes = readFileSync(bindings.get(model.assetId)!.exportPath);
    const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
    scene.position.set(...model.position);
    if (model.rotation) scene.rotation.set(...model.rotation);
    scene.scale.setScalar(model.scale ?? 1);
    return { id: model.semanticId, box: new Box3().setFromObject(scene, true) };
  }));
  // A 0.63-unit contact footprint plus margin. Check both directions,
  // including immediate reversal before reaching the inspection stand.
  for (const [target, samples] of [[floor, 76], [entry, 100], [floor, 100], [entry, 100]] as const) {
    walk.begin(target, false);
    for (let step = 0; step < samples; step++) {
      walk.advance(.008);
      const { x, z } = walk.position;
      for (const { id, box: { min, max } } of boxes) {
        const dx = Math.max(min.x - x, 0, x - max.x), dz = Math.max(min.z - z, 0, z - max.z);
        expect(Math.hypot(dx, dz), id).toBeGreaterThan(.35);
      }
    }
  }
});

it('ignores repeated presses and turns from the current pose when redirected mid-stride', () => {
  const entry: Triple = [5, 0, 3], floor: Triple = [4.4, 0, 4.8];
  const walk = createRoomWalk(entry, new Map([['entry', entry], ['floor', floor]]), .15);
  expect(walk.begin('entry', false)).toBe(false);
  expect(walk.begin('floor', false)).toBe(true);
  walk.advance(.1);
  const pose = walk.heading, foot = walk.position.clone();
  expect(pose).not.toBe(.15);
  expect(walk.begin('floor', false)).toBe(false);
  expect(walk.progress).toBeCloseTo(.125);
  expect(walk.begin('entry', false)).toBe(true);
  expect(walk.heading).toBeCloseTo(pose);
  expect(walk.position).toEqual(foot);
  walk.advance(.4);
  expect(walk.heading).toBeCloseTo(Math.atan2(.6, -1.8));
  walk.advance(.4);
  expect(walk.position.toArray()).toEqual(entry);
  expect(walk.heading).toBe(.15);
});

it('directs the committed repair to the balcony and validation while the floor is locked', () => {
  const rift = registry.record('spec001:R11'), balcony = registry.record('spec001:R12');
  if (rift?.kind !== 'room' || balcony?.kind !== 'room') throw new Error('Rift rooms required');
  expect(arrivalWalkHint(rift, true)).toContain('Walk to the validation balcony');
  expect(arrivalWalkHint(balcony, true)).toContain('Validate repair');
  expect(arrivalWalkHint(balcony)).toContain('Safe inspection platform');
});
