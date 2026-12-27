// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { decodeAt48k, wake, type MusicCue, type musicFiles } from '../music/player.ts';

type Read = ReturnType<typeof musicFiles>;
export type EffectState = 'off' | 'loading' | 'ready' | 'unavailable';
const rate = 48000;
const patience = 15000;

/** Decode one room's short sounds after a player asks for them. Playing is a
 * single line of cues. A new observation replaces the line. A cue that is not
 * ready when its moment passes stays silent instead of arriving late. */
export function createEffectPlayer(doc: Document, read: Read, changed: (state: EffectState) => void,
  heard: (cue: MusicCue | undefined) => void) {
  const takes = new Map<string, AudioBuffer>();
  let context: AudioContext | undefined, request: AbortController | undefined;
  let decoding: Promise<void> | undefined;
  let playing: { voice: AudioBufferSourceNode; gain: GainNode } | undefined;
  let state: EffectState = 'off', level = 0, disposed = false;

  function signal(next: EffectState) {
    state = next;
    changed(next);
  }
  function cut() {
    if (!playing) return;
    const { voice, gain } = playing;
    playing = undefined;
    voice.onended = () => { voice.disconnect(); gain.disconnect(); };
    const now = context!.currentTime;
    gain.gain.setTargetAtTime(0, now, .006);
    voice.stop(now + .04);
    heard(undefined);
  }
  function close(next: EffectState = 'off') {
    request?.abort();
    request = undefined;
    cut();
    takes.clear();
    // A stalled decoder stays with its retired context. A retry has its own.
    const old = context;
    context = decoding = undefined;
    if (old) void old.close().catch(() => undefined);
    signal(next);
  }
  async function decode(ctx: AudioContext, cue: MusicCue, task: AbortSignal) {
    if (cue.bytes <= 0 || cue.bytes > 131072 || cue.frames <= 0 || cue.frames > rate * 5) throw Error('Unexpected effect size');
    const data = await read(cue, task);
    const hash = await crypto.subtle.digest('SHA-256', data);
    const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
    if (hex !== cue.sha256) throw Error('Wrong effect');
    if (decoding) await decoding;
    task.throwIfAborted();
    const ready = decodeAt48k(ctx, data);
    decoding = ready.then(() => undefined, () => undefined);
    const buffer = await ready;
    task.throwIfAborted();
    if (buffer.length !== cue.frames || buffer.sampleRate !== rate || buffer.numberOfChannels !== 2) throw Error('Unexpected effect layout');
    takes.set(cue.id, buffer);
  }
  /** Prepare exactly these cues. Nothing is fetched for a room without any. */
  function open(cues: readonly MusicCue[]) {
    request?.abort();
    request = undefined;
    cut();
    takes.clear();
    if (disposed || doc.hidden || !level || !cues.length) { close(); return; }
    const owner = request = new AbortController();
    signal('loading');
    const fail = () => { if (request === owner) close('unavailable'); };
    async function load() {
      const ctx = await wake(context, owner.signal, next => { context = next; decoding = undefined; });
      for (const cue of cues) {
        owner.signal.throwIfAborted();
        await decode(ctx, cue, owner.signal);
      }
      if (ctx.state !== 'running') throw Error('Interrupted effects');
      signal('ready');
    }
    const timer = setTimeout(fail, patience);
    owner.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    void load().catch(fail).finally(() => clearTimeout(timer));
  }
  function play([cue, ...rest]: readonly MusicCue[]) {
    const buffer = cue && takes.get(cue.id);
    if (!context || !cue || !buffer || state !== 'ready' || doc.hidden || !level) return;
    cut();
    const voice = context.createBufferSource(), gain = context.createGain();
    voice.buffer = buffer;
    gain.gain.value = level;
    voice.connect(gain);
    gain.connect(context.destination);
    voice.onended = () => {
      if (playing?.voice !== voice) return;
      playing = undefined;
      voice.disconnect();
      gain.disconnect();
      heard(undefined);
      play(rest);
    };
    voice.start();
    playing = { voice, gain };
    heard(cue);
  }
  function levelTo(next: number) {
    level = Number.isFinite(next) ? Math.max(0, Math.min(1, next)) : 0;
    if (!level) close();
    else if (context && playing) playing.gain.gain.setTargetAtTime(level, context.currentTime, .015);
  }
  return {
    open, play, cut, levelTo,
    stop() { close(); },
    get state() { return state; },
    dispose() { disposed = true; close(); },
  };
}
