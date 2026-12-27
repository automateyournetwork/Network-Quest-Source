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

const teardown = mountHall(document.querySelector('main')!);
window.addEventListener('pagehide', e => { if (!e.persisted) teardown(); });
