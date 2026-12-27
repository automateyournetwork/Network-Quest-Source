// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parliamentTools, mountParliament } from '../../../src/app/wilderness/W14.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { segment } from './road-campaign.ts';
import { toBazaar } from './bazaar-campaign.ts';

const host = await toBazaar(new URL(location.href).searchParams.get('accord'));
host.move('W14');
const reader = createWildernessImageReader();
const room = { id:'W14', title:'The Parliament of a Thousand Paths', compactTitle:'Parliament', toolText:parliamentTools,
  mount(ctx) {
    let dispose = mountParliament(ctx,host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal,proofs,choices } = segment(read.snapshot);
      return { proof:proofs['spec007:O14'], rows:journal.evidence.filter(e => e.subjectId === 'spec007:O14'),
        accord:choices['spec007:EW-B1']?.option ?? null, installs:host.state.installs };
    };
    window.retire = () => host.move('W16');
    window.revisit = () => {
      dispose();
      host.move('W13');
      host.move('W14','atlas');
      dispose = mountParliament(ctx,host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'), [room], room);
