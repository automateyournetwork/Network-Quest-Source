// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { kingdomsTools, mountKingdoms } from '../../../src/app/wilderness/W20.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { segment } from './road-campaign.ts';
import { kingdomsHost } from './kingdoms-campaign.ts';

const host = kingdomsHost(location.search === '?city' ? 'span' : undefined);
const reader = createWildernessImageReader();
const room = { id:'W20', title:'The Five Kingdoms of Addressing', compactTitle:'The Kingdoms',toolText:kingdomsTools,
  mount(ctx) {
    let dispose = mountKingdoms(ctx,host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal,proofs } = segment(read.snapshot);
      return { core:proofs['spec007:O20'], passage:proofs['spec007:O17'], installs:host.state.installs,
        rows:journal.evidence.filter(e => e.subjectId === 'spec007:O20') };
    };
    window.retire = () => host.move('W19');
    window.revisit = () => {
      dispose();
      host.move('W21');
      host.move('W20');
      dispose = mountKingdoms(ctx,host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'),[room],room);
