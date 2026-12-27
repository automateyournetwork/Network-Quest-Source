// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { GuestTools } from '../../../../src/app/wilderness/guest-room.ts';
import { hintPage } from '../../../../src/app/wilderness/hints.ts';
import { createFieldHints } from '../../../../src/ui/wilderness/hints.ts';

export const tools: GuestTools = {
  hints() {
    const open = createFieldHints();
    return (opener, source, trigger) => open(opener, hintPage(source), trigger);
  },
};
