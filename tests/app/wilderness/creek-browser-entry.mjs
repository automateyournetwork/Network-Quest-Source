// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Loopback-only adapter. X1 and O04 come from playing the bridge.
import { mountCreek } from '../../../src/app/wilderness/W07.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { game, segment } from './road-campaign.ts';

const host = game();
host.arrive();
host.move('W05');
host.move('W07');
const reader = createWildernessImageReader();
const room = { id: 'W07', title: 'Ripley’s Crooked Creek', compactTitle: 'Crooked Creek',
  toolText: {
    inventory: 'A paddle turns a single round at a time.',
    notebook: 'Use Ripley to review the count and stale attempts.',
    compendium: 'Ripley passes on distances without a mask.',
    party: 'Count Downula keeps TTL candles for each probe.',
  },
  mount(ctx) {
    let dispose = mountCreek(ctx, host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal, proofs } = segment(read.snapshot);
      return { proof: proofs['spec007:O07'], rows: journal.evidence.filter(e => e.subjectId === 'spec007:O07'),
        installs: host.state.installs };
    };
    window.retire = () => host.move('W05');
    window.revisit = () => {
      dispose();
      host.move('W08');
      host.move('W07', 'atlas');
      dispose = mountCreek(ctx, host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'), [room], room);
