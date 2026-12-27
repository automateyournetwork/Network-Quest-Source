// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { harborDoor } from '../../state/wilderness/follow-up.ts';
import type { VerdictOption } from '../../state/wilderness/verdict.ts';
import { lessMotion } from './motion.ts';
import { beside } from './portraits.ts';
import type { VoiceCue } from './sound/voice.ts';
import './crossing.css';

/** The Great Crossing cliffhanger, staged at the end of the W24 debrief.
 *
 * It is a labeled FUTURE BOUNDARY. The Layer 4 realm does not exist in this
 * build, so nothing here is playable, scored or simulated, and nothing here
 * promises it. It only shows what the Quartermaster already logged (the F2
 * lead): the bundles that arrived, the one that did not, and a question left
 * blank. The verdict, the record, the save and the debrief are complete before
 * this runs. A skip, a missing file or a slow file leaves the words as they
 * were, and nothing here records or changes anything. */

/** The bundle log the Quartermaster keeps (F2), in the order it arrived. */
export const bundles = { received: [1, 3, 4, 3], missing: [2], duplicate: [3], question: 'Who makes sure everything arrives?' } as const;

export interface Scene { readonly id: string; readonly title: string; readonly words: readonly string[]; readonly voice?: string }
const ship: Scene = { id: 'ship', title: 'The ship beyond the breakwater',
  words: ['The Quartermaster’s ship rides at anchor beyond the breakwater, lamps lit.',
    '“No sailing orders yet,” calls the Quartermaster. “The Great Crossing belongs to another voyage. Your work here can be complete today.”'] };
const net: Scene = { id: 'bundles', title: 'The bundle net',
  words: ['The Quartermaster hangs the net of numbered pockets. Bundles 1, 3, 4 and 3 again came in. Bundle 2 never did, and 3 came twice.'],
  voice: 'missing-bundle' };
const blank = (closure: boolean): Scene => ({ id: 'question', title: 'The blank line',
  words: [bundles.question, closure
    ? 'The line stays blank, and so does your report’s open question. The ship marks the same boundary after a Responsible Closure.'
    : 'Your dispatch stands as signed. What you did not test stays blank in the Quartermaster’s log, and so does this line.'] });
/** The scenes for a verdict. Only the last scene's second sentence differs. */
export const scenes = (option: VerdictOption): readonly Scene[] => [ship, net, blank(option === 'spec007:EW-E4')];

/** What the label says, in every scene and on every verdict. */
export const label = {
  badge: 'Future boundary · Layer ' + harborDoor.layer + ' · not in this build',
  promise: 'There is nothing to play, unlock or buy here. It changes no verdict, record or save, and the debrief above is complete without it.',
} as const;

export interface Progress { readonly seen: number; readonly skipped: boolean }
export const start: Progress = { seen: 1, skipped: false };
export const visible = (p: Progress, total: number) => p.skipped ? total : Math.max(1, Math.min(p.seen, total));
export const finished = (p: Progress, total: number) => p.skipped || p.seen >= total;
export const next = (p: Progress, total: number): Progress => ({ seen: Math.min(visible(p, total) + 1, total), skipped: p.skipped });
export const skip = (p: Progress): Progress => ({ ...p, skipped: true });

const voices = Object.values(import.meta.glob<readonly VoiceCue[]>('./sound/voices-?.json', { eager: true, import: 'default' }))
  .flat().filter(cue => cue.roomId === 'spec007:W24');
export const voice = (name: string) => voices.find(cue => cue.id === 'spec007:VOICE-W24-' + name);

