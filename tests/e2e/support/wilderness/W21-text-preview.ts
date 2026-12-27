// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createLanternTalk } from '../../../../src/app/wilderness/lantern-talk.ts';
import { mountLanterns } from './W21.ts';

import { withLanternText } from '../../../../src/ui/wilderness/room-text.ts';

const talk = createLanternTalk((): boolean => preview.room.joined);
const preview = mountLanterns(document.querySelector('main')!, withLanternText({ talk }));
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  talk.dispose();
  preview.dispose();
});
