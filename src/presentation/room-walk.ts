// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { CubicBezierCurve3, Vector3 } from 'three';
import type { Triple } from './room-media';

export const floorWalkSeconds = .8;
const ease = (t: number) => t * t * (3 - 2 * t);
function turn(start: number, end: number, t: number) {
  const angle = end - start;
  return start + Math.atan2(Math.sin(angle), Math.cos(angle)) * ease(t);
}

/** Visual floor movement between registered stops. The navigation controller owns the logical safe position. */
export function createRoomWalk(start: Triple, stops: ReadonlyMap<string, Triple>, restingHeading = 0) {
  const position = new Vector3(...start), from = position.clone(), to = position.clone();
  // The straight line through the Photon Gardens crosses the inspection
  // stand. Trace the same curve both ways, even after a mid-walk reversal.
  const garden = stops.get('spec001:WALK-R05');
  const bend = garden && new CubicBezierCurve3(position.clone(), new Vector3(5.14, 0, 4.65),
    new Vector3(5.18, 0, 5.97), new Vector3(garden[0], 0, garden[2]));
  const tangent = new Vector3();
  let along = 0, beginAt = 0, endAt = 0;
  let time = 1, departure = restingHeading, travel = restingHeading;
  // Turn while accelerating and braking. A reversal starts from the current
  // pose, including when the player changes direction during the first step.
  const heading = () => {
    if (time === 1) return restingHeading;
    if (time < .25) return turn(departure, travel, time * 4);
    if (time > .75) return turn(travel, restingHeading, (time - .75) * 4);
    return travel;
  };
  return {
    position,
    get heading() { return heading(); },
    get progress() { return time; },
    get moving() { return time < 1; },
    begin(target: string | undefined, snap: boolean) {
      const point = target && stops.get(target);
      if (!point || (!snap && to.x === point[0] && to.z === point[2])) return false;
      departure = heading();
      from.copy(position); to.set(point[0], 0, point[2]);
      travel = Math.atan2(to.x - from.x, to.z - from.z);
      beginAt = along;
      endAt = target === 'spec001:WALK-R05' ? 1 : 0;
      time = snap || from.equals(to) ? 1 : 0;
      if (snap) { position.copy(to); along = endAt; }
      return true;
    },
    advance(seconds: number) {
      if (time === 1) return;
      time = Math.min(1, time + seconds / floorWalkSeconds);
      if (bend) {
        along = beginAt + (endAt - beginAt) * ease(time);
        bend.getPointAt(along, position);
        bend.getTangentAt(along, tangent);
        if (endAt < beginAt) tangent.negate();
        travel = Math.atan2(tangent.x, tangent.z);
      } else position.lerpVectors(from, to, ease(time));
    },
  };
}
