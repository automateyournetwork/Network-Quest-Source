// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// A disposable guest walk. Both road gates, optional signature and earned
// discoveries go through their ordinary handlers. There is no service.
import { mountBazaar, bazaarTools } from '../../../src/app/wilderness/W13.ts';
import { mountParliament, parliamentTools } from '../../../src/app/wilderness/W14.ts';
import { mountMinistry, ministryTools } from '../../../src/app/wilderness/W15.ts';
import { mountConcert, concertTools } from '../../../src/app/wilderness/W16.ts';
import { appendDiscoveries, withDiscoveries } from '../../../src/app/wilderness/discoveries.ts';
import { createDiscoveryJournal } from '../../../src/state/wilderness/discoveries.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { city, segment } from './road-campaign.ts';
import { toBazaar } from './bazaar-campaign.ts';

const choice = new URL(location.href).searchParams.get('accord');
const id = location.hash.slice(1);
const source = choice === 'Link-State' ? city('span') : choice === 'DUAL' ? city('courier') : undefined;
const host = await toBazaar(choice, source);
if (id === 'W16') host.move('W14');
if (id !== 'W13') host.move(id);
const [title, compactTitle, show, toolText] = {
  W13: ['The Border Gateway Bazaar', 'Bazaar', mountBazaar, bazaarTools],
  W14: ['The Parliament of a Thousand Paths', 'Parliament', mountParliament, parliamentTools],
  W15: ['The Ministry of Magical Transportation', 'Ministry', mountMinistry, ministryTools],
  W16: ['The Forest of a Thousand Echoes', 'Forest of Echoes', mountConcert, concertTools],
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
  return { raw, installs: host.state.installs, accord: choices['spec007:EW-B1']?.option ?? null,
    proof: proofs['spec007:O' + id.slice(1)] ?? null, ticket:proofs['spec007:X5'] ?? null,
    finds:journal.discoveryIds };
};
