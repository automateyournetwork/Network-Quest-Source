// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
/** One opt-in, file-backed score per journey. No route or save authority. */
export interface MusicCue {
  readonly id: string;
  readonly roomIds: readonly string[];
  readonly title: string;
  readonly caption: string;
  readonly path: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly frames: number;
  readonly loop: boolean;
  readonly event: string;
}
export type MusicState = 'stopped' | 'loading' | 'playing' | 'paused' | 'unavailable';
type Read = (clip: MusicCue, signal: AbortSignal) => Promise<ArrayBuffer>;
const rate = 48000;
const maxBytes = 2 * 1024 * 1024;

/** Read only the declared bytes. Reject a redirect or a truncated, oversized
 * or substituted file before handing anything to the audio decoder. */
export function musicFiles(base: string): Read {
  return async (clip, signal) => {
    const response = await fetch(base + clip.path, { signal, credentials: 'omit', mode: 'same-origin', redirect: 'error' });
    if (!response.ok || !response.body) throw Error('Missing score');
    const reader = response.body.getReader();
    const bytes = new Uint8Array(clip.bytes);
    let at = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      if (at + value.length > bytes.length) {
        void reader.cancel().catch(() => undefined);
        throw Error('Oversized score');
      }
      bytes.set(value, at);
      at += value.length;
    }
    if (at !== bytes.length) throw Error('Incomplete score');
    return bytes.buffer;
  };
}

// Firefox sometimes opens its audio output and never runs it. Every context
// at that sample rate then stays suspended until the page is left, even a new
// one. Another rate has its own output and starts at once. Both players share
// the rate that last worked.
const rates = [rate, 96000, 44100] as const;
const patience = 2000;
let choice = 0;

function started(ctx: AudioContext, task: AbortSignal) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise<boolean>((resolve, reject) => {
    ctx.resume().then(() => { resolve(true); }, reject);
    timer = setTimeout(() => { resolve(ctx.state === 'running'); }, patience);
    task.addEventListener('abort', () => { resolve(false); }, { once: true });
  }).finally(() => { clearTimeout(timer); });
}
/** Start a player's context, or replace one that will not run. The first
 * resume happens at once, inside the gesture. A refusal is not repeated. */
export async function wake(current: AudioContext | undefined, task: AbortSignal, opened: (ctx: AudioContext) => void) {
  let ctx = current;
  for (let tries = 0; tries < rates.length; tries++) {
    if (!ctx) opened(ctx = new AudioContext({ sampleRate: rates[choice]! }));
    if (await started(ctx, task)) return ctx;
    task.throwIfAborted();
    if (ctx.sampleRate === rates[choice]) choice = (choice + 1) % rates.length;
    void ctx.close().catch(() => undefined);
    ctx = undefined;
  }
  throw Error('No audio output');
}
/** Files are always decoded at their own rate, whatever the output uses. */
export function decodeAt48k(ctx: AudioContext, data: ArrayBuffer) {
  const other = ctx.sampleRate === rates[1] || ctx.sampleRate === rates[2];
  return (other ? new OfflineAudioContext(2, 1, rate) : ctx).decodeAudioData(data);
}

/** The level of a score or ambience that started by itself on Begin. */
export const quietLevel = .3;
/** How far a spoken line pulls the score and the ambience down. */
export const duckedTo = .35;

