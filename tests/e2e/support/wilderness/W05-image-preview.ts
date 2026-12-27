// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import '../../../../src/styles.css';
import '../../../../src/ui/app-shell.css';
import '../../../../src/app/application.css';
import '../../../../src/ui/styles/layout.css';
import '../../../../src/ui/styles/frame.css';
import '../../../../src/ui/styles/commands.css';
import '../../../../src/ui/styles/windows.css';
import '../../../../src/ui/styles/targets.css';
import { mountHall } from './W05.ts';
import { createHallScene } from '../../../../src/presentation/wilderness/hall-scene.ts';
import { createHallTalk } from '../../../../src/app/wilderness/hall-talk.ts';
import { decorateHallImages, referencePortrait } from '../../../../src/presentation/wilderness/reference-images.ts';

const talk = createHallTalk({ portrait: referencePortrait });
const scene = createHallScene({ decorate: decorateHallImages });
const teardown = mountHall(document.querySelector('main')!, { talk, scene });
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  talk.dispose();
  teardown();
});
