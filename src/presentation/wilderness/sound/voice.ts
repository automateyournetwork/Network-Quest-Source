// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { publicPaths } from '../../../config.ts';
import type { PresentationSettings } from '../../../state/types.ts';
import { beside } from '../portraits.ts';
import { decodeAt48k, musicFiles, wake, type MusicCue } from '../music/player.ts';
import type { createRoomSound } from './room.ts';
import { duckEvent, mayStart, quietPage, soundEvent, type BeginIntent } from './begin.ts';
import './voice.css';

export interface VoiceCue {
  readonly id: string;
  readonly roomId: string;
  readonly speaker: string;
  readonly caption: string;
  readonly path: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly frames: number;
  /** The line waits until the room's own section shows one of these values. */
  readonly after?: { readonly key: string; readonly values: readonly string[] };
}
export type VoiceState = 'stopped' | 'loading' | 'playing' | 'unavailable';
type Read = (cue: VoiceCue, signal: AbortSignal) => Promise<ArrayBuffer>;
// The shared reader uses only the path and the declared size.
const voiceFiles = (base: string): Read => (cue, signal) => musicFiles(base)(cue as unknown as MusicCue, signal);
const rate = 48000;
const patience = 15000;

/** Lines the room has already earned. The others are never mentioned. */
export function ready(cues: readonly VoiceCue[], shown: Readonly<Record<string, string | undefined>>) {
  return cues.filter(({ after }) => !after || after.values.includes(shown[after.key] ?? ''));
}

/** One voice at a time. Every line is a fresh request by the player, plays
 * once and gives its output back. Starting a line stops the one before it. */
export function createVoicePlayer(doc: Document, read: Read, changed: () => void) {
  let cue: VoiceCue | undefined, state: VoiceState = 'stopped', level = 0;
  let context: AudioContext | undefined, request: AbortController | undefined;
  let playing: { source: AudioBufferSourceNode; gain: GainNode } | undefined;
  // A line the page started by itself. Its failure is silent and not a retry.
  let own = false;

  function close(next: VoiceState = 'stopped') {
    request?.abort();
    request = undefined;
    if (playing) {
      playing.source.onended = null;
      playing.source.stop();
      playing.source.disconnect();
      playing.gain.disconnect();
      playing = undefined;
    }
    // A stalled decode stays with its retired context and is ignored later.
    const old = context;
    context = undefined;
    if (old) void old.close().catch(() => undefined);
    if (state === next && next === 'stopped') return;
    state = next;
    changed();
  }
  function play(next: VoiceCue, auto = false) {
    close();
    if (doc.hidden || !level) return;
    cue = next;
    own = auto;
    const owner = request = new AbortController();
    state = 'loading';
    changed();
    const fail = () => { if (request === owner) close(auto ? 'stopped' : 'unavailable'); };
    async function begin() {
      if (next.bytes <= 0 || next.bytes > 262144 || next.frames <= 0 || next.frames > rate * 20) throw Error('Unexpected voice size');
      const ctx = await wake(undefined, owner.signal, opened => { context = opened; });
      const data = await read(next, owner.signal);
      const hash = await crypto.subtle.digest('SHA-256', data);
      const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
      if (hex !== next.sha256) throw Error('Wrong voice');
      owner.signal.throwIfAborted();
      const buffer = await decodeAt48k(ctx, data);
      owner.signal.throwIfAborted();
      if (buffer.length !== next.frames || buffer.sampleRate !== rate || buffer.numberOfChannels !== 1) throw Error('Unexpected voice layout');
      if (ctx.state !== 'running' || doc.hidden) throw Error('Interrupted voice');
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = buffer;
      gain.gain.value = level;
      source.connect(gain);
      gain.connect(ctx.destination);
      source.onended = () => { if (playing?.source === source) close(); };
      source.start();
      playing = { source, gain };
      state = 'playing';
      changed();
    }
    const timer = setTimeout(fail, patience);
    owner.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    void begin().catch(fail).finally(() => clearTimeout(timer));
  }
  return {
    play,
    stop() { close(); },
    levelTo(next: number) {
      level = Number.isFinite(next) ? Math.max(0, Math.min(1, next)) : 0;
      if (!level) close();
      else if (context && playing) playing.gain.gain.setTargetAtTime(level, context.currentTime, .015);
    },
    get cue() { return cue; },
    get auto() { return own && state !== 'stopped'; },
    get state() { return state; },
  };
}

