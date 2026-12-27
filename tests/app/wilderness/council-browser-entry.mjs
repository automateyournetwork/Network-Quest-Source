// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { mountCouncil, councilTools } from '../../../src/app/wilderness/W10.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { segment } from './road-campaign.ts';
import { toCouncil } from './council-campaign.ts';

const choice = new URL(location.href).searchParams.get('accord');
const host = await toCouncil(choice);
const reader = createWildernessImageReader();
const room = { id:'W10',title:'The Council of Area Zero',compactTitle:'Council',toolText:councilTools,
  mount(ctx) {
    let dispose = mountCouncil(ctx,host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal,proofs,choices } = segment(read.snapshot);
      return { proof:proofs['spec007:O10'],rows:journal.evidence.filter(e => e.subjectId === 'spec007:O10'),
        accord:choices['spec007:EW-B1']?.option ?? null,installs:host.state.installs };
    };
    window.retire = () => host.move('W12');
    window.revisit = () => {
      dispose();
      host.move('W12');
      host.move('W10','atlas');
      dispose = mountCouncil(ctx,host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'),[room],room);
