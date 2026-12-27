// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createFieldJournal } from '../../state/wilderness/field-journal.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { fieldJournalPage } from '../../ui/wilderness/field-journal.ts';
import { createFieldHints } from '../../ui/wilderness/hints.ts';
import type { GuestTools } from './guest-room.ts';
import { hintPage } from './hints.ts';

/** Create once per installed playable room. Pass field to the existing
 * party, discovery and room adapters. Share the same tools with Notebook,
 * the Game menu and individual readers that request contextual help. */
export function createCampaignNotebook(host: FieldworkHost, clue = '') {
  const journal = createFieldJournal(host);
  const tools: Pick<GuestTools, 'hints' | 'notebook'> = {
    hints() {
      const open = createFieldHints(journal);
      return (opener, source, trigger) => open(opener, hintPage(source), trigger);
    },
    notebook(view, opener, support) {
      const { question } = support;
      const page = fieldJournalPage(view.ctx.doc, journal, {
        ...support, clue, question: hintPage(question), entries: view.entries,
        ...(question && 'revision' in question && { revision: question.revision }),
      });
      view.ctx.open('Notebook', page, opener);
    },
  };
  return { field: journal.field, tools, dispose: journal.dispose };
}
