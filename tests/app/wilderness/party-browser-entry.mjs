// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable campaign images. The guest control rail and W01 / W24
// rooms are unchanged. No external service, writer or identity.
import { mountPostern, room } from '../../../src/app/wilderness/W01.ts';
import { mountCreek } from '../../../src/app/wilderness/W07.ts';
import { roadVisit } from '../../../src/app/wilderness/road-visit.ts';
import { harborTools, mountHarbor } from '../../../src/app/wilderness/W24.ts';
import { createWildernessParty } from '../../../src/state/wilderness/party.ts';
import { openWildernessParty } from '../../../src/ui/wilderness/party.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { game, segment } from './road-campaign.ts';

const initial = location.search === '?new';
const creek = location.search === '?creek';
const h = game(initial || creek ? undefined : hearingImage);
if (creek) {
  h.arrive();
  const road=roadVisit(h);
  for(const action of [{phase:'pin',pin:'host'},{phase:'cut'},{phase:'attach',share:false},
    {phase:'repair',primary:'unverified'},{phase:'wait',installed:'B10'},{phase:'remove'},{phase:'restore'},
    {phase:'report',before:'Primary',detour:'Spare',restored:'Primary',child:'deliver',unused:'discard'}])
    road.advance(action,road.state);
  if (road.state.phase!=='proven') throw Error('O06 absent');
  road.dispose();
  h.move('W05');
  h.move('W07');
}
const party = createWildernessParty(h);
let leave;
const current = initial ? {...room, mount(ctx) { leave = mountPostern(ctx,party.field); }}
  : creek ? {id:'W07', title:'Ripley’s Crooked Creek', mount(ctx){leave = mountCreek(ctx,party.field);}}
  : {id:'W24', title:'The Last Router and the Great Crossing', compactTitle:'Last Router',
    toolText:harborTools, mount(ctx){leave = mountHarbor(ctx,party.field);} };
const cleanup = mountGuestFieldwork(document.querySelector('main'),[current],current,{
  party:({ctx},opener)=>openWildernessParty(ctx,opener,party),
});
window.report = () => ({ active:h.current().player.activeAllyIds, segment:segment(h.current()), installs:h.state.installs });
window.revoke = () => {h.state.allowed=false;};
window.dispose = () => {leave?.(); party.dispose(); cleanup();};
