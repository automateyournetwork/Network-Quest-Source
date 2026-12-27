// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import book from '../../../content/spec007/quests.json' with { type: 'json' };
import type { QuestJournal } from '../../state/wilderness/quest-journal.ts';
import { appendAddressText } from '../../ui/wilderness/address-groups.ts';
import type { GuestContext } from './guest-room.ts';
import './quest.css';

/** A factory owns a private exercise. Only a player action reaching a
 * completed page may add its own quest ID to the active journal. */
export interface QuestPage {
  readonly heading: string;
  readonly lines: readonly string[];
  readonly actions?: Readonly<Record<string, () => QuestPage | null>>;
  readonly complete?: true;
}

export function questButton(ctx: Pick<GuestContext, 'doc' | 'open'>, opener: HTMLElement,
  quests: QuestJournal, key: keyof typeof book.quests, start: () => QuestPage | null) {
  const { doc } = ctx;
  const item = book.quests[key];
  const title = 'Side quest · ' + item.title;
  function button(label: string, action: () => void) {
    const control = doc.createElement('button');
    control.type = 'button';
    control.textContent = label;
    control.onclick = () => { if (control.isConnected && opener.isConnected) action(); };
    return control;
  }
  function show(page: QuestPage | null, first = false) {
    const sheet = doc.createElement('section');
    sheet.className = 'nq-quest';
    sheet.dataset['quest'] = item.id;
    sheet.dataset['host'] = item.hostId;
    sheet.dataset['prop'] = item.propId;
    const heading = doc.createElement('h3');
    const named = item.title === item.host || item.prop.startsWith(item.host + '’s ');
    heading.textContent = named ? item.prop : item.host + ' · ' + item.prop;
    const step = doc.createElement('strong');
    step.textContent = page?.heading ?? 'Missing reading';
    sheet.append(heading, step);
    function line(copy: string) {
      const p = doc.createElement('p');
      appendAddressText(p, copy);
      sheet.append(p);
    }
    if (first) {
      if (quests.completed(item.id)) line('Already complete · Play again whenever you like.');
      line(item.prompt);
    }
    if (!page) line('This example could not be checked. Retry or return to the room. No progress changed.');
    else page.lines.forEach(line);
    if (page?.complete) {
      const recorded = !first && quests.complete(item.id);
      line(recorded ? 'Side quest complete · Recorded in this expedition’s journal.'
        : 'This result could not be recorded. Return to the room and reopen the quest in your current expedition.');
    }
    const actions = doc.createElement('div');
    for (const [label, next] of Object.entries(page?.actions ?? {})) actions.append(button(label, () => show(next())));
    actions.append(button('Retry quest', begin));
    sheet.append(actions);
    line('Optional · Exit with Back to room or Escape. Your main task stays unchanged.');
    ctx.open(title, sheet, opener);
  }
  function begin() { show(start(), true); }
  const link = button(title + (quests.completed(item.id) ? ' · Complete' : ''), begin);
  link.className = 'nq-quest-open';
  return link;
}