/** A drawn net with four pockets. Decoration only: the list beside it says the same. */
const netPicture = () => {
  const pocket = (n: number, label: string, kind: string) => '<g class="pocket ' + kind + '" transform="translate(' + (20 + n * 52) + ' 36)">' +
    '<rect width="44" height="40" rx="6"/>' + (label ? '<text x="22" y="27" text-anchor="middle">' + label + '</text>' : '') + '</g>';
  return '<svg viewBox="0 0 260 100" focusable="false" aria-hidden="true"><path class="rope" d="M10 20 H250 M24 20 L24 36 M76 20 L76 36 M128 20 L128 36 M180 20 L180 36"/>' +
    pocket(0, '1', 'got') + pocket(1, '', 'gap') + pocket(2, '3', 'got') + pocket(3, '4', 'got') +
    '<g class="pocket got twice" transform="translate(206 70) scale(.5)"><rect width="44" height="40" rx="6"/><text x="22" y="27" text-anchor="middle">3</text></g></svg>';
};

/** The crossing belongs to one open reading window. Leaving it stops any line
 * the player started from here. Coming back shows the scenes where they were. */
export function createCrossing(doc: Document) {
  const memory = new Map<string, Progress>(), cleanups = new Set<() => void>();
  let lines = 0;
  const text = <K extends keyof HTMLElementTagNameMap>(tag: K, words = '', className = '') => {
    const node = doc.createElement(tag);
    node.textContent = words;
    if (className) node.className = className;
    return node;
  };
  const press = (words: string, act: () => void, className = '') => {
    const b = text('button', words, className);
    b.type = 'button';
    b.onclick = act;
    return b;
  };

  /** Asks the room's own Voices list to play the installed line, so its volume,
   * file checks and time limits stay the list's. With no list, the words stand. */
  function hear(cue: VoiceCue, words: HTMLElement, gone: Set<() => void>) {
    const box = text('div', '', 'nq-crossing-sound'), status = text('p');
    status.setAttribute('role', 'status');
    const find = () => {
      const row = [...doc.querySelectorAll<HTMLElement>('.nq-room-voices li')].find(li => li.querySelector('p')?.textContent === cue.caption) ?? null;
      return { go: row?.querySelector('button') ?? null, row };
    };
    const button = press('Hear this line', () => {
      const { go, row } = find();
      if (!go) { status.textContent = 'This sound is not available here. Read the words instead.'; return; }
      const busy = () => row?.dataset['state'] === 'playing' || row?.dataset['state'] === 'loading';
      if (go.disabled && !busy()) { status.textContent = 'Its volume is off. Raise it under Sound and reading, or read the words.'; return; }
      const report = () => {
        const state = row?.dataset['state'] ?? '';
        button.textContent = busy() ? 'Stop this line' : 'Hear this line';
        status.textContent = ({ loading: 'Loading the sound. Read the words meanwhile.', playing: 'Playing.', stopped: '',
          unavailable: 'The sound did not load. The words are the whole scene.' } as Record<string, string>)[state] ?? '';
      };
      go.click();
      if (row) {
        const watch = new MutationObserver(report);
        watch.observe(row, { attributes: true, attributeFilter: ['data-state'] });
        gone.add(() => { watch.disconnect(); if (busy()) go.click(); });
      }
      report();
    });
    words.id = 'nq-crossing-line-' + ++lines;
    button.setAttribute('aria-describedby', words.id);
    if (!doc.querySelector('.nq-room-voices')) button.hidden = true;
    box.append(button, status);
    return box;
  }

  function scene(item: HTMLElement, s: Scene, gone: Set<() => void>) {
    const head = text('h4', s.title);
    item.append(head, ...s.words.map(w => text('p', w)));
    if (s.id === 'bundles') {
      const list = text('ol', '', 'nq-crossing-log');
      list.setAttribute('aria-label', 'Bundles in the order they arrived');
      for (const n of bundles.received) list.append(text('li', 'Bundle ' + n));
      const gap = text('p', 'Missing: bundle ' + bundles.missing[0] + '. Seen twice: bundle ' + bundles.duplicate[0] + '.', 'nq-crossing-gap');
      item.append(list, gap);
      const cue = s.voice ? voice(s.voice) : undefined;
      if (cue) {
        const who = text('strong', cue.speaker), words = text('p', cue.caption, 'nq-crossing-quote');
        item.append(...beside(doc, cue.speaker, 'W24', who, words), hear(cue, words, gone));
      }
    }
    if (s.id === 'question') {
      const line = text('p', '', 'nq-crossing-blank');
      line.setAttribute('aria-hidden', 'true');
      item.append(line);
    }
  }

  function mount(box: HTMLElement, option: VerdictOption) {
    const list = scenes(option), total = list.length, gone = new Set<() => void>();
    const root = text('section', '', 'nq-crossing');
    root.dataset['ending'] = box.dataset['ending'] ?? '';
    root.dataset['future'] = 'true';
    root.dataset['playable'] = String(harborDoor.playable);
    const title = text('h3', 'The Great Crossing · Future boundary');
    title.id = 'nq-crossing-title-' + ++lines;
    root.setAttribute('aria-labelledby', title.id);
    const badge = text('p', label.badge, 'nq-crossing-badge'), promise = text('p', label.promise, 'nq-crossing-promise');
    const art = text('div', '', 'nq-crossing-art');
    art.setAttribute('aria-hidden', 'true');
    art.innerHTML = netPicture();
    const beats = text('ol', '', 'nq-crossing-beats');
    const items = list.map(s => { const li = text('li', '', 'nq-crossing-beat'); li.tabIndex = -1; scene(li, s, gone); return li; });
    beats.append(...items);
    const status = text('p', '', 'nq-crossing-count');
    status.setAttribute('role', 'status');
    const controls = text('div', '', 'nq-crossing-controls');
    let progress = memory.get(root.dataset['ending']!) ?? start;
    const calm = () => {
      const view = doc.defaultView;
      root.dataset['calm'] = String(!view || lessMotion(root, view.matchMedia('(prefers-reduced-motion: reduce)').matches));
    };
    function paint(focus: 'none' | 'first' | 'last') {
      memory.set(root.dataset['ending']!, progress);
      const shown = visible(progress, total), over = finished(progress, total);
      items.forEach((item, i) => { item.hidden = i >= shown; });
      art.hidden = shown < 2;
      status.textContent = over ? 'All ' + total + ' scenes of the crossing shown.' : 'Crossing scene ' + shown + ' of ' + total;
      root.dataset['done'] = String(over);
      advance.hidden = leave.hidden = over;
      calm();
      if (focus === 'last') items[shown - 1]?.focus({ preventScroll: true });
      if (focus === 'first') items[0]?.focus({ preventScroll: true });
    }
    const advance = press('Next crossing scene', () => { progress = next(progress, total); paint(finished(progress, total) ? 'last' : 'none'); }, 'nq-crossing-next');
    const leave = press('Skip the crossing', () => { progress = skip(progress); paint('first'); }, 'nq-crossing-skip');
    controls.append(advance, leave);
    root.append(title, badge, promise, art, beats, status, controls);
    root.addEventListener('keydown', event => {
      if (event.key !== 'ArrowRight' || event.repeat || event.altKey || event.ctrlKey || event.metaKey || advance.hidden) return;
      if ((event.target as HTMLElement).localName !== 'button') return;
      event.preventDefault();
      advance.click();
    });
    paint('none');
    box.append(root);
    const stopAll = () => { for (const f of gone) f(); gone.clear(); };
    cleanups.add(stopAll);
    const watcher = new MutationObserver(() => {
      if (root.isConnected && root.closest('dialog')?.open !== false) return;
      watcher.disconnect();
      stopAll();
      cleanups.delete(stopAll);
    });
    queueMicrotask(() => {
      calm();
      const home = root.closest('dialog');
      if (home) watcher.observe(home, { attributes: true, attributeFilter: ['open'], childList: true });
    });
  }
  return { mount, dispose() { for (const f of cleanups) f(); cleanups.clear(); } };
}
export type Crossing = ReturnType<typeof createCrossing>;
