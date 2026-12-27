// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { concertTools, mountConcert } from '../../../src/app/wilderness/W16.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { segment } from './road-campaign.ts';
import { concertHost } from './concert-campaign.ts';

const host = concertHost(location.search === '?city' ? 'span' : undefined);
const reader = createWildernessImageReader();
const room = { id:'W16', title:'The Forest of a Thousand Echoes', compactTitle:'Forest of Echoes', toolText:concertTools,
  mount(ctx) {
    let dispose = mountConcert(ctx,host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal, proofs } = segment(read.snapshot);
      return { core:proofs['spec007:O16'], ticket:proofs['spec007:X5'], installs:host.state.installs,
        rows:journal.evidence.filter(e => ['spec007:O16','spec007:X5'].includes(e.subjectId)) };
    };
    window.retire = () => host.move('W14');
    window.revisit = () => {
      dispose();
      host.move('W15');
      host.move('W16','atlas');
      dispose = mountConcert(ctx,host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'),[room],room);
