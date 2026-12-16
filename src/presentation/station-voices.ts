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

export function matchingTake(room: string, line: StationLine) {
  const takes: (StationLine & {roomId:string; assetId:string; path:string})[] = recordings;
  return takes.find(entry => room === entry.roomId && line.key === entry.key &&
    line.speaker === entry.speaker && line.caption === entry.caption);
}

/** One handle, owned only while its matching caption is on the current
 * dialogue. No completion advances the page or starts another line. */
export function createStationVoices(city: HTMLElement, room: string, adapter: AudioAdapter, base: string) {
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
