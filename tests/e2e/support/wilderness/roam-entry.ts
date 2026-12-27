// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Only the in-memory test build selects this entry. The real combined
// application owns the title, account lifecycle, all controls and movement.
import '../../../../src/styles.css';
import '../../../../src/ui/app-shell.css';
import '../../../../src/app/application.css';
import '../../../../src/ui/styles/layout.css';
import '../../../../src/ui/styles/frame.css';
import '../../../../src/ui/styles/title.css';
import '../../../../src/ui/styles/commands.css';
import '../../../../src/ui/styles/windows.css';
import '../../../../src/ui/styles/dialogue.css';
import '../../../../src/ui/styles/targets.css';
import { createIntroductionApplication } from '../../../../src/app/application';
import { createWildernessImageReader } from '../../../../src/state/migrations/wilderness-campaign';

async function open() {
  const reply = await fetch('./earned.json' + location.search);
  // An empty response from the isolated owner preview starts at a clean title.
  const image = reply.status === 204 ? undefined :
    createWildernessImageReader().read(new Uint8Array(await reply.arrayBuffer()));
  if (image && image.status !== 'ready') throw Error('Unverified test adventure');
  const ownsLevelThree = () => reply.headers.get('Test-Level-Three') === 'yes';
  const preview = reply.headers.get('Test-Preview') === 'yes' ? { edition: 'web-preview' as const, ownsLevelThree } : undefined;
  createIntroductionApplication(document.querySelector('main')!, preview, {
    ...(image && { adventure: image.snapshot }), ownsLevelThree,
  });
}
void open().catch(() => {
  const alert = document.createElement('p');
  alert.setAttribute('role', 'alert');
  alert.textContent = 'This local example could not be opened. Return to the review page and choose another route.';
  document.querySelector('main')!.replaceChildren(alert);
});
