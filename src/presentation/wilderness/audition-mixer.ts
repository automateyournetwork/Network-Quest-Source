// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Local review only. Decode from the embedded room on an explicit gesture.
// A missing source never falls back to a remote URL or microphone.
export type Bus = 'music' | 'ambience' | 'effect' | 'voice';
export interface Clip {
  id: string;
  group: string;
  title: string;
  event: string;
  path: string;
  bytes: number;
  loop: boolean;
  caption: string;
  frames: number;
  hz: number;
  channels: number;
  sha256: string;
  speaker?: string;
}
type Change = (clip: Clip, state: 'starting' | 'playing' | 'paused' | 'stopped' | 'unavailable') => void;

export function auditionMixer(resolve: (path: string) => string | undefined, change: Change) {
  let context: AudioContext | undefined;
  let disposed = false;
  const levels: Record<Bus, number> = { music: 70, ambience: 70, effect: 70, voice: 80 };
  const active = new Map<Bus, { stop(): void; pause(): boolean; adjust(): void }>();

  function volume(bus: Bus, percent: number) {
    if (!Number.isFinite(percent)) return;
    levels[bus] = Math.min(100, Math.max(0, percent));
    active.get(bus)?.adjust();
  }

  function play(clip: Clip, end?: (error: boolean) => void, offset = 0) {
    const bus = clip.group as Bus;
    if (disposed || !Object.hasOwn(levels, bus)) throw Error('Unavailable audio session');
    active.get(bus)?.stop();
    let source: AudioBufferSourceNode | undefined;
    let gain: GainNode | undefined;
    let buffer: AudioBuffer | undefined;
    let paused = false, since = 0;

    function disconnect() {
      if (source) {
        source.onended = null;
        source.stop();
        source.disconnect();
        source = undefined;
      }
    }
    function finish(error = false) {
      if (active.get(bus) !== channel) return;
      active.delete(bus);
      disconnect();
      gain?.disconnect();
      change(clip, error ? 'unavailable' : 'stopped');
      end?.(error);
    }
    function begin() {
      if (!context || !gain || !buffer || active.get(bus) !== channel || paused) return;
      source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = clip.loop;
      source.loopEnd = clip.frames / clip.hz;
      source.connect(gain);
      source.onended = () => finish();
      since = context.currentTime;
      source.start(0, offset);
      change(clip, 'playing');
    }
    const channel = {
      stop: () => finish(),
      adjust() {
        if (gain && context) gain.gain.setTargetAtTime(levels[bus] / 100, context.currentTime, .012);
      },
      pause() {
        if (active.get(bus) !== channel) return false;
        paused = !paused;
        if (paused) {
          if (source && context) offset = (context.currentTime - since + offset) % (clip.frames / clip.hz);
          disconnect();
          change(clip, 'paused');
        } else begin();
        return paused;
      },
    };

    async function load() {
      change(clip, 'starting');
      const data = resolve(clip.path);
      const prefix = 'data:audio/mpeg;base64,';
      if (!data?.startsWith(prefix)) throw Error('Missing embedded take');
      const ctx = context ??= new AudioContext({ sampleRate: clip.hz });
      await ctx.resume();
      if (active.get(bus) !== channel) return;
      const bytes = Uint8Array.from(atob(data.slice(prefix.length)), digit => digit.charCodeAt(0));
      if (bytes.byteLength !== clip.bytes) throw Error('Incomplete take');
      const hash = await crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
      if (hex !== clip.sha256) throw Error('Wrong take');
      if (active.get(bus) !== channel) return;
      buffer = await ctx.decodeAudioData(bytes.buffer);
      if (active.get(bus) !== channel) return;
      if (buffer.length !== clip.frames || buffer.sampleRate !== clip.hz || buffer.numberOfChannels !== clip.channels) {
        throw Error('Unexpected sample layout');
      }
      gain = ctx.createGain();
      gain.gain.value = levels[bus] / 100;
      gain.connect(ctx.destination);
      begin();
    }
    active.set(bus, channel);
    void load().catch(() => finish(true));
    return channel;
  }

  function stop() {
    for (const channel of active.values()) channel.stop();
    const previous = context;
    context = undefined;
    if (previous) void previous.close().catch(() => undefined);
  }

  return {
    play, volume, levels, stop,
    cut(bus: Bus) { active.get(bus)?.stop(); },
    dispose() { disposed = true; stop(); },
  };
}
