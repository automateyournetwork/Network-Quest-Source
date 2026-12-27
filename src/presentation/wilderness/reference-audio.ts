// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// G3 guest auditions only. No shipped entry imports this adapter.
import book from '../../../assets-src/spec007/audio/reference.json';
import type { HallOptions } from '../../app/wilderness/W05.ts';
import type { W21Options } from '../../app/wilderness/W21.ts';
import type { GuestVerb } from '../../app/wilderness/guest-room.ts';
import type { LanternEvent } from '../../domain/network/ndp.ts';
import { auditionMixer, type Clip, type Bus } from './audition-mixer.ts';
import './reference-audio.css';

type Speech = { id: string; speaker: string; caption: string; audition?: true };
type Room = keyof typeof book.rooms;
const labels: Record<Bus,string> = { music: 'Music', ambience: 'Ambience', effect: 'Effects', voice: 'Voice' };

export function createReferenceAudio(code: Room, resolve: (path: string) => string | undefined) {
  const clips: Clip[] = book.rooms[code].clips;
  let root: HTMLElement | undefined;
  let enabled = false, disposed = false;
  const panel = document.createElement('section');
  panel.className = 'nq-room-audio';
  panel.setAttribute('aria-label', 'Local sound audition');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  const note = document.createElement('p');
  note.textContent = 'Local audition. In Talk, use Play voice for one line. All speech stays in print.';
  panel.append(toggle, note);

  function status() {
    const message = document.createElement('p');
    message.setAttribute('role', 'status');
    return message;
  }
  const messages = { music: status(), ambience: status(), effect: status(), voice: status() };
  const mixer = auditionMixer(resolve, (clip, state) => {
    const message = messages[clip.group as Bus];
    message.dataset['clip'] = clip.id;
    message.dataset['state'] = state;
    if (state === 'unavailable') {
      message.textContent = clip.title + ' unavailable. ' + (clip.loop
        ? 'Stop and start room sound to retry.' : clip.group === 'voice'
          ? 'Use Play voice to retry.' : 'Repeat the action to retry.');
    } else if (state === 'playing') {
      message.textContent = (clip.loop ? '' : 'Last sound · ') + clip.title + ' · ' + clip.caption;
    } else if (state === 'stopped' && clip.loop) message.textContent = '';
  });

  function sound(on: boolean) {
    enabled = on && !disposed && !document.hidden;
    toggle.textContent = enabled ? 'Stop room sound' : 'Start room sound';
    if (!enabled) mixer.stop();
    else for (const clip of clips) if (clip.loop) mixer.play(clip);
  }
  toggle.onclick = () => sound(!enabled);
  sound(false);
  for (const group of Object.keys(labels) as Bus[]) {
    const label = document.createElement('label');
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.setAttribute('aria-label', labels[group]);
    slider.value = String(mixer.levels[group]);
    const percent = document.createElement('span');
    slider.oninput = () => {
      mixer.volume(group, slider.valueAsNumber);
      percent.textContent = slider.value + '%';
      slider.setAttribute('aria-valuetext', percent.textContent);
    };
    slider.dispatchEvent(new Event('input'));
    label.append(labels[group], slider, percent);
    panel.append(label);
  }
  panel.append(...Object.values(messages));
  const quiet = () => sound(false);
  const hide = () => { if (document.hidden) quiet(); };

  function mount(main: HTMLElement) {
    const port = main.querySelector('.nq-frame-window[aria-label="Sound and reading"] select[aria-label="Text size"]')
      ?.closest('label')?.parentElement;
    if (!port || disposed || root) throw Error('Expected one guest sound window');
    root = main;
    // Replace the standalone silent exercise notice only. Preserve text size
    // and the existing frame, including its Text scene button and focus trap.
    port.querySelector(':scope > p')?.replaceWith(panel);
    if (!port.contains(panel)) port.append(panel);
    window.addEventListener('pagehide', quiet);
    document.addEventListener('visibilitychange', hide);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    quiet();
    mixer.dispose();
    window.removeEventListener('pagehide', quiet);
    document.removeEventListener('visibilitychange', hide);
    panel.remove();
    root = undefined;
  }

  function speak(line: Speech, ended: () => void) {
    const clip = clips.find(c => c.group === 'voice' && c.event === line.id);
    if (!line.audition || !clip || clip.speaker !== line.speaker || clip.caption !== line.caption
        || !root || disposed || document.hidden) throw Error('Unavailable audition');
    const sheet = root.querySelector<HTMLElement>('dialog[open] [data-line]');
    if (!sheet || sheet.dataset['line'] !== line.id) throw Error('Missing caption');
    const actions = sheet.querySelector('.nq-hall-talk-controls, .w21-actions:last-of-type');
    const button = Array.from(actions?.querySelectorAll('button') ?? []).find(b => b.textContent === 'Stop voice');
    const error = status();
    sheet.querySelector('.nq-audition-error')?.remove();
    error.className = 'nq-audition-error';
    if (!mixer.levels.voice) {
      error.textContent = 'Voice volume is zero in Sound and reading.';
      sheet.append(error);
      ended();
      return () => {};
    }
    const pause = document.createElement('button');
    pause.type = 'button';
    pause.textContent = 'Pause voice';
    button?.after(pause);
    const channel = mixer.play(clip, failed => {
      if (document.activeElement === pause) button?.focus();
      pause.remove();
      ended();
      if (failed) {
        error.textContent = 'Voice unavailable. Use Play voice to retry.';
        sheet.append(error);
      }
    });
    pause.onclick = () => { pause.textContent = channel.pause() ? 'Resume voice' : 'Pause voice'; };
    return channel.stop;
  }

  function effect(event: string) {
    mixer.cut('effect');
    const clip = clips.find(c => c.group === 'effect' && c.event === event);
    if (clip && enabled && !document.hidden && mixer.levels.effect > 0) mixer.play(clip);
  }

  // Wrap the scene after the text adapter. Switching modes may reconstruct
  // the picture, but cannot manufacture another walk, send or answer.
  function wrap<P extends string, E extends number | LanternEvent, T extends object>(
    options: T & { scene?(host: HTMLElement, targets: Readonly<Record<P, HTMLButtonElement>>): {
      visit?(place: P, verb: GuestVerb): void;
      dispatch?(event: E): void;
      dispose?(): void;
    } | void },
  ) {
    return { ...options, scene(host: HTMLElement, targets: Readonly<Record<P, HTMLButtonElement>>) {
      const scene = options.scene?.(host,targets);
      return {
        visit(place: P, verb: GuestVerb) {
          scene?.visit?.(place,verb);
          effect(verb === 'walk' && code === 'W05' ? 'walk' : verb + '.' + place);
        },
        dispatch(event: E) {
          scene?.dispatch?.(event);
          effect(typeof event === 'number' ? 'dispatch' : event.type === 'frame.observed' ? event.frame : event.type);
        },
        dispose() { dispose(); scene?.dispose?.(); },
      };
    } };
  }
  return { mount, speak, dispose, wrap: wrap as {
    (options: HallOptions): HallOptions;
    (options: W21Options): W21Options;
  } };
}
