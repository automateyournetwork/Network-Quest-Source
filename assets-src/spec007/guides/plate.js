// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// The actual client cameras and library. Empty targets keep the atlas free of UI chrome.
import { stage } from '../../../src/presentation/wilderness/scenery/renderer.ts';
import '../../../src/presentation/wilderness/scenery/room.css';
import { createHallScene } from '../../../src/presentation/wilderness/hall-scene.ts';
import { createLanternScene } from '../../../src/presentation/wilderness/lantern-scene.ts';
import { decorateHallImages, decorateLanternImages } from '../../../src/presentation/wilderness/reference-images.ts';
import { hallMotion, lanternMotion } from '../../../src/presentation/wilderness/focal-motion.ts';
import '../../../src/app/wilderness/W21.css';

const host = document.querySelector('#plate');
const places = names => Object.fromEntries(names.split(' ').map(key => [key, document.createElement('button')]));
const id = location.search.slice(1);
async function show() {
  if (id === 'W05') {
    host.parentElement.className = 'nq-hall nq-hall-placed';
    host.className = 'nq-hall-render';
    createHallScene({ decorate(s) { decorateHallImages(s); return hallMotion(s); } })(host, places('rib fib rack desk press'));
  } else if (id === 'W21') {
    host.parentElement.className = 'w21-room';
    host.className = 'w21-stage';
    createLanternScene({ decorate(s) { decorateLanternImages(s); return lanternMotion(s); } })(host, places('shoal shell buoy canopy sewing mirror dock'));
  } else {
    await stage(id, host, {}, new AbortController().signal, () => { throw Error('Context lost'); }, () => 'entry');
  }
}
show().catch(error => { document.body.innerText = String(error); throw error; });
