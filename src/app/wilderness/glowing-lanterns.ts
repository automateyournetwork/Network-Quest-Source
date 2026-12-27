// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { lanternMotion } from '../../presentation/wilderness/focal-motion.ts';
import { createLanternScene } from '../../presentation/wilderness/lantern-scene.ts';
import { decorateLanternImages, referencePortrait } from '../../presentation/wilderness/reference-images.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { withLanternText } from '../../ui/wilderness/room-text.ts';
import { lanternJoined, mountLanterns } from './W21.ts';
import type { GuestContext } from './guest-room.ts';
import { createLanternTalk } from './lantern-talk.ts';
export { lanternTools } from './W21.ts';

export function dock(ctx: GuestContext, field: FieldworkHost) {
  const talk = createLanternTalk(() => lanternJoined(field), { portrait: referencePortrait });
  const scene = createLanternScene({ decorate(stage) {
    const motion = lanternMotion(stage);
    const layers = decorateLanternImages(stage);
    return { ...motion, dispose() { layers.dispose(); motion.dispose?.(); } };
  } });
  const close = mountLanterns(ctx, field, withLanternText({ scene, talk }, 'picture'));
  return () => { talk.dispose(); close?.(); };
}
