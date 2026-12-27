// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Owner save trial entry. The shipped src/main.ts with Level 3 open to every player and no purchase
// service: the closest no-network equivalent of the web edition. Local disposable builds only.
import '../../../../../src/styles.css';
import '../../../../../src/ui/app-shell.css';
import '../../../../../src/app/application.css';
import '../../../../../src/ui/styles/layout.css';
import '../../../../../src/ui/styles/frame.css';
import '../../../../../src/ui/styles/title.css';
import '../../../../../src/ui/styles/commands.css';
import '../../../../../src/ui/styles/windows.css';
import '../../../../../src/ui/styles/dialogue.css';
import '../../../../../src/ui/styles/targets.css';
import { createIntroductionApplication } from '../../../../../src/app/application.ts';

const host = document.querySelector('main');
if (host === null) throw new Error('The application host is missing.');
createIntroductionApplication(host, undefined, { ownsLevelThree: () => true });
