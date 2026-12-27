// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { VerdictOption } from '../../state/wilderness/verdict.ts';
import type { MusicCue } from './music/player.ts';
import { createCrossing, type Crossing } from './crossing.ts';
import { lessMotion } from './motion.ts';
import { beside } from './portraits.ts';
import type { VoiceCue } from './sound/voice.ts';
import './endings.css';

/** The staged ending of the W24 hearing (EW-E1 to EW-E4) and its two debriefs.
 *
 * This file only stages what is already recorded. The room has signed the
 * verdict, filed the report and kept the save before anything here runs, and
 * nothing here can change them. Every scene is plain text first. The portrait,
 * the picture, the voice and the music are optional extras on top of it, and a
 * missing or slow file leaves the words exactly as they were. */

type Key = 'road' | 'living' | 'worlds' | 'closure';
export const keys: Readonly<Record<VerdictOption, Key>> = {
  'spec007:EW-E1': 'road', 'spec007:EW-E2': 'living', 'spec007:EW-E3': 'worlds', 'spec007:EW-E4': 'closure',
};

// The words of a spoken scene are the installed voice captions, so the scene
// and the Voices list can never disagree. The score text is the installed cue.
const voices = Object.values(import.meta.glob<readonly VoiceCue[]>('./sound/voices-?.json', { eager: true, import: 'default' }))
  .flat().filter(cue => cue.roomId === 'spec007:W24');
const scores = Object.values(import.meta.glob<readonly MusicCue[]>('./music/cues-?.json', { eager: true, import: 'default' }))
  .flat().filter(cue => cue.roomIds.includes('spec007:W24'));
const voice = (name: string) => voices.find(cue => cue.id === 'spec007:VOICE-W24-' + name);

export interface Beat {
  readonly id: string;
  /** A spoken scene names its installed voice line. The first scene of an
   * ending has no line. The room's own narration is its words. */
  readonly voice?: string;
}
export interface Script {
  readonly id: string;
  readonly title: string;
  readonly picture: string;
  readonly beats: readonly Beat[];
}
const dusk = 'Dusk over the harbor. ';
export const scripts: Readonly<Record<'ending' | 'debrief', Readonly<Record<Key, Script>>>> = {
  ending: {
    road: { id: 'ending-road', title: 'The Long Road Home',
      picture: dusk + 'A row of lamps marks the tracked road while the night watch initials the road book.',
      beats: [{ id: 'narration' }, { id: 'atlas', voice: 'long-road-home' }] },
    living: { id: 'ending-living', title: 'The Living Wilderness',
      picture: dusk + 'A new path grows around the gap, and the reply light answers the buoy.',
      beats: [{ id: 'narration' }, { id: 'atlas', voice: 'living-wilderness' }] },
    worlds: { id: 'ending-worlds', title: 'The Master of Two Worlds',
      picture: dusk + 'The Atlas stands open as a living globe, with two travelers meeting at the last hop.',
      beats: [{ id: 'narration' }, { id: 'nadia', voice: 'master-of-two-worlds' }] },
    closure: { id: 'ending-closure', title: 'The Responsible Closure',
      picture: dusk + 'A report lies in the cedar chest under a gold seal, with one line left blank and its reason written beside it.',
      beats: [{ id: 'narration' }, { id: 'atlas', voice: 'responsible-closure' }] },
  },
  debrief: {
    road: delivery('road'), living: delivery('living'), worlds: delivery('worlds'),
    closure: { id: 'debrief-closure', title: 'Safe debrief · The Responsible Closure',
      picture: 'The Quartermaster’s desk by the water, with a log book open at a line left blank on purpose.',
      beats: [{ id: 'log', voice: 'closure-log' }, { id: 'bundle', voice: 'missing-bundle' }] },
  },
};
function delivery(key: Key): Script {
  return { id: 'debrief-' + key, title: 'Safe debrief',
    picture: 'The Quartermaster’s desk by the water, with a log book and a net of parcels.',
    beats: [{ id: 'log', voice: 'delivery-log' }, { id: 'bundle', voice: 'missing-bundle' }] };
}
/** Every installed voice line each script and its score use, for checks. */
export const spoken = (script: Script) => script.beats.flatMap(b => b.voice ?? []).map(voice);

