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
import { lanternMotion } from '../../../../src/presentation/wilderness/focal-motion.ts';
import { createLanternScene } from '../../../../src/presentation/wilderness/lantern-scene.ts';

const preview = mountLanterns(document.querySelector('main')!, { scene: createLanternScene({ decorate: lanternMotion }) });
window.addEventListener('pagehide', event => { if (!event.persisted) preview.dispose(); });
