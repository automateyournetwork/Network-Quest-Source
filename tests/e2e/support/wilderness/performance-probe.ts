// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Browser-only observation of the guest. As in tools/measurement/canopy-probe.ts,
// bound submitted geometry between clears and distinguish delivery from submission.
interface Scene {
  renderer: string;
  frames: number;
  triangles: number;
  peakTriangles: number;
  lastDraw: number;
  peakTextureBytes: number;
  formats: string[];
  created: Record<string, number>;
  deleted: Record<string, number>;
  reclaimed: Record<string, number>;
  lost: boolean;
}
interface Probe {
  scenes: Scene[];
  status: string[];
  listeners: number;
  observers: number;
  audio: AudioContext[];
}
declare global { interface Window { wildernessProbe: Probe } }

export function observeRooms() {
  const probe: Probe = window.wildernessProbe = { scenes: [], status: [], listeners: 0, observers: 0, audio: [] };
  const watch = new MutationObserver(() => {
    const progress = document.querySelector('.nq-map-room-state, .w21-loading')?.textContent;
    if (progress && progress !== probe.status.at(-1)) probe.status.push(progress);
  });
  watch.observe(document, { subtree: true, childList: true });
  const media = MediaQueryList.prototype;
  const add = media.addEventListener, remove = media.removeEventListener;
  media.addEventListener = function(...args: Parameters<typeof add>) {
    if (args[0] === 'change') probe.listeners++;
    return add.apply(this, args);
  };
  media.removeEventListener = function(...args: Parameters<typeof remove>) {
    if (args[0] === 'change') probe.listeners--;
    return remove.apply(this, args);
  };
  const observers = new Set<ResizeObserver>();
  const { observe, disconnect } = ResizeObserver.prototype;
  ResizeObserver.prototype.observe = function(...args) {
    observers.add(this);
    probe.observers = observers.size;
    return observe.apply(this, args);
  };
  ResizeObserver.prototype.disconnect = function() {
    observers.delete(this);
    probe.observers = observers.size;
    return disconnect.call(this);
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function(...args) {
    const ctx = this.context as AudioContext;
    if (!probe.audio.includes(ctx)) probe.audio.push(ctx);
    return start.apply(this, args);
  };

  type GL = WebGL2RenderingContext;
  function context(gl: GL) {
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const record: Scene = {
      renderer: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
      frames: 0, triangles: 0, peakTriangles: 0, lastDraw: 0, peakTextureBytes: 0, formats: [],
      created: {}, deleted: {}, reclaimed: {}, lost: false,
    };
    probe.scenes.push(record);
    const handles = new Map<unknown, string>();
    const textures = new Map<unknown, number>();
    gl.canvas.addEventListener('webglcontextlost', () => {
      record.lost = true;
      for (const kind of handles.values()) record.reclaimed[kind] = (record.reclaimed[kind] ?? 0) + 1;
      handles.clear();
      textures.clear();
    }, { once: true });
    return { record, handles, textures };
  }
  const scenes = new WeakMap<GL, ReturnType<typeof context>>();
  const methods = WebGL2RenderingContext.prototype as unknown as Record<string, (...args: number[]) => unknown>;
  function observeGL(name: string, report: (state: ReturnType<typeof context>, gl: GL, args: number[], result: unknown) => void) {
    const original = methods[name]!;
    methods[name] = function(this: GL, ...args) {
      const result = original.apply(this, args);
      if (!scenes.has(this)) scenes.set(this, context(this));
      report(scenes.get(this)!, this, args, result);
      return result;
    };
  }
  for (const kind of ['Buffer', 'Texture', 'Framebuffer', 'Renderbuffer', 'Program', 'Shader',
    'VertexArray', 'Sampler', 'Query', 'TransformFeedback', 'Sync']) {
    observeGL(kind === 'Sync' ? 'fenceSync' : 'create' + kind, ({ record, handles }, _gl, _a, result) => {
      if (!result) return;
      handles.set(result, kind);
      record.created[kind] = (record.created[kind] ?? 0) + 1;
    });
    observeGL('delete' + kind, ({ record, handles, textures }, _gl, a) => {
      if (handles.delete(a[0])) record.deleted[kind] = (record.deleted[kind] ?? 0) + 1;
      if (kind === 'Texture') textures.delete(a[0]);
    });
  }
  observeGL('clear', ({ record }) => { record.triangles = 0; });
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    observeGL(name, ({ record }, gl, args) => {
      const size = args[name.startsWith('drawArrays') ? 2 : 1]!;
      const triangles = args[0] === gl.TRIANGLES ? Math.floor(size / 3)
        : args[0] === gl.TRIANGLE_FAN || args[0] === gl.TRIANGLE_STRIP ? Math.max(size - 2, 0) : 0;
      if (triangles && !record.triangles) {
        record.frames++;
        record.lastDraw = performance.now();
      }
      record.triangles += triangles * (name.endsWith('Instanced') ? args.at(-1)! : 1);
      record.peakTriangles = Math.max(record.peakTriangles, record.triangles);
    });
  }
  for (const name of ['texStorage2D', 'texStorage3D', 'texImage2D', 'texImage3D']) {
    observeGL(name, ({ record, textures }, gl, a) => {
      const target = a[0]!, format = a[2]!, storage = name.startsWith('texStorage');
      const cube = target === gl.TEXTURE_CUBE_MAP ||
        (target >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && target <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z);
      const binding = cube ? gl.TEXTURE_BINDING_CUBE_MAP : target === gl.TEXTURE_2D_ARRAY
        ? gl.TEXTURE_BINDING_2D_ARRAY : target === gl.TEXTURE_3D ? gl.TEXTURE_BINDING_3D : gl.TEXTURE_BINDING_2D;
      const texture: unknown = gl.getParameter(binding);
      const pixel = format === gl.RGBA32F ? 16 : format === gl.RGBA16F ? 8
        : format === gl.RGBA8 || format === gl.RG16F || format === gl.SRGB8_ALPHA8
          || (format === gl.RGBA && a[name === 'texImage3D' ? 8 : 7] === gl.UNSIGNED_BYTE) ? 4 : 0;
      let w = a[3]!, h = a[4]!, d = name.endsWith('3D') ? a[5]! : 1;
      if (!pixel || !texture || ![w, h, d].every(n => Number.isInteger(n) && n > 0)) {
        throw Error('Unsupported allocation ' + name + '/' + format);
      }
      const key = [name, format, pixel].join('/');
      if (!record.formats.includes(key)) record.formats.push(key);
      if (!storage && a[1] !== 0) return;
      const levels = storage ? a[1]! : 1 + Math.floor(Math.log2(Math.max(w, h, d)));
      let bytes = 0;
      for (let i = 0; i < levels; i++) {
        bytes += w * h * d * pixel * (cube ? 6 : 1);
        w = Math.max(1, w >> 1);
        h = Math.max(1, h >> 1);
        if (target === gl.TEXTURE_3D) d = Math.max(1, d >> 1);
      }
      textures.set(texture, bytes);
      record.peakTextureBytes = Math.max(record.peakTextureBytes, [...textures.values()].reduce((a, b) => a + b, 0));
    });
  }
  for (const name of ['compressedTexImage2D', 'compressedTexImage3D', 'copyTexImage2D']) {
    observeGL(name, () => { throw Error('Unsupported allocation ' + name); });
  }
}

