// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { publicPaths } from '../../../config.ts';
import type { PresentationSettings } from '../../../state/types.ts';
import { duckEvent, mayStart } from '../sound/begin.ts';
import { createMusicPlayer, musicFiles, type MusicCue, type MusicState } from './player.ts';
import type { WildernessVerdict } from '../../../state/wilderness/campaign-types.ts';
import './score.css';

type Verdict = WildernessVerdict['option'];

// Include only the two installed player indexes. Never import the source
// inventory, desk, stem files or the G3 audition register into the game.
const books = import.meta.glob<readonly MusicCue[]>('./cues-?.json', { eager: true, import: 'default' });
const book = [...books['./cues-1.json'] ?? [], ...books['./cues-2.json'] ?? []];

/** This panel moves to the installed scene. A speculative mount, a failed
 * trip or a scenic preview cannot open a music session or change the cue. */
export function createExpeditionScore(doc: Document) {
  const element = doc.createElement('section');
  element.className = 'nq-expedition-score';
  element.setAttribute('aria-label', 'Expedition score');
  const title = doc.createElement('h3'), status = doc.createElement('p'), caption = doc.createElement('p');
  status.setAttribute('role', 'status');
  const button = (action: () => void) => {
    const control = doc.createElement('button');
    control.type = 'button';
    control.onclick = action;
    return control;
  };
  const toggle = button(() => {
    declined = false;
    if (player.state === 'stopped' || player.state === 'unavailable') player.play();
    else player.stop();
  });
  const pause = button(() => player.pause());
  const replay = button(() => { declined = false; player.play(); });
  replay.textContent = 'Replay music';
  const controls = doc.createElement('div');
  controls.append(toggle, pause, replay);
  element.append(title, status, controls, caption);
  let level = 0, settings: PresentationSettings | undefined, declined = false;
  function paint(clip: MusicCue | undefined, state: MusicState) {
    element.hidden = !clip;
    element.dataset['state'] = state;
    element.dataset['clip'] = clip?.id ?? '';
    title.textContent = clip?.title ?? '';
    caption.textContent = clip?.caption ?? '';
    const paused = state === 'paused';
    const active = paused || state === 'playing';
    const refreshing = state === 'loading' && (doc.activeElement === pause || doc.activeElement === replay);
    if (!active && !refreshing && (doc.activeElement === pause || doc.activeElement === replay)) toggle.focus();
    pause.hidden = replay.hidden = !active && !refreshing;
    pause.textContent = paused ? 'Resume music' : 'Pause music';
    toggle.disabled = !level;
    toggle.textContent = state === 'unavailable' ? 'Retry music' : state === 'stopped' ? 'Play music' : 'Stop music';
    status.textContent = !level ? 'Raise Music volume to play.' : ({
      stopped: declined ? 'Your browser held the music back. Press Play music to hear it.'
        : 'Music is off. Press Play to hear the score as you travel.',
      loading: 'Loading music…',
      playing: clip?.loop === false ? 'This piece plays once and then stops.'
        : player.quiet ? 'Music follows you between rooms, started quietly. Press Replay music for the full level.'
        : 'Music follows you between rooms.',
      paused: 'Music paused.',
      unavailable: 'Music unavailable. Retry or keep playing in silence.',
    })[state];
  }
  const player = createMusicPlayer(doc, musicFiles(publicPaths.gameBase), paint, () => { declined = true; paint(selected, player.state); });
  const lower = (event: Event) => player.duck((event as CustomEvent<boolean>).detail);
  doc.addEventListener(duckEvent, lower);
  let selected: MusicCue | undefined, room = '';
  // A signed ending has its own cue in the harbor. Everywhere else, and
  // before a signature, the room cue plays. Never infer a verdict here.
  function select(verdict: Verdict | null) {
    const here = book.filter(clip => clip.roomIds.includes(room));
    selected = here.find(clip => clip.event === verdict) ?? here.find(clip => clip.event === 'room');
    player.choose(selected);
    paint(selected, player.state);
  }
  return {
    arrive(host: HTMLElement, roomId: string, verdict: Verdict | null = null) {
      room = roomId;
      host.prepend(element);
      select(verdict);
    },
    /** The current run's recorded verdict, or null. Safe to repeat after any
     * field update. Changes the cue only when the signature changes it. */
    signed(verdict: Verdict | null) { select(verdict); },
    /** Begin pressed: start the score quietly, once, unless a setting says no.
     * A refusal by the browser leaves Play. Call after arrive. */
    begin() {
      if (!selected || player.state !== 'stopped' || !mayStart(doc, settings, level)) return;
      declined = false;
      player.play(0, true);
    },
    applySettings(values: PresentationSettings) {
      const { musicVolume, captions } = values;
      settings = values;
      caption.hidden = !captions;
      if (level === musicVolume) return;
      level = musicVolume;
      player.levelTo(level);
      paint(selected, player.state);
    },
    dispose() {
      doc.removeEventListener(duckEvent, lower);
      player.dispose();
      element.remove();
    },
  };
}
