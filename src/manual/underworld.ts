// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { initialLocation } from '../../content/spec001/world.json';
import { chapters } from './chapters';
import { createAtlas } from './atlas';
import { renderBench } from './bench';
import { bindReader } from './reader';
import { manualEdition } from './edition';

if (manualEdition() === 'desktop') document.getElementById('open-game')?.remove();

bindReader('underworld', initialLocation.roomId, createAtlas, [
  ...chapters.slice(0, 2),
  'atlas',
  ...chapters.slice(2, 3),
  { id: 'bench', title: 'The inspection bench', section: 'Fieldcraft', render: renderBench },
  ...chapters.slice(3),
]);
