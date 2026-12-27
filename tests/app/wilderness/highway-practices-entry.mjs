// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disconnect from services. Even a signed revisit must enter via real travel checks.
import { mountPassage, passageTools } from '../../../src/app/wilderness/W17.ts';
import { mountExpress, expressTools } from '../../../src/app/wilderness/W18.ts';
import { mountGates, gatesTools } from '../../../src/app/wilderness/W19.ts';
import { mountKingdoms, kingdomsTools } from '../../../src/app/wilderness/W20.ts';
import { appendDiscoveries, withDiscoveries } from '../../../src/app/wilderness/discoveries.ts';
import { createDiscoveryJournal } from '../../../src/state/wilderness/discoveries.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { city, game, segment } from './road-campaign.ts';
import { toBazaar } from './bazaar-campaign.ts';
import { throughPortal } from './gates-campaign.ts';

const query = new URL(location.href).searchParams, choice = query.get('accord'), id = location.hash.slice(1);
async function arrive() {
  if (query.has('signed')) {
    const host = game(window.signedVisits[choice]);
    host.move(id, 'atlas');
    return host;
  }
  const source = choice === 'Link-State' ? city('span') : choice === 'DUAL' ? city('courier') : undefined;
  const host = await toBazaar(choice, source);
  host.move('W15');
  host.move('W17');
  if (id === 'W18') host.move(id);
  if (id === 'W19' || id === 'W20') throughPortal(host);
  if (id === 'W20') host.move(id);
  return host;
}
const host = await arrive();
const [title, compactTitle, show, toolText] = {
  W17: ['The Labyrinth Beneath the Mountains', 'The Labyrinth', mountPassage, passageTools],
  W18: ['The Legendary Label Express', 'Label Express', mountExpress, expressTools],
  W19: ['The Gates of Hexadecimal', 'The Gates', mountGates, gatesTools],
  W20: ['The Five Kingdoms of Addressing', 'The Kingdoms', mountKingdoms, kingdomsTools],
}[id];
const journal = createDiscoveryJournal(host);
const room = { id, title, compactTitle, toolText, mount: ctx =>
  withDiscoveries(ctx, journal, full => show(full, journal.field)) };
mountGuestFieldwork(document.querySelector('main'), [room], room, {
  compendium: (_, pane) => appendDiscoveries(pane, journal),
});
const reader = createWildernessImageReader();
window.report = () => {
  const raw = JSON.stringify(host.current());
  const image = reader.readNative(new TextEncoder().encode(raw));
  if (image.status !== 'ready') throw Error(image.status);
  const { choices, proofs, journal } = segment(image.snapshot);
  return { raw, installs:host.state.installs, room:host.access.play?.roomId, accord:choices['spec007:EW-B1']?.option ?? null,
    verdict:choices['spec007:EW-B2']?.option ?? null, proof:!!proofs['spec007:O' + id.slice(1)],
    passage:!!proofs['spec007:O17'], tenant:!!proofs['spec007:X4'], messenger:!!proofs['spec007:X6'],
    finds:journal.discoveryIds, quests:journal.completedQuestIds };
};