/** A single walk across the room. Both measured paths take longer than
 * 1200 ms at 5.4 units/s. No clock override, frame request or forced redraw. */
export async function sampleWalk(target: HTMLButtonElement) {
  const stats = window.wildernessProbe.scenes.at(-1)!;
  const canvas = document.querySelector('canvas')!;
  const Processor = (window as unknown as { MediaStreamTrackProcessor?: new (options: { track: MediaStreamTrack }) =>
    { readable: ReadableStream<VideoFrame> } }).MediaStreamTrackProcessor;
  const track = Processor ? canvas.captureStream().getVideoTracks()[0]! : null;
  const reader = track && new Processor!({ track }).readable.getReader();
  let delivered = new Set<number>();
  const consume = (async () => {
    while (reader) {
      const { done, value } = await reader.read();
      if (done) return;
      delivered.add(value.timestamp);
      value.close();
    }
  })();
  const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  try {
    for (let i = 0; i < 6; i++) await frame();
    const rest = stats.frames, initial = delivered.size;
    for (let i = 0; i < 8; i++) await frame();
    const idle = { draws: stats.frames - rest, frames: delivered.size - initial };
    delivered = new Set();
    let ticks = 0, previous = stats.frames;
    const before = previous, start = performance.now();
    target.click();
    do {
      await frame();
      if (stats.frames !== previous) ticks++;
      previous = stats.frames;
    } while (performance.now() - start < 1200);
    const durationMs = performance.now() - start;
    const frames = reader ? delivered.size : ticks;
    return {
      idle, durationMs, draws: stats.frames - before, ticks, fps: frames * 1000 / durationMs, frames,
      method: reader ? 'distinct-canvas-video-frames' : 'raf-after-draw',
      width: canvas.width, height: canvas.height, visibility: document.visibilityState,
    };
  } finally {
    track?.stop();
    await reader?.cancel();
    await consume;
  }
}
