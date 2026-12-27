// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { mountRoad } from '../../../src/app/wilderness/W06.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { segment } from './road-campaign.ts';
import { wanCampaign } from './wan-campaign.ts';

const host = wanCampaign(location.search === '?visit'), reader = createWildernessImageReader();
const history = s => JSON.stringify([s.episodes.spec001,s.episodes.spec002,s.outcomeHistory,s.player,s.notebook]);
const before = history(host.current());
const room = { id:'W06', title:'The Stone Road of Sir Static', compactTitle:'Stone Road',
  toolText:{ inventory:'A tether reel.', notebook:'Use the loan wheel for X8, or the drawbridge for the road.',
    compendium:'Biff listens to his neighbour.', party:'The Black Hole awaits a fair hearing.' },
  mount(ctx) {
    let dispose = mountRoad(ctx,host);
    window.report = () => {
      const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (read.status !== 'ready' || history(read.snapshot) !== before) throw Error('Invalid campaign or earlier change');
      const { proofs,journal } = segment(read.snapshot);
      const ticket = journal.evidence.find(e => e.id === proofs['spec007:X8']);
      return { road:!!proofs['spec007:O06'], ticket:ticket?.sourceRoomId ?? null, installs:host.state.installs };
    };
    window.revisit = () => {
      dispose();
      host.move('W08');
      host.move('W06','atlas');
      dispose = mountRoad(ctx,host);
    };
    window.unmountRoom = () => dispose();
  },
};
mountGuestFieldwork(document.querySelector('main'),[room],room);
