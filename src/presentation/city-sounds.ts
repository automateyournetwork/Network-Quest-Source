// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { AudioAdapter, AudioCueHandle, AudioState } from './audio';
import tracks from './city-sounds.json';

type Track = (typeof tracks)[number];
type Gesture =
  | 'seal-thump' | 'strip-rolls-out' | 'latch-seats'
  | 'forme-drops' | 'tailor-snip' | 'basket-clatter'
  | 'ingress-peal' | 'drawer-shift' | 'clock-detent'
  | 'buoy-strike' | 'wax-impression' | 'glass-runs-dry'
  | 'socket-clack' | 'dye-splash' | 'phone-hook'
  | 'die-punch' | 'foil-peel' | 'gate-knock'
  | 'scale-tilt' | 'scroll-unfurls' | 'sleeve-turn'
  | 'perch-flap' | 'vane-spin' | 'patch-click'
  | 'chain-ratchet' | 'capstan-hum' | 'glass-case-lid'
  | 'docket-slide' | 'parcel-twine' | 'retest-hammer' | 'verdict-file-shuts'
  | 'letter-falls' | 'quill-scratch' | 'turnboard-creak';

/** An instrument reports an action it has already shown. It never waits on
 * playback or asks the deck to inspect, grade or commit anything. */
export function stationSound(target: Element, gesture: Gesture) {
  if (target.isConnected) target.dispatchEvent(new CustomEvent('nq:station-sound', {
    bubbles: true, detail: gesture,
  }));
}

export function stationTracks(roomId: string | null) {
  return tracks.filter(t => t.roomId === roomId);
}

function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '') {
  const element = parent.ownerDocument.createElement(tag);
  if (text) element.textContent = text;
  parent.append(element);
  return element;
}

/** Two local levels under the existing Effects preference. A saved zero
 * remains silent. These controls never PATCH an account or change a save. */
export function createCityMix(details: HTMLElement, adapter: AudioAdapter) {
  const group = add(details, 'fieldset');
  group.className = 'city-mix';
  group.hidden = true;
  add(group, 'legend', 'Iron City mix · this session');
  const levels = { ambience: 1, action: 1 };
  for (const [key, name] of [['ambience', 'Room ambience'], ['action', 'Action sounds']] as const) {
    const label = add(group, 'label', name);
    const input = add(label, 'input');
    input.type = 'range';
    input.setAttribute('aria-label', name);
    input.min = '0'; input.max = '100'; input.step = '1'; input.value = '100';
    const value = add(label, 'span', '100%');
    value.setAttribute('aria-hidden', 'true');
    input.setAttribute('aria-valuetext', '100%');
    input.oninput = () => {
      value.textContent = input.value+'%';
      input.setAttribute('aria-valuetext', value.textContent);
      levels[key] = input.valueAsNumber/100;
      adapter.setEffectsMix(levels);
    };
  }
  add(group, 'small', 'Both levels follow Effects volume. After muting, raise the level and replay a recording to hear it again.');
  return group;
}

/** Each room owns one running loop and at most one short sound. Only
 * recordings encountered during the current visit can be reviewed. */
export function createStationSounds(recordings: Track[], city: HTMLElement, details: HTMLElement,
  adapter: AudioAdapter, base: string, initialCaptions: boolean) {
  const abort = new AbortController();
  const known = new Map<string, { track: Track; handle: AudioCueHandle }>();
  const player = add(details, 'section');
  player.className = 'city-sounds';
  player.setAttribute('aria-label', 'Station sounds');
  const dial = add(add(player, 'label', 'Station recording'), 'select');
  dial.setAttribute('aria-label', 'Station recording');
  const caption = add(player, 'p');
  const controls = add(player, 'div');
  const status = add(player, 'small');
  status.setAttribute('role', 'status');
  const current = () => known.get(dial.value);
  let captions = initialCaptions;
  let mark: HTMLElement | undefined;
  function button(text: string, action: () => void) {
    const node = add(controls, 'button', text);
    node.type = 'button';
    node.onclick = action;
    return node;
  }
  button('Replay sound', () => {
    const row = current();
    if (row) play(row.track);
  });
  const pause = button('Pause sound', () => {
    const handle = current()?.handle;
    if (!handle) return;
    const state = handle.snapshot().status;
    if (state === 'paused') void handle.play();
    else if (state === 'playing' || state === 'loading') handle.pause();
  });
  button('Skip sound', () => current()?.handle.stop());

  function show() {
    const row = current();
    if (!row) return;
    const { track, handle } = row;
    const state = handle.snapshot();
    const value = state.status;
    player.dataset['assetId'] = track.assetId;
    player.dataset['playback'] = value;
    caption.textContent = track.text;
    pause.textContent = value === 'paused' ? 'Resume sound' : 'Pause sound';
    pause.setAttribute('aria-disabled', String(!['loading', 'playing', 'paused'].includes(value)));
    status.textContent = state.volume === 0 ? 'Muted. Check Effects volume and the Iron City mix.'
      : value === 'awaiting-gesture' || value === 'muted' ? 'Choose Replay sound to listen.'
      : value === 'unavailable' ? 'Recording unavailable. Choose Replay sound to retry.'
      : value === 'ended' ? 'Finished.' : value[0]!.toUpperCase()+value.slice(1)+'.';
  }

  function play(track: Track) {
    const loop = track.trigger === 'arrival';
    if (!loop) {
      for (const { track: other, handle } of known.values()) {
        if (other.trigger !== 'arrival' && ['loading','playing','paused'].includes(handle.snapshot().status)) handle.stop();
      }
    }
    if (!known.has(track.assetId)) {
      const handle = adapter.present({
        id: track.assetId, channel: 'effects', effectsGroup: loop ? 'ambience' : 'action',
        src: base+track.exportPath.slice('public/'.length), loop, text: track.text,
      });
      known.set(track.assetId, { track, handle });
      add(dial, 'option', loop ? 'Room ambience' : track.label).value = track.assetId;
    }
    dial.value = track.assetId;
    const handle = current()!.handle;
    if (loop) handle.stop();
    void handle.play();
    show();
  }
  dial.onchange = show;
  city.addEventListener('close', event => {
    const panel = event.target;
    if (mark && panel instanceof HTMLDialogElement && !panel.open && panel.contains(mark)) {
      mark.remove();
      mark = undefined;
    }
  }, { capture: true, signal: abort.signal });
  city.addEventListener('nq:station-sound', event => {
    const name = (event as CustomEvent<Gesture>).detail;
    const track = recordings.find(t => t.trigger !== 'arrival' && t.trigger === name);
    if (!track) return;
    play(track);
    mark?.remove();
    const binding = city.querySelector<HTMLElement>('dialog[open] .canopy-binding')
      ?? city.querySelector<HTMLElement>('.post-caption, .canopy-indicators');
    if (binding) {
      mark = add(binding, 'small', ' ['+track.text+']');
      mark.className = 'city-sound-mark';
      mark.hidden = !captions;
    }
  }, { signal: abort.signal });
  return {
    enter() {
      const bed = recordings.find(t => t.trigger === 'arrival');
      if (bed) play(bed);
    },
    owns(id: string) { return recordings.some(t => t.assetId === id); },
    update(state: AudioState) { if (state.id === dial.value) show(); },
    captions(next: boolean) { captions = next; if (mark) mark.hidden = !next; },
    dispose() {
      abort.abort();
      for (const { handle } of known.values()) handle.dispose();
      known.clear(); mark?.remove(); player.remove();
    },
  };
}
