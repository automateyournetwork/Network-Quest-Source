// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
/** Browser-only observation. No renderer overrides or game hooks in the build. */
export function installCanopyProbe() {
  const stats = { contexts: 0, lost: 0, frames: 0, triangles: 0, peakTriangles: 0,
    calls: 0, peakCalls: 0, bytes: 0, peakBytes: 0, formats: [] as string[] };
  const owners = new WeakSet<WebGL2RenderingContext>();
  const allocations = new Map<WebGLTexture, { gl: WebGL2RenderingContext; bytes: number }>();
  const drop = (texture: WebGLTexture) => {
    stats.bytes -= allocations.get(texture)?.bytes ?? 0;
    allocations.delete(texture);
  };
  const methods = WebGL2RenderingContext.prototype as unknown as Record<string, (...args: number[]) => unknown>;
  function observe(name: string, count: (gl: WebGL2RenderingContext, args: number[]) => void) {
    const original = methods[name]!;
    methods[name] = function(this: WebGL2RenderingContext, ...args) {
      const result = original.apply(this, args);
      if (!(this.canvas instanceof HTMLCanvasElement && (this.canvas.classList.contains('canopy-model') || this.canvas.classList.contains('iron-model')))) return result;
      if (!owners.has(this)) {
        owners.add(this);
        stats.contexts++;
        this.canvas.addEventListener('webglcontextlost', () => {
          stats.lost++;
          for (const [texture, record] of allocations) if (record.gl === this) drop(texture);
        }, { once: true });
      }
      count(this, args);
      return result;
    };
  }
  // C09 uses one clearing pass, no shadow or offscreen pass. Count the
  // submitted primitives after culling, including all instances and overdraw.
  observe('clear', () => { stats.triangles = stats.calls = 0; });
  for (const method of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced']) {
    observe(method, (gl, args) => {
      const n = args[method.startsWith('drawArrays') ? 2 : 1]!;
      const perInstance = args[0] === gl.TRIANGLES ? Math.floor(n / 3)
        : args[0] === gl.TRIANGLE_FAN || args[0] === gl.TRIANGLE_STRIP ? Math.max(n - 2, 0) : 0;
      stats.triangles += perInstance * (method.endsWith('Instanced') ? args.at(-1)! : 1);
      if (stats.calls++ === 0) stats.frames++;
      stats.peakTriangles = Math.max(stats.peakTriangles, stats.triangles);
      stats.peakCalls = Math.max(stats.peakCalls, stats.calls);
    });
  }
  // A conservative mip-chain estimate for every live allocation. Three's
  // tiny fallback textures use texImage2D/3D. Account for all six cube faces.
  observe('deleteTexture', (_, a) => drop(a[0] as unknown as WebGLTexture));
  for (const method of ['texStorage2D', 'texStorage3D', 'texImage2D', 'texImage3D']) {
    observe(method, (gl, a) => {
      const storage = method.startsWith('texStorage'), target = a[0]!, format = a[2]!;
      const cube = target === gl.TEXTURE_CUBE_MAP ||
        (target >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && target <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z);
      const binding = cube ? gl.TEXTURE_BINDING_CUBE_MAP : target === gl.TEXTURE_2D_ARRAY
        ? gl.TEXTURE_BINDING_2D_ARRAY : target === gl.TEXTURE_3D ? gl.TEXTURE_BINDING_3D : gl.TEXTURE_BINDING_2D;
      const texture = gl.getParameter(binding) as WebGLTexture;
      const pixel = format === gl.RGBA32F ? 16 : format === gl.RGBA16F ? 8
        : format === gl.RGBA8 || format === gl.RG16F || format === gl.SRGB8_ALPHA8
          || (format === gl.RGBA && a[method === 'texImage3D' ? 8 : 7] === gl.UNSIGNED_BYTE) ? 4 : 0;
      if (!pixel || !texture || a.length < 5 || !Number.isInteger(a[3]) || !Number.isInteger(a[4])) {
        stats.formats.push('unsupported ' + method + ' ' + format);
        return;
      }
      const key = [method, format, pixel].join('/');
      if (!stats.formats.includes(key)) stats.formats.push(key);
      if (!storage && a[1] !== 0) return; // Base image already charged the full mip chain.
      let w = a[3]!, h = a[4]!, d = method.endsWith('3D') ? a[5]! : 1;
      let bytes = 0;
      const levels = storage ? a[1]! : 1 + Math.floor(Math.log2(Math.max(w, h, d)));
      for (let i = 0; i < levels; i++) {
        bytes += w * h * d * pixel * (cube ? 6 : 1);
        w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
        if (target === gl.TEXTURE_3D) d = Math.max(1, d >> 1);
      }
      drop(texture);
      allocations.set(texture, { gl, bytes });
      stats.bytes += bytes;
      stats.peakBytes = Math.max(stats.peakBytes, stats.bytes);
    });
  }
  for (const name of ['compressedTexImage2D', 'compressedTexImage3D', 'copyTexImage2D']) {
    observe(name, () => stats.formats.push('unsupported ' + name));
  }
  Object.defineProperty(window, '__c09', { value: stats });
}

