// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { universesTools, mountUniverses } from '../../../src/app/wilderness/W23.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { universesHost } from './universes-campaign.ts';
import { segment } from './road-campaign.ts';

const host = await universesHost(new URL(location.href).searchParams.get('accord'));
const reader = createWildernessImageReader();
const room = { id:'W23', title:'The Bridge Between Two Universes', compactTitle:'The Bridge',toolText:universesTools,
  mount(ctx) {
    let dispose = mountUniverses(ctx,host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal,proofs,choices } = segment(read.snapshot);
      return { core:proofs['spec007:O23'], passage:proofs['spec007:O17'], installs:host.state.installs,
        accord:choices['spec007:EW-B1']?.option ?? null,rows:journal.evidence.filter(e => e.subjectId === 'spec007:O23') };
    };
    window.retire = () => host.move('W22');
    window.revisit = () => {
      dispose();
      host.move('W22');
      host.move('W23','atlas');
      dispose = mountUniverses(ctx,host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'),[room],room);
