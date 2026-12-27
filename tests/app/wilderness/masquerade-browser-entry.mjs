// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable local field trip. Only gameplay can install the bridge and village proofs.
import { mountMasquerade } from '../../../src/app/wilderness/W08.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { roadGate } from '../../../src/state/wilderness/gates.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { game, segment } from './road-campaign.ts';

const host = game();
host.arrive();
host.move('W08');
const reader = createWildernessImageReader();
const room = { id: 'W08', title: 'The Masquerade of RIP the Second', compactTitle: 'Masquerade',
  toolText: {
    inventory: 'A domino mask cutter and an invitation fan.',
    notebook: 'Read the prince’s failed attempts and both walks.',
    compendium: 'Summy folds a pair of adjoining networks.',
    party: 'Photon lights the dance floor.',
  },
  mount(ctx) {
    let dispose = mountMasquerade(ctx, host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { journal, proofs } = segment(read.snapshot);
      return { proof: proofs['spec007:O08'], rows: journal.evidence.filter(e => e.subjectId === 'spec007:O08'),
        installs: host.state.installs, open: roadGate(read.snapshot.episodes.spec007.activeRun, 'spec007:W09').open };
    };
    window.retire = () => host.move('W07');
    window.revisit = () => {
      dispose();
      host.move('W09');
      host.move('W08');
      dispose = mountMasquerade(ctx, host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'), [room], room);
