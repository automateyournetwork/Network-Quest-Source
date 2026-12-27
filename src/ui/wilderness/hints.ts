// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { canReadHint, levels, readHint, type Assistance, type HintLevel, type HintPage } from '../../state/wilderness/hints.ts';
import { containWindowTab, isPlainShortcut } from '../accessibility.ts';
import type { FieldJournal } from '../../state/wilderness/field-journal.ts';
import { onExplicitActivation, separateConfirmation } from './activation.ts';
import { appendAddressText } from './address-groups.ts';
import './hints.css';

const labels = { method: 'Method', worked: 'Worked step', answer: 'Answer' };

/** A second native dialog keeps the exact draft, caret, reader and return target
 * in place. The isolated G1 exercise owns local history. Connected rooms
 * use the admitted segment. Each opening starts covered. */
export function createFieldHints(journal?: FieldJournal) {
  let history: readonly Assistance[] = [];
  return (opener: HTMLElement, page: HintPage | null, openedBy?: MouseEvent) => {
    if (!opener.isConnected) return;
    let expected = journal?.read();
    if (journal) history = journal.history();
    let decline: (() => void) | undefined;
    const doc = opener.ownerDocument;
    function node<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
      const el = doc.createElement(tag);
      el.textContent = text;
      return el;
    }
    function button(label: string, action: (trigger: MouseEvent) => void) {
      const control = node('button', label);
      control.type = 'button';
      control.onclick = event => { if (control.isConnected && dialog.open) action(event); };
      return control;
    }
    const dialog = node('dialog');
    dialog.className = 'nq-field-hints';
    dialog.setAttribute('aria-label', 'Field hints');
    function close() {
      dialog.close();
      dialog.remove();
      if (opener.isConnected) opener.focus();
    }
    const header = node('header'), heading = node('h2', 'Field hints');
    heading.tabIndex = -1;
    const back = button('Back', close);
    back.setAttribute('aria-keyshortcuts', 'Escape');
    header.append(heading, back);
    dialog.append(header);

    const past = node('details'), summary = node('summary'), list = node('ol');
    function refreshHistory() {
      summary.textContent = 'Help history · ' + history.length;
      list.replaceChildren();
      for (const { room, title, attempt, level } of [...history].reverse()) {
        list.append(node('li', [room, 'Attempt ' + attempt, title, labels[level]].join(' · ')));
      }
    }
    past.append(summary, node('p', 'The first time you read each hint is recorded here. Only fieldwork changes your proof and the Atlas.'), list);
    refreshHistory();
    if (page) {
      const question = page;
      const topic = node('p', page.room + ' · Attempt ' + page.attempt);
      topic.className = 'nq-hint-topic';
      dialog.append(topic, node('h3', page.title));
      const rows = levels.map((level, i) => {
        const row = node('div'), reply = node('div');
        row.className = 'nq-hint-step';
        const control = node('button', 'Show ' + labels[level].toLowerCase());
        control.type = 'button';
        if (level === 'answer') control.onclick = event => {
          if (control.isConnected && dialog.open && canReadHint(history, question, level)) confirm(event);
        };
        else onExplicitActivation(control, (_, event) => show(level, false, event));
        const number = node('span', String(i + 1));
        number.setAttribute('aria-hidden', 'true');
        control.prepend(number);
        row.append(control, reply);
        dialog.append(row);
        return { level, control, reply };
      });
      function select(active?: HintLevel) {
        decline = undefined;
        for (const { control, level, reply } of rows) {
          control.disabled = !canReadHint(history, question, level);
          control.setAttribute('aria-expanded', String(active === level));
          reply.replaceChildren();
        }
        return rows.find(row => row.level === active)?.reply;
      }
      function show(level: HintLevel, confirmed = false, trigger?: MouseEvent) {
        const result = readHint(history, question, level, confirmed);
        if (!result || !dialog.isConnected || !dialog.open || !opener.isConnected) return;
        if (journal && (!expected || journal.read() !== expected ||
          !journal.disclose({ ...question, level }))) {
          const message = node('p', 'The journal changed. Reopen your current fieldwork before asking for help.');
          message.setAttribute('role', 'status');
          select(level)!.append(message);
          return;
        }
        expected = journal?.read();
        if (result.history !== history) {
          history = result.history;
          refreshHistory();
        }
        const text = node('p');
        text.tabIndex = -1;
        text.className = 'nq-hint-text';
        appendAddressText(text, result.text);
        select(level)!.append(text);
        text.focus({ preventScroll: true });
        // Long answers at enlarged text must start at the first line.
        text.scrollIntoView({ behavior: 'instant', block: text.offsetHeight > dialog.clientHeight - 48 ? 'start' : 'nearest' });
        // A newly unlocked step must not receive a second tap meant for this one.
        for (const row of rows.slice(levels.indexOf(level) + 1)) {
          if (!row.control.disabled) separateConfirmation(row.control, trigger);
        }
      }
      function confirm(trigger: MouseEvent) {
        const panel = select('answer')!;
        decline = () => { select(); rows[2]!.control.focus(); };
        const cancel = button('Cancel', decline);
        const reveal = node('button', 'Reveal answer');
        reveal.type = 'button';
        onExplicitActivation(reveal, () => {
          if (decline && panel.contains(reveal)) show('answer', true);
        });
        panel.append(node('p', 'Reveal the answer for this step? You can still try it yourself.'), cancel, reveal);
        cancel.focus();
        separateConfirmation(reveal, trigger);
      }
      select();
    } else dialog.append(node('p', 'This page is missing. Go back to your fieldwork or try another stop in Game.'));
    dialog.append(past);
    const escape = () => decline ? decline() : close();
    dialog.addEventListener('cancel', event => { event.preventDefault(); escape(); });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Escape' && isPlainShortcut(event)) { event.preventDefault(); escape(); }
      else containWindowTab(event, dialog);
    });
    (opener.closest('.nq-game') ?? doc.body).append(dialog);
    dialog.showModal();
    dialog.scrollTop = 0;
    heading.focus({ preventScroll: true });
    // Ask can come from Notebook, a field reader or the Game menu.
    for (const step of dialog.querySelectorAll<HTMLButtonElement>('.nq-hint-step > button:enabled')) {
      separateConfirmation(step, openedBy);
    }
  };
}
