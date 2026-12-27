// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable local entry. No production page, profile, account or service.
import { createIntroductionRuntime } from '../../../src/app/adventure.ts';
import { loadIntroductionContent } from '../../../src/app/content.ts';
import { mountPostern, room } from '../../../src/app/wilderness/W01.ts';
import type { GuestRoom } from '../../../src/app/wilderness/guest-room.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import type { FieldworkHost } from '../../../src/state/wilderness/fieldwork.ts';
import { inspectDeadLetter } from '../../../src/state/wilderness/postern.ts';
import { worldLocation } from '../../../src/state/wilderness/run.ts';
import type { TravelRequest, TravelSource } from '../../../src/state/wilderness/transition.ts';
import archive from '../../../specs/007-network-endless-wilderness/contracts/examples/campaign-archive.json' with { type: 'json' };
import compact from '../../../specs/007-network-endless-wilderness/contracts/examples/campaign-compact.json' with { type: 'json' };
import records from '../../fixtures/spec007/T052/records.json' with { type: 'json' };
import { tools } from '../../e2e/support/wilderness/hints.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';

const first = { runId: crypto.randomUUID(), segmentId: crypto.randomUUID() };
const reader = createWildernessImageReader();
function entry(route: string): { source: TravelSource; request: TravelRequest } {
  if (route === 'direct') return {
    source: { snapshot: null, activity: null, runtime: createIntroductionRuntime() },
    request: { kind: 'start', registry: loadIntroductionContent().registry, first },
  };
  if (route === 'span' || route === 'courier') {
    const result = reader.read(new TextEncoder().encode(JSON.stringify(records[route])));
    if (result.status !== 'ready') throw Error(result.status);
    const { snapshot } = result;
    return { source: { snapshot, activity: worldLocation(snapshot)!.safeState }, request: { kind: 'postern', first } };
  }
  const { episodes, ...rest } = (route === 'archive' ? archive : compact) as unknown as WildernessSnapshot;
  const snapshot = { ...rest, episodeId: episodes.spec007.earlierEpisodeId,
    episodes: { ...episodes, spec007: { ...episodes.spec007, activeRun: null } } };
  const offered = inspectDeadLetter(snapshot);
  if (!offered.ok) throw Error(offered.message);
  return { source: { snapshot, activity: worldLocation(snapshot)!.safeState }, request: { kind: 'dead-letter', offered, first } };
}
const game = entry(location.search.slice(1));
const access = createWildernessAccess(() => game.source, () => game.request.kind === 'start' ? {} : { episode2: true });
const travel = access.travel.begin(game.request);
if (!travel.ok) throw Error(travel.reason);
const arrival = travel.finish(travel.destination);
if (!arrival.ok) throw Error(arrival.reason);
game.source = { snapshot: arrival.snapshot, activity: arrival.destination.activity };
const host: FieldworkHost = {
  access, current: () => game.source.snapshot,
  replace(expected, next) {
    if (game.source.snapshot !== expected) return false;
    game.source = { snapshot: next, activity: worldLocation(next)!.safeState };
    return true;
  },
};
Object.assign(window, { fieldReport() {
  const current = game.source.snapshot!;
  const read = reader.readNative(new TextEncoder().encode(JSON.stringify(current)));
  if (read.status !== 'ready') throw Error(read.status);
  const { origin, activeSegment: { proofs, journal } } = current.episodes.spec007.activeRun!;
  return { origin, proofs, rows: journal.evidence,
    priorUnchanged: JSON.stringify([current.episodes.spec001, current.player, current.outcomeHistory]) ===
      JSON.stringify([arrival.snapshot.episodes.spec001, arrival.snapshot.player, arrival.snapshot.outcomeHistory]),
    cityUnchanged: JSON.stringify(current.episodes.spec002) ===
    JSON.stringify(arrival.snapshot.episodes.spec002) };
} });
const installed: GuestRoom = { ...room, mount(ctx) {
  // A diagnostic override must never win over the admitted arrival.
  mountPostern({ ...ctx, origin: 'IC-E2', arrivingFrame: '00' }, host);
} };
mountGuestFieldwork(document.querySelector('main')!, [installed], installed, tools);
