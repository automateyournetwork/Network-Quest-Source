// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { CrewJob, prepareDispatch } from '../state/canopy';
import { containWindowTab } from './accessibility';
import './canopy-dispatch.css';

// Riveted span, wax seal and the shift bell. The engraving is decorative.
// All three have ordinary, independent text on the switch or the order.
export function engraving(doc: Document, mark: CrewJob['option'] | 'bell') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 48 36');
  svg.setAttribute('aria-hidden', 'true');
  function cut(d: string, fill: string, stroke = '#10191e', width = 1.6) {
    const path = doc.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', fill);
    path.setAttribute('stroke', stroke);
    path.setAttribute('stroke-width', String(width));
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
  }
  if (mark === 'span-works') {
    cut('M3 31V12h7v19zm35 0V12h7v19z', '#ac653a');
    cut('M4 19Q24-9 44 19v6Q24-2 4 25z', '#fda54a');
    cut('M12 22v-8m7 8V10m10 12V10m7 12v-8', 'none', '#ffe4a1', 2);
    cut('M1 21h46v5H1zm2-11h7v6H3zm35 0h7v6h-7z', '#ffdc88');
    cut('M4 31h40', 'none', '#74dfcc', 2);
  } else if (mark === 'courier-escort') {
    cut('M7 6h38v24H7z', '#f6c880');
    cut('M7 29l17-14 20 14M7 6l18 14L45 6z', '#ffedb9', '#844426');
    cut('M30 19a5 5 0 1 0 0 .1z', '#d06038');
    cut('M1 12h10M4 18h11M1 24h8', 'none', '#80ebd4', 2.8);
  } else {
    cut('M19 29a5 5 0 1 0 10 0V5a5 4 0 0 0-10 0z', '#ffdc88');
    cut('M8 26C16 21 8 7 24 6c16 1 8 15 16 20v3H8z', '#c67d36');
    cut('M9 24h30v4H9zM16 22l2-8 4-4-2 12z', '#ffeab0', '#ffbc56', 1);
    cut('M9 9l-4-4m3 10H2m37-6 4-4m-3 10h6', 'none', '#ffc461', 2);
  }
  return svg;
}

export function createDispatchBoard(doc: Document, state: ReturnType<typeof prepareDispatch>,
  review: (job: CrewJob) => HTMLButtonElement) {
  if (!state) return;
  const board = doc.createElement('section');
  board.className = 'canopy-dispatch';
  board.setAttribute('aria-label', 'Crew dispatch');
  const label = doc.createElement('strong');
  if (state.kind === 'ready') {
    label.append(engraving(doc, 'bell'), 'One crew');
    board.append(label);
    for (const job of state.assignments) {
      const button = review(job);
      // With enlarged text even a sliver of the seal can satisfy native
      // keyboard scrolling. Keep the whole label in the city viewport.
      button.onfocus = () => button.scrollIntoView({ block:'nearest', behavior:'instant' });
      const mount = doc.createElement('div'), station = doc.createElement('small');
      mount.className = 'canopy-switch';
      station.id = 'station-' + job.option;
      station.textContent = job.destination;
      button.setAttribute('aria-describedby', station.id);
      button.prepend(engraving(doc, job.option));
      mount.append(button, station);
      board.append(mount);
    }
  } else {
    label.setAttribute('role', 'status');
    label.tabIndex = -1;
    if (state.kind === 'signed') {
      const name = doc.createElement('span');
      name.textContent = 'Signed charter · ' + state.job.name;
      label.append(engraving(doc, state.job.option), name, state.job.destination);
    } else {
      label.textContent = 'Crew waiting. Recheck the return reading for this setup before signing.';
    }
    board.append(label);
  }
  return board;
}

type Order = { kind: 'crew'; job: CrewJob }
  | { kind: 'verdict'; crew: string; isolation: boolean }
  | { kind: 'replay' };

/** A single paper and pair of handles for every binding decision, including
 * Replay Iron City when it is opened away from the Hall or the Postern. */
