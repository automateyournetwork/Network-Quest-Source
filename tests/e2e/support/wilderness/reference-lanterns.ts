// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createLanternTalk } from '../../../../src/app/wilderness/lantern-talk.ts';
import { lanternMotion } from '../../../../src/presentation/wilderness/focal-motion.ts';
import { createLanternScene } from '../../../../src/presentation/wilderness/lantern-scene.ts';
import type { createReferenceAudio } from '../../../../src/presentation/wilderness/reference-audio.ts';
import { decorateLanternImages, referencePortrait } from '../../../../src/presentation/wilderness/reference-images.ts';
import { withLanternText } from '../../../../src/ui/wilderness/room-text.ts';
import { mountLanterns } from './W21.ts';

export function mount(host: HTMLElement, sound: ReturnType<typeof createReferenceAudio>) {
  const talk = createLanternTalk((): boolean => current.room.joined, { portrait: referencePortrait, speak: sound.speak });
  const scene = createLanternScene({ decorate(stage) {
    const motion = lanternMotion(stage), art = decorateLanternImages(stage);
    return { ...motion, dispose() { art.dispose(); motion.dispose?.(); } };
  } });
  const current = mountLanterns(host, sound.wrap(withLanternText({ scene, talk }, 'picture')));
  return () => { talk.dispose(); current.dispose(); };
}
