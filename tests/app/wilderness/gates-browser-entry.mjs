// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { gatesTools, mountGates } from '../../../src/app/wilderness/W19.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { segment } from './road-campaign.ts';
import { gatesHost } from './gates-campaign.ts';

const host = gatesHost(location.search === '?city' ? 'span' : undefined);
const reader = createWildernessImageReader();
const room = { id:'W19', title:'The Gates of Hexadecimal', compactTitle:'The Gates',toolText:gatesTools,
  mount(ctx) {
    let dispose = mountGates(ctx,host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal,proofs } = segment(read.snapshot);
      return { core:proofs['spec007:O19'], passage:proofs['spec007:O17'], installs:host.state.installs,
        rows:journal.evidence.filter(e => e.subjectId === 'spec007:O19') };
    };
    window.retire = () => host.move('W17');
    window.revisit = () => {
      dispose();
      host.move('W20');
      host.move('W19');
      dispose = mountGates(ctx,host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'),[room],room);
