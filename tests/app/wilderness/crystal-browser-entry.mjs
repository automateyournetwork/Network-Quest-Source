// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { crystalTools, mountCrystal } from '../../../src/app/wilderness/W22.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { crystalHost } from './crystal-campaign.ts';
import { segment } from './road-campaign.ts';

const host = await crystalHost(new URL(location.href).searchParams.get('accord'));
const reader = createWildernessImageReader();
const room = { id:'W22', title:'The Crystal Routing Citadel', compactTitle:'The Citadel',toolText:crystalTools,
  mount(ctx) {
    let dispose = mountCrystal(ctx,host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal,proofs,choices } = segment(read.snapshot);
      return { core:proofs['spec007:O22'], passage:proofs['spec007:O17'], installs:host.state.installs,
        accord:choices['spec007:EW-B1']?.option ?? null,rows:journal.evidence.filter(e => e.subjectId === 'spec007:O22') };
    };
    window.retire = () => host.move('W23');
    window.revisit = () => {
      dispose();
      host.move('W21');
      host.move('W22','atlas');
      dispose = mountCrystal(ctx,host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'),[room],room);
