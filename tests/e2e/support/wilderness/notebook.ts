// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { isDiagnosticRoom } from '../../../../src/app/wilderness/content-error.ts';
import type { GuestTools } from '../../../../src/app/wilderness/guest-room.ts';
import { readFieldBook } from '../../../../src/state/wilderness/notebook.ts';
import { fieldNotebook } from '../../../../src/ui/wilderness/notebook.ts';

export const tools: GuestTools = {
  notebook({ room, ctx, entries, visited }, opener, support) {
    if (!isDiagnosticRoom(room)) return;
    const book = readFieldBook(visited.filter(isDiagnosticRoom), entries);
    ctx.open('Notebook', fieldNotebook(ctx.doc, book, room, support), opener);
  },
};