export function createMusicPlayer(doc: Document, read: Read,
  changed: (clip: MusicCue | undefined, state: MusicState) => void, refused?: () => void) {
  const lifetime = new AbortController();
  const events = { signal: lifetime.signal };
  let clip: MusicCue | undefined, state: MusicState = 'stopped', level = 0;
  // A quiet start caps the level until the player sets one. A voice ducks it.
  let cap = 1, duck = 1;
  const heard = () => Math.min(level, cap) * duck;
  let context: AudioContext | undefined, audio: AudioBuffer | undefined;
  let request: AbortController | undefined;
  let playing: { voice: AudioBufferSourceNode; gain: GainNode; since: number } | undefined;
  let offset = 0;
  // Web Audio decodes cannot be aborted. Serialize even a rapid succession
  // of new selections and skip a superseded request before its decode.
  let decoding: Promise<void> | undefined;
  let fading: { voice: AudioBufferSourceNode; gain: GainNode; end: number } | undefined;
  function signal(next: MusicState) {
    state = next;
    changed(clip, next);
  }
  function position() {
    const elapsed = playing && context ? Math.max(0, context.currentTime - playing.since) : 0;
    const at = offset + elapsed;
    return clip?.loop ? at % (clip.frames / rate) : at;
  }
  function endFade() {
    if (!fading) return;
    fading.voice.onended = null;
    fading.voice.disconnect();
    fading.gain.disconnect();
    fading = undefined;
  }
  function cut(fade = false) {
    request?.abort();
    request = undefined;
    if (playing) {
      const { voice, gain } = playing;
      endFade();
      voice.onended = null;
      if (fade && context) {
        const now = context.currentTime;
        const end = now + .04;
        fading = { voice, gain, end };
        gain.gain.setTargetAtTime(0, now, .006);
        voice.onended = () => { if (voice === fading?.voice) endFade(); };
        voice.stop(end);
      } else {
        voice.stop();
        voice.disconnect();
        gain.disconnect();
      }
      playing = undefined;
    }
  }
  function close(next: MusicState = 'stopped') {
    cut();
    endFade();
    offset = 0;
    audio = undefined;
    const old = context;
    context = undefined;
    // A stalled decoder belongs to the retired context only. Retry opens
    // a fresh one. The old signal guards any eventual late completion.
    decoding = undefined;
    if (old) void old.close().catch(() => undefined);
    signal(next);
  }
  function stop() { close(); }
  function levelTo(next: number) {
    cap = 1;
    level = Number.isFinite(next) ? Math.max(0, Math.min(1, next)) : 0;
    if (!level) { stop(); return; }
    if (context && playing) playing.gain.gain.setTargetAtTime(heard(), context.currentTime, .015);
  }
  async function decode(ctx: AudioContext, cue: MusicCue, task: AbortSignal) {
    if (cue.bytes <= 0 || cue.bytes > maxBytes || cue.frames <= 0 || cue.frames > rate * 100) {
      throw Error('Unexpected score size');
    }
    const data = await read(cue, task);
    task.throwIfAborted();
    if (data.byteLength !== cue.bytes) throw Error('Incomplete score');
    const hash = await crypto.subtle.digest('SHA-256', data);
    const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
    if (hex !== cue.sha256) throw Error('Wrong score');
    if (decoding) await decoding;
    task.throwIfAborted();
    const ready = decodeAt48k(ctx, data);
    decoding = ready.then(() => undefined, () => undefined);
    const buffer = await ready;
    task.throwIfAborted();
    if (buffer.length !== cue.frames || buffer.sampleRate !== rate || buffer.numberOfChannels !== 2) {
      throw Error('Unexpected music layout');
    }
    audio = buffer;
  }
  function play(start = 0, how: 'player' | 'follow' | 'auto' = 'follow') {
    if (lifetime.signal.aborted || doc.hidden || !clip || !level || !Number.isFinite(start)
        || start < 0 || start >= clip.frames / rate) return;
    cut(true);
    if (how !== 'follow') cap = how === 'auto' ? quietLevel : 1;
    offset = start;
    const cue = clip;
    const owner = request = new AbortController();
    signal('loading');
    const fail = () => {
      if (request !== owner) return;
      // A start the player did not ask for leaves the usual Play control.
      if (how === 'auto') { close('stopped'); refused?.(); } else close('unavailable');
    };
    async function begin() {
      const ctx = await wake(context, owner.signal, next => {
        endFade();
        context = next;
        decoding = undefined;
      });
      owner.signal.throwIfAborted();
      if (!audio) await decode(ctx, cue, owner.signal);
      owner.signal.throwIfAborted();
      if (!audio || ctx.state !== 'running' || doc.hidden) throw Error('Interrupted score');
      const voice = ctx.createBufferSource(), gain = ctx.createGain();
      voice.buffer = audio;
      voice.loop = cue.loop;
      voice.loopEnd = cue.frames / rate;
      const since = Math.max(ctx.currentTime, fading?.end ?? 0);
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(heard(), since, .012);
      voice.connect(gain);
      gain.connect(ctx.destination);
      voice.onended = () => { if (playing?.voice === voice) stop(); };
      voice.start(since, offset);
      playing = { voice, gain, since };
      signal('playing');
    }
    const timer = setTimeout(fail, 15000);
    owner.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    void begin().catch(fail).finally(() => clearTimeout(timer));
  }
  function pause() {
    if (state === 'paused') { play(offset, 'follow'); return; }
    if (state !== 'playing') return;
    offset = position();
    cut(true);
    signal('paused');
  }
  function choose(cue?: MusicCue) {
    if (lifetime.signal.aborted || cue === clip) return;
    const follow = state === 'playing' || state === 'loading';
    const paused = state === 'paused';
    cut(true);
    offset = 0;
    audio = undefined;
    clip = cue;
    if (!cue || doc.hidden) stop();
    else if (follow) play();
    else signal(paused ? 'paused' : 'stopped');
  }
  doc.defaultView?.addEventListener('pagehide', stop, events);
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) stop(); }, events);
  return {
    play: (start = 0, auto = false) => { play(start, auto ? 'auto' : 'player'); },
    choose, pause, stop, position, levelTo,
    /** A spoken line lowers the player for as long as it speaks. */
    duck(on: boolean) {
      duck = on ? duckedTo : 1;
      if (context && playing) playing.gain.gain.setTargetAtTime(heard(), context.currentTime, .05);
    },
    get quiet() { return cap < 1 && cap < level; },
    get state() { return state; },
    dispose() { lifetime.abort(); stop(); },
  };
}
