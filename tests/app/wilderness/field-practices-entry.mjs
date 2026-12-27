// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// A real, connected expedition in a disposable test build. No provider or slot.
import { openWalk } from '../../../docs/evidence/spec007/review/walk-frame.mjs';
import { universesStops } from '../../../docs/evidence/spec007/review/universes-stops.mjs';
import { expressVisit } from '../../../src/app/wilderness/express-visit.ts';
import { harborTools, mountHarbor } from '../../../src/app/wilderness/W24.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { toBazaar } from './bazaar-campaign.ts';
import { throughPortal } from './gates-campaign.ts';
import { city, segment } from './road-campaign.ts';

const query = new URL(location.href).searchParams, accord = query.get('accord');
const reader = createWildernessImageReader();
function verify(image) {
  const value = JSON.stringify(image);
  if (reader.readNative(new TextEncoder().encode(value)).status !== 'ready') throw Error('Invalid expedition');
  return value;
}

async function arrive() {
  if (query.has('signed')) return window.arrivals[accord];
  const host = await toBazaar(accord, accord ? city(accord === 'DUAL' ? 'courier' : 'span') : undefined);
  for (const id of ['W15','W17','W18']) host.move(id);
  const express = expressVisit(host);
  express.advance(window.freight, express.state);
  if (express.advance('file', express.state)?.phase !== 'proven') throw Error('Missing O18');
  express.dispose();
  host.move('W17');
  throughPortal(host);
  host.move('W20');
  host.move('W21');
  return host.current();
}
const image = await arrive();
verify(image);
const read = openWalk([...universesStops, ['spec007:W24',[mountHarbor,'Last Router',harborTools]]], image);
let original;
window.report = remember => {
  const snapshot = read(), raw = verify(snapshot);
  if (remember) original = snapshot;
  else if (original !== snapshot) throw Error('The practice replaced a campaign');
  const { journal, choices, proofs } = segment(snapshot);
  return { raw, room:snapshot.episodes.spec007.activeRun.roomId, finds:journal.discoveryIds,
    accord:choices['spec007:EW-B1']?.option ?? null, verdict:choices['spec007:EW-B2']?.option ?? null,
    completed:Object.keys(proofs), heard:journal.evidence.filter(row => row.subjectId === 'spec007:O24').length };
};
