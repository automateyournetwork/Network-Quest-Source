// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import book from '../../../content/spec007/practices.json' with { type: 'json' };
import { appendAddressText } from '../../ui/wilderness/address-groups.ts';
import type { GuestContext } from './guest-room.ts';
import './practice.css';

/** A small, finite rehearsal. Only read-only evidence and the next choices
 * cross this boundary. No campaign, ticket, journal, clock or callbacks. */
export interface PracticePage {
  readonly heading: string;
  readonly lines: readonly string[];
  readonly strip?: readonly string[];
  readonly actions?: Readonly<Record<string, PracticePage>>;
}

export function practiceButton(ctx: Pick<GuestContext, 'doc' | 'open'>, opener: HTMLElement,
  room: keyof typeof book.rooms, start: () => PracticePage | null) {
  const { doc } = ctx;
  const item = book.rooms[room];
  const title = 'Practice · ' + item.title;
  const control = (label: string, act: () => void) => {
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = () => { if (button.isConnected && opener.isConnected) act(); };
    return button;
  };
  function show(step: PracticePage | null, first = false) {
    const sheet = doc.createElement('section');
    sheet.className = 'nq-practice';
    sheet.dataset['practice'] = item.id;
    sheet.dataset['prop'] = item.propId;
    const line = (text: string) => {
      const p = doc.createElement('p');
      appendAddressText(p, text);
      sheet.append(p);
    };
    const heading = doc.createElement('h3');
    heading.textContent = item.prop + ' · ' + (step?.heading ?? 'Missing reading');
    sheet.append(heading);
    if (first && step) line(item.prompt);
    if (step?.strip) {
      const strip = doc.createElement('ol');
      for (const text of step.strip) {
        const part = doc.createElement('li');
        appendAddressText(part, text);
        strip.append(part);
      }
      sheet.append(strip);
    }
    if (step) step.lines.forEach(line);
    else line('The practice copy is incomplete. Try loading it again or go back to the room. Your work is safe.');
    const choices = doc.createElement('div');
    for (const [label, next] of Object.entries(step?.actions ?? {})) choices.append(control(label, () => show(next)));
    choices.append(control('Retry practice', begin));
    sheet.append(choices);
    line('Take your time. Practice leaves your progress unchanged. Exit with Back to room or Escape.');
    // Each reading reuses the frame’s native dialog, focus handling and exit.
    ctx.open(title, sheet, opener);
  }
  function begin() { show(start(), true); }
  const button = control(title, begin);
  button.className = 'nq-practice-open';
  return button;
}
