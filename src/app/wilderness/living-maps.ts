// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { hallMotion } from '../../presentation/wilderness/focal-motion.ts';
import { createHallScene } from '../../presentation/wilderness/hall-scene.ts';
import { decorateHallImages, referencePortrait } from '../../presentation/wilderness/reference-images.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { withHallText } from '../../ui/wilderness/room-text.ts';
import { mountHall } from './W05.ts';
import type { GuestContext } from './guest-room.ts';
import { createHallTalk } from './hall-talk.ts';

export function hearing(ctx: GuestContext, field: FieldworkHost) {
  const talk = createHallTalk({ portrait: referencePortrait });
  const scene = createHallScene({ decorate(stage) {
    const motion = hallMotion(stage);
    const layers = decorateHallImages(stage);
    return { ...motion, dispose() { layers.dispose(); motion.dispose(); } };
  } });
  const close = mountHall(ctx, field, withHallText({ scene, talk }, 'picture'));
  return () => { talk.dispose(); close?.(); };
}
