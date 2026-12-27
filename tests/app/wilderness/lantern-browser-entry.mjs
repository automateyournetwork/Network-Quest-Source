// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable campaign host. Three actual crossing proofs precede the lanterns.
import { lanternJoined, lanternTools, mountLanterns } from '../../../src/app/wilderness/W21.ts';
import { createLanternTalk } from '../../../src/app/wilderness/lantern-talk.ts';
import { lanternMotion } from '../../../src/presentation/wilderness/focal-motion.ts';
import { createLanternScene } from '../../../src/presentation/wilderness/lantern-scene.ts';
import { createReferenceAudio } from '../../../src/presentation/wilderness/reference-audio.ts';
import { decorateLanternImages, referencePortrait } from '../../../src/presentation/wilderness/reference-images.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { withLanternText } from '../../../src/ui/wilderness/room-text.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { kingdomsHost } from './kingdoms-campaign.ts';
import { segment } from './road-campaign.ts';

const host = kingdomsHost(location.search === '?city' ? 'span' : undefined);
host.move('W21');
const reader = createWildernessImageReader(), root = document.querySelector('main');
const clips = import.meta.glob('/assets-src/spec007/audio/web/W21/*.mp3', { eager: true, import: 'default', query: '?inline' });
function enter() {
  const sound = createReferenceAudio('W21', path => clips['/assets-src/spec007/audio/web/W21/' + path.split('/').pop()]);
  const talk = createLanternTalk(() => lanternJoined(host), { portrait: referencePortrait, speak: sound.speak });
  const scene = createLanternScene({ decorate(stage) {
    const motion = lanternMotion(stage), art = decorateLanternImages(stage);
    return { ...motion, dispose() { art.dispose(); motion.dispose(); } };
  } });
  let dispose;
  const room = { id: 'W21', title: 'The Neighbourhood of Glowing Lanterns', compactTitle: 'Glowing Lanterns',
    toolText: lanternTools, mount(ctx) {
      dispose = mountLanterns(ctx, host, sound.wrap(withLanternText({ scene, talk }, 'picture')));
    } };
  const close = mountGuestFieldwork(root, [room], room);
  sound.mount(root);
  window.leave = () => { talk.dispose(); dispose(); close(); sound.dispose(); root.replaceChildren(); };
}
window.report = () => {
  const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
  if (read.status !== 'ready') throw Error(read.status);
  const { journal, proofs } = segment(read.snapshot);
  return { proof: proofs['spec007:O21'], joined: lanternJoined(host), collection: read.snapshot.episodes.spec007.collection,
    rows: journal.evidence.filter(e => e.subjectId === 'spec007:O21'), installs: host.state.installs };
};
window.retire = () => host.move('W22');
window.revisit = () => { window.leave(); host.move('W21', 'atlas'); enter(); };
enter();
