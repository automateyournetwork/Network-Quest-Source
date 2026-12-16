// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { BowlLine } from '../state/canopy-dialogue';
import type { CanopyReading } from '../state/canopy-reading';
import type { AudioAdapter, AudioCueHandle, AudioState } from './audio';
import tracks from './canopy-cues.json';
import './canopy-audio.css';

type Track = (typeof tracks)[number];
export type CanopyAction = 'catwalk' | 'pin' | 'loss' | 'settled' | 'probe' | 'reply';
export const canopyRoom = 'spec002:C09';

/** Only advancing a loss exercise earns an event. Rewind, replay and a
 * different instance never sound like a new service confirmation. */
export function stepCue(previousStep: number, view: CanopyReading): CanopyAction | null {
  if (previousStep + 1 !== view.step || !['span', 'root'].includes(view.exercise)) return null;
  if (view.confirmed && view.traffic?.reply?.receipt) return 'reply';
  if (view.traffic) return view.traffic.reply ? null : 'probe';
  if (view.step === 1 && !view.root) return 'loss';
  return view.step === 2 && view.root ? 'settled' : null;
}

/** Reject a stale spoken take if any part of an authored line has changed.
 * Never voice a computed reading with a recording from a different case. */
export function spokenCue(line: BowlLine | null) {
  if (!line?.fixed) return undefined;
  return tracks.find(cue => cue.channel === 'voice' && cue.captionId === line.id &&
    cue.speaker === line.speaker && cue.text === line.text);
}

const actionCue = (key: CanopyAction | null) => tracks.find(cue =>
  cue.channel === 'effects' && !cue.loop && cue.file === key);

/** Uses the adventure's adapter and channels. Only discovered tracks appear
 * on the dial. Playback has no access to actions, campaign state or the save. */
export function createCanopyAudio(city: HTMLElement, details: HTMLDetailsElement, adapter: AudioAdapter,
  base: string, initialCaptions: boolean) {
  const doc = city.ownerDocument;
  const events = new AbortController(), { signal } = events;
  const known = new Map<string, { cue: Track; handle: AudioCueHandle }>();
  let captions = initialCaptions;
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, text?: string) => {
    const el = doc.createElement(tag);
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  };
  const player = make('section', details);
  player.className = 'canopy-phonograph';
  player.setAttribute('aria-label', 'Canopy phonograph');
  const label = make('label', player, 'Canopy recording');
  const dial = make('select', label);
  dial.setAttribute('aria-label', 'Canopy recording');
  const words = make('p', player);
  const deck = make('div', player);
  const status = make('small', player);
  status.setAttribute('role', 'status');
  function control(text: string, fn: () => void) {
    const el = make('button', deck, text);
    el.type = 'button';
    el.addEventListener('click', fn, { signal });
    return el;
  }
  const current = () => known.get(dial.value);
  control('Replay cue', () => {
    const row = current();
    if (row) sound(row.cue);
  });
  const pause = control('Pause cue', () => {
    const handle = current()?.handle;
    if (!handle) return;
    const state = handle.snapshot().status;
    if (state === 'paused') void handle.play();
    else if (state === 'playing' || state === 'loading') handle.pause();
  });
  control('Skip cue', () => current()?.handle.stop());
  function show() {
    const row = current();
    if (!row) return;
    const { cue, handle } = row;
    const state = handle.snapshot().status;
    const role = cue.speaker === 'tree' ? 'The Spanning Tree' : 'The Switchmaster';
    words.textContent = cue.channel === 'voice' ? role + ' · “' + cue.text + '”' : cue.text;
    pause.textContent = state === 'paused' ? 'Resume cue' : 'Pause cue';
    pause.setAttribute('aria-disabled', String(!['loading','playing','paused'].includes(state)));
    const hint = state === 'awaiting-gesture' ? 'Select Replay cue to enable sound.'
      : state === 'unavailable' ? 'Recording unavailable. Select Replay cue to retry.'
      : state === 'muted' ? 'Muted. Raise the volume, then choose Replay cue.'
      : state === 'ended' ? 'Finished.' : state[0]!.toUpperCase() + state.slice(1) + '.';
    status.textContent = cue.label + ' · ' + hint;
    player.dataset['track'] = cue.file;
    player.dataset['playback'] = state;
  }
  function stop(kind: 'voice' | 'effects') {
    for (const { cue, handle } of known.values()) {
      if (cue.channel === kind && !cue.loop && !['stopped','ended'].includes(handle.snapshot().status)) handle.stop();
    }
  }
  function sound(cue: Track) {
    if (!cue.loop) stop(cue.channel === 'voice' ? 'voice' : 'effects');
    if (!known.has(cue.assetId)) {
      const channel = cue.channel === 'music' ? 'music' : cue.channel === 'voice' ? 'voice' : 'effects';
      const src = base + 'assets/spec002/audio/canopy/' + cue.file + '.mp3';
      const handle = adapter.present({ id: cue.assetId, channel, src, text: cue.text, loop: cue.loop,
        ...(channel === 'effects' ? { effectsGroup: cue.loop ? 'ambience' : 'action' } : {}) });
      known.set(cue.assetId, { handle, cue });
      const group = cue.loop ? cue.channel === 'music' ? 'Music' : 'Ambience' :
        cue.channel === 'voice' ? cue.speaker === 'tree' ? 'Tree' : 'Switchmaster' : 'Effect';
      make('option', dial, group + ' · ' + cue.label).value = cue.assetId;
    }
    dial.value = cue.assetId;
    const handle = current()!.handle;
    if (cue.loop) handle.stop();
    void handle.play();
    show();
  }
  dial.addEventListener('change', () => {
    stop('voice'); stop('effects'); show();
  }, { signal });
  // A manually replayed line cannot continue after its transcript is closed.
  const window = details.closest('[role="dialog"]');
  const watch = new MutationObserver(() => {
    if (window?.hasAttribute('hidden')) { stop('voice'); stop('effects'); }
  });
  if (window) watch.observe(window, { attributes: true, attributeFilter: ['hidden'] });
  function annotate(text: string) {
    for (const old of city.querySelectorAll('.canopy-sound-mark')) old.remove();
    if (!text) return;
    // Put the caption beside the evidence, never over an actionable leaf.
    for (const host of city.querySelectorAll<HTMLElement>('.canopy-caption, .ledger-book[open] .ledger-status > strong')) {
      const mark = make('span', host, ' [' + text + ']');
      mark.className = 'canopy-sound-mark';
      mark.hidden = !captions;
    }
  }
  city.addEventListener('nq:canopy-action', event => {
    const cue = actionCue((event as CustomEvent<CanopyAction | null>).detail);
    if (cue) sound(cue);
    else stop('effects');
    annotate(cue?.text ?? '');
  }, {signal});
  city.addEventListener('nq:canopy-line', event => {
    annotate('');
    const cue = spokenCue((event as CustomEvent<BowlLine | null>).detail);
    if (cue) sound(cue);
    else stop('voice');
  }, {signal});
  return {
    enter() {
      for (const cue of tracks) if (cue.loop) sound(cue);
      annotate('Bells and wind');
    },
    update(state: AudioState) {
      if (state.id === dial.value) show();
    },
    captions(value: boolean) {
      captions = value;
      for (const el of city.querySelectorAll<HTMLElement>('.canopy-sound-mark')) el.hidden = !value;
    },
    dispose() {
      events.abort(); watch.disconnect();
      for (const { handle } of known.values()) handle.dispose();
      known.clear(); annotate(''); player.remove();
    },
  };
}
