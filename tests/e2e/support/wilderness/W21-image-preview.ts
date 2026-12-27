// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import '../../../../src/styles.css';
import '../../../../src/ui/app-shell.css';
import '../../../../src/app/application.css';
import '../../../../src/ui/styles/layout.css';
import '../../../../src/ui/styles/frame.css';
import '../../../../src/ui/styles/commands.css';
import '../../../../src/ui/styles/windows.css';
import '../../../../src/ui/styles/targets.css';
import { mountLanterns } from './W21.ts';
import { createLanternScene } from '../../../../src/presentation/wilderness/lantern-scene.ts';
import { createLanternTalk } from '../../../../src/app/wilderness/lantern-talk.ts';
import { decorateLanternImages, referencePortrait } from '../../../../src/presentation/wilderness/reference-images.ts';

const talk = createLanternTalk((): boolean => preview.room.joined, { portrait: referencePortrait });
const scene = createLanternScene({ decorate: decorateLanternImages });
const preview = mountLanterns(document.querySelector('main')!, { talk, scene });
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  talk.dispose();
  preview.dispose();
});
