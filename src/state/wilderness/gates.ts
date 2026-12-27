// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { installWildernessMap } from '../../content/wilderness-map.ts';
import { own, policy } from '../../services/wilderness-rules.ts';
import type { WildernessRun } from './campaign-types.ts';

const actions = {
  'spec007:O04': 'Repair the Broken Bridge with Barry',
  'spec007:O08': 'Restore the masks at the Masquerade',
  'spec007:O17': 'Open the Secret Passage at the northern portal',
  'spec007:O18': 'Run the Label Express',
  'spec007:O23': 'Build the Bridge Between Two Universes',
};
const short = (id: string) => id.slice('spec007:'.length);
export const wildernessMap = installWildernessMap(policy);
const room = (id: string) => wildernessMap.room(id)!;
const open = Object.freeze({ open: true, missing: Object.freeze([]), message: 'Road open.' } as const);

// Walk to the nearest missing objective using open roads only. A locked
// W24 must never become a shortcut between W18 and W23 in the directions.
function nextStop(from: string, pending: Set<string>, earned: Set<string>) {
  const routes = new Map([[from, [from]]]);
  for (const [id, path] of routes) {
    const { objectiveId, neighbors } = room(id);
    if (pending.has(objectiveId)) return { objectiveId, path };
    for (const to of neighbors) {
      if (!routes.has(to) && room(to).requires.every(key => earned.has(key))) routes.set(to, [...path, to]);
    }
  }
  throw Error('No walk to a required Wilderness objective. Check the room policy.');
}

/** Internal projection for a T059-admitted run and known endpoints.
 * Discovery and adjacency are separate checks. Only live proof IDs count. */
export function roadGate(run: WildernessRun, roomId: string, start = run.roomId) {
  const { proofs } = run.activeSegment;
  // On the Atlas even the departure room can be locked after a return.
  const required = new Set([...room(start).requires, ...room(roomId).requires]);
  const missing = [...required].filter(id => !Object.hasOwn(proofs, id));
  if (!missing.length) return open;
  const pending = new Set(missing);
  const earned = new Set(Object.keys(proofs));
  let from = run.roomId;
  const steps: string[] = [];
  while (pending.size) {
    const { objectiveId, path } = nextStop(from, pending, earned);
    const action = own(actions, objectiveId);
    if (!action) throw Error('Missing Wilderness gate directions for ' + objectiveId);
    const route = path.length === 1 ? 'You are at ' + short(from) : 'Walk from ' + path.map(short).join(' to ');
    steps.push(`${route}. ${action} (${short(objectiveId)}).`);
    // Plan the next leg as if this stop were complete. Never grant a proof.
    pending.delete(objectiveId);
    earned.add(objectiveId);
    from = path.at(-1)!;
  }
  return Object.freeze({ open: false, missing: Object.freeze(missing),
    message: 'Road closed. ' + steps.join(' ') } as const);
}

/** A discovered room may be gated again after an Observatory return.
 * Show its mark, but route all guidance from the player's actual position. */
export function inspectRoads(run: WildernessRun) {
  const { roomId, activeSegment, archivedSegments } = run;
  const discovered = new Set([...archivedSegments, activeSegment].flatMap(s => s.journal.mapRoomIds));
  const road = (id: string, start = roomId) => Object.freeze({ roomId: id, gate: roadGate(run, id, start) });
  const rooms = Array.from(discovered, id => Object.freeze({
    ...road(id), exits: Object.freeze(room(id).neighbors.map(to => road(to, id))),
  }));
  // Inspection never certifies an ending, even when every core proof is present.
  const { choices, proofs } = activeSegment;
  const hearing = room(roomId).objectiveId === policy.choices.verdictObjective ? Object.freeze({
    missing: Object.freeze(policy.choices.objectives.filter(id => !Object.hasOwn(proofs, id))),
    accord: choices['spec007:EW-B1']?.option ?? null,
    verdict: choices['spec007:EW-B2']?.option ?? null,
  }) : null;
  return Object.freeze({ ok: true, roomId, rooms: Object.freeze(rooms), hearing } as const);
}