export function showCityOrder(order: Order, dialog: HTMLDialogElement, warning: HTMLElement,
  back: HTMLButtonElement, confirm: HTMLButtonElement) {
  const doc = dialog.ownerDocument;
  dialog.className = order.kind === 'crew' ? 'canopy-order' : 'canopy-order hall-signature';
  const paper = doc.createElement('div'), heading = doc.createElement('h2');
  paper.tabIndex = 0;
  paper.id = 'canopy-dispatch-terms';
  paper.setAttribute('role', 'region');
  paper.setAttribute('aria-label', order.kind === 'crew' ? 'Crew order and replay terms' :
    order.kind === 'verdict' ? 'Verdict and replay terms' : 'Replay terms');
  paper.append(heading);
  if (order.kind === 'crew') {
    const { job } = order;
    heading.append(engraving(doc, job.option), job.name);
    const place = doc.createElement('strong'), terms = doc.createElement('p'), costs = doc.createElement('p'), replay = doc.createElement('p');
    place.textContent = 'Send the only crew to ' + job.destination + '?';
    terms.textContent = job.order;
    costs.className = 'canopy-closure';
    costs.textContent = job.closure;
    replay.textContent = 'To choose differently, replay Iron City from Threshold Customs (C01) and repeat the lessons.';
    paper.append(place, costs, terms, replay);
  } else if (order.kind === 'verdict') {
    heading.append(engraving(doc, order.crew === 'span-works' ? 'span-works' : 'courier-escort'), confirm.textContent + '?');
    const record = doc.createElement('strong');
    record.className = 'canopy-closure';
    record.textContent = (order.crew === 'span-works' ? 'Span Works' : 'Courier Escort') +
      (order.isolation ? ' · Isolation order' : ' · Signing rules out The Closed Postern.');
    paper.append(record);
  } else {
    heading.append(engraving(doc, 'bell'), 'Replay Iron City?');
  }
  paper.append(warning);
  if (order.kind === 'verdict') {
    const help = doc.createElement('p');
    help.textContent = 'To change settings without signing, choose Back to preparation, then Close, or press Escape twice. '
      + 'Adjust Sound and reading or Scene, then reopen the Messenger station (6) and review the order again.';
    paper.append(help);
  }
  // Refer to the visible lines in reading order. Referencing the named
  // region itself gives the dialog only its short navigation label.
  const lines = Array.from(paper.children, (line, index) => {
    line.id ||= paper.id + '-' + index;
    return line.id;
  });
  dialog.setAttribute('aria-describedby', lines.join(' '));
  const actions = doc.createElement('footer');
  actions.append(back, confirm);
  // The paper scrolls independently of Back. Keep a cue even with a hidden
  // system scrollbar and when enlarged type reduces the visible area.
  const edge = doc.createElement('div');
  edge.className = 'canopy-paper-edge';
  edge.setAttribute('aria-hidden', 'true');
  const cue = () => {
    const more = paper.scrollHeight - paper.clientHeight;
    const top = paper.scrollTop + 1 >= more;
    edge.textContent = more <= 1 ? '' : order.kind === 'crew'
      ? top ? 'Scroll up ↑' : 'Scroll for more ↓'
      : top ? 'Top ↑' : 'More ↓';
  };
  dialog.append(paper, edge, actions);
  const observer = new ResizeObserver(cue);
  observer.observe(paper);
  paper.addEventListener('scroll', cue);
  // Reversing a native scroll near an edge can drop the next keystroke.
  // Jump to the requested line without changing focus or the decision.
  paper.addEventListener('keydown', event => {
    if (doc.activeElement !== paper || event.defaultPrevented || event.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        (event.key !== 'Home' && event.key !== 'End') || paper.scrollHeight <= paper.clientHeight) return;
    event.preventDefault();
    paper.scrollTo({ top: event.key === 'Home' ? 0 : paper.scrollHeight, behavior: 'instant' });
  });
  dialog.addEventListener('keydown', event => containWindowTab(event, dialog));
  dialog.addEventListener('close', () => observer.disconnect(), { once: true });
}

/** Touch engines can send two separate single clicks in a double tap. Keep
 * the affirmative handle clear of the opener, even after scrolling. */
export function clearReviewSwitch(dialog: HTMLDialogElement, open: HTMLButtonElement, confirm: HTMLButtonElement) {
  const from = open.getBoundingClientRect(), to = confirm.getBoundingClientRect();
  const gap = 8;
  if (from.bottom + gap > to.top && from.top - gap < to.bottom &&
      from.right + gap > to.left && from.left - gap < to.right) {
    dialog.classList.add('canopy-upper-handles');
  }
}