/** How far a visit has got. This is the whole of the staging logic. */
export interface Progress { readonly seen: number; readonly skipped: boolean }
export const start: Progress = { seen: 1, skipped: false };
export const finished = (p: Progress, total: number) => p.skipped || p.seen >= total;
export const visible = (p: Progress, total: number) => p.skipped ? total : Math.max(1, Math.min(p.seen, total));
export const next = (p: Progress, total: number): Progress => ({ seen: Math.min(visible(p, total) + 1, total), skipped: p.skipped });
/** Skip never discards a scene. It shows every one of them at once. */
export const skip = (p: Progress): Progress => ({ ...p, skipped: true });

const emblems: Readonly<Record<Key | 'desk', string>> = {
  desk: '<rect class="chest" x="50" y="72" width="140" height="8" rx="2"/><path class="lid" d="M70 72 L70 56 Q92 50 110 56 L110 72 Z"/>' +
    '<path class="lid" d="M110 56 Q128 50 150 56 L150 72 L110 72 Z"/><rect class="chest" x="160" y="60" width="12" height="12"/>' +
    '<rect class="chest" x="174" y="64" width="10" height="8"/><circle class="lamp" cx="60" cy="62" r="5"/>',
  road: '<path class="road" d="M10 86 C60 70 90 74 130 62 S200 50 230 44" fill="none"/>' +
    '<circle class="lamp" cx="60" cy="68" r="5"/><circle class="lamp" cx="130" cy="58" r="5"/><circle class="lamp" cx="200" cy="48" r="5"/>',
  living: '<path class="road" d="M10 86 C50 76 80 70 100 64" fill="none"/><path class="road gap" d="M100 64 L140 56" fill="none"/>' +
    '<path class="road grown" d="M100 64 C115 28 150 28 170 52 S210 52 230 44" fill="none"/><circle class="lamp" cx="170" cy="52" r="5"/>',
  worlds: '<circle class="globe" cx="120" cy="56" r="34"/><ellipse class="meridian" cx="120" cy="56" rx="14" ry="34"/>' +
    '<ellipse class="meridian" cx="120" cy="56" rx="34" ry="12"/><circle class="orbit a" cx="120" cy="22" r="5"/><circle class="orbit b" cx="120" cy="90" r="5"/>',
  closure: '<rect class="chest" x="80" y="50" width="80" height="38" rx="4"/><path class="lid" d="M80 50 Q120 22 160 50 Z"/>' +
    '<circle class="seal" cx="120" cy="58" r="8"/>',
};
const paint = (key: Key | 'desk') => '<svg viewBox="0 0 240 100" focusable="false" aria-hidden="true">' +
  '<circle class="sun" cx="196" cy="62" r="14"/>' + emblems[key] + '</svg>';

/** The Great Crossing begins past this line, in T213. The scenes stop here. */
export function crossingBoundary(doc: Document, option: VerdictOption, crossing?: Crossing) {
  const box = doc.createElement('aside'), text = doc.createElement('p');
  box.className = 'nq-ending-boundary';
  box.dataset['slot'] = 'great-crossing';
  box.dataset['ending'] = keys[option];
  box.setAttribute('aria-label', 'Future boundary · The Great Crossing');
  text.textContent = 'Future boundary. The scenes end here. The Great Crossing is another voyage.';
  box.append(text);
  // T213 · THE GREAT CROSSING ATTACHES HERE. The cliffhanger staging in
  // crossing.ts mounts into `box` and may read `option`. Everything above this
  // line is complete without it, and nothing below this line belongs to T212.
  crossing?.mount(box, option);
  return box;
}

