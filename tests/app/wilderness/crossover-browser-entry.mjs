// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { mountGatehouse } from '../../../src/app/wilderness/W03.ts';
import { mountBridge } from '../../../src/app/wilderness/W04.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../src/state/wilderness/access.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { balcony } from '../../fixtures/migrations/spec001-cases.ts';
import postern from '../../../specs/007-network-endless-wilderness/contracts/examples/campaign-postern.json';

const reader = createWildernessImageReader(), bytes = x => new TextEncoder().encode(JSON.stringify(x));
const physical = reader.read(bytes(balcony.expected)).snapshot;
const before = { ...postern, player:physical.player, notebook:physical.notebook,
  outcomeHistory:[...physical.outcomeHistory,...postern.outcomeHistory], episodes:{...postern.episodes,spec001:physical.episodes.spec001} };
delete before.entry;
let snapshot = reader.readNative(bytes(before)).snapshot;
const options = new URLSearchParams(location.search);
const cityOnly = options.has('city'), gate = options.has('gate');
const access = createWildernessAccess(() => ({snapshot, activity:snapshot.episodes.spec007.activeRun.safeState}),
  () => ({episode1:!cityOnly,episode2:true,episode3:true}));
const host = { access, current:()=>snapshot, replace(expected,next) {
  if (snapshot!==expected) return false;
  snapshot=next;
  return true;
} };
for (const roomId of gate ? ['spec007:W03'] : ['spec007:W03','spec007:W04']) {
  const travel = access.travel.begin({kind:'walk',roomId});
  snapshot = travel.finish(travel.destination).snapshot;
}
const title = gate ? 'The Three-Headed Gatehouse' : 'The Broken Bridge of Three Worlds';
const room = {id:gate?'W03':'W04',title,compactTitle:title,toolText:{},mount(ctx) {
  const dispose = (gate?mountGatehouse:mountBridge)(ctx,host);
  window.report = () => {
    const read = reader.readNative(bytes(snapshot));
    if (read.status !== 'ready') throw Error(read.status);
    const keep = s => JSON.stringify([s.episodes.spec001,s.episodes.spec002,s.outcomeHistory,s.notebook,s.player]);
    if (keep(snapshot)!==keep(before)) throw Error('Earlier history changed');
    return snapshot.episodes.spec007.activeRun.activeSegment.journal.evidence.map(r=>r.sourceRoomId);
  };
  return dispose;
} };
mountGuestFieldwork(document.querySelector('main'),[room],room);
