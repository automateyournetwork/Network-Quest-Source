// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Unchanged Iron City portrait, CH02. See docs/evidence/spec007/T006/provenance.md.
import seal from '../../../../public/assets/spec002/images/portraits/arp-seal.webp?inline';
import { createLanternTalk } from '../../../../src/app/wilderness/lantern-talk.ts';
import { mountLanterns } from './W21.ts';

const talk = createLanternTalk((): boolean => preview.room.joined, {
  portrait: id => id === 'spec002:ASSET-PORTRAIT-arp-seal' ? seal : undefined,
});
const preview = mountLanterns(document.querySelector('main')!, { talk });
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  talk.dispose();
  preview.dispose();
});
