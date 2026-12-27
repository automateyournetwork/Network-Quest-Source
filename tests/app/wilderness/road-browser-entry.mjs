// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Local frame adapter only. Direct and IC-E1 both play the bridge before W06.
import { mountRoad } from '../../../src/app/wilderness/W06.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { city, game, rows, segment } from './road-campaign.ts';

const host = game(location.search === '?span' ? city('span') : undefined);
host.arrive();
const reader = createWildernessImageReader();
const room = { id: 'W06', title: 'The Stone Road of Sir Static', compactTitle: 'Stone Road',
  toolText: {
    inventory: 'A tether reel keeps Gary’s test on its own path.',
    notebook: 'Use the drawbridge for the current readings and stale attempts.',
    compendium: 'Biff listens to the adjacent peer.',
    party: 'The Black Hole awaits a fair hearing.',
  },
  mount(ctx) {
    let dispose = mountRoad(ctx, host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      return { proof: segment(read.snapshot).proofs['spec007:O06'], rows: rows(read.snapshot), installs: host.state.installs };
    };
    window.retire = () => host.move('W05');
    window.revisit = () => {
      dispose();
      host.move('W08');
      host.move('W06', 'atlas');
      dispose = mountRoad(ctx, host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'), [room], room);
