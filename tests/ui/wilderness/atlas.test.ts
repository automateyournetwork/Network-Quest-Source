// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { createWildernessTransitions } from '../../../src/state/wilderness/transition.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';

const sample = (name: string): WildernessSnapshot => JSON.parse(
  readFileSync('specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8'));
const run = (image: WildernessSnapshot) => image.episodes.spec007.activeRun!;
const room = (n: number) => 'spec007:W' + String(n).padStart(2, '0');
const all = Array.from({ length: 24 }, (_, i) => room(i + 1));

describe('T066 · Great Atlas', () => {
  it('shows only the active signature and retires the label on return or replay', () => {
    expect(wildernessAtlasView(sample('maximum'))!.accord).toBe('Link-State');
    for (const file of ['minimum', 'returned', 'replayed']) expect(wildernessAtlasView(sample(file))!.accord).toBeNull();
  });

  it.each(['minimum', 'replayed'])('shows a blank page for %s with only local exits', name => {
    const image = sample(name);
    const before = JSON.stringify(image);
    const view = wildernessAtlasView(image)!;
    expect(view.roomId).toBe(room(1));
    expect(view.rooms.map(r => r.roomId)).toEqual([room(1)]);
    expect(view.rooms[0]!.exits.map(e => e.roomId)).toEqual([room(2), room(3)]);
    expect(view.marks).toEqual([]);
    expect(JSON.stringify(image)).toBe(before);
  });

  it('labels each network observation with a distinct non-color sign independent of the walk graph', () => {
    const image = sample('maximum');
    const before = JSON.stringify(image);
    const { roomId, rooms, marks } = wildernessAtlasView(image)!;
    expect(roomId).toBe(room(24));
    expect(rooms.map(r => r.roomId)).toEqual(all);
    expect(rooms.flatMap(r => r.exits)).toHaveLength(58);
    for (const site of rooms) {
      for (const exit of site.exits) {
        expect(rooms.find(r => r.roomId === exit.roomId)!.exits.map(e => e.roomId)).toContain(site.roomId);
      }
    }
    const legend = new Map(marks.map(m => [m.name, m.symbol]));
    expect([...legend.keys()]).toEqual(['Road drawn', 'Settlement lit', 'Destination faded', 'VRF dimension', 'IPv6 sky']);
    expect(new Set(legend.values()).size).toBe(5);
    for (const mark of marks) {
      expect(mark.text).toBeTruthy();
      expect(mark.symbol).toBe(legend.get(mark.name));
      expect(run(image).activeSegment.proofs[mark.roomId.replace(':W', ':O')]).toBeDefined();
    }
    expect(JSON.stringify(image)).toBe(before);
  });

  it('keeps the discovered list on Observatory return while dropping retired ink and closing gates again', () => {
    const image = sample('returned');
    const view = wildernessAtlasView(image)!;
    expect(view.roomId).toBe(room(9));
    expect(view.rooms.map(r => r.roomId)).toEqual(all);
    expect(view.marks.map(m => m.roomId)).toEqual([1, 5, 7, 8].map(room));
    expect(view.rooms.filter(r => !r.gate.open).map(r => r.roomId)).toEqual(all.slice(18));
    const last = view.rooms.at(-1)!;
    for (const id of ['O17', 'O18', 'O23']) expect(last.gate.message).toContain(id);
  });

  it('does not project a suspended or forged expedition', () => {
    expect(wildernessAtlasView(sample('unstarted'))).toBeNull();
    const image = sample('maximum');
    const proofs = run(image).activeSegment.proofs;
    Object.assign(proofs, { 'spec007:O21': proofs['spec007:O01'] });
    expect(wildernessAtlasView(image)).toBeNull();
  });

  it('offers only destinations accepted by the controller and preserves all fields except the anchor and visit', () => {
    let snapshot = sample('maximum');
    const controller = createWildernessTransitions(() => ({ snapshot, activity: run(snapshot).safeState }), () => true);
    const origin = wildernessAtlasView(snapshot)!;
    for (const { roomId, gate } of origin.rooms) {
      expect(gate.open).toBe(true);
      const trip = controller.begin({ kind: 'atlas', roomId });
      if (!trip.ok) throw Error(trip.message);
      expect(trip.destination).toEqual({ roomId, safePositionId: roomId + '.entry', activity: 'stable-exploration' });
      const arrival = trip.finish(trip.destination);
      if (!arrival.ok) throw Error(arrival.message);
      const expected = structuredClone(snapshot);
      const anchor = run(expected);
      const journal = anchor.activeSegment.journal;
      Object.assign(anchor, { roomId, safePositionId: roomId + '.entry', safeState: 'stable-exploration' });
      if (!journal.mapRoomIds.includes(roomId)) Object.assign(journal, { mapRoomIds: [...journal.mapRoomIds, roomId] });
      expect(arrival.snapshot).toEqual(expected);
      snapshot = arrival.snapshot;
    }
    expect(wildernessAtlasView(snapshot)).toEqual(origin);
  });
});
