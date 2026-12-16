// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { canopyExchange, type BowlLine, type BowlSpeaker } from '../state/canopy-dialogue';
import type { CanopyLeaf, CanopyReading } from '../state/canopy-reading';
import { containWindowTab, isPlainShortcut, preventHeldActivation } from './accessibility';
import { canopyImage } from './canopy-art-index';
import tree from './canopy-tree.svg?url';
import switchmaster from './canopy-switchmaster.svg?url';
import './canopy-dialogue.css';

const portraits: Record<BowlSpeaker, string> = { tree, switchmaster };

export function mountCanopyDialogue(room: HTMLElement, signal: AbortSignal) {
  const doc = room.ownerDocument;
  function add<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, name: string) {
    const node = doc.createElement(tag);
    node.className = 'canopy-' + name;
    parent.append(node);
    return node;
  }

  const bowl = add('dialog', room, 'conversation');
  bowl.setAttribute('aria-label', 'Speaking bowl');
  const pane = add('div', bowl, 'transcript');
  pane.tabIndex = 0;
  pane.setAttribute('role', 'region');
  pane.setAttribute('aria-label', 'Current dialogue line');
  const portrait = add('img', pane, 'portrait');
  portrait.alt = '';
  const paintings = { tree: canopyImage('tree'), switchmaster: canopyImage('switchmaster') };
  const drawings = { ...portraits };
  let speakerId: BowlSpeaker = 'tree';
  portrait.addEventListener('error', () => {
    // The next visit retries the original source with a fresh image cache key.
    const again = '?retry=' + crypto.randomUUID();
    if (portrait.getAttribute('src') === paintings[speakerId]) {
      paintings[speakerId] = canopyImage(speakerId) + again;
      portrait.src = drawings[speakerId];
    } else {
      drawings[speakerId] = portraits[speakerId] + again;
      portrait.hidden = true;
    }
  }, { signal });
  const context = add('div', pane, 'context');
  const live = add('div', pane, 'voice');
  live.id = 'canopy-voice';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-atomic', 'true');
  bowl.setAttribute('aria-describedby', live.id);
  const speaker = add('h2', live, 'speaker');
  const words = add('p', live, 'speech');
  const keys = add('div', bowl, 'dialogue-keys');
  const position = add('span', keys, 'progress');
  function control(action: string, suffix: string, press: () => void) {
    const button = add('button', keys, 'dialogue-key');
    button.type = 'button';
    button.append(action);
    add('span', button, 'full-label').textContent = suffix;
    button.setAttribute('aria-label', action + suffix);
    button.addEventListener('click', press, { signal });
    return button;
  }
  const next = control('Next', ' dialogue line', () => show(index + 1));
  next.autofocus = true;
  next.setAttribute('aria-keyshortcuts', 'ArrowRight');
  control('Skip', ' dialogue', close).setAttribute('aria-keyshortcuts', 'Escape');
  control('Replay', ' dialogue', () => { show(0); next.focus(); });

  let lines: BowlLine[] = [], index = 0;
  const edge = add('span', position, 'more');
  function indicateOverflow() {
    edge.textContent = pane.scrollHeight - pane.clientHeight > pane.scrollTop + 1 ? ' ↓ More' : '';
  }
  const resize = new ResizeObserver(indicateOverflow);
  resize.observe(pane);
  resize.observe(live);
  pane.addEventListener('scroll', indicateOverflow, { signal });
  // One cue per complete caption. The next cue replaces it, null stops it.
  function cue(detail: BowlLine | null) {
    room.dispatchEvent(new CustomEvent('nq:canopy-line', { bubbles: true, detail }));
  }
  function close() {
    if (!bowl.open) return;
    cue(null);
    bowl.close();
  }
  function show(at: number) {
    if (at < 0) return;
    const line = lines[at];
    if (!line) return close();
    index = at;
    bowl.dataset['lineId'] = line.id;
    speaker.textContent = line.name;
    words.textContent = '“' + line.text + '”';
    position.replaceChildren((at + 1) + ' / ' + lines.length, edge);
    const last = at === lines.length - 1;
    next.firstChild!.textContent = last ? 'Close' : 'Next';
    next.lastChild!.textContent = last ? ' dialogue' : ' dialogue line';
    next.setAttribute('aria-label', next.textContent);
    portrait.hidden = room.dataset['mode'] !== 'illustrated';
    if (!portrait.hidden) {
      speakerId = line.speaker;
      portrait.src = paintings[speakerId];
    }
    if (!bowl.open) bowl.showModal();
    pane.scrollTop = 0;
    indicateOverflow();
    cue(line);
  }
  bowl.addEventListener('cancel', event => { event.preventDefault(); close(); }, { signal });
  bowl.addEventListener('keydown', event => {
    preventHeldActivation(event);
    containWindowTab(event, bowl);
    if (!isPlainShortcut(event)) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      show(index + (event.key === 'ArrowRight' ? 1 : -1));
      return;
    }
    // Return the same keystroke to the room for a new verb, port or notebook.
    const key = event.key.toUpperCase();
    if (/^[A-Z0-9]$/.test(key) && room.querySelector(
      'button[aria-keyshortcuts="' + key + '"]:not([hidden],:disabled,dialog *)',
    )) close();
  }, { signal });
  signal.addEventListener('abort', () => { resize.disconnect(); close(); }, { once: true });

  return {
    open(view: CanopyReading, leaf: CanopyLeaf, opener: HTMLButtonElement) {
      lines = canopyExchange(view, leaf.id);
      context.textContent = 'Talk · ' + leaf.name + ' ' + leaf.id + ' · VLAN ' + view.vid + ' · Cost ' + leaf.end.receivingCost + ' per end';
      opener.focus(); // Native dialog restoration includes pointer activation.
      show(0);
    },
  };
}
