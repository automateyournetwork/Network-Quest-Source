// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable campaign host. The only supplied fieldwork is the prior bridge.
import minimum from '../../../specs/007-network-endless-wilderness/contracts/examples/campaign-minimum.json' with { type: 'json' };
import hearing from '../../../specs/007-network-endless-wilderness/contracts/examples/campaign-hearing.json' with { type: 'json' };
import records from '../../fixtures/spec007/T052/records.json' with { type: 'json' };
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { preparePostern } from '../../../src/state/wilderness/postern.ts';
import { worldLocation } from '../../../src/state/wilderness/run.ts';

const reader = createWildernessImageReader();
export const segment = (s: WildernessSnapshot) => s.episodes.spec007.activeRun!.activeSegment;
export const rows = (s: WildernessSnapshot) => segment(s).journal.evidence.filter(e => e.subjectId === 'spec007:O05');
export function read(value: unknown) {
  const image = reader.read(new TextEncoder().encode(JSON.stringify(value)));
  if (image.status !== 'ready') throw Error(JSON.stringify(image.status === 'invalid' ? image.code : image.status));
  return image.snapshot;
}
export function courierStart() {
  const city = read(records.courier);
  const trip = preparePostern(city, worldLocation(city)!.safeState, { runId: crypto.randomUUID(), segmentId: crypto.randomUUID() });
  if (!trip.ok) throw Error(trip.reason);
  return trip.snapshot;
}

export function campaign(initial = read(minimum)) {
  const state = { snapshot: initial, allowed: true, installs: 0 };
  const current = () => state.snapshot;
  const access = createWildernessAccess(() => ({ snapshot: current(), activity: worldLocation(current())!.safeState }),
    () => ({ episode3: state.allowed }));
  function move(kind: 'walk' | 'atlas', code: string) {
    const trip = access.travel.begin({ kind, roomId: 'spec007:' + code });
    if (!trip.ok) throw Error(trip.message);
    const result = trip.finish(trip.destination);
    if (!result.ok) throw Error(result.message);
    state.snapshot = result.snapshot;
  }
  function bridge() {
    move('walk', 'W03');
    move('walk', 'W04');
    const sample = segment(read(hearing)), run = current().episodes.spec007.activeRun!;
    const ids = ['spec007:X1', 'spec007:O04'];
    const proofs = Object.fromEntries(ids.map(id => [id, sample.proofs[id]]));
    const evidence = sample.journal.evidence.filter(e => ids.includes(e.subjectId));
    const { journal } = run.activeSegment;
    const activeSegment = { ...run.activeSegment, proofs: { ...run.activeSegment.proofs, ...proofs },
      journal: { ...journal, evidence: [...journal.evidence, ...evidence] } };
    const { episodes } = current();
    state.snapshot = read({ ...current(), episodes: { ...episodes,
      spec007: { ...episodes.spec007, activeRun: { ...run, activeSegment } } } });
    move('walk', 'W05');
  }
  return { state, current, access, move, bridge,
    replace(expected: WildernessSnapshot, next: WildernessSnapshot) {
      if (current() !== expected) return false;
      state.snapshot = next;
      state.installs++;
      return true;
    },
  };
}
