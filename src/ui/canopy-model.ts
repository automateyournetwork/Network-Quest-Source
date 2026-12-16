// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { CanopyReading, Leaf } from '../state/canopy-reading';
import type { openCanopy } from './canopy-scene';
import './canopy-scene.css';

/** The engraving stays visible throughout loading. A late completion can
 * never replace a different room, text scene or more recent observation. */
export function mountCanopyModel(host: HTMLElement, failed: (source: 'model' | 'painting') => void) {
  const room = host.closest<HTMLElement>('.canopy-room')!;
  let request: AbortController | undefined;
  let scene: Awaited<ReturnType<typeof openCanopy>> | undefined;
  let pending: { view: CanopyReading; walked: Leaf | null; pin: Leaf | null } | undefined;
  let blocked = false;
  // The room outlives its canvases during resize and text play. Keep a
  // failed painting dormant until the player explicitly retries artwork.
  const art = {
    blocked: false,
    suffix: '',
    failed() { art.blocked = true; failed('painting'); },
  };

  function release() {
    request?.abort();
    request = undefined;
    scene?.dispose();
    scene = undefined;
    delete host.dataset['model'];
  }
  function fail() {
    blocked = true;
    release();
    host.dataset['model'] = 'fallback';
    failed('model');
  }
  function display() {
    if (blocked || !pending) return;
    const { width, height } = host.getBoundingClientRect();
    const mode = room.dataset['mode'];
    // The narrow engraving deliberately moves its ports to avoid overlaps.
    if (mode === 'text' || width < 60 * parseFloat(getComputedStyle(room).fontSize)
        || width < 1.7 * height || width > 2.53 * height || !width) {
      release();
      return;
    }
    if (scene) {
      try {
        scene.draw(pending.view, pending.walked, width, height, mode === 'low', pending.pin);
        host.dataset['model'] = 'ready';
      } catch {
        fail();
      }
    } else if (!request) {
      request = new AbortController();
      const { signal } = request;
      host.dataset['model'] = 'loading';
      void import('./canopy-scene').then(async ({ openCanopy }) => {
        signal.throwIfAborted();
        const loaded = await openCanopy(host, signal, fail, art);
        if (signal.aborted) return loaded.dispose();
        scene = loaded;
        display();
      }).catch(() => {
        if (!signal.aborted) fail();
      });
    }
  }
  const layout = new ResizeObserver(display);
  layout.observe(host);
  return {
    draw(view: CanopyReading, walked: Leaf | null, pin: Leaf | null) {
      pending = { view, walked, pin };
      display();
    },
    retry() {
      blocked = false;
      if (art.blocked) {
        art.blocked = false;
        // Firefox can cache even an undecodable 200 image.
        art.suffix = '?retry=' + crypto.randomUUID();
        scene?.retryPaint();
      }
    },
    dispose() {
      layout.disconnect();
      pending = undefined;
      release();
    },
  };
}
