// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { mountPass, passTools } from '../../../src/app/wilderness/W11.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { segment } from './road-campaign.ts';
import { toPass } from './pass-campaign.ts';

const choice = new URL(location.href).searchParams.get('accord');
const host = await toPass(choice);
const reader = createWildernessImageReader();
const room = { id:'W11',title:'The Valley of DUALity',compactTitle:'DUALity',toolText:passTools,
  mount(ctx) {
    let dispose = mountPass(ctx,host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal,proofs,choices } = segment(read.snapshot);
      return { proof:proofs['spec007:O11'],rows:journal.evidence.filter(e => e.subjectId === 'spec007:O11'),
        accord:choices['spec007:EW-B1']?.option ?? null,installs:host.state.installs };
    };
    window.retire = () => host.move('W12');
    window.revisit = () => {
      dispose();
      host.move('W12');
      host.move('W11','atlas');
      dispose = mountPass(ctx,host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'),[room],room);