/** The scenes belong to one open reading window. Leaving it stops any line the
 * player started from here. Coming back shows the scenes where they were. */
export function createEndings(doc: Document) {
  const memory = new Map<string, Progress>();
  const cleanups = new Set<() => void>();
  const crossing = createCrossing(doc);
  let lines = 0;
  const text = <K extends keyof HTMLElementTagNameMap>(tag: K, words = '', className = '') => {
    const node = doc.createElement(tag);
    node.textContent = words;
    if (className) node.className = className;
    return node;
  };
  const press = (label: string, act: () => void, className = '') => {
    const b = text('button', label, className);
    b.type = 'button';
    b.onclick = act;
    return b;
  };

  /** A button that asks one of the room's own sound panels to play. Those
   * panels keep the volume, the file checks and the time limits. A line the
   * window started stops when the window closes. Music is the journey's own
   * score and keeps playing, as it does everywhere else. */
  function sounding(label: string, panel: string, find: () => { go: HTMLButtonElement | null; row: HTMLElement | null },
    gone: Set<() => void>, closes: boolean) {
    const box = text('div', '', 'nq-ending-sound'), status = text('p');
    status.setAttribute('role', 'status');
    const button = press(label, () => {
      const { go, row } = find();
      if (!go) { status.textContent = 'This sound is not available here. Read the words instead.'; return; }
      const busy = () => row?.dataset['state'] === 'playing' || row?.dataset['state'] === 'loading';
      if (go.disabled && !busy()) { status.textContent = 'Its volume is off. Raise it under Sound and reading, or read the words.'; return; }
      const report = () => {
        const state = row?.dataset['state'] ?? '';
        button.textContent = busy() ? 'Stop' + label.slice(label.indexOf(' ')) : label;
        status.textContent = ({
          loading: 'Loading the sound. Read the words meanwhile.', playing: 'Playing.', stopped: '',
          unavailable: 'The sound did not load. The words are the whole scene.',
        } as Record<string, string>)[state] ?? '';
      };
      go.click();
      if (row) {
        const watch = new MutationObserver(report);
        watch.observe(row, { attributes: true, attributeFilter: ['data-state'] });
        if (closes) gone.add(() => { watch.disconnect(); if (busy()) go.click(); });
      }
      report();
    });
    if (!doc.querySelector(panel)) button.hidden = true;
    box.append(button, status);
    return box;
  }

  function line(cue: VoiceCue, gone: Set<() => void>) {
    const item = text('li', '', 'nq-ending-beat'), who = text('strong', cue.speaker), words = text('p', cue.caption);
    words.className = 'nq-ending-line';
    const hear = sounding('Hear this line', '.nq-room-voices', () => {
      const row = [...doc.querySelectorAll<HTMLElement>('.nq-room-voices li')].find(li => li.querySelector('p')?.textContent === cue.caption) ?? null;
      return { go: row?.querySelector('button') ?? null, row };
    }, gone, true);
    words.id = 'nq-ending-line-' + ++lines;
    hear.querySelector('button')!.setAttribute('aria-describedby', words.id);
    item.append(...beside(doc, cue.speaker, 'W24', who, words), hear);
    return item;
  }

  function score(option: VerdictOption, gone: Set<() => void>) {
    const cue = scores.find(c => c.event === option);
    if (!cue) return null;
    const box = text('div', '', 'nq-ending-score'), words = text('p', 'Music · ' + cue.title + '. ' + cue.caption);
    const play = sounding('Play the music', '.nq-expedition-score', () => {
      const panel = doc.querySelector<HTMLElement>('.nq-expedition-score');
      const go = panel?.dataset['clip'] === cue.id ? panel.querySelector('button') : null;
      return { go, row: panel ?? null };
    }, gone, false);
    box.append(words, play);
    return box;
  }

  function stage(script: Script, option: VerdictOption, narration: HTMLElement | undefined, extra: boolean) {
    const key = keys[option], gone = new Set<() => void>();
    const root = text('section', '', 'nq-ending-stage');
    root.setAttribute('aria-label', script.title + ' · scenes');
    root.dataset['ending'] = key;
    root.dataset['script'] = script.id;
    const art = text('figure', '', 'nq-ending-art'), cap = text('figcaption', script.picture);
    const picture = text('div');
    picture.setAttribute('aria-hidden', 'true');
    picture.innerHTML = paint(script.id.startsWith('debrief') ? 'desk' : key);
    art.append(picture, cap);
    const total = script.beats.length, list = text('ol', '', 'nq-ending-beats');
    const items = script.beats.map(beat => {
      if (!beat.voice) {
        const item = text('li', '', 'nq-ending-beat');
        if (narration) item.append(narration);
        return item;
      }
      const cue = voice(beat.voice);
      // A missing installed line leaves the scene out. The record shows everything else.
      return cue ? line(cue, gone) : text('li', '', 'nq-ending-beat');
    });
    items.forEach(item => { item.tabIndex = -1; });
    list.append(...items);
    const status = text('p', '', 'nq-ending-count');
    status.setAttribute('role', 'status');
    const controls = text('div', '', 'nq-ending-controls');
    let progress = memory.get(script.id) ?? start;
    const music = extra ? score(option, gone) : null;

    const calm = () => {
      const view = doc.defaultView;
      root.dataset['calm'] = String(!view || lessMotion(root, view.matchMedia('(prefers-reduced-motion: reduce)').matches));
    };
    function paintScenes(focus: 'none' | 'first' | 'last') {
      memory.set(script.id, progress);
      const shown = visible(progress, total), over = finished(progress, total);
      items.forEach((item, i) => { item.hidden = i >= shown; });
      status.textContent = over ? 'All ' + total + ' scenes shown.' : 'Scene ' + shown + ' of ' + total;
      root.dataset['done'] = String(over);
      advance.hidden = leave.hidden = over;
      calm();
      if (focus === 'last') items[shown - 1]?.focus({ preventScroll: true });
      if (focus === 'first') items[0]?.focus({ preventScroll: true });
    }
    const advance = press('Next scene', () => {
      progress = next(progress, total);
      paintScenes(finished(progress, total) ? 'last' : 'none');
    }, 'nq-ending-next');
    const leave = press('Skip the scenes', () => {
      progress = skip(progress);
      paintScenes('first');
    }, 'nq-ending-skip');
    controls.append(advance, leave);
    root.append(art, list, ...music ? [music] : [], status, controls);
    // ArrowRight is a second way to step. A held key never runs through the scenes.
    root.addEventListener('keydown', event => {
      if (event.key !== 'ArrowRight' || event.repeat || event.altKey || event.ctrlKey || event.metaKey || advance.hidden) return;
      if ((event.target as HTMLElement).closest('button') && (event.target as HTMLElement).localName !== 'button') return;
      event.preventDefault();
      advance.click();
    });
    paintScenes('none');
    const stopAll = () => { for (const f of gone) f(); gone.clear(); };
    cleanups.add(stopAll);
    // Stop what this window started when it closes. A scene never outlives its window.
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
    return root;
  }

  return {
    /** The O24 record keeps its three paragraphs. The scenes take the second
     * (the ending's own narration) and put the effect and the rest after it. */
    ending(option: VerdictOption, [signed, narration, effect, ...rest]: readonly HTMLElement[]) {
      return [signed!, stage(scripts.ending[keys[option]], option, narration, true), effect!, ...rest];
    },
    /** Both debriefs stop at the labeled boundary, never past it. */
    debrief(option: VerdictOption) {
      const box = doc.createElement('div'), script = scripts.debrief[keys[option]];
      box.className = 'nq-ending-debrief';
      box.append(stage(script, option, undefined, false), crossingBoundary(doc, option, crossing));
      return box;
    },
    dispose() { for (const f of cleanups) f(); cleanups.clear(); crossing.dispose(); },
  };
}
