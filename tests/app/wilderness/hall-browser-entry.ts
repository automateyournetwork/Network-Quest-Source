// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable host for the campaign room. No service, writer or answer injection.
import { mountHall, room } from '../../../src/app/wilderness/W05.ts';
import type { GuestRoom } from '../../../src/app/wilderness/guest-room.ts';
import { createHallTalk } from '../../../src/app/wilderness/hall-talk.ts';
import { hallMotion } from '../../../src/presentation/wilderness/focal-motion.ts';
import { createHallScene } from '../../../src/presentation/wilderness/hall-scene.ts';
import { createReferenceAudio } from '../../../src/presentation/wilderness/reference-audio.ts';
import { decorateHallImages, referencePortrait } from '../../../src/presentation/wilderness/reference-images.ts';
import { createWildernessAtlas, wildernessAtlasView } from '../../../src/ui/wilderness/atlas.ts';
import { withHallText } from '../../../src/ui/wilderness/room-text.ts';
import { tools } from '../../e2e/support/wilderness/hints.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { campaign, courierStart, read, rows } from './hall-campaign.ts';

const game = campaign(location.search === '?courier' ? courierStart() : undefined);
game.bridge();
const root = document.querySelector('main')!;
let leave: () => void;
function enter() {
  const sound = createReferenceAudio('W05', () => undefined);
  const talk = createHallTalk({ portrait: referencePortrait, speak: sound.speak });
  const scene = createHallScene({ decorate(stage) {
    const motion = hallMotion(stage), art = decorateHallImages(stage);
    return { ...motion, dispose() { art.dispose(); motion.dispose(); } };
  } });
  let dispose: (() => void) | undefined;
  const installed: GuestRoom = { ...room, mount(ctx) {
    // A conflicting diagnostic origin must never select the campaign branch.
    dispose = mountHall({ ...ctx, origin: location.search === '?courier' ? 'direct' : 'IC-E2' }, game,
      sound.wrap(withHallText({ scene, talk }, 'picture')));
  } };
  const frame = mountGuestFieldwork(root, [installed], installed, {
    ...tools,
    notebook({ ctx }, opener) {
      const atlas = createWildernessAtlas(document, {
        current: () => ({ snapshot: game.current(), activity: game.current().episodes.spec007.activeRun!.safeState }),
        travel: game.access.travel, load: async () => 'failed',
        install() { throw Error('This harness stages no other scenes'); },
      });
      ctx.open('Great Atlas', atlas.element, opener, atlas.dispose);
    },
  });
  sound.mount(root);
  leave = () => { talk.dispose(); dispose?.(); frame(); root.replaceChildren(); };
}
Object.assign(window, {
  report() {
    const image = read(game.current());
    return { atlas: wildernessAtlasView(image), rows: rows(image), installs: game.state.installs };
  },
  retire() { game.move('walk', 'W06'); },
  revisit() { leave(); game.move('atlas', 'W05'); enter(); },
  leave() { leave(); },
});
enter();
