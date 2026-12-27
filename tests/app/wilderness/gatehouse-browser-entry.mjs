// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Use the issued frame's stage and dialog adapter only. The G1 diagnostic
// has no W03 notebook site. All admission and progress use the native image.
import { createIntroductionRuntime } from '../../../src/app/adventure.ts';
import { loadIntroductionContent } from '../../../src/app/content.ts';
import { mountGatehouse } from '../../../src/app/wilderness/W03.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';

let source = { snapshot: null, activity: null, runtime: createIntroductionRuntime() };
const access = createWildernessAccess(() => source, () => ({}));
function go(request) {
  const trip = access.travel.begin(request);
  if (!trip.ok) throw Error(trip.reason);
  const arrival = trip.finish(trip.destination);
  if (!arrival.ok) throw Error(arrival.reason);
  source = { snapshot: arrival.snapshot, activity: arrival.destination.activity };
}
go({ kind: 'start', registry: loadIntroductionContent().registry,
  first: { runId: crypto.randomUUID(), segmentId: crypto.randomUUID() } });
go({ kind: 'walk', roomId: 'spec007:W03' });
const reader = createWildernessImageReader();
const host = {
  access, current: () => source.snapshot,
  replace(expected, next) {
    if (source.snapshot !== expected) return false;
    source = { ...source, snapshot: next };
    return true;
  },
};
const room = { id: 'W03', title: 'The Three-Headed Gatehouse', compactTitle: 'Gatehouse',
  toolText: {
    inventory: 'The loan cart has two books. Read them at the X2 desk.',
    notebook: 'Use the X2 loan cart to review the current attempt.',
    compendium: 'Harriet guards the gate while Henry sleeps.',
    party: 'The ARP Seal can explain the host book.',
  },
  mount(ctx) {
  const dispose = mountGatehouse(ctx, host);
  window.report = () => {
    const read = reader.readNative(new TextEncoder().encode(JSON.stringify(source.snapshot)));
    if (read.status !== 'ready') throw Error(read.status);
    const { journal, proofs } = read.snapshot.episodes.spec007.activeRun.activeSegment;
    return { proofs, rows: journal.evidence };
  };
  window.retire = () => go({ kind: 'walk', roomId: 'spec007:W01' });
  window.unmountRoom = dispose;
} };
mountGuestFieldwork(document.querySelector('main'), [room], room);
