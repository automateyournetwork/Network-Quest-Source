// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { mountTemples } from '../../../src/app/wilderness/W12.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { segment } from './road-campaign.ts';
import { templeHost } from './temples-campaign.ts';

const choice = new URL(location.href).searchParams.get('accord');
const host = templeHost(choice);
const reader = createWildernessImageReader();
const room = { id: 'W12', title: 'The Lost Temples of IS-IS', compactTitle: 'Lost Temples',
  toolText: {
    inventory: 'The rubbing press can lift a copy of each carving.',
    notebook: 'Use Isidora to review the route and stale attempts.',
    compendium: 'Isidora the Ibis separates the area address from the system ID.',
    party: 'The Sphinx can lose her outside connections and keep a local neighbour.',
  },
  mount(ctx) {
    let dispose = mountTemples(ctx, host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal, proofs, choices } = segment(read.snapshot);
      return { proof: proofs['spec007:O12'], rows: journal.evidence.filter(e => e.subjectId === 'spec007:O12'),
        accord: choices['spec007:EW-B1']?.option ?? null, installs: host.state.installs };
    };
    window.retire = () => host.move('W13');
    window.revisit = () => {
      dispose();
      host.move('W13');
      host.move('W12', 'atlas');
      dispose = mountTemples(ctx, host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'), [room], room);