declare global {
  interface Window {
    __c09: { contexts: number; lost: number; frames: number; triangles: number; peakTriangles: number;
      calls: number; peakCalls: number; bytes: number; peakBytes: number; formats: string[] };
  }
}

/** Sample actual canvas output in addition to draw calls. No requestFrame(),
 * artificial renders or screen refresh estimates. Close every video frame. */
export async function measureMotion({ ms, gesture }: { ms: number; gesture: boolean }) {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.canopy-model')!;
  const stats = window.__c09;
  const Processor = (window as unknown as { MediaStreamTrackProcessor?: new (options: { track: MediaStreamTrack }) =>
    { readable: ReadableStream<VideoFrame> } }).MediaStreamTrackProcessor;
  const stamps: number[] = [];
  // Chromium exposes the delivered canvas video frames. Firefox has no track
  // processor, so it falls back to animation callbacks that follow a WebGL
  // submission. That is a submission cadence, not proof of delivered output.
  const track = Processor ? canvas.captureStream().getVideoTracks()[0]! : null;
  const reader = track ? new Processor!({ track }).readable.getReader() : null;
  let polling = !track, seen = stats.frames;
  const poll = () => { if (!polling) return; if (stats.frames !== seen) { seen = stats.frames; stamps.push(performance.now() * 1000); } requestAnimationFrame(poll); };
  if (!track) requestAnimationFrame(poll);
  const consume = (async () => {
    while (reader) {
      const { done, value } = await reader.read();
      if (done) return;
      stamps.push(value.timestamp);
      value.close();
    }
  })();
  const frame = () => new Promise<void>(done => requestAnimationFrame(() => done()));
  const walk = ['A1', 'B2', 'C1'].map(id => document.querySelector<HTMLButtonElement>('.canopy-leaf[data-leaf="' + id + '"]')!);
  try {
    // Let the stream initialize, then make sure a stationary camera contributes no frames.
    for (let i = 0; i < 6; i++) await frame();
    const resting = [stats.frames, stamps.length] as const;
    for (let i = 0; i < 8; i++) await frame();
    const idle = { submissions: stats.frames - resting[0], delivered: stamps.length - resting[1] };
    if (!gesture) {
      document.querySelector<HTMLButtonElement>('.canopy-command')!.click();
      for (let i = 0; i < 9; i++) { walk[i % 3]!.click(); await frame(); }
    }
    const before = stats.frames, startStamp = stamps.length;
    let actions = 0;
    window.__nqMeasurement.begin();
    const start = performance.now();
    if (gesture) document.querySelector<HTMLButtonElement>('.canopy-step')!.click();
    do {
      if (!gesture) walk[actions++ % 3]!.click();
      await frame();
    } while (gesture ? canvas.dataset['rig'] === 'moving' : performance.now() - start < ms);
    const elapsed = performance.now() - start;
    const frames = window.__nqMeasurement.end();
    const submitted = stats.frames - before;
    const observed = stamps.slice(startStamp);
    return { elapsed, actions, idle, submitted, delivered: observed.length,
      distinct: new Set(observed).size, submitFps: submitted * 1000 / elapsed,
      canvasFps: new Set(observed).size * 1000 / elapsed,
      canvasIntervalsMs: observed.slice(1).map((stamp, i) => (stamp - observed[i]!) / 1000),
      rafIntervalsMs: frames.frameIntervals, renderedIntervals: frames.renderedIntervals,
      visibilityChanges: frames.visibilityChanges, visibility: frames.visibilityState, dropped: frames.droppedFrames,
      method: track ? 'canvas-track-processor' : 'raf-after-webgl-submission' };
  } finally {
    polling = false;
    track?.stop();
    await reader?.cancel();
    await consume;
  }
}