// Each production part installs one index. A room without one shows no list.
const parts = import.meta.glob<readonly VoiceCue[]>('./voices-?.json', { eager: true, import: 'default' });
const book = Object.values(parts).flat();

/** Add the spoken lines under the room sound controls. This list reads the
 * room's published values and cannot act in the room. */
export function withVoices(sound: ReturnType<typeof createRoomSound>, doc: Document): ReturnType<typeof createRoomSound> {
  const element = doc.createElement('section'), title = doc.createElement('h3');
  const status = doc.createElement('p'), list = doc.createElement('ul');
  element.className = 'nq-room-voices';
  element.setAttribute('aria-label', 'Voices');
  title.textContent = 'Voices';
  status.setAttribute('role', 'status');
  element.append(title, status, list);
  const player = createVoicePlayer(doc, voiceFiles(publicPaths.gameBase), () => paint());
  let level = 0, local: readonly VoiceCue[] = [], listed: readonly VoiceCue[] = [];
  let voiced = false, values: PresentationSettings | undefined, room = '', ducking = false;
  // Lines the page has already spoken on its own in this visit to the game.
  const announced = new Set<string>();
  let tracked: { cue: VoiceCue; element: Element | undefined } | undefined;
  let stash: VoiceCue | undefined;
  let find = (): HTMLElement | undefined => undefined;
  let buttons = new Map<VoiceCue, HTMLButtonElement>();

  function paint() {
    const duck = player.auto && player.state === 'playing';
    if (duck !== ducking) {
      ducking = duck;
      doc.dispatchEvent(new CustomEvent(duckEvent, { detail: duck }));
    }
    if (tracked && !player.auto) { sound.narrate(undefined); if (player.state === 'stopped') tracked = undefined; }
    element.hidden = !listed.length;
    element.dataset['state'] = player.state;
    for (const [cue, button] of buttons) {
      const own = player.cue === cue ? player.state : 'stopped';
      const word = own === 'unavailable' ? 'Retry' : own === 'stopped' ? 'Play' : 'Stop';
      button.textContent = word;
      button.setAttribute('aria-label', word + ' ' + cue.speaker);
      button.disabled = !level;
      button.closest('li')!.dataset['state'] = own;
    }
    const name = player.cue?.speaker ?? '';
    status.textContent = !level ? 'Raise Voice volume to hear a line.' : {
      stopped: 'Play a line to hear it once.',
      loading: 'Loading ' + name + '…',
      playing: 'Speaking · ' + name,
      unavailable: name + ' is unavailable. Retry or read the line.',
    }[player.state];
  }
  function refresh() {
    const now = ready(local, find()?.dataset ?? {});
    if (now.length === listed.length && now.every((cue, i) => cue === listed[i])) return;
    listed = now;
    if (player.cue && !now.includes(player.cue)) player.stop();
    buttons = new Map();
    list.replaceChildren(...now.map((cue, i) => {
      const row = doc.createElement('li'), who = doc.createElement('strong');
      const words = doc.createElement('p'), button = doc.createElement('button');
      who.textContent = cue.speaker;
      words.textContent = cue.caption;
      words.id = 'nq-voice-line-' + i;
      button.type = 'button';
      button.setAttribute('aria-describedby', words.id);
      button.onclick = () => {
        if (player.cue === cue && (player.state === 'playing' || player.state === 'loading')) player.stop();
        else player.play(cue);
      };
      row.append(...beside(doc, cue.speaker, cue.roomId.slice(-3), who, words), button);
      buttons.set(cue, button);
      return row;
    }));
    paint();
  }
  const norm = (text: string) => text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ').trim().replace(/^"|"$/g, '');
  /** Only with sound on, a click behind it, voice above zero and no request
   * for a quiet page. Anything else leaves the line to its Play button. */
  const mayVoice = () => voiced && mayStart(doc, values, level) && !quietPage(doc, values);
  function speak(cue: VoiceCue, element?: Element) {
    if (!mayVoice() || !listed.includes(cue)) return;
    announced.add(cue.id);
    tracked = { cue, element };
    player.play(cue, true);
    // A line with no words on screen shows its words as a caption.
    if (!element) sound.narrate(cue.speaker + ': ' + cue.caption);
  }
  const lines = '.nq-guest-line, .nq-hall-caption, #w21-talk-caption';
  /** The room printed or the Talk window showed a line it has a recording for. */
  function lineIn(nodes: Iterable<Node>) {
    const found: Array<[VoiceCue, Element]> = [];
    for (const node of nodes) {
      if (!(node instanceof Element)) continue;
      for (const line of [node, ...node.querySelectorAll(lines)]) {
        if (!line.isConnected || !line.matches(lines)) continue;
        const words = norm(line.textContent ?? '');
        const cue = listed.find(c => norm(c.caption) === words);
        if (cue) found.push([cue, line]);
      }
    }
    return found.at(-1);
  }
  function batch(records: MutationRecord[], arrival: boolean) {
    refresh();
    const hit = lineIn(records.flatMap(r => [...r.addedNodes]));
    // The same line is already speaking and its words were printed again. The
    // voice stays with the new words and does not start over.
    if (hit && player.cue === hit[0] && player.auto) {
      tracked = { cue: hit[0], element: hit[1] };
      sound.narrate(undefined);
      return;
    }
    // A line that went away takes its voice with it.
    if (tracked?.element && !tracked.element.isConnected && player.cue === tracked.cue && player.auto) player.stop();
    if (!hit) return;
    // Words the room prints while it opens are an arrival line. They play
    // once. A later return to the room does not say them again.
    if (arrival) { if (announced.has(hit[0].id)) return; if (!mayVoice()) { stash = hit[0]; return; } }
    speak(hit[0], hit[1]);
  }
  const lineWatcher = new MutationObserver(records => batch(records, false));
  const closing = () => { if (tracked?.element && !tracked.element.isConnected && player.auto) player.stop(); };
  doc.addEventListener('close', closing, true);
  const soundOn = (event: Event) => {
    voiced = (event as CustomEvent<{ voiced: boolean }>).detail.voiced;
    if (!voiced && player.auto) player.stop();
  };
  doc.addEventListener(soundEvent, soundOn);
  const watcher = new MutationObserver(refresh);
  // The words are on screen while a line plays. Closing the window stops it.
  // A line the page started for Talk or Begin does not need this window.
  const seen = new ResizeObserver(() => { if (!element.getClientRects().length && !player.auto) player.stop(); });
  seen.observe(element);
  const quiet = () => { player.stop(); };
  const hide = () => { if (doc.hidden) quiet(); };
  doc.defaultView?.addEventListener('pagehide', quiet);
  doc.addEventListener('visibilitychange', hide);

  return {
    arrive(settings, stage, roomId) {
      sound.arrive(settings, stage, roomId);
      const opening = lineWatcher.takeRecords();
      quiet();
      watcher.disconnect();
      room = roomId;
      stash = undefined;
      local = book.filter(cue => cue.roomId === roomId);
      listed = [];
      buttons = new Map();
      list.replaceChildren();
      find = () => Array.from(stage.children).find(child => child.localName === 'section') as HTMLElement | undefined;
      const place = settings.querySelector('.nq-presentation-settings');
      if (place) place.before(element);
      else settings.append(element);
      refresh();
      paint();
      lineWatcher.observe(doc.body, { childList: true, subtree: true });
      batch(opening, true);
      const keys = [...new Set(local.flatMap(({ after }) => after ? ['data-' + after.key] : []))];
      if (keys.length) watcher.observe(stage, { childList: true, subtree: true, attributes: true, attributeFilter: keys });
    },
    /** Begin pressed. The room sound starts, and at W01 the welcome line, the
     * one Gary says on arrival, plays once for a fresh start. */
    begin(intent: BeginIntent = { welcome: false }) {
      sound.begin(intent);
      if (!voiced) return;
      const welcome = intent.welcome ? local.find(cue => cue.id === 'spec007:VOICE-W01-arrival') : undefined;
      if (welcome && room === 'spec007:W01' && !announced.has(welcome.id)) speak(welcome);
      else if (stash && !announced.has(stash.id)) speak(stash);
      stash = undefined;
    },
    narrate: sound.narrate,
    applySettings(settings: PresentationSettings) {
      values = settings;
      sound.applySettings(settings);
      if (level === settings.voiceVolume) return;
      level = settings.voiceVolume;
      player.levelTo(level);
      paint();
    },
    dispose() {
      watcher.disconnect();
      lineWatcher.disconnect();
      doc.removeEventListener('close', closing, true);
      doc.removeEventListener(soundEvent, soundOn);
      seen.disconnect();
      doc.defaultView?.removeEventListener('pagehide', quiet);
      doc.removeEventListener('visibilitychange', hide);
      quiet();
      element.remove();
      sound.dispose();
    },
  };
}
