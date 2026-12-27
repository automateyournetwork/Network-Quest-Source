// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHallTalk } from '../../../../src/app/wilderness/hall-talk.ts';
import { hallMotion } from '../../../../src/presentation/wilderness/focal-motion.ts';
import { createHallScene } from '../../../../src/presentation/wilderness/hall-scene.ts';
import type { createReferenceAudio } from '../../../../src/presentation/wilderness/reference-audio.ts';
import { decorateHallImages, referencePortrait } from '../../../../src/presentation/wilderness/reference-images.ts';
import { withHallText } from '../../../../src/ui/wilderness/room-text.ts';
import { mountHall } from './W05.ts';

export function mount(host: HTMLElement, sound: ReturnType<typeof createReferenceAudio>) {
  const talk = createHallTalk({ portrait: referencePortrait, speak: sound.speak });
  const scene = createHallScene({ decorate(stage) {
    const motion = hallMotion(stage), art = decorateHallImages(stage);
    return { ...motion, dispose() { art.dispose(); motion.dispose(); } };
  } });
  const leave = mountHall(host, sound.wrap(withHallText({ scene, talk }, 'picture')));
  return () => { talk.dispose(); leave(); };
}
