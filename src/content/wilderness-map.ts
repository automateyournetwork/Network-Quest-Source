// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import authored from '../../content/spec007/map.json' with { type: 'json' };

type Policy = typeof import('../services/wilderness-policy.generated.json');
type Station = Readonly<typeof authored.rooms[number] & {
  objectiveId: string;
  neighbors: readonly string[];
  requires: readonly string[];
}>;

function sameSet(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && new Set(left).size === left.length && left.every(id => right.includes(id));
}

/** Bind the Atlas and walking destinations to the same safe entries and
 * cumulative requirements as the shared reader. Neither a ticket nor the
 * Postern can become a walk or fast travel target in another episode. */
export function installWildernessMap(policy: Policy, source = authored) {
  const { door, rooms, edges, gates } = source;
  if (source.episodeId !== policy.episodeId || source.schemaVersion !== 1 || !source.bidirectional
    || door.from !== policy.entry.service.lead.roomId || door.to !== policy.history.replay.roomId) {
    throw Error('Invalid Wilderness map or episode door');
  }
  const entries = new Map(Object.entries(policy.rooms));
  if (!sameSet(rooms.map(room => room.id), [...entries.keys()])) throw Error('Wilderness room list differs from policy');
  const neighbors = new Map(rooms.map(room => [room.id, [] as string[]]));
  for (const { from, to } of edges) {
    const left = neighbors.get(from), right = neighbors.get(to);
    if (!left || !right || from === to || left.includes(to)) throw Error('Invalid Wilderness road ' + from + '/' + to);
    left.push(to);
    right.push(from);
  }

  const stations = new Map<string, Station>();
  const entrances = new Map(gates.map(gate => [gate.to, gate]));
  if (entrances.size !== gates.length) throw Error('Duplicate Wilderness gate');
  // The Atlas shows the 810 × 450 chart from 39em wide. Reserve the
  // 3em pin footprint and leave room at the edge for its focus ring.
  const pin = Math.ceil(810 * 3 / 39);
  const inset = 48;
  for (const room of rooms) {
    const { id, safePositionId, x, y } = room;
    if (!Number.isInteger(x) || !Number.isInteger(y) || Math.min(x, y, 810 - x, 450 - y) < inset) {
      throw Error('Clipped Wilderness map marker ' + id);
    }
    for (const other of stations.values()) {
      if (Math.abs(other.x - x) < pin && Math.abs(other.y - y) < pin) {
        throw Error('Overlapping Wilderness map markers ' + other.id + '/' + id);
      }
    }
    const entry = entries.get(id)!;
    const exits = neighbors.get(id)!;
    if (safePositionId !== entry.safePositionId || !entry.safeStates.includes('stable-exploration')) {
      throw Error('Invalid Wilderness entry ' + id);
    }
    if (!sameSet(exits, entry.neighbors)) throw Error('Wilderness roads differ from policy at ' + id);

    // At each new boundary the posted tasks are the new requirements.
    // O17 already lies on the W23 approach, so the common harbor gate
    // adds O18 and O23. Keep all prerequisites for revisits after replay.
    const { requires, objectiveId } = entry;
    const from = exits.filter(other => entries.get(other)!.requires.length < requires.length);
    if (from.length) {
      const gate = entrances.get(id);
      const prior = new Set(from.flatMap(other => entries.get(other)!.requires));
      const added = requires.filter(task => !prior.has(task));
      if (!gate || !sameSet(gate.from, from) || !sameSet(gate.requires, added)) {
        throw Error('Invalid Wilderness gate at ' + id);
      }
      entrances.delete(id);
    }
    stations.set(id, Object.freeze({ ...room, objectiveId, neighbors: Object.freeze(exits),
      requires: Object.freeze([...requires]) }));
  }
  if (entrances.size) throw Error('Unexpected Wilderness gate');
  return Object.freeze({ door: Object.freeze({ ...door }), room: (id: string) => stations.get(id) });
}
