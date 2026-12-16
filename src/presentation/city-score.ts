// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { AudioAdapter, AudioState } from './audio';
import tracks from './city-score.json';

/** Each scored station gets one record on the existing music bus. The
 * Canopy keeps its own multi-track phonograph and its action bindings. */
export function scoreForRoom(roomId: string | null) {
  return tracks.find(track => track.roomId === roomId);
}

export function createCityScore(track: (typeof tracks)[number], details: HTMLElement, adapter: AudioAdapter, base: string) {
  const document = details.ownerDocument;
  const player = document.createElement('section');
  player.className = 'canopy-phonograph city-score';
  player.setAttribute('aria-label', 'City phonograph');
  player.dataset['assetId'] = track.assetId;
  const label = document.createElement('label');
  const record = document.createElement('output');
  record.value = track.label;
  label.append('Music', record);
  const caption = document.createElement('p');
  caption.textContent = track.text;
  const controls = document.createElement('div');
  const status = document.createElement('small');
  status.setAttribute('role', 'status');
  player.append(label, caption, controls, status);
  details.append(player);

  const handle = adapter.present({ id: track.assetId, src: base + track.exportPath.slice('public/'.length),
    text: track.text, channel: 'music', loop: true });
  function button(name: string, act: () => void) {
    const key = document.createElement('button');
    key.type = 'button';
    key.textContent = name;
    key.onclick = act;
    controls.append(key);
    return key;
  }
  button('Replay music', () => { handle.stop(); void handle.play(); });
  const pause = button('Pause music', () => {
    const current = handle.snapshot().status;
    if (current === 'paused') void handle.play();
    else if (current === 'playing' || current === 'loading') handle.pause();
  });
  button('Skip music', () => handle.stop());
  return {
    assetId: track.assetId,
    enter() { void handle.play(); },
    update(state: AudioState) {
      const current = state.status;
      player.dataset['playback'] = current;
      pause.textContent = current === 'paused' ? 'Resume music' : 'Pause music';
      pause.setAttribute('aria-disabled', String(!['paused','playing','loading'].includes(current)));
      status.textContent = state.volume === 0 ? 'Muted. Raise Music volume and choose Replay music.'
        : current === 'awaiting-gesture' || current === 'muted' ? 'Choose Replay music to listen.'
        : current === 'unavailable' ? 'Recording unavailable. Choose Replay music to retry.'
        : current[0]!.toUpperCase() + current.slice(1) + '.';
    },
    dispose() { handle.dispose(); player.remove(); },
  };
}
