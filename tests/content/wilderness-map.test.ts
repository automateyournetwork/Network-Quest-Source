// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import authored from '../../content/spec007/map.json';
import { checkWildernessMap } from '../../tools/check-wilderness-map.ts';
import { wildernessMap } from '../../src/state/wilderness/gates.ts';
import type { WildernessSnapshot } from '../../src/state/wilderness/campaign-types.ts';
import { createWildernessAccess } from '../../src/state/wilderness/access.ts';
import { worldLocation } from '../../src/state/wilderness/run.ts';
import type { TravelRequest } from '../../src/state/wilderness/transition.ts';
import { wildernessAtlasView } from '../../src/ui/wilderness/atlas.ts';

// Use the signed-off map table and road list, independent of both JSON inputs.
const feature = 'specs/007-network-endless-wilderness/';
const spec = readFileSync(feature + 'spec.md', 'utf8');
const rooms = Array.from(spec.matchAll(/^\| (W\d\d) \| ([IV]+) · \*\*(.+?)\*\*/gm),
  ([, id, region, name]) => ({ id: 'spec007:' + id, region, name }));
const roads = spec.match(/^\*\*Internal walk edges, bidirectional \(29\):\*\* (.+)\.$/m)![1]!
  .split(', ').flatMap(pair => {
    const [from, to] = pair.split('–').map(id => 'spec007:' + id);
    return [from + '/' + to, to + '/' + from];
  });
const exits = (id: string) => roads.filter(path => path.startsWith(id + '/')).map(path => path.split('/')[1]!).sort();
const maximum = (): WildernessSnapshot => JSON.parse(readFileSync(feature + 'contracts/examples/campaign-maximum.json', 'utf8'));

describe('T101 · installed destinations', () => {
  it('matches every room and both directions in the approved map and the discovered Atlas', () => {
    checkWildernessMap();
    expect(rooms).toHaveLength(24);
    expect(new Set(roads).size).toBe(58);
    const atlas = wildernessAtlasView(maximum())!;
    expect(atlas.rooms.map(site => site.roomId)).toEqual(rooms.map(site => site.id));
    for (const { id, region, name } of rooms) {
      const place = wildernessMap.room(id)!;
      expect(place.region).toBe(region);
      expect(place.name.replaceAll('’', "'")).toBe(name);
      expect(place.safePositionId).toBe(id + '.entry');
      expect([...place.neighbors].sort()).toEqual(exits(id));
      const shown = atlas.rooms.find(site => site.roomId === id)!;
      expect(shown.exits.map(exit => exit.roomId).sort()).toEqual(exits(id));
      expect(shown.exits.every(exit => exit.gate.open)).toBe(true);
    }
    expect(authored.gates).toEqual([
      { from: ['spec007:W04'], to: 'spec007:W05', requires: ['spec007:O04'] },
      { from: ['spec007:W08'], to: 'spec007:W09', requires: ['spec007:O08'] },
      { from: ['spec007:W17'], to: 'spec007:W19', requires: ['spec007:O17'] },
      { from: ['spec007:W23', 'spec007:W18'], to: 'spec007:W24', requires: ['spec007:O18', 'spec007:O23'] },
    ]);
    expect(wildernessMap.door).toEqual({ from: 'spec002:C12', to: 'spec007:W01' });
  });

  it('walks all 58 directions and refuses every non-road, including earlier ticket stops and the future harbor', () => {
    let snapshot = maximum();
    const current = () => ({ snapshot, activity: worldLocation(snapshot)!.safeState });
    const { travel } = createWildernessAccess(current, () => ({ episode2: true, episode3: true }));
    function arrive(request: TravelRequest, roomId: string) {
      const trip = travel.begin(request);
      if (!trip.ok) throw Error(trip.message);
      const loaded = { roomId, safePositionId: roomId + '.entry', activity: trip.destination.activity };
      const result = trip.finish(loaded);
      if (!result.ok) throw Error(result.message);
      snapshot = result.snapshot;
      expect(worldLocation(snapshot)).toMatchObject({ roomId, safePositionId: loaded.safePositionId });
    }
    const outside = ['spec001:R06', 'spec002:C06', 'spec002:C12', 'spec007:W25', 'constructor'];
    for (const { id } of rooms) {
      arrive({ kind: 'atlas', roomId: id }, id);
      for (const roomId of [...rooms.map(room => room.id), ...outside]) {
        if (exits(id).includes(roomId)) {
          arrive({ kind: 'walk', roomId }, roomId);
          arrive({ kind: 'walk', roomId: id }, id);
        } else {
          expect(travel.begin({ kind: 'walk', roomId })).toMatchObject({ ok: false, reason: 'no-road' });
        }
      }
    }
    for (const roomId of outside) {
      expect(wildernessMap.room(roomId)).toBeUndefined();
      expect(travel.begin({ kind: 'atlas', roomId })).toMatchObject({ ok: false, reason: 'no-road' });
    }
    const { from, to } = wildernessMap.door;
    arrive({ kind: 'atlas', roomId: to }, to);
    const before = snapshot;
    arrive({ kind: 'return' }, from);
    arrive({ kind: 'postern' }, to);
    expect(snapshot).toEqual(before);
  });

  const corruptions: Record<string, (map: typeof authored) => void> = {
    'missing room': map => map.rooms.pop(),
    'duplicate room': map => map.rooms[0] = map.rooms[1]!,
    'misnamed station': map => map.rooms[0]!.name = 'Elsewhere',
    'wrong region': map => map.rooms[0]!.region = 'V',
    'wrong entry': map => map.rooms[0]!.safePositionId = 'spec007:W02.entry',
    'duplicate marker': map => Object.assign(map.rooms[0]!, { x: map.rooms[1]!.x, y: map.rooms[1]!.y }),
    'overlapping markers': map => map.rooms[0]!.y = map.rooms[1]!.y + 2,
    'marker outside the page': map => map.rooms[0]!.x = 811,
    'clipped marker': map => map.rooms[0]!.y = 449,
    'absent edge': map => map.edges.pop(),
    'wrong edge at equal count': map => map.edges[0]!.to = 'spec007:W04',
    'reversed duplicate': map => map.edges[0] = { from: 'spec007:W03', to: 'spec007:W01' },
    'self loop': map => map.edges[0]!.to = 'spec007:W01',
    'ticket as corridor': map => map.edges[0]!.to = 'spec002:C06',
    'one-way map': map => map.bidirectional = false,
    'wrong city exit': map => map.door.from = 'spec002:C11',
    'wrong wilderness door': map => map.door.to = 'spec007:W02',
    'missing gate': map => map.gates.pop(),
    'extra gate': map => map.gates[0] = { from: ['spec007:W12'], to: 'spec007:W13', requires: ['spec007:O12'] },
    'missing approach': map => map.gates[3]!.from.pop(),
    'false approach': map => map.gates[3]!.from[1] = 'spec007:W17',
    'missing O18': map => map.gates[3]!.requires.shift(),
    'missing O23': map => map.gates[3]!.requires.pop(),
    'wrong lesson': map => map.gates[2]!.requires[0] = 'spec007:O16',
    'uncatalogued override': map => Object.assign(map.edges[0]!, { requires: 'spec007:O01' }),
  };
  it.each(Object.keys(corruptions))('rejects authored content with %s', key => {
    const modified = structuredClone(authored);
    corruptions[key]!(modified);
    expect(() => checkWildernessMap(modified)).toThrow(/map|room|gate|road|entry|door/i);
  });
});
