// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable campaign driver. Earn X1 and O04 in the working bridge room.
import { createIntroductionRuntime } from '../../../src/app/adventure.ts';
import { loadIntroductionContent } from '../../../src/app/content.ts';
import { bridgeVisit } from '../../../src/app/wilderness/bridge-visit.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { preparePostern } from '../../../src/state/wilderness/postern.ts';
import { worldLocation } from '../../../src/state/wilderness/run.ts';
import records from '../../fixtures/spec007/T052/records.json' with { type: 'json' };

export const segment = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!.activeSegment;
export const rows = (s: WildernessSnapshot) => segment(s).journal.evidence.filter(e => e.subjectId === 'spec007:O06');
export function city(source: 'span' | 'courier') {
  const read = createWildernessImageReader().read(new TextEncoder().encode(JSON.stringify(records[source])));
  if (read.status !== 'ready') throw Error(read.status);
  const trip = preparePostern(read.snapshot, worldLocation(read.snapshot)!.safeState,
    { runId: crypto.randomUUID(), segmentId: crypto.randomUUID() });
  if (!trip.ok) throw Error(trip.reason);
  return trip.snapshot;
}

function direct() {
  const runtime = createIntroductionRuntime();
  const access = createWildernessAccess(() => ({ snapshot: null, activity: null, runtime }), () => ({}));
  const trip = access.travel.begin({ kind: 'start', registry: loadIntroductionContent().registry,
    first: { runId: crypto.randomUUID(), segmentId: crypto.randomUUID() } });
  if (!trip.ok) throw Error(trip.reason);
  const result = trip.finish(trip.destination);
  if (!result.ok) throw Error(result.reason);
  return result.snapshot;
}

export function game(snapshot = direct()) {
  const state = { snapshot, allowed: true, refuse: false, installs: 0 };
  const current = () => state.snapshot;
  const access = createWildernessAccess(() => ({ snapshot: current(), activity: worldLocation(current())!.safeState }),
    () => ({ episode3: state.allowed }));
  function move(room: string, kind: 'walk' | 'atlas' = 'walk') {
    const trip = access.travel.begin({ kind, roomId: 'spec007:' + room });
    if (!trip.ok) throw Error(trip.message);
    const result = trip.finish(trip.destination);
    if (!result.ok) throw Error(result.message);
    state.snapshot = result.snapshot;
  }
  function replace(expected: WildernessSnapshot, next: WildernessSnapshot) {
    if (state.refuse || current() !== expected) return false;
    state.snapshot = next;
    state.installs++;
    return true;
  }
  function arrive() {
    move('W03');
    move('W04');
    const v = bridgeVisit({ current, access, replace });
    if (!v) throw Error('No bridge');
    for (const repair of ['trunk','helper','fiber'] as const) v.repair(repair, v.state);
    for (const layer of [1,2,3] as const) v.observe(layer, v.state);
    if (v.file('repaired', v.state)?.phase !== 'proven') throw Error('No bridge proof');
    v.dispose();
    move('W05');
    move('W06');
  }
  return { state, access, current, move, replace, arrive };
}
