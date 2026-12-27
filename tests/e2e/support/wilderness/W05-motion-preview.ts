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

import { hallMotion } from '../../../../src/presentation/wilderness/focal-motion.ts';
import { createHallScene } from '../../../../src/presentation/wilderness/hall-scene.ts';

const teardown = mountHall(document.querySelector('main')!, { scene: createHallScene({ decorate: hallMotion }) });
window.addEventListener('pagehide', e => { if (!e.persisted) teardown(); });
