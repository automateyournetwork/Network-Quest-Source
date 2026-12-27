// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { mountObservatory, observatoryTools } from '../../../src/app/wilderness/W09.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { rows09, toCanopy } from './observatory-campaign.ts';
import { segment } from './road-campaign.ts';

const host = toCanopy(), reader = createWildernessImageReader();
const room = { id: 'W09', title: 'The Observatory', compactTitle: 'Observatory',
  toolText: observatoryTools,
  mount(ctx) {
    let dispose = mountObservatory(ctx, host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready') throw Error(read.status);
      const { choices, proofs } = segment(read.snapshot);
      return { proof: proofs['spec007:O09'], rows: rows09(read.snapshot),
        installs: host.state.installs, accord: choices['spec007:EW-B1'] };
    };
    window.retire = () => host.move('W08');
    window.revisit = () => {
      dispose();
      host.move('W08');
      host.move('W09');
      dispose = mountObservatory(ctx, host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'), [room], room);
