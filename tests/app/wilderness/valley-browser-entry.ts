// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Isolated direct entry and real walk. No profile, purchase, network service or persisted image.
import { createIntroductionRuntime } from '../../../src/app/adventure.ts';
import { loadIntroductionContent } from '../../../src/app/content.ts';
import { mountValley, room } from '../../../src/app/wilderness/W02.ts';
import type { GuestContext, GuestRoom } from '../../../src/app/wilderness/guest-room.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import type { FieldworkHost } from '../../../src/state/wilderness/fieldwork.ts';
import type { TravelRequest, TravelSource } from '../../../src/state/wilderness/transition.ts';
import { wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import { tools } from '../../e2e/support/wilderness/hints.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';

let source: TravelSource = { snapshot: null, activity: null, runtime: createIntroductionRuntime() };
const access = createWildernessAccess(() => source, () => ({}));
function go(request: TravelRequest) {
  const trip = access.travel.begin(request);
  if (!trip.ok) throw Error(trip.reason);
  const result = trip.finish(trip.destination);
  if (!result.ok) throw Error(result.reason);
  source = { snapshot: result.snapshot, activity: result.destination.activity };
}
go({ kind: 'start', registry: loadIntroductionContent().registry,
  first: { runId: crypto.randomUUID(), segmentId: crypto.randomUUID() } });
go({ kind: 'walk', roomId: 'spec007:W02' });
const reader = createWildernessImageReader();
const host: FieldworkHost = {
  access, current: () => source.snapshot,
  replace(expected, next) {
    if (source.snapshot !== expected || !source.activity) return false;
    source = { snapshot: next, activity: source.activity };
    return true;
  },
};
const installed: GuestRoom = { ...room, mount(ctx: GuestContext) {
  let dispose = mountValley(ctx, host);
  Object.assign(window, {
    report() {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(source.snapshot)));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal, proofs } = read.snapshot.episodes.spec007.activeRun!.activeSegment;
      return { proofs, rows: journal.evidence, atlas: wildernessAtlasView(read.snapshot) };
    },
    retire() { go({ kind: 'walk', roomId: 'spec007:W03' }); },
    revisit() {
      dispose?.();
      ctx.stage.replaceChildren();
      go({ kind: 'atlas', roomId: 'spec007:W02' });
      dispose = mountValley(ctx, host);
    },
  });
} };
mountGuestFieldwork(document.querySelector('main')!, [installed], installed, tools);
