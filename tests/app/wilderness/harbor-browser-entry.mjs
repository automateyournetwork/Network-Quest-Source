// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { harborTools, mountHarbor } from '../../../src/app/wilderness/W24.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { game, segment } from './road-campaign.ts';

// Only the isolated test build provides these unsigned, in-memory T059 examples.
const host = game(harborArrivals[location.search.slice(1)]);
host.state.allowed=location.search!=='?scenic';
const reader = createWildernessImageReader();
const room = { id:'W24', title:'The Last Router and the Great Crossing', compactTitle:'Last Router',toolText:harborTools,
  mount(ctx) {
    let dispose = mountHarbor(ctx,host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const {journal,proofs,choices} = segment(read.snapshot);
      const wilderness = read.snapshot.episodes.spec007;
      return {service:journal.evidence.filter(e=>e.subjectId==='spec007:X7'),choices,verdict:choices['spec007:EW-B2']?.option ?? null, proofs, installs:host.state.installs,
        rows:journal.evidence.filter(e=>e.subjectId==='spec007:O24'||e.subjectId==='spec007:lead-great-crossing'),
        invitations:wilderness.collection.itemIds.filter(id=>id.endsWith('quartermasters-invitation')).length};
    };
    window.revoke = () => { host.state.allowed=false; };
    window.resumeTrial = () => { host.state.allowed=true; };
    window.revisit = exit => {
      dispose();
      host.move(exit);
      host.move('W24');
      dispose = mountHarbor(ctx,host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'),[room],room);
