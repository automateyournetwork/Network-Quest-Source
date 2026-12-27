// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { bazaarTools, mountBazaar } from '../../../src/app/wilderness/W13.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { segment } from './road-campaign.ts';
import { toBazaar } from './bazaar-campaign.ts';

const host = await toBazaar(new URL(location.href).searchParams.get('accord'));
const reader = createWildernessImageReader();
const room = { id:'W13', title:'The Border Gateway Bazaar', compactTitle:'Bazaar', toolText:bazaarTools,
  mount(ctx) {
    let dispose = mountBazaar(ctx,host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal,proofs,choices } = segment(read.snapshot);
      return { proof:proofs['spec007:O13'], rows:journal.evidence.filter(e => e.subjectId === 'spec007:O13'),
        accord:choices['spec007:EW-B1']?.option ?? null, installs:host.state.installs };
    };
    window.retire = () => host.move('W14');
    window.revisit = () => {
      dispose();
      host.move('W15');
      host.move('W13','atlas');
      dispose = mountBazaar(ctx,host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'), [room], room);
