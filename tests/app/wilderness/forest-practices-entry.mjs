// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable room host. Walk the gates and sign EW-B1 in the Observatory
// before checking a signed return. Never install prepared proofs.
import { mountObservatory, observatoryTools } from '../../../src/app/wilderness/W09.ts';
import { mountCouncil, councilTools } from '../../../src/app/wilderness/W10.ts';
import { mountPass, passTools } from '../../../src/app/wilderness/W11.ts';
import { mountTemples } from '../../../src/app/wilderness/W12.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { city, segment } from './road-campaign.ts';
import { toCanopy } from './observatory-campaign.ts';
import { toCouncil } from './council-campaign.ts';
import { toPass } from './pass-campaign.ts';

const choice = new URL(location.href).searchParams.get('accord');
const id = location.hash.slice(1);
const source = choice === 'Link-State' ? city('span') : choice === 'DUAL' ? city('courier') : undefined;
const host = id === 'W11' ? await toPass(choice, source) : id === 'W09' && !choice
  ? toCanopy() : await toCouncil(choice, source);
if (id === 'W09' && choice || id === 'W12') host.move(id);
const [title, compactTitle, show, toolText] = {
  W09: ['The Observatory', 'Observatory', mountObservatory, observatoryTools],
  W10: ['The Council of Area Zero', 'Council', mountCouncil, councilTools],
  W11: ['The Valley of DUALity', 'DUALity', mountPass, passTools],
  W12: ['The Lost Temples of IS-IS', 'Lost Temples', mountTemples, {
    inventory: 'The rubbing press can lift a copy of each carving.',
    notebook: 'Use Isidora to review the route and stale attempts.',
    compendium: 'Isidora the Ibis separates the area address from the system ID.',
    party: 'The Sphinx can lose her outside connections and keep a local neighbour.',
  }],
}[id];
const room = { id, title, compactTitle, toolText, mount: ctx => show(ctx, host) };
mountGuestFieldwork(document.querySelector('main'), [room], room);
const reader = createWildernessImageReader();
window.report = () => {
  const raw = JSON.stringify(host.current());
  const image = reader.readNative(new TextEncoder().encode(raw));
  if (image.status !== 'ready') throw Error(image.status);
  const { choices, proofs } = segment(image.snapshot);
  return { raw, installs: host.state.installs, accord: choices['spec007:EW-B1']?.option ?? null,
    proof: proofs['spec007:O' + id.slice(1)] ?? null };
};
