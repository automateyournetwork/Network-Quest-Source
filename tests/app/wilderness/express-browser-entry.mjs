// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expressTools, mountExpress } from '../../../src/app/wilderness/W18.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { roadGate } from '../../../src/state/wilderness/gates.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { segment } from './road-campaign.ts';
import { expressHost } from './express-campaign.ts';

const host = expressHost(location.search === '?city' ? 'span' : undefined);
const reader = createWildernessImageReader();
const room = { id:'W18',title:'The Legendary Label Express',compactTitle:'Label Express',toolText:expressTools,
  mount(ctx) {
    let dispose = mountExpress(ctx,host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal,proofs } = segment(read.snapshot);
      return { core:proofs['spec007:O18'],ticket:proofs['spec007:X4'],installs:host.state.installs,
        open:roadGate(read.snapshot.episodes.spec007.activeRun,'spec007:W24').open,
        rows:journal.evidence.filter(e => ['spec007:O18','spec007:X4'].includes(e.subjectId)) };
    };
    window.retire = () => host.move('W17');
    window.revisit = () => {
      dispose();
      host.move('W17');
      host.move('W18');
      dispose = mountExpress(ctx,host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'),[room],room);
