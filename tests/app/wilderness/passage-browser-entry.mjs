// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { passageTools, mountPassage } from '../../../src/app/wilderness/W17.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { roadGate } from '../../../src/state/wilderness/gates.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { segment } from './road-campaign.ts';
import { passageHost } from './passage-campaign.ts';

const host = passageHost(location.search === '?city' ? 'span' : undefined);
const reader = createWildernessImageReader();
const room = { id:'W17', title:'The Labyrinth Beneath the Mountains', compactTitle:'The Labyrinth',toolText:passageTools,
  mount(ctx) {
    let dispose = mountPassage(ctx,host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal,proofs } = segment(read.snapshot);
      return { core:proofs['spec007:O17'], ticket:proofs['spec007:X6'], installs:host.state.installs,
        open:roadGate(read.snapshot.episodes.spec007.activeRun,'spec007:W19').open,
        rows:journal.evidence.filter(e => ['spec007:O17','spec007:X6'].includes(e.subjectId)) };
    };
    window.retire = () => host.move('W15');
    window.revisit = () => {
      dispose();
      host.move('W19');
      host.move('W17');
      dispose = mountPassage(ctx,host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'),[room],room);
