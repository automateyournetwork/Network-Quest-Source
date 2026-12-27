// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { AudioAdapter, AudioCueHandle, AudioState } from './audio';
import type { StationLine } from '../ui/station-dialogue';
import recordings from './station-takes.json';

export type Reading = {
  readonly line: StationLine;
  readonly panel: HTMLDialogElement;
  readonly shown: () => boolean;
  readonly command: 'speak' | 'pause' | 'skip';
  readonly changed: (state: AudioState) => void;
};

/** Level 1 greets the player on arrival. Each Level 2 room opens its first visit with a recorded line
 * from its own keeper, as the Underworld lift does. */
// One always-available, question-shaped opening per room. None states a rule or an answer.
const welcomes: Readonly<Record<string, string>> = {
  'spec002:C01': 'C01/arrival-slip', 'spec002:C02': 'C02/count-in', 'spec002:C03': 'C03/bell-stairs',
  'spec002:C04': 'C04/who-has-it', 'spec002:C05': 'C05/assigned-district', 'spec002:C06': 'C06/at-the-loom',
  'spec002:C07': 'C07/elect-a-bridge', 'spec002:C08': 'C08/the-register', 'spec002:C10': 'C10/two-gangways',
  'spec002:C11': 'C11/read-the-label', 'spec002:C12': 'C12/the-road-ahead',
};
export function welcomeTake(room: string, posternOrder?: string) {
  const takes: { roomId: string; key: string; speaker: string; caption: string; assetId: string; path: string }[] = recordings;
  // The original C12 greeting announces a future level. Use a matching
  // issued take only once the local order is known in the combined game.
  const key = room !== 'spec002:C12' || posternOrder === undefined ? welcomes[room]
    : posternOrder === 'service' ? 'C12/two-destinations'
    : posternOrder === 'shutdown' ? 'C12/the-closed-postern' : undefined;
  return takes.find(entry => entry.roomId === room && entry.key === key);
}

export function matchingTake(room: string, line: StationLine) {
  const takes: (StationLine & {roomId:string; assetId:string; path:string})[] = recordings;
  return takes.find(entry => room === entry.roomId && line.key === entry.key &&
    line.speaker === entry.speaker && line.caption === entry.caption);
}

/** One handle, owned only while its matching caption is on the current
 * dialogue. No completion advances the page or starts another line. */
export function createStationVoices(city: HTMLElement, room: string, adapter: AudioAdapter, base: string, stopWelcome?: () => void) {
  const events = new AbortController();
  let current: { read: Reading; handle: AudioCueHandle } | undefined;
  const ready = (read: Reading) => read.panel.open && city.contains(read.panel) && read.panel.isConnected
    && !read.panel.closest('[inert],[hidden]') && read.shown();
  function release() {
    watch.disconnect();
    const old = current;
    current = undefined;
    old?.handle.dispose();
  }
  const watch = new MutationObserver(() => {
    if (current && !ready(current.read)) release();
  });
  city.addEventListener('nq:station-voice', event => {
    const read = (event as CustomEvent<Reading>).detail;
    if (event.target !== read.panel || !ready(read)) return;
    const cue = matchingTake(room, read.line);
    if (!cue) { release(); return; }
    if (read.command !== 'speak') {
      if (current?.read.panel !== read.panel || current.read.line !== read.line) return;
      const handle = current.handle, state = handle.snapshot().status;
      if (read.command === 'skip') handle.stop();
      else if (state === 'paused') void handle.play();
      else if (state === 'playing' || state === 'loading') handle.pause();
      return;
    }
    release();
    stopWelcome?.();
    const handle = adapter.present({ id:cue.assetId, src:base + cue.path, text:cue.caption, channel:'voice' });
    current = { read, handle };
    watch.observe(city, { subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:['hidden','open','inert'] });
    void handle.play();
  }, { signal:events.signal });
  return {
    owns(id: string) { return current?.handle.snapshot().id === id; },
    update(state: AudioState) { if (current && ready(current.read)) current.read.changed(state); },
    stop() { current?.handle.stop(); },
    dispose() { events.abort(); release(); },
  };
}
