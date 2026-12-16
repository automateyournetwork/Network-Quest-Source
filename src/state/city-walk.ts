// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import world from '../../content/spec002/world.json' with { type: 'json' };
import policy from '../services/campaign-policy.generated.json' with { type: 'json' };
import type { CityRun } from './types';

export type CityStation = typeof world.rooms[number];
const stations = new Map(world.rooms.map(room => [room.id, room]));
export const wilderness = world.boundary;

export function station(id: string): CityStation {
  const room = stations.get(id);
  if (!room) throw new Error('Unknown Iron City station');
  return room;
}

/** The two stamps control the outward journey only. Every passage leads back. */
export function cityExits(run: CityRun) {
  return world.walkEdges.flatMap(edge => {
    const forward = edge.from === run.roomId;
    if (!forward && edge.to !== run.roomId) return [];
    const destination = station(forward ? edge.to : edge.from);
    const needs = forward && edge.requires && !run.completedObjectiveIds.includes(edge.requires) ? edge.requires : null;
    return [{ destination, passage: edge.name, needs }];
  });
}

export type CityExit = ReturnType<typeof cityExits>[number];

/** A charter adds one work site and reserves one service action. The ordinary
 * lessons, both access repairs and the option to isolate stay separate. */
export function crewAccess(run: CityRun) {
  const signed = run.choices['IC-B1']?.option;
  const charter = signed === 'span-works' || signed === 'courier-escort' ? world.charters[signed] : null;
  if (!charter) return null;
  const completed = run.completedQuestIds.includes(charter.questId);
  const closed = !!run.choices['IC-B2'];
  const docket = policy.hearingDocket;
  const hasDocket = run.completedObjectiveIds.includes(docket.objectiveId)
    && run.issuedInventory.some(item => item.itemId === docket.itemId && item.quantity === 1);
  const jobOpen = !closed && !completed && run.roomId === charter.roomId;
  const actionOpen = !closed && completed && hasDocket && run.roomId === policy.spanWorks.installationRoomId;
  return {
    option: signed, charter, completed, closed,
    job: jobOpen ? charter.job : null,
    hallAction: actionOpen ? charter.action : null,
  };
}

/** Give directions by street, independent of VLAN and link state. */
export function cityDirections(run: CityRun, destinationId: string) {
  const seen = new Set([run.roomId]);
  const routes = [{ roomId: run.roomId, directions: [] as string[] }];
  for (const { roomId, directions } of routes) {
    if (roomId === destinationId) return directions;
    for (const { destination, needs } of cityExits({ ...run, roomId })) {
      if (needs || seen.has(destination.id)) continue;
      seen.add(destination.id);
      routes.push({ roomId: destination.id, directions: [...directions, destination.name] });
    }
  }
  return null;
}
