// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { publicPaths } from '../../../config.ts';
import type { PresentationSettings } from '../../../state/types.ts';
import { createMusicPlayer, musicFiles, type MusicCue, type MusicState } from '../music/player.ts';
import { createEffectPlayer, type EffectState } from './effects.ts';
import { duckEvent, mayStart, soundEvent, type BeginIntent } from './begin.ts';
import { observe, type Trigger } from './observations.ts';
import './room.css';

export interface RoomCue extends Omit<MusicCue, 'roomIds'> {
  readonly roomId: string;
  readonly group: string;
  readonly when?: Trigger;
}

// Each production part installs one index. A room without one stays silent.
const parts = import.meta.glob<readonly RoomCue[]>('./rooms-?.json', { eager: true, import: 'default' });
const book = Object.values(parts).flat().map(cue => ({ ...cue, roomIds: [cue.roomId] }));
const linger = 2600;

/** Opt-in atmosphere and effects for the room on screen. Effects follow
 * readings the room has already printed. This panel cannot act in the room. */
export function createRoomSound(doc: Document, mix: { ambience?: number } = {}) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '') => {
    const node = doc.createElement(tag);
    node.textContent = text;
    return node;
  };
  const element = make('section');
  element.className = 'nq-room-sound';
  element.setAttribute('aria-label', 'Room sound');
  const title = make('h3'), status = make('p'), caption = make('p'), last = make('p'), controls = make('div');
  status.setAttribute('role', 'status');
  const button = (press: () => void) => {
    const control = make('button');
    control.type = 'button';
    control.onclick = press;
    return control;
  };
  const toggle = button(() => power(!on));
  const retry = button(() => {
    toggle.focus();
    if (air.state === 'unavailable') air.play();
    if (effects.state === 'unavailable') effects.open(cues);
  });
  retry.textContent = 'Retry room sound';
  controls.append(toggle, retry);
  // Only a player's adjustment sets the independent level for later visits.
  const label = make('label', 'Ambience volume'), slider = make('input'), percent = make('span');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '100';
  slider.value = String(mix.ambience ?? 100);
  slider.setAttribute('aria-label', 'Ambience volume');
  percent.setAttribute('aria-hidden', 'true');
  label.append(slider, percent);
  element.append(title, status, controls, caption, label, last);
  // The room prints what happened. This strip only names the sound.
  const strip = make('p');
  strip.className = 'nq-sound-caption';
  strip.setAttribute('aria-hidden', 'true');
  strip.setAttribute('popover', 'manual');

  let on = false, captions = true, effectLevel = 0, voiced = false, declined = false;
  let settings: PresentationSettings | undefined;
  let ambience: MusicCue | undefined, cues: (typeof book)[number][] = [];
  let unwatch: (() => void) | undefined, clearing: ReturnType<typeof setTimeout> | undefined;

  function paint() {
    const wind: MusicState = air.state, hits: EffectState = effects.state;
    const failed = on && (wind === 'unavailable' || hits === 'unavailable');
    const silent = !slider.valueAsNumber && !effectLevel;
    element.hidden = !ambience;
    element.dataset['state'] = !on ? 'off' : failed ? 'unavailable'
      : wind === 'loading' || hits === 'loading' ? 'loading' : 'on';
    element.dataset['clip'] = ambience?.id ?? '';
    element.dataset['ambience'] = wind;
    element.dataset['effects'] = hits;
    title.textContent = ambience?.title ?? '';
    caption.textContent = ambience?.caption ?? '';
    toggle.textContent = on ? 'Stop room sound' : 'Start room sound';
    toggle.disabled = silent && !on;
    retry.hidden = !failed;
    status.textContent = silent ? 'Raise Ambience or Effects volume to hear the room.'
      : !on && declined ? 'Your browser held the room sound back. Press Start room sound to hear it.'
      : !on ? 'Room sound is off. Start it to hear the place and your discoveries.'
      : failed ? (wind !== 'unavailable' ? 'Effects unavailable.' : hits !== 'unavailable' ? 'Ambience unavailable.'
        : 'Room sound unavailable.') + ' Retry or keep playing without it.'
      : element.dataset['state'] === 'loading' ? 'Loading room sound…'
      : air.quiet ? 'Room sound is on, started quietly, and changes with each room. Move Ambience volume to change it.'
      : 'Room sound is on and changes with each room.';
  }
  function show(cue?: MusicCue) {
    clearTimeout(clearing);
    if (cue && captions) {
      strip.textContent = '♪ ' + cue.caption;
      if (strip.isConnected) {
        // Join the top layer again so an open reader cannot cover the words.
        strip.hidePopover();
        strip.showPopover();
      }
    } else if (!cue && strip.textContent) clearing = setTimeout(hush, linger);
    if (cue) last.textContent = 'Last sound · ' + cue.caption;
  }
  function hush() {
    clearTimeout(clearing);
    strip.textContent = '';
    if (strip.isConnected) strip.hidePopover();
  }
  const files = musicFiles(publicPaths.gameBase);
  const air = createMusicPlayer(doc, files, () => paint(), () => refusal());
  const effects = createEffectPlayer(doc, files, () => paint(), show);

  /** Tell the voice list when the player's own sound is on or off. */
  function announce(next: boolean) {
    if (voiced === next) return;
    voiced = next;
    doc.dispatchEvent(new CustomEvent(soundEvent, { detail: { voiced } }));
  }
  /** `auto` is a start Begin asked for. The browser may refuse it. */
  function power(next: boolean, auto = false) {
    declined = false;
    on = next && !doc.hidden && !!ambience;
    announce(next && !doc.hidden);
    if (on) {
      air.play(0, auto);
      effects.open(cues);
    } else {
      air.stop();
      effects.stop();
      hush();
    }
    paint();
  }
  const refusal = () => { power(false); declined = true; paint(); };
  function applyAmbience() {
    percent.textContent = slider.value + '%';
    slider.setAttribute('aria-valuetext', percent.textContent);
    air.levelTo(slider.valueAsNumber / 100);
    if (on && slider.valueAsNumber && air.state === 'stopped') air.play();
    paint();
  }
  slider.oninput = () => {
    mix.ambience = slider.valueAsNumber;
    applyAmbience();
  };
  const quiet = () => power(false);
  const lower = (event: Event) => air.duck((event as CustomEvent<boolean>).detail);
  doc.addEventListener(duckEvent, lower);
  const hide = () => { if (doc.hidden) quiet(); };
  doc.defaultView?.addEventListener('pagehide', quiet);
  doc.addEventListener('visibilitychange', hide);
  applyAmbience();

  return {
    /** Call after the admitted room is on screen. Its current readings are
     * already history, including anything restored from an earlier visit. */
    arrive(settings: HTMLElement, stage: HTMLElement, roomId: string) {
      unwatch?.();
      hush();
      last.textContent = '';
      const local = book.filter(cue => cue.roomId === roomId);
      ambience = local.find(cue => cue.group === 'ambience');
      cues = local.filter(cue => cue.group === 'effect');
      const placed = cues.flatMap(cue => cue.when ? [{ cue, when: cue.when }] : []);
      settings.querySelector('.nq-presentation-settings')?.before(element);
      if (!element.isConnected) settings.append(element);
      (stage.closest('.nq-game') ?? doc.body).append(strip);
      air.choose(ambience);
      if (on && ambience && air.state !== 'loading' && air.state !== 'playing') air.play();
      if (on) effects.open(cues);
      unwatch = placed.length ? observe(stage, placed.map(p => p.when), matches => {
        if (on) effects.play(placed.filter((_, i) => matches[i]).map(p => p.cue));
      }) : undefined;
      paint();
    },
    /** Begin pressed. Start the room sound quietly unless a setting says no. */
    begin(_intent?: BeginIntent) {
      if (!settings || on || !mayStart(doc, settings, 1)) return;
      // A quiet arrival also applies when a prior explicit ambience level
      // is still set and the player has silenced all three shared channels.
      if (!settings.musicVolume && !settings.effectsVolume && !settings.voiceVolume) return;
      announce(true);
      if (ambience && Math.max(slider.valueAsNumber, effectLevel) > 0) power(true, true);
    },
    /** Words for a spoken line that has no text on screen. */
    narrate(text: string | undefined) {
      clearTimeout(clearing);
      if (!text || !captions) { hush(); return; }
      strip.textContent = '♪ ' + text;
      if (strip.isConnected) { strip.hidePopover(); strip.showPopover(); }
    },
    applySettings(values: PresentationSettings) {
      const { effectsVolume, captions: shown } = values;
      if (!settings && mix.ambience === undefined) {
        // Until adjusted here, inherit the room level from the earlier worlds.
        slider.value = String(Math.round(effectsVolume * 100));
        applyAmbience();
      }
      settings = values;
      captions = shown;
      caption.hidden = last.hidden = !captions;
      if (!captions) hush();
      if (effectLevel === effectsVolume) return;
      effectLevel = effectsVolume;
      effects.levelTo(effectLevel);
      if (on && effectLevel && effects.state === 'off') effects.open(cues);
      paint();
    },
    dispose() {
      unwatch?.();
      doc.defaultView?.removeEventListener('pagehide', quiet);
      doc.removeEventListener('visibilitychange', hide);
      doc.removeEventListener(duckEvent, lower);
      announce(false);
      hush();
      air.dispose();
      effects.dispose();
      strip.remove();
      element.remove();
    },
  };
}
